/**
 * Elemento de la pestaña Agenda: un recordatorio, una tarea o un examen vistos
 * de forma uniforme (se listan, filtran, archivan, eliminan y editan igual).
 */
import type { Estado, Prioridad, Repeticion } from "@/models/jerarquia";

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
export type AlcanceEliminar = "una" | "dia" | "todas";

/** Clave única para listas (el `id` solo es único dentro de cada tipo). */
export const claveElemento = (e: Pick<ElementoAgenda, "tipo" | "id" | "fecha" | "virtual">) =>
  e.virtual ? `${e.tipo}-${e.id}-${e.fecha}` : `${e.tipo}-${e.id}`;
