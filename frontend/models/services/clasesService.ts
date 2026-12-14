/**
 * Servicio de clases (capa Model). Los identificadores son los del SERVIDOR.
 *  */
import { solicitarConSesion } from "./apiConSesion";

/** Datos que el servidor acepta para una clase (la asignatura va en la ruta). */
export interface DatosClaseServidor {
  /** Texto separado por comas, en orden de semana: `Lunes,Miercoles`. */
  dias: string;
  horaInicio: string;
  horaFin: string;
  repeticion: string;
  fechaBase: string;
  aula: string | null;
  nota: string | null;
  excepciones?: string | null;
  /** Solo al editar: asignatura del SERVIDOR a la que pasa la clase. */
  idAsignatura?: number;
}

/** Crea una clase dentro de una asignatura del servidor. */
export const crearClase = (
  idAsignatura: number,
  datos: DatosClaseServidor,
): Promise<{ mensaje: string; clase: { idClase: number } }> =>
  solicitarConSesion(
    `/asignaturas/${idAsignatura}/clases`,
    "POST",
    datos,
    "Error al crear la clase.",
  );

/** Cambia los datos de una clase (la asignatura no cambia). */
export const editarClase = (idClase: number, datos: DatosClaseServidor) =>
  solicitarConSesion(`/clases/${idClase}`, "PUT", datos, "Error al editar la clase.");

/** Elimina una clase. */
export const eliminarClase = (idClase: number) =>
  solicitarConSesion(`/clases/${idClase}`, "DELETE", undefined, "Error al eliminar la clase.");
