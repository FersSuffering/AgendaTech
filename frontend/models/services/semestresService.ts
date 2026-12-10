/**
 * Servicio de semestres (capa Model).
 *
 * Se comunica con la API de semestres. Todos los identificadores que recibe
 * son los del SERVIDOR.
 */
import type { Semestre } from "@/models/jerarquia";
import type { DatosSemestre } from "@/models/semestre";
import { solicitarConSesion } from "./apiConSesion";

/** Respuesta del servidor al crear o editar un semestre. */
export interface RespuestaSemestre {
  mensaje: string;
  semestre: Semestre;
}

/**
 * Crea un semestre en una agenda (nace inactivo).
 *
 * @param idAgenda - Identificador de la agenda EN EL SERVIDOR.
 * @param datos - Nombre y fechas del semestre.
 * @returns Respuesta del servidor con el semestre creado.
 */
export const crearSemestre = (
  idAgenda: number,
  datos: DatosSemestre,
): Promise<RespuestaSemestre> =>
  solicitarConSesion<RespuestaSemestre>(
    `/agendas/${idAgenda}/semestres`,
    "POST",
    datos,
    "Error al crear el semestre.",
  );

/**
 * Cambia el nombre y las fechas de un semestre.
 *
 * @param idSemestre - Identificador del semestre EN EL SERVIDOR.
 * @param datos - Nuevos datos.
 * @returns Respuesta del servidor.
 */
export const editarSemestre = (
  idSemestre: number,
  datos: DatosSemestre,
): Promise<RespuestaSemestre> =>
  solicitarConSesion<RespuestaSemestre>(
    `/semestres/${idSemestre}`,
    "PUT",
    datos,
    "Error al editar el semestre.",
  );

/**
 * Marca un semestre como el activo de su agenda.
 *
 * @param idSemestre - Identificador del semestre EN EL SERVIDOR.
 * @returns Respuesta del servidor.
 */
export const seleccionarSemestre = (idSemestre: number) =>
  solicitarConSesion(
    `/semestres/${idSemestre}/seleccionar`,
    "PUT",
    undefined,
    "Error al seleccionar el semestre.",
  );

/**
 * Elimina un semestre (y, en cascada, todo lo que contiene).
 *
 * @param idSemestre - Identificador del semestre EN EL SERVIDOR.
 * @returns Respuesta del servidor.
 */
export const eliminarSemestre = (idSemestre: number) =>
  solicitarConSesion(
    `/semestres/${idSemestre}`,
    "DELETE",
    undefined,
    "Error al eliminar el semestre.",
  );
