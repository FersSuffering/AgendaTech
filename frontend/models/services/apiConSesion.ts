/**
 * Peticiones autenticadas a la API (capa Model).
 *
 * Todos los servicios que necesitan sesión (agendas, semestres, asignaturas...)
 * usan esta función: agrega el token como `Bearer` y traduce las respuestas con
 * `solicitarJson` (errores del servidor = `ErrorApi`; sin red = otro `Error`).
 */
import { URL_BASE_API } from "../../constants/api";
import { obtenerToken } from "./authService";
import { ErrorApi } from "./errorApi";
import { solicitarJson } from "./http";

/** Métodos HTTP que usa la app. */
export type MetodoHttp = "GET" | "POST" | "PUT" | "DELETE";

/**
 * Obtiene el token de sesión o lanza un error si no existe.
 *
 * @returns Token de sesión vigente.
 * @throws {ErrorApi} Si no hay sesión activa (estado 401).
 */
const obtenerTokenRequerido = async (): Promise<string> => {
  const token = await obtenerToken();

  if (!token) {
    throw new ErrorApi("No existe una sesión activa.", 401);
  }

  return token;
};

/**
 * Hace una petición autenticada a la API.
 *
 * @param ruta - Ruta dentro de `/api` (por ejemplo `/agendas/3/semestres`).
 * @param metodo - Método HTTP.
 * @param cuerpo - Datos JSON a enviar (opcional).
 * @param mensajeError - Mensaje si el servidor rechaza sin explicar el motivo.
 * @returns Cuerpo JSON de la respuesta.
 * @throws {ErrorApi} Si el servidor rechaza la petición (incluye sesión inválida).
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const solicitarConSesion = async <T = any>(
  ruta: string,
  metodo: MetodoHttp,
  cuerpo: unknown,
  mensajeError: string,
): Promise<T> => {
  const token = await obtenerTokenRequerido();

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  if (cuerpo !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  return solicitarJson<T>(
    `${URL_BASE_API}/api${ruta}`,
    {
      method: metodo,
      headers,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    },
    mensajeError,
  );
};
