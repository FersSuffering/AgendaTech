/**
 * Funciones de validación reutilizables por los ViewModels.
 * Son funciones puras: no dependen de React ni de la interfaz.
 */

/** Expresión regular para validar el formato de un correo electrónico. */
const regexCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Expresión regular para validar un código de verificación de 6 dígitos. */
const regexCodigoVerificacion = /^\d{6}$/;

/**
 * Valida que un texto tenga formato de correo electrónico.
 *
 * @param correo - Correo a validar (se ignoran espacios al inicio y al final).
 * @returns `true` si el formato es válido.
 */
export const esCorreoValido = (correo: string): boolean =>
  regexCorreo.test(correo.trim());

/**
 * Valida que un código tenga exactamente 6 dígitos.
 *
 * @param codigo - Código a validar (se ignoran espacios al inicio y al final).
 * @returns `true` si el código es válido.
 */
export const esCodigoVerificacionValido = (codigo: string): boolean =>
  regexCodigoVerificacion.test(codigo.trim());

/**
 * Calcula la longitud de un texto en bytes (codificación UTF-8).
 * Se usa para respetar el límite de bytes de la contraseña.
 *
 * @param texto - Texto a medir.
 * @returns Número de bytes que ocupa el texto.
 */
export const obtenerLongitudEnBytes = (texto: string): number =>
  new TextEncoder().encode(texto).length;
