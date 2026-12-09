/**
 * Error de la API con el código HTTP de la respuesta.
 *
 * Permite distinguir entre "el servidor respondió con un error" (tiene `estado`)
 * y "no se pudo contactar al servidor" (error de red o tiempo agotado, que NO
 * es un `ErrorApi`). Esa distinción es la base de la lógica sin conexión.
 */
export class ErrorApi extends Error {
  /** Código de estado HTTP devuelto por el servidor (p. ej. 401, 409, 500). */
  readonly estado: number;

  constructor(mensaje: string, estado: number) {
    super(mensaje);
    // Necesario al extender `Error` para que `instanceof` funcione tras compilar.
    Object.setPrototypeOf(this, ErrorApi.prototype);
    this.name = "ErrorApi";
    this.estado = estado;
  }
}

/**
 * Indica si un error proviene de una respuesta del servidor.
 *
 * @param error - Error capturado en un `catch`.
 * @returns `true` si es un `ErrorApi`.
 */
export const esErrorApi = (error: unknown): error is ErrorApi =>
  typeof error === "object" &&
  error !== null &&
  (error as { name?: unknown }).name === "ErrorApi" &&
  typeof (error as { estado?: unknown }).estado === "number";

/**
 * Indica si el error se debe a que no se pudo contactar al servidor:
 * - `TypeError`: fallo de red de `fetch` ("Network request failed") o respuesta
 *   exitosa que no es JSON (p. ej. un portal de Wi-Fi que intercepta la petición).
 * - `AbortError`: se agotó el tiempo de espera.
 *
 * Una respuesta con error (4xx/5xx) que no sea JSON NO entra aquí: se convierte
 * en un `ErrorApi` con su código (ver `solicitarJson`).
 *
 * @param error - Error capturado en un `catch`.
 * @returns `true` si no hubo una respuesta utilizable del servidor.
 */
export const esErrorDeRed = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) return false;

  const nombre = (error as { name?: unknown }).name;

  return nombre === "TypeError" || nombre === "AbortError";
};

/**
 * Indica si el servidor no está disponible: no hubo respuesta (sin red,
 * tiempo agotado) o respondió con un error 5xx. En ese caso los datos locales
 * siguen siendo válidos y se reintenta más tarde.
 *
 * @param error - Error capturado en un `catch`.
 * @returns `true` si el servidor no está disponible.
 */
export const esErrorDeConexion = (error: unknown): boolean =>
  esErrorDeRed(error) || (esErrorApi(error) && error.estado >= 500);
