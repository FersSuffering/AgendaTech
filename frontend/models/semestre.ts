/**
 * Modelo de dominio: Semestre.
 *
 * Tipos de un semestre guardado en el dispositivo y reglas de validación
 * puras (sin estado ni efectos) que replican las del servidor.
 */
import { esFechaValida } from "@/utils/fechas";

/** Longitud máxima del nombre de un semestre (igual que el servidor). */
export const maxNombreSemestre = 20;

/**
 * Semestre tal como lo usan los ViewModels.
 * `idSemestre` es el identificador LOCAL; `idServidor` es el de MySQL y es
 * `null` mientras el semestre no se haya sincronizado.
 */
export interface SemestreLocal {
  idSemestre: number;
  idServidor: number | null;
  /** Identificador LOCAL de la agenda a la que pertenece. */
  idAgenda: number;
  nombre: string;
  /** 1 si es el semestre activo de su agenda, 0 si no. */
  estatus: number;
  fechaInicio: string;
  fechaFin: string;
}

/** Datos que el usuario captura para crear o editar un semestre. */
export interface DatosSemestre {
  nombre: string;
  /** Formato `YYYY-MM-DD`. */
  fechaInicio: string;
  /** Formato `YYYY-MM-DD`. */
  fechaFin: string;
}

/**
 * Indica si un semestre es el activo de su agenda.
 *
 * @param semestre - Semestre a evaluar.
 */
export const esSemestreActivo = (semestre: SemestreLocal): boolean =>
  Boolean(semestre.estatus);

/**
 * Valida los datos de un semestre con las mismas reglas del servidor.
 *
 * @param datos - Datos capturados.
 * @returns El mensaje de error, o `null` si son válidos.
 */
export const validarDatosSemestre = (datos: DatosSemestre): string | null => {
  const nombre = datos.nombre.trim();

  if (!nombre) return "El nombre del semestre es obligatorio.";

  if (nombre.length > maxNombreSemestre) {
    return `El nombre no puede superar los ${maxNombreSemestre} caracteres.`;
  }

  if (!esFechaValida(datos.fechaInicio) || !esFechaValida(datos.fechaFin)) {
    return "Las fechas del semestre no son válidas.";
  }

  // AAAA-MM-DD se puede comparar como texto.
  if (datos.fechaFin <= datos.fechaInicio) {
    return "La fecha de fin debe ser posterior a la de inicio.";
  }

  return null;
};
