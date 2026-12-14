/**
 * Servicio de tareas (capa Model). Los identificadores son los del SERVIDOR.
 */
import { solicitarConSesion } from "./apiConSesion";

/** Datos que el servidor acepta para una tarea (la asignatura va en la ruta). */
export interface DatosTareaServidor {
  nombre: string;
  fechaVencimiento: string;
  horaVencimiento: string;
  prioridad: string;
  estado: string;
  archivado: boolean;
  vencido: boolean;
  nota: string | null;
  /** Solo al editar: asignatura del SERVIDOR a la que pasa la tarea. */
  idAsignatura?: number;
}

/** Crea una tarea dentro de una asignatura del servidor. */
export const crearTarea = (
  idAsignatura: number,
  datos: DatosTareaServidor,
): Promise<{ mensaje: string; tarea: { idTarea: number } }> =>
  solicitarConSesion(
    `/asignaturas/${idAsignatura}/tareas`,
    "POST",
    datos,
    "Error al crear la tarea.",
  );

/** Cambia todos los datos de una tarea (incluidos estado y archivado). */
export const editarTarea = (idTarea: number, datos: DatosTareaServidor) =>
  solicitarConSesion(`/tareas/${idTarea}`, "PUT", datos, "Error al editar la tarea.");

/** Elimina una tarea. */
export const eliminarTarea = (idTarea: number) =>
  solicitarConSesion(`/tareas/${idTarea}`, "DELETE", undefined, "Error al eliminar la tarea.");
