/**
 * Utilidades para el manejo de errores.
 */

/**
 * Obtiene un mensaje legible a partir de un error desconocido.
 *
 * @param error - Error capturado en un `catch` (tipo `unknown`).
 * @param mensajePorDefecto - Mensaje a usar si el error no es una instancia de `Error`.
 * @returns El mensaje del error o el mensaje por defecto.
 */
export const obtenerMensajeError = (
  error: unknown,
  mensajePorDefecto: string,
): string => (error instanceof Error ? error.message : mensajePorDefecto);
