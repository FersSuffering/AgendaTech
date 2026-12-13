/**
 * Servicio de clases (capa Model). Los identificadores son los del SERVIDOR.
 * Por ahora solo se crean; listar, editar y eliminar llegan después.
 */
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
