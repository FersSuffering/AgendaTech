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
}

/** Clave única para listas (el `id` solo es único dentro de cada tipo). */
export const claveElemento = (e: Pick<ElementoAgenda, "tipo" | "id">) => `${e.tipo}-${e.id}`;
