/**
 * Modelo de dominio: notificaciones locales (lógica pura, sin estado ni efectos).
 *
 * Decide QUÉ avisos se programan en el dispositivo a partir de los datos que ya
 * están en SQLite; programarlos de verdad es trabajo de `notificacionesService`.
 *
 * Qué avisa:
 *   - Clases: "X minutos antes" de que empiecen, según la repetición de la clase.
 *   - Tareas, exámenes y recordatorios PENDIENTES (no hechos ni archivados): un
 *     aviso antes de su vencimiento. Las repeticiones de recordatorios avisan en
 *     cada fecha que les toca.
 *
 * Límites:
 *   - iOS solo permite 64 avisos programados a la vez por app. Se programan como
 *     máximo `maxAvisos` (los más cercanos) y la lista se vuelve a calcular cada
 *     vez que cambian los datos o se abre la app, así que la ventana avanza sola.
 *   - Tareas, exámenes y recordatorios tienen prioridad sobre las clases: ocupan
 *     hasta `maxAvisosElementos` lugares y las clases usan el resto.
 *   - Un aviso que ya pasó (o cuya hora de aviso ya pasó) no se programa.
 *
 * Antelación de tareas, exámenes y recordatorios: 1 hora, 3 horas, 1 día o 2 días.
 * Con 1 hora o 3 horas el aviso cae exactamente esas horas antes del vencimiento.
 * Con 1 o 2 días el aviso cae ese número de días antes, a la hora que el usuario
 * eligió (`horaAvisoDias`).
 *
 * Formato de los avisos:
 *   - Tareas, exámenes: "Examen de Física: Unidad 2" / "Vence mañana a las 10:00 a.m."
 *   - Recordatorios (no tienen asignatura): "Recordatorio: Nombre".
 *   - Clases: "Clase de Física" / "Empieza en 15 minutos".
 */
import { ocurreEn } from "@/models/horarioSemanal";
import type { Recordatorio } from "@/models/jerarquia";
import { fechasDeSerie } from "@/models/recurrencia";
import type { ClaseListada } from "@/models/repositories/clasesRepository";
import type { ExamenListado } from "@/models/repositories/examenesRepository";
import type { TareaListada } from "@/models/repositories/tareasRepository";
import { fechaATexto, formatearFecha, sumarDias, textoAFecha } from "@/utils/fechas";

/** Tope de avisos programados a la vez (iOS admite 64; se deja margen). */
export const maxAvisos = 60;

/** De ese tope, cuántos pueden ser de tareas, exámenes y recordatorios. */
export const maxAvisosElementos = 30;

/** Cuántos días hacia adelante se buscan clases y repeticiones. */
export const diasHorizonte = 90;

/** Preferencias de notificaciones del usuario (se guardan solo en el dispositivo). */
export interface PreferenciasNotificaciones {
  activadas: boolean;
  /** Minutos antes de que empiece una clase. */
  minutosClase: number;
  /** Minutos antes del vencimiento de una tarea, examen o recordatorio. */
  minutosElementos: number;
  /** Hora del aviso (minutos desde medianoche) cuando la antelación es de 1 o 2 días. */
  horaAvisoDias: number;
}

/** Valores iniciales: apagadas hasta que el usuario las active y conceda el permiso. */
export const preferenciasPorDefecto: PreferenciasNotificaciones = {
  activadas: false,
  minutosClase: 15,
  minutosElementos: 1440,
  horaAvisoDias: 9 * 60,
};

/** Antelaciones que se ofrecen para las clases. */
export const opcionesMinutosClase: readonly number[] = [5, 10, 15, 30, 60];

/** Antelaciones que se ofrecen para tareas, exámenes y recordatorios. */
export const opcionesMinutosElementos: readonly number[] = [60, 180, 1440, 2880];

/** Minutos que tiene un día. */
const minutosPorDia = 1440;

/**
 * Indica si una antelación se cuenta en días (1 o 2 días antes); en ese caso el
 * usuario elige también a qué hora se manda el aviso.
 */
export const esAntelacionEnDias = (minutos: number): boolean => minutos >= minutosPorDia;

/**
 * Corrige preferencias guardadas con versiones anteriores de la app (por ejemplo
 * "a la hora exacta", que ya no existe) dejándolas en una opción válida.
 */
export const normalizarPreferencias = (
  p: Partial<PreferenciasNotificaciones>,
): PreferenciasNotificaciones => {
  const hora = Number.isFinite(p.horaAvisoDias) ? Math.round(p.horaAvisoDias as number) : NaN;

  return {
    activadas: p.activadas === true,
    minutosClase: opcionesMinutosClase.includes(p.minutosClase as number)
      ? (p.minutosClase as number)
      : preferenciasPorDefecto.minutosClase,
    minutosElementos: opcionesMinutosElementos.includes(p.minutosElementos as number)
      ? (p.minutosElementos as number)
      : preferenciasPorDefecto.minutosElementos,
    horaAvisoDias:
      hora >= 0 && hora < minutosPorDia ? hora : preferenciasPorDefecto.horaAvisoDias,
  };
};

