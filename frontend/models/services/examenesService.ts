/**
 * Servicio de exámenes (capa Model). Los identificadores son los del SERVIDOR.
 * La creación de exámenes aún no existe en la app.
 */
import { solicitarConSesion } from "./apiConSesion";
import type { DatosTareaServidor } from "./tareasService";

/** Datos que el servidor acepta para un examen. */
export interface DatosExamenServidor extends DatosTareaServidor {
  tipo: string;
}

/** Cambia todos los datos de un examen (incluidos estado y archivado). */
export const editarExamen = (idExamen: number, datos: DatosExamenServidor) =>
  solicitarConSesion(`/examenes/${idExamen}`, "PUT", datos, "Error al editar el examen.");

/** Elimina un examen. */
export const eliminarExamen = (idExamen: number) =>
  solicitarConSesion(`/examenes/${idExamen}`, "DELETE", undefined, "Error al eliminar el examen.");
