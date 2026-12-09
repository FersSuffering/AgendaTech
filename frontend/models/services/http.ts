/**
 * Utilidades HTTP compartidas por los servicios.
 */
import { ErrorApi } from "./errorApi";

/** Tiempo máximo de espera por defecto para una petición (milisegundos). */
export const tiempoEsperaPorDefectoMs = 10000;

/** Mensaje cuando el servidor falla (5xx) sin explicar el motivo en JSON. */
const mensajeServidorNoDisponible =
  "El servidor no está disponible. Inténtalo más tarde.";

/**
 * Igual que `fetch`, pero cancela la petición si el servidor no responde a
 * tiempo. Sin esto, una red conectada con el servidor inalcanzable dejaría la
 * petición colgada (y la sincronización bloqueada) durante más de un minuto.
 *
 * @param url - Dirección a consultar.
 * @param opciones - Opciones de `fetch` (método, cabeceras, cuerpo...).
 * @param tiempoMs - Tiempo máximo de espera en milisegundos.
 * @returns La respuesta del servidor.
 * @throws Un error de red o `AbortError` si no hay respuesta a tiempo.
 */
export const fetchConTiempoLimite = async (
  url: string,
  opciones: RequestInit = {},
  tiempoMs: number = tiempoEsperaPorDefectoMs,
): Promise<Response> => {
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), tiempoMs);

  try {
    return await fetch(url, { ...opciones, signal: controlador.signal });
  } finally {
    clearTimeout(temporizador);
  }
};

/**
 * Lee el cuerpo de una respuesta como JSON sin lanzar errores de formato.
 *
 * @param response - Respuesta del servidor.
 * @returns El objeto JSON; `{}` si el cuerpo está vacío; `null` si no es JSON
 * (por ejemplo, una página HTML de nginx o de un portal de Wi-Fi).
 */
export const leerCuerpoJson = async (response: Response): Promise<any> => {
  const texto = await response.text();

  if (!texto.trim()) return {};

  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
};

/**
 * Hace una petición a la API y devuelve su cuerpo JSON.
 *
 * Cómo clasifica los fallos (la lógica sin conexión depende de esto):
 * - Sin red o tiempo agotado: lanza el error de red tal cual (no es `ErrorApi`).
 * - Respuesta con error (4xx/5xx), sea o no JSON: lanza `ErrorApi` con su código.
 *   Un 4xx/5xx que no es JSON (p. ej. HTML de nginx) ya NO se confunde con un
 *   fallo de red.
 * - Respuesta exitosa que no es JSON (portal de Wi-Fi): lanza `TypeError`, que
 *   se trata como falta de conexión.
 *
 * @param url - Dirección completa.
 * @param opciones - Opciones de `fetch`.
 * @param mensajeError - Mensaje si el servidor rechaza sin explicar el motivo.
 * @param tiempoMs - Tiempo máximo de espera en milisegundos.
 * @returns El cuerpo JSON de la respuesta.
 * @throws {ErrorApi} Si el servidor responde con error.
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const solicitarJson = async <T = any>(
  url: string,
  opciones: RequestInit,
  mensajeError: string,
  tiempoMs: number = tiempoEsperaPorDefectoMs,
): Promise<T> => {
  const response = await fetchConTiempoLimite(url, opciones, tiempoMs);
  const datos = await leerCuerpoJson(response);

  if (!response.ok) {
    const mensaje =
      typeof datos?.mensaje === "string" && datos.mensaje
        ? datos.mensaje
        : response.status >= 500
          ? mensajeServidorNoDisponible
          : mensajeError;

    throw new ErrorApi(mensaje, response.status);
  }

  if (datos === null) {
    throw new TypeError("La respuesta del servidor no es válida.");
  }

  return datos as T;
};