/**
 * Texto de una antelación para mostrar en la interfaz.
 *
 * @param minutos - Minutos de antelación.
 * @returns Por ejemplo `15 minutos antes`, `1 hora antes` o `1 día antes`.
 */
export const etiquetaAntelacion = (minutos: number): string => {
  if (minutos < 60) return `${minutos} ${minutos === 1 ? "minuto" : "minutos"} antes`;
  if (minutos % minutosPorDia === 0) {
    const dias = minutos / minutosPorDia;
    return `${dias} ${dias === 1 ? "día" : "días"} antes`;
  }
  const horas = Math.round(minutos / 60);
  return `${horas} ${horas === 1 ? "hora" : "horas"} antes`;
};

/** Datos que se necesitan para planificar (los que ya lee la app de SQLite). */
export interface EntradaPlanificacion {
  clases: readonly ClaseListada[];
  tareas: readonly TareaListada[];
  examenes: readonly ExamenListado[];
  recordatorios: readonly Recordatorio[];
}

/** Un aviso listo para programar. */
export interface AvisoPlanificado {
  /** Único y estable (`tarea-5`, `clase-3-2026-12-14`...). */
  identificador: string;
  titulo: string;
  cuerpo: string;
  /** Momento exacto (hora local del dispositivo) en que debe sonar. */
  fecha: Date;
}

/**
 * Une una fecha `YYYY-MM-DD` y una hora `HH:MM[:SS]` en un instante LOCAL.
 *
 * @returns El instante, o `null` si la fecha no es válida.
 */
const combinar = (fecha: string, hora: string): Date | null => {
  const base = textoAFecha(fecha);
  if (!base) return null;

  const [h, m] = hora.split(":").map(Number);

  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h || 0, m || 0, 0);
};

/** `hoy`, `mañana`, `pasado mañana` o `el DD/MM/AAAA`, visto desde el día del aviso. */
const textoFechaRelativa = (fecha: string, desde: Date): string => {
  if (fecha === fechaATexto(desde)) return "hoy";
  if (fecha === fechaATexto(sumarDias(desde, 1))) return "mañana";
  if (fecha === fechaATexto(sumarDias(desde, 2))) return "pasado mañana";
  return `el ${formatearFecha(fecha)}`;
};

/** Qué se necesita para armar el aviso de una tarea, examen o recordatorio. */
interface Vencimiento {
  identificador: string;
  tipo: "Tarea" | "Examen" | "Recordatorio";
  nombre: string;
  fecha: string;
  hora: string;
  /** Asignatura (los recordatorios no tienen). */
  asignatura?: string | null;
}

/**
 * Momento en que debe sonar el aviso de un vencimiento.
 *
 * - Antelación en horas: exactamente esas horas antes del vencimiento.
 * - Antelación en días: ese número de días antes, a la hora elegida por el usuario.
 */
const momentoDelAviso = (
  v: Vencimiento,
  vence: Date,
  preferencias: PreferenciasNotificaciones,
): Date => {
  const { minutosElementos, horaAvisoDias } = preferencias;

  if (!esAntelacionEnDias(minutosElementos)) {
    return new Date(vence.getTime() - minutosElementos * 60000);
  }

  const dias = Math.round(minutosElementos / minutosPorDia);
  const dia = sumarDias(textoAFecha(v.fecha) ?? vence, -dias);

  return new Date(
    dia.getFullYear(), dia.getMonth(), dia.getDate(),
    Math.floor(horaAvisoDias / 60), horaAvisoDias % 60, 0,
  );
};

/** Hora `HH:MM[:SS]` como `10:00 a.m.` / `3:30 p.m.`. */
const horaNatural = (hora: string): string => {
  const [h, m] = hora.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;

  return `${h12}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "p.m." : "a.m."}`;
};

/**
 * Arma el aviso de un vencimiento, o `null` si ya no tiene sentido programarlo.
 *
 * @param v - El vencimiento.
 * @param preferencias - Preferencias del usuario.
 * @param ahora - Momento actual.
 */
