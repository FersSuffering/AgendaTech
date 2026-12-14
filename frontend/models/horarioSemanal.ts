/**
 * Modelo del horario semanal (lógica pura, sin estado ni efectos).
 *
 * Reglas de repetición. Una clase tiene días de la semana (`dias`), una fecha
 * base y una repetición. Una fecha `d` es una ocurrencia si:
 *   1. `d` >= `fechaBase`, y
 *   2. el día de la semana de `d` está en `dias`, y
 *   3. `d` <= el fin del semestre de la clase (`fechaFin`), y
 *   4. la semana de `d` (lunes a domingo) es una "semana activa":
 *        - Nula:     solo la semana de `fechaBase`.
 *        - Diaria / Semanal: todas las semanas desde `fechaBase`.
 *        - Mensual / Semestral / Anual: la semana de `fechaBase` y la de cada
 *          aniversario (`fechaBase` + 1, 6 o 12 meses, y múltiplos).
 */
import { DIAS_SEMANA } from "@/models/clase";
import type { ClaseListada } from "@/models/repositories/clasesRepository";
import { leerExcepciones } from "@/models/recurrencia";
import { fechaATexto, sumarDias, sumarMeses, textoAFecha } from "@/utils/fechas";

const MESES_POR_REPETICION: Record<string, number> = { Mensual: 1, Semestral: 6, Anual: 12 };

/** Altura de una hora en la cuadrícula (px). */
export const ALTO_HORA = 56;

/** Lunes (a las 00:00) de la semana de una fecha. */
export const inicioDeSemana = (fecha: Date): Date =>
  new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() - ((fecha.getDay() + 6) % 7));


/** Hora `HH:MM[:SS]` -> minutos desde medianoche. */
export const aMinutos = (hora: string): number => {
  const [h, m] = hora.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** ¿La semana que empieza en `lunes` es una semana activa de la clase? */
const semanaActiva = (clase: Pick<ClaseListada, "repeticion" | "fechaBase">, lunes: Date): boolean => {
  const base = textoAFecha(clase.fechaBase);
  if (!base) return false;

  const lunesBase = inicioDeSemana(base);
  if (lunes < lunesBase) return false;

  switch (clase.repeticion) {
    case "Nula":
      return fechaATexto(lunes) === fechaATexto(lunesBase);
    case "Diaria":
    case "Semanal":
      return true;
    default: {
      const paso = MESES_POR_REPETICION[clase.repeticion];
      if (!paso) return false;
      const meses = (lunes.getFullYear() - base.getFullYear()) * 12 + lunes.getMonth() - base.getMonth();
      const aprox = Math.floor(meses / paso);
      for (let k = Math.max(0, aprox - 1); k <= aprox + 1; k++) {
        const aniversario = inicioDeSemana(sumarMeses(base, k * paso));
        if (fechaATexto(aniversario) === fechaATexto(lunes)) return true;
      }
      return false;
    }
  }
};

/** ¿La clase ocurre en esa fecha? */
export const ocurreEn = (
  clase: Pick<ClaseListada, "dias" | "repeticion" | "fechaBase"> & {
    fechaFin?: string;
    /** Fechas excluidas (una instancia eliminada o separada). */
    excepciones?: string | null;
  },
  fecha: Date,
): boolean => {
  const base = textoAFecha(clase.fechaBase);
  if (!base) return false;
  if (fechaATexto(fecha) < fechaATexto(base)) return false;
  if (leerExcepciones(clase.excepciones).includes(fechaATexto(fecha))) return false;
  if (clase.fechaFin && fechaATexto(fecha) > clase.fechaFin) return false;

  const dia = DIAS_SEMANA[(fecha.getDay() + 6) % 7].valor;
  if (!clase.dias.split(",").includes(dia)) return false;

  return semanaActiva(clase, inicioDeSemana(fecha));
};

/** Un bloque listo para dibujar. */
export interface BloqueClase {
  clase: ClaseListada;
  inicioMin: number;
  finMin: number;
  /** Columna dentro del grupo de bloques que se traslapan (0, 1, ...). */
  columna: number;
  /** Cuántas columnas tiene ese grupo (el bloque ocupa 1/columnas del ancho). */
  columnas: number;
}

export interface DiaHorario {
  fecha: Date;
  /** `YYYY-MM-DD`. */
  texto: string;
  etiqueta: string;
  bloques: BloqueClase[];
}

export interface SemanaHorario {
  lunes: Date;
  domingo: Date;
  /** Solo los días con clases. */
  dias: DiaHorario[];
  /** Horas (enteras) que cubre la cuadrícula; `null` si no hay clases. */
  horaInicio: number | null;
  horaFin: number | null;
}

/** Reparte columnas a los bloques de un día para que los traslapes se vean lado a lado. */
export const acomodarBloques = (bloques: Omit<BloqueClase, "columna" | "columnas">[]): BloqueClase[] => {
  const orden = [...bloques].sort((a, b) => a.inicioMin - b.inicioMin || a.finMin - b.finMin);
  const resultado: BloqueClase[] = [];

  let grupo: BloqueClase[] = [];
  let finGrupo = -1;
  let finesColumna: number[] = [];

  const cerrarGrupo = () => {
    for (const b of grupo) b.columnas = finesColumna.length;
    resultado.push(...grupo);
    grupo = [];
    finesColumna = [];
  };

  for (const b of orden) {
    if (grupo.length > 0 && b.inicioMin >= finGrupo) cerrarGrupo();

    let columna = finesColumna.findIndex((fin) => fin <= b.inicioMin);
    if (columna === -1) {
      columna = finesColumna.length;
      finesColumna.push(b.finMin);
    } else {
      finesColumna[columna] = b.finMin;
    }
    grupo.push({ ...b, columna, columnas: 1 });
    finGrupo = grupo.length === 1 ? b.finMin : Math.max(finGrupo, b.finMin);
  }
  if (grupo.length > 0) cerrarGrupo();

  return resultado;
};

/**
 * Arma la semana que empieza en `lunes`: solo los días con clases y el rango de
 * horas que necesita la cuadrícula.
 */
export const armarSemana = (clases: readonly ClaseListada[], lunes: Date): SemanaHorario => {
  const dias: DiaHorario[] = [];
  let minimo = Infinity;
  let maximo = -Infinity;

  for (let i = 0; i < 7; i++) {
    const fecha = sumarDias(lunes, i);
    const crudos = clases
      .filter((c) => ocurreEn(c, fecha))
      .map((clase) => ({ clase, inicioMin: aMinutos(clase.horaInicio), finMin: aMinutos(clase.horaFin) }));
    if (crudos.length === 0) continue;

    for (const b of crudos) {
      minimo = Math.min(minimo, b.inicioMin);
      maximo = Math.max(maximo, b.finMin);
    }
    dias.push({
      fecha,
      texto: fechaATexto(fecha),
      etiqueta: DIAS_SEMANA[i].etiqueta,
      bloques: acomodarBloques(crudos),
    });
  }

  return {
    lunes,
    domingo: sumarDias(lunes, 6),
    dias,
    horaInicio: dias.length ? Math.floor(minimo / 60) : null,
    horaFin: dias.length ? Math.min(24, Math.ceil(maximo / 60)) : null,
  };
};
