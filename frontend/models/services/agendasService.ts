/**
 * Servicio de agendas (capa Model).
 *
 * Se comunica con la API de agendas. Todas las peticiones requieren una
 * sesión activa: se envía el token como `Bearer` en la cabecera.
 */
import type { Agenda } from "@/models/agenda";
import type { AgendaCompleta, Semestre } from "@/models/jerarquia";
import { obtenerToken } from "./authService";
import { ErrorApi } from "./errorApi";
import { solicitarJson } from "./http";
import { URL_BASE_API } from "../../constants/api";

/** URL base de la API de agendas. */
const urlApiAgendas = `${URL_BASE_API}/api/agendas`;

/** Respuesta del servidor al crear una agenda. */
export interface RespuestaCrearAgenda {
  mensaje: string;
  agenda: Agenda;
  /** "Semestre 1" activo que el servidor crea junto con la agenda. */
  semestre?: Semestre;
}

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
 * Hace una petición autenticada a la API de agendas.
 *
 * @param ruta - Ruta dentro de `/api/agendas` ("" para la raíz).
 * @param metodo - Método HTTP.
 * @param cuerpo - Datos JSON a enviar (opcional).
 * @param mensajeError - Mensaje si el servidor rechaza sin explicar el motivo.
 * @returns Cuerpo JSON de la respuesta.
 * @throws {ErrorApi} Si el servidor rechaza la petición (incluye sesión inválida).
 * @throws {Error} Si no se pudo contactar al servidor.
 */
const solicitarConSesion = async <T = any>(
  ruta: string,
  metodo: "GET" | "POST" | "PUT" | "DELETE",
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
    `${urlApiAgendas}${ruta}`,
    {
      method: metodo,
      headers,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    },
    mensajeError,
  );
};

/**
 * Lista las agendas del usuario.
 *
 * @returns Arreglo de agendas.
 */
export const listarAgendas = async (): Promise<Agenda[]> => {
  const data = await solicitarConSesion<{ agendas?: Agenda[] }>(
    "",
    "GET",
    undefined,
    "Error al obtener las agendas.",
  );

  if (!Array.isArray(data.agendas)) {
    throw new TypeError("La respuesta del servidor no incluye las agendas.");
  }

  return data.agendas;
};

/**
 * Descarga una agenda con toda su jerarquía (semestres, asignaturas, clases,
 * tareas, exámenes y recordatorios) en una sola petición.
 *
 * @param idAgenda - Identificador de la agenda EN EL SERVIDOR.
 * @returns La agenda con todos sus datos.
 */
export const obtenerAgendaCompleta = async (
  idAgenda: number,
): Promise<AgendaCompleta> => {
  const data = await solicitarConSesion<Partial<AgendaCompleta>>(
    `/${idAgenda}/completa`,
    "GET",
    undefined,
    "Error al obtener los datos de la agenda.",
  );

  return {
    agenda: data.agenda as Agenda,
    semestres: data.semestres ?? [],
    asignaturas: data.asignaturas ?? [],
    clases: data.clases ?? [],
    tareas: data.tareas ?? [],
    examenes: data.examenes ?? [],
    recordatorios: data.recordatorios ?? [],
  };
};

/**
 * Crea una nueva agenda.
 *
 * @param nombre - Nombre de la agenda.
 * @returns Respuesta del servidor (incluye la agenda y su semestre inicial).
 */
export const crearAgenda = (nombre: string): Promise<RespuestaCrearAgenda> =>
  solicitarConSesion<RespuestaCrearAgenda>(
    "",
    "POST",
    { nombre },
    "Error al crear la agenda.",
  );

/**
 * Marca una agenda como la agenda activa del usuario.
 *
 * @param idAgenda - Identificador de la agenda a seleccionar.
 * @returns Respuesta del servidor.
 */
export const seleccionarAgenda = (idAgenda: number) =>
  solicitarConSesion(
    `/${idAgenda}/seleccionar`,
    "PUT",
    undefined,
    "Error al seleccionar la agenda.",
  );

/**
 * Cambia el nombre de una agenda.
 *
 * @param idAgenda - Identificador de la agenda a editar.
 * @param nombre - Nuevo nombre.
 * @returns Respuesta del servidor.
 */
export const editarAgenda = (idAgenda: number, nombre: string) =>
  solicitarConSesion(
    `/${idAgenda}`,
    "PUT",
    { nombre },
    "Error al editar la agenda.",
  );

/**
 * Elimina una agenda.
 *
 * @param idAgenda - Identificador de la agenda a eliminar.
 * @returns Respuesta del servidor.
 */
export const eliminarAgenda = (idAgenda: number) =>
  solicitarConSesion(
    `/${idAgenda}`,
    "DELETE",
    undefined,
    "Error al eliminar la agenda.",
  );