const avisoDeVencimiento = (
  v: Vencimiento,
  preferencias: PreferenciasNotificaciones,
  ahora: Date,
): AvisoPlanificado | null => {
  const vence = combinar(v.fecha, v.hora);
  if (!vence) return null;

  const aviso = momentoDelAviso(v, vence, preferencias);
  if (aviso.getTime() <= ahora.getTime()) return null;

  const titulo = v.asignatura
    ? `${v.tipo} de ${v.asignatura}: ${v.nombre}`
    : `${v.tipo}: ${v.nombre}`;

  return {
    identificador: v.identificador,
    titulo,
    cuerpo: `Vence ${textoFechaRelativa(v.fecha, aviso)} a las ${horaNatural(v.hora)}`,
    fecha: aviso,
  };
};

/** Compara avisos por momento y, a igualdad, por identificador. */
const porFecha = (a: AvisoPlanificado, b: AvisoPlanificado): number =>
  a.fecha.getTime() - b.fecha.getTime() || a.identificador.localeCompare(b.identificador);

/**
 * Avisos de tareas, exámenes y recordatorios pendientes, del más cercano al más lejano.
 */
const avisosDeElementos = (
  entrada: EntradaPlanificacion,
  preferencias: PreferenciasNotificaciones,
  hoy: Date,
  ahora: Date,
): AvisoPlanificado[] => {
  const hasta = fechaATexto(sumarDias(hoy, diasHorizonte));
  const vencimientos: Vencimiento[] = [];

  for (const t of entrada.tareas) {
    if (t.estado !== "Pendiente" || t.archivado) continue;
    vencimientos.push({
      identificador: `tarea-${t.idTarea}`, tipo: "Tarea", nombre: t.nombre,
      fecha: t.fechaVencimiento, hora: t.horaVencimiento, asignatura: t.asignatura,
    });
  }

  for (const e of entrada.examenes) {
    if (e.estado !== "Pendiente" || e.archivado) continue;
    vencimientos.push({
      identificador: `examen-${e.idExamen}`, tipo: "Examen", nombre: e.nombre,
      fecha: e.fechaVencimiento, hora: e.horaVencimiento, asignatura: e.asignatura,
    });
  }

  for (const r of entrada.recordatorios) {
    for (const fecha of fechasDeSerie(r, hasta)) {
      // La fecha base es el propio registro; las demás instancias nacen Pendientes.
      const esBase = fecha === r.fechaBase;
      if (esBase && (r.estado !== "Pendiente" || r.archivado)) continue;

      vencimientos.push({
        identificador: `recordatorio-${r.idRecordatorio}-${fecha}`, tipo: "Recordatorio",
        nombre: r.nombre, fecha, hora: r.horaVencimiento,
      });
    }
  }

  return vencimientos
    .map((v) => avisoDeVencimiento(v, preferencias, ahora))
    .filter((a): a is AvisoPlanificado => a !== null)
    .sort(porFecha);
};

/**
 * Avisos de las clases de los próximos días, del más cercano al más lejano.
 */
const avisosDeClases = (
  clases: readonly ClaseListada[],
  minutosAntes: number,
  hoy: Date,
  ahora: Date,
): AvisoPlanificado[] => {
  const avisos: AvisoPlanificado[] = [];

  for (let i = 0; i <= diasHorizonte; i++) {
    const dia = sumarDias(hoy, i);
    const texto = fechaATexto(dia);

    for (const clase of clases) {
      if (!ocurreEn(clase, dia)) continue;

      const empieza = combinar(texto, clase.horaInicio);
      if (!empieza) continue;

      const fecha = new Date(empieza.getTime() - minutosAntes * 60000);
      if (fecha.getTime() <= ahora.getTime()) continue;

      avisos.push({
        identificador: `clase-${clase.idClase}-${texto}`,
        titulo: `Clase de ${clase.asignatura}`,
        cuerpo: `Empieza en ${minutosAntes} ${minutosAntes === 1 ? "minuto" : "minutos"}`,
        fecha,
      });
    }
  }

  return avisos.sort(porFecha);
};

/**
 * Calcula los avisos que deben quedar programados en el dispositivo.
 *
 * @param entrada - Clases, tareas, exámenes y recordatorios de la agenda activa.
 * @param preferencias - Preferencias del usuario.
 * @param ahora - Momento actual (por defecto, ahora).
 * @returns Hasta `maxAvisos` avisos futuros, ordenados por momento; vacío si están apagadas.
 */
export const planificarAvisos = (
  entrada: EntradaPlanificacion,
  preferencias: PreferenciasNotificaciones,
  ahora: Date = new Date(),
): AvisoPlanificado[] => {
  if (!preferencias.activadas) return [];

  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());

  const elementos = avisosDeElementos(entrada, preferencias, hoy, ahora)
    .slice(0, maxAvisosElementos);
  const clases = avisosDeClases(entrada.clases, preferencias.minutosClase, hoy, ahora)
    .slice(0, maxAvisos - elementos.length);

  return [...elementos, ...clases].sort(porFecha);
};
