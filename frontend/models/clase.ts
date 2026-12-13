/**
 * Modelo de dominio: Clase.
 *
 * Días de la semana y reglas de validación puras (sin estado ni efectos) que
 * replican las del servidor. Los días se guardan como texto ASCII separado por
 * comas, en orden de semana y sin repetir (`Lunes,Miercoles`).
 */
import type { Repeticion } from "@/models/jerarquia";

export const maxAula = 50;
export const maxNotaClase = 2000;

/** Días de la semana en orden, con su nombre para mostrar. */
export const DIAS_SEMANA = [
  { valor: "Lunes", etiqueta: "Lun", completo: "Lunes" },
  { valor: "Martes", etiqueta: "Mar", completo: "Martes" },
  { valor: "Miercoles", etiqueta: "Mié", completo: "Miércoles" },
  { valor: "Jueves", etiqueta: "Jue", completo: "Jueves" },
  { valor: "Viernes", etiqueta: "Vie", completo: "Viernes" },
  { valor: "Sabado", etiqueta: "Sáb", completo: "Sábado" },
  { valor: "Domingo", etiqueta: "Dom", completo: "Domingo" },
] as const;

export type DiaSemana = (typeof DIAS_SEMANA)[number]["valor"];

/** Datos que el usuario captura para crear una clase. */
export interface DatosClase {
  /** Identificador LOCAL de la asignatura. */
  idAsignatura: number;
  dias: readonly string[];
  /** `HH:MM:SS`. */
  horaInicio: string;
  horaFin: string;
  repeticion: Repeticion;
  /** `YYYY-MM-DD`: la repetición se cuenta desde este día. */
  fechaBase: string;
  aula: string | null;
  nota: string | null;
}

/** Quita repetidos y ordena los días como la semana; devuelve el texto `Lunes,Miercoles`. */
export const diasATexto = (dias: readonly string[]): string =>
  DIAS_SEMANA.filter((d) => dias.includes(d.valor)).map((d) => d.valor).join(",");

/** `Lunes,Miercoles` -> `Lun, Mié` (o los nombres completos). */
export const diasParaMostrar = (texto: string, completo = false): string =>
  DIAS_SEMANA.filter((d) => texto.split(",").includes(d.valor))
    .map((d) => (completo ? d.completo : d.etiqueta))
    .join(", ");

/**
 * Valida los datos de una clase con las mismas reglas del servidor.
 *
 * @returns El mensaje de error, o `null` si son válidos.
 */
export const validarDatosClase = (datos: DatosClase): string | null => {
  const dias = DIAS_SEMANA.filter((d) => datos.dias.includes(d.valor));

  if (dias.length === 0) return "Selecciona al menos un día.";
  if (datos.horaFin <= datos.horaInicio) {
    return "La hora de fin debe ser posterior a la de inicio.";
  }
  if (datos.aula && datos.aula.trim().length > maxAula) {
    return `El aula no puede superar los ${maxAula} caracteres.`;
  }
  if (datos.nota && datos.nota.trim().length > maxNotaClase) {
    return `La nota no puede superar los ${maxNotaClase} caracteres.`;
  }

  return null;
};
