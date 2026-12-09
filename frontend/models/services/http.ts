/**
 * Utilidades HTTP compartidas por los servicios.
 */

/** Tiempo máximo de espera por defecto para una petición (milisegundos). */
export const tiempoEsperaPorDefectoMs = 10000;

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
