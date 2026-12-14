/**
 * Elemento de la pestaña Agenda: un recordatorio, una tarea o un examen vistos
 * de forma uniforme (se listan, filtran, archivan, eliminan y editan igual).
 */
import type { Estado, Prioridad, Recordatorio, Repeticion } from "@/models/jerarquia";
import type { Tarea, Examen } from "@/models/jerarquia";
import { esRepetido, fechasDeSerie } from "@/models/recurrencia";
import { calcularVencido } from "@/models/vencimiento";

export type TipoElemento = "Recordatorio" | "Tarea" | "Examen";

export interface ElementoAgenda {
  tipo: TipoElemento;
  /** Identificador LOCAL (único solo dentro de su tipo). */
  id: number;
  nombre: string;
  nota: string | null;
  /** `YYYY-MM-DD` (fechaBase en recordatorios; fechaVencimiento en tareas y exámenes). */
  fecha: string;
  hora: string;
  prioridad: Prioridad;
  estado: Estado;
  archivado: boolean;
  /** Sigue Pendiente después de su fecha y hora de vencimiento. */
  vencido: boolean;
  /** Color del recordatorio, o de la asignatura en tareas y exámenes. */
  color: string;
  /** Solo recordatorios. */
  repeticion?: Repeticion;
  /** Solo tareas y exámenes: nombre de la asignatura. */
  asignatura?: string;
  /** Forma parte de una repetición: al eliminarlo se pregunta si es una instancia o todas. */
  repetido?: boolean;
  /**
   * Instancia de una repetición que todavía no tiene registro propio: `id` es el
   * de la serie y `fecha` la de la instancia. Marcarla o archivarla la separa.
   */
  virtual?: boolean;
}

/** Qué se elimina de un elemento repetido. */
export type AlcanceEliminar = "una" | "todas";

/** Clave única para listas (el `id` solo es único dentro de cada tipo). */
export const claveElemento = (e: Pick<ElementoAgenda, "tipo" | "id" | "fecha" | "virtual">) =>
  e.virtual ? `${e.tipo}-${e.id}-${e.fecha}` : `${e.tipo}-${e.id}`;

/**
 * Arma la lista uniforme de elementos de la agenda (lógica pura).
 *
 * Una repetición de recordatorios se muestra en cada fecha que le toca hasta
 * `hasta`. La fecha base es el propio registro; las demás instancias nacen
 * Pendientes y sin archivar. El resultado va ordenado por fecha y hora; a
 * igualdad, recordatorios, tareas y exámenes en ese orden.
 *
 * @param recordatorios - Recordatorios de la agenda activa.
 * @param tareas - Tareas (con nombre y color de su asignatura).
 * @param examenes - Exámenes (con nombre y color de su asignatura).
 * @param hasta - Última fecha `YYYY-MM-DD` hasta la que se muestran las repeticiones.
 */
export const armarElementosAgenda = (
  recordatorios: readonly Recordatorio[],
  tareas: readonly (Tarea & { asignatura: string; color: string })[],
  examenes: readonly (Examen & { asignatura: string; color: string })[],
  hasta: string,
): ElementoAgenda[] => {
  const todos: ElementoAgenda[] = [
    ...recordatorios.flatMap((r): ElementoAgenda[] => {
      const comun = {
        tipo: "Recordatorio" as const, id: r.idRecordatorio, nombre: r.nombre, nota: r.nota,
        hora: r.horaVencimiento, prioridad: r.prioridad, color: r.color, repeticion: r.repeticion,
        repetido: esRepetido(r),
      };
      // Una repetición se muestra en cada fecha que le toca. La fecha base es el
      // propio registro; las demás nacen Pendientes y sin archivar.
      return fechasDeSerie(r, hasta).map((fecha): ElementoAgenda =>
        fecha === r.fechaBase
          ? { ...comun, fecha, estado: r.estado, archivado: !!r.archivado, vencido: !!r.vencido }
          : {
              ...comun, fecha, estado: "Pendiente", archivado: false, virtual: true,
              vencido: calcularVencido("Pendiente", fecha, r.horaVencimiento) === 1,
            },
      );
    }),
    ...tareas.map((t): ElementoAgenda => ({
      tipo: "Tarea", id: t.idTarea, nombre: t.nombre, nota: t.nota,
      fecha: t.fechaVencimiento, hora: t.horaVencimiento, prioridad: t.prioridad,
      estado: t.estado, archivado: !!t.archivado, vencido: !!t.vencido, color: t.color, asignatura: t.asignatura,
    })),
    ...examenes.map((e): ElementoAgenda => ({
      tipo: "Examen", id: e.idExamen, nombre: e.nombre, nota: e.nota,
      fecha: e.fechaVencimiento, hora: e.horaVencimiento, prioridad: e.prioridad,
      estado: e.estado, archivado: !!e.archivado, vencido: !!e.vencido, color: e.color, asignatura: e.asignatura,
    })),
  ];

  const orden = { Recordatorio: 0, Tarea: 1, Examen: 2 } as const;
  return todos.sort((a, b) =>
    a.fecha.localeCompare(b.fecha) ||
    a.hora.localeCompare(b.hora) ||
    orden[a.tipo] - orden[b.tipo] ||
    a.id - b.id,
  );
};
