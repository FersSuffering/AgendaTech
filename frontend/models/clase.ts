/**
 * Modelo de dominio: Clase.
 *
 * Días de la semana y reglas de validación puras (sin estado ni efectos) que
 * replican las del servidor. Los días se guardan como texto ASCII separado por
 * comas, en orden de semana y sin repetir (`Lunes,Miercoles`).
 */
import type { Repeticion } from "@/models/jerarquia";
import { textoAFecha } from "@/utils/fechas";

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

/** `Martes` -> `los martes`; `Sabado` -> `los sábados` (para "todos los martes"). */
export const nombreDiaPlural = (valor: string): string => {
  const nombre = (DIAS_SEMANA.find((d) => d.valor === valor)?.completo ?? valor).toLowerCase();
  return `los ${nombre.endsWith("s") ? nombre : `${nombre}s`}`;
};

/** ¿La clase tiene varios días? Entonces se puede eliminar o editar un solo día de la repetición. */
export const claseTieneVariosDias = (c: { dias: string }): boolean => c.dias.split(",").length > 1;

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

/** Día de la semana (`Lunes`...`Domingo`) de una fecha `YYYY-MM-DD`; `null` si no es válida. */
export const diaDeFecha = (texto: string): string | null => {
  const fecha = textoAFecha(texto);
  return fecha ? DIAS_SEMANA[(fecha.getDay() + 6) % 7].valor : null;
};

/**
 * ¿La clase ocurre más de una vez (se repite, tiene varios días o salió de una
 * repetición)? En ese caso eliminar o editar pregunta si es una sola instancia o todas.
 */
export const esClaseRepetida = (c: { repeticion: Repeticion; dias: string }): boolean =>
  c.repeticion !== "Nula" || c.dias.split(",").length > 1;

/** ¿La clase es el registro "base" de una repetición (no una instancia suelta)? */
export const esClaseBase = (c: { repeticion: Repeticion; dias: string }): boolean =>
  c.repeticion !== "Nula" || c.dias.split(",").length > 1;

/** Quita repetidos y ordena los días como la semana; devuelve el texto `Lunes,Miercoles`. */
export const diasATexto = (dias: readonly string[]): string =>
  DIAS_SEMANA.filter((d) => dias.includes(d.valor)).map((d) => d.valor).join(",");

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
