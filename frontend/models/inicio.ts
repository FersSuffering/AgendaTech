/**
 * Modelo del tablero de Inicio (lógica pura, sin estado ni efectos).
 *
 * - Progreso del día: elementos de la agenda (recordatorios, tareas y exámenes)
 *   agendados para hoy; el porcentaje es Hechos / Total, redondeado.
 * - Clases de hoy: las clases que ocurren hoy y cuánto va de cada una.
 * - Progreso semanal: por asignatura, tareas y exámenes de la semana (lunes a
 *   domingo) y cuántos están Hechos.
 *
 * Los elementos archivados no cuentan: en la agenda quedan fuera de la lista.
 */
import type { ElementoAgenda } from "@/models/elementoAgenda";
import { aMinutos, ocurreEn } from "@/models/horarioSemanal";
import type { ClaseListada } from "@/models/repositories/clasesRepository";
import { fechaATexto, sumarDias } from "@/utils/fechas";

/** Porcentaje entero (redondeado) de `hechos` sobre `total`; `0` si no hay elementos. */
export const calcularPorcentaje = (hechos: number, total: number): number =>
  total === 0 ? 0 : Math.round((hechos / total) * 100);

/* ------------------------------ Progreso del día ------------------------------ */

export interface ProgresoDia {
  total: number;
  hechos: number;
  /** Entero de 0 a 100. */
  porcentaje: number;
}

/** Progreso de los elementos agendados para `hoy` (`YYYY-MM-DD`). */
export const calcularProgresoDia = (elementos: readonly ElementoAgenda[], hoy: string): ProgresoDia => {
  const delDia = elementos.filter((e) => e.fecha === hoy && !e.archivado);
  const hechos = delDia.filter((e) => e.estado === "Hecho").length;

  return { total: delDia.length, hechos, porcentaje: calcularPorcentaje(hechos, delDia.length) };
};

/** Mensaje del widget según el avance del día. */
export const mensajeProgresoDia = ({ total, hechos, porcentaje }: ProgresoDia): string => {
  if (total === 0) return "No tienes elementos agendados para hoy.";
  if (hechos === total) return "¡Terminaste todo por hoy! ¡Excelente trabajo!";
  if (porcentaje >= 75) return "¡Ya casi terminas con tus pendientes de hoy! ¡Échale ganas!";
  if (porcentaje >= 50) return "¡Vas muy bien con tus pendientes de hoy! ¡Sigue así!";
  if (hechos > 0) return "¡Buen comienzo! ¡Aún te quedan pendientes por hacer!";
  return "Tienes pendientes para hoy. ¡Manos a la obra!";
};

/* ------------------------------- Clases de hoy ------------------------------- */

export type EstadoClase = "pasada" | "actual" | "proxima";

export interface ClaseDeHoy {
  clase: ClaseListada;
  estado: EstadoClase;
  /** Avance de la clase de 0 a 1 (0 si no empieza, 1 si ya terminó). */
  progreso: number;
}

/** Minutos desde medianoche de una fecha. */
const minutosDelDia = (fecha: Date): number => fecha.getHours() * 60 + fecha.getMinutes() + fecha.getSeconds() / 60;

/**
 * Clases que ocurren el día de `ahora`, ordenadas por hora de inicio, con su
 * estado y su avance. Una clase está "actual" desde su hora de inicio y hasta
 * antes de su hora de fin.
 */
export const calcularClasesDeHoy = (clases: readonly ClaseListada[], ahora: Date): ClaseDeHoy[] => {
  const minutoActual = minutosDelDia(ahora);

  return clases
    .filter((c) => ocurreEn(c, ahora))
    .map((clase): ClaseDeHoy => {
      const inicio = aMinutos(clase.horaInicio);
      const fin = aMinutos(clase.horaFin);

      if (minutoActual >= fin) return { clase, estado: "pasada", progreso: 1 };
      if (minutoActual < inicio) return { clase, estado: "proxima", progreso: 0 };
      return { clase, estado: "actual", progreso: (minutoActual - inicio) / (fin - inicio) };
    })
    .sort(
      (a, b) =>
        a.clase.horaInicio.localeCompare(b.clase.horaInicio) ||
        a.clase.horaFin.localeCompare(b.clase.horaFin) ||
        a.clase.idClase - b.clase.idClase,
    );
};

/**
 * Posición sobre la que se coloca la lista: la clase en curso; si no hay, la
 * próxima; si ya pasaron todas, la última. `-1` si no hay clases.
 */
export const indiceDeEnfoque = (clases: readonly ClaseDeHoy[]): number => {
  if (clases.length === 0) return -1;

  const actual = clases.findIndex((c) => c.estado === "actual");
  if (actual !== -1) return actual;

  const proxima = clases.findIndex((c) => c.estado === "proxima");
  return proxima !== -1 ? proxima : clases.length - 1;
};

/* ----------------------------- Progreso semanal ----------------------------- */

export interface ProgresoAsignatura {
  asignatura: string;
  color: string;
  tareas: number;
  examenes: number;
  hechos: number;
  total: number;
  /** Entero de 0 a 100. */
  porcentaje: number;
}

const pluralizar = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

/** Detalle de una tarjeta semanal: `1 Tarea`, `2 Tareas, 1 Examen`... */
export const detalleProgreso = (p: Pick<ProgresoAsignatura, "tareas" | "examenes">): string =>
  [
    p.tareas > 0 ? pluralizar(p.tareas, "Tarea", "Tareas") : null,
    p.examenes > 0 ? pluralizar(p.examenes, "Examen", "Exámenes") : null,
  ]
    .filter(Boolean)
    .join(", ");

/**
 * Progreso por asignatura de la semana que empieza en `lunes`. Solo aparecen las
 * asignaturas con tareas o exámenes esa semana, en orden alfabético.
 * (Los recordatorios no pertenecen a una asignatura, por eso no entran aquí.)
 */
export const calcularProgresoSemanal = (
  elementos: readonly ElementoAgenda[],
  lunes: Date,
): ProgresoAsignatura[] => {
  const desde = fechaATexto(lunes);
  const hasta = fechaATexto(sumarDias(lunes, 6));
  const porAsignatura = new Map<string, ProgresoAsignatura>();

  for (const e of elementos) {
    if (e.tipo === "Recordatorio" || e.archivado || !e.asignatura) continue;
    if (e.fecha < desde || e.fecha > hasta) continue;

    const clave = `${e.asignatura}|${e.color}`;
    let p = porAsignatura.get(clave);
    if (!p) {
      p = { asignatura: e.asignatura, color: e.color, tareas: 0, examenes: 0, hechos: 0, total: 0, porcentaje: 0 };
      porAsignatura.set(clave, p);
    }

    if (e.tipo === "Tarea") p.tareas++;
    else p.examenes++;
    p.total++;
    if (e.estado === "Hecho") p.hechos++;
  }

  return [...porAsignatura.values()]
    .map((p) => ({ ...p, porcentaje: calcularPorcentaje(p.hechos, p.total) }))
    .sort((a, b) => a.asignatura.localeCompare(b.asignatura, "es", { sensitivity: "base" }));
};
