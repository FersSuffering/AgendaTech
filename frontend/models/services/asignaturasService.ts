/**
 * Servicio de asignaturas (capa Model).
 *
 * Se comunica con la API de asignaturas. Todos los identificadores que recibe
 * son los del SERVIDOR.
 */
import type { Asignatura } from "@/models/jerarquia";
import type { DatosAsignatura } from "@/models/asignatura";
import { solicitarConSesion } from "./apiConSesion";

/** Respuesta del servidor al crear o editar una asignatura. */
export interface RespuestaAsignatura {
  mensaje: string;
  asignatura: Asignatura;
}

/**
 * Crea una asignatura en un semestre.
 *
 * @param idSemestre - Identificador del semestre EN EL SERVIDOR.
 * @param datos - Datos de la asignatura.
 * @returns Respuesta del servidor con la asignatura creada.
 */
export const crearAsignatura = (
  idSemestre: number,
  datos: DatosAsignatura,
): Promise<RespuestaAsignatura> =>
  solicitarConSesion<RespuestaAsignatura>(
    `/semestres/${idSemestre}/asignaturas`,
    "POST",
    datos,
    "Error al crear la asignatura.",
  );

/**
 * Cambia los datos de una asignatura.
 *
 * @param idAsignatura - Identificador de la asignatura EN EL SERVIDOR.
 * @param datos - Nuevos datos.
 * @returns Respuesta del servidor.
 */
export const editarAsignatura = (
  idAsignatura: number,
  datos: DatosAsignatura,
): Promise<RespuestaAsignatura> =>
  solicitarConSesion<RespuestaAsignatura>(
    `/asignaturas/${idAsignatura}`,
    "PUT",
    datos,
    "Error al editar la asignatura.",
  );

/**
 * Elimina una asignatura (y, en cascada, sus clases, tareas y exámenes).
 *
 * @param idAsignatura - Identificador de la asignatura EN EL SERVIDOR.
 * @returns Respuesta del servidor.
 */
export const eliminarAsignatura = (idAsignatura: number) =>
  solicitarConSesion(
    `/asignaturas/${idAsignatura}`,
    "DELETE",
    undefined,
    "Error al eliminar la asignatura.",
  );
