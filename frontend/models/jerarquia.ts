/**
 * Modelo de dominio: jerarquía de una agenda.
 *
 * Tipos de los datos que el servidor devuelve en
 * `GET /api/agendas/:idAgenda/completa`. TODOS los identificadores de este
 * archivo son los del SERVIDOR (MySQL); en el dispositivo se guardan en la
 * columna `idServidor` y cada registro tiene además su identificador local.
 *
 * Los nombres de campo coinciden con las columnas de la base de datos.
 */
import type { Agenda } from "@/models/agenda";

/** Cada cuánto se repite un elemento. */
export type Repeticion =
  | "Nula"
  | "Diaria"
  | "Semanal"
  | "Mensual"
  | "Semestral"
  | "Anual";

/** Prioridad de una tarea, examen o recordatorio. */
export type Prioridad = "Alta" | "Media" | "Baja" | "Nula";

/** Estado de una tarea, examen o recordatorio (archivar es un campo aparte: `archivado`). */
export type Estado = "Pendiente" | "Hecho";

/** Tipo de examen. */
export type TipoExamen = "Escrito" | "Oral" | "Practico";

/** Semestre de una agenda (fechas `YYYY-MM-DD`). */
export interface Semestre {
  idSemestre: number;
  idAgenda: number;
  nombre: string;
  /** El servidor puede enviar 0/1 o true/false. */
  estatus: number | boolean;
  fechaInicio: string;
  fechaFin: string;
}

/** Asignatura de un semestre. */
export interface Asignatura {
  idAsignatura: number;
  idSemestre: number;
  nombre: string;
  color: string;
  profesor: string | null;
  aula: string | null;
  notas: string | null;
}

/** Clase de una asignatura (forma el horario). Días ASCII separados por comas. */
export interface Clase {
  idClase: number;
  idAsignatura: number;
  dias: string;
  horaInicio: string;
  horaFin: string;
  repeticion: Repeticion;
  fechaBase: string;
  aula: string | null;
  nota: string | null;
  /** Fechas `YYYY-MM-DD` (separadas por coma) de la repetición que ya no se muestran. */
  excepciones?: string | null;
}

/** Tarea de una asignatura. */
export interface Tarea {
  idTarea: number;
  idAsignatura: number;
  nombre: string;
  fechaVencimiento: string;
  horaVencimiento: string;
  prioridad: Prioridad;
  estado: Estado;
  /** Independiente del estado; el servidor lo envía como 0/1. */
  archivado: boolean | number;
  /** Sigue Pendiente después de su fecha y hora de vencimiento (lo registra la app). */
  vencido: boolean | number;
  nota: string | null;
}

/** Examen de una asignatura. */
export interface Examen {
  idExamen: number;
  idAsignatura: number;
  nombre: string;
  tipo: TipoExamen;
  fechaVencimiento: string;
  horaVencimiento: string;
  prioridad: Prioridad;
  estado: Estado;
  /** Independiente del estado; el servidor lo envía como 0/1. */
  archivado: boolean | number;
  /** Sigue Pendiente después de su fecha y hora de vencimiento (lo registra la app). */
  vencido: boolean | number;
  nota: string | null;
}

/** Recordatorio de una agenda. */
export interface Recordatorio {
  idRecordatorio: number;
  idAgenda: number;
  nombre: string;
  color: string;
  repeticion: Repeticion;
  fechaBase: string;
  horaVencimiento: string;
  prioridad: Prioridad;
  estado: Estado;
  /** Independiente del estado; el servidor lo envía como 0/1. */
  archivado: boolean | number;
  /** Sigue Pendiente después de su fecha y hora de vencimiento (lo registra la app). */
  vencido: boolean | number;
  nota: string | null;
  /** Fechas `YYYY-MM-DD` (separadas por coma) de la repetición que ya no se muestran. */
  excepciones?: string | null;
}

/** Respuesta de `GET /api/agendas/:idAgenda/completa`. */
export interface AgendaCompleta {
  agenda: Agenda;
  semestres: Semestre[];
  asignaturas: Asignatura[];
  clases: Clase[];
  tareas: Tarea[];
  examenes: Examen[];
  recordatorios: Recordatorio[];
}
