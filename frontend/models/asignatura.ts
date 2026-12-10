/**
 * Modelo de dominio: Asignatura.
 *
 * Tipos de una asignatura guardada en el dispositivo y reglas de validación
 * puras (sin estado ni efectos) que replican las del servidor.
 */

/** Límites de longitud (iguales a los del servidor). */
export const maxNombreAsignatura = 100;
export const maxProfesor = 100;
export const maxAula = 50;
export const maxNotas = 2000;

/** Colores que el usuario puede elegir para una asignatura. */
export const coloresAsignatura = [
  "#6035E8",
  "#2F80ED",
  "#00A6A6",
  "#27AE60",
  "#F2994A",
  "#EB5757",
  "#E83E8C",
  "#8E8E93",
] as const;

/** Color que se propone al crear una asignatura. */
export const colorAsignaturaPorDefecto = coloresAsignatura[0];

/**
 * Asignatura tal como la usan los ViewModels.
 * `idAsignatura` es el identificador LOCAL; `idServidor` es el de MySQL y es
 * `null` mientras la asignatura no se haya sincronizado.
 */
export interface AsignaturaLocal {
  idAsignatura: number;
  idServidor: number | null;
  /** Identificador LOCAL del semestre al que pertenece. */
  idSemestre: number;
  nombre: string;
  color: string;
  profesor: string | null;
  aula: string | null;
  notas: string | null;
}

/** Datos que el usuario captura para crear o editar una asignatura. */
export interface DatosAsignatura {
  nombre: string;
  /** Formato `#RRGGBB`. */
  color: string;
  profesor?: string | null;
  aula?: string | null;
  notas?: string | null;
}

/**
 * Valida los datos de una asignatura con las mismas reglas del servidor.
 *
 * @param datos - Datos capturados.
 * @returns El mensaje de error, o `null` si son válidos.
 */
export const validarDatosAsignatura = (
  datos: DatosAsignatura,
): string | null => {
  const nombre = datos.nombre.trim();

  if (!nombre) return "El nombre de la asignatura es obligatorio.";

  if (nombre.length > maxNombreAsignatura) {
    return `El nombre no puede superar los ${maxNombreAsignatura} caracteres.`;
  }

  if (!/^#[0-9A-Fa-f]{6}$/.test(datos.color)) {
    return "El color no es válido.";
  }

  if ((datos.profesor ?? "").trim().length > maxProfesor) {
    return `El profesor no puede superar los ${maxProfesor} caracteres.`;
  }

  if ((datos.aula ?? "").trim().length > maxAula) {
    return `El aula no puede superar los ${maxAula} caracteres.`;
  }

  if ((datos.notas ?? "").trim().length > maxNotas) {
    return `Las notas no pueden superar los ${maxNotas} caracteres.`;
  }

  return null;
};

/**
 * Limpia un texto opcional: sin espacios sobrantes y `null` si queda vacío.
 *
 * @param valor - Texto capturado.
 */
export const limpiarTextoOpcional = (
  valor: string | null | undefined,
): string | null => {
  const limpio = (valor ?? "").trim();

  return limpio === "" ? null : limpio;
};
