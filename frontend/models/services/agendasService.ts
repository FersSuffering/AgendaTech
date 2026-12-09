/**
 * Servicio de agendas (capa Model).
 *
 * Se comunica con la API de agendas. Todas las peticiones requieren una
 * sesión activa: se envía el token como `Bearer` en la cabecera.
 */
import type { Agenda } from "@/models/agenda";
import { obtenerToken } from "./authService";
import { ErrorApi } from "./errorApi";
import { fetchConTiempoLimite } from "./http";
import { URL_BASE_API } from "../../constants/api";

/** URL base de la API de agendas. */
const urlApiAgendas = `${URL_BASE_API}/api/agendas`;

/**
 * Obtiene el token de sesión o lanza un error si no existe.
 *
 * @returns Token de sesión vigente.
 * @throws {ErrorApi} Si no hay sesión activa (estado 401).
 */
const obtenerTokenRequerido = async () => {
  const token = await obtenerToken();

  if (!token) {
    throw new ErrorApi("No existe una sesión activa.", 401);
  }

  return token;
};

/**
 * Lista las agendas del usuario.
 *
 * @returns Arreglo de agendas.
 * @throws {ErrorApi} Si el servidor rechaza la petición (incluye sesión inválida).
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const listarAgendas = async (): Promise<Agenda[]> => {
  const token = await obtenerTokenRequerido();

  const response = await fetchConTiempoLimite(urlApiAgendas, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al obtener las agendas.", response.status);
  }

  return data.agendas as Agenda[];
};

/**
 * Crea una nueva agenda.
 *
 * @param nombre - Nombre de la agenda.
 * @returns Respuesta del servidor.
 * @throws {ErrorApi} Si el servidor rechaza la petición (incluye sesión inválida).
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const crearAgenda = async (nombre: string) => {
  const token = await obtenerTokenRequerido();

  const response = await fetchConTiempoLimite(urlApiAgendas, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ nombre }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al crear la agenda.", response.status);
  }

  return data;
};

/**
 * Marca una agenda como la agenda activa del usuario.
 *
 * @param idAgenda - Identificador de la agenda a seleccionar.
 * @returns Respuesta del servidor.
 * @throws {ErrorApi} Si el servidor rechaza la petición (incluye sesión inválida).
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const seleccionarAgenda = async (idAgenda: number) => {
  const token = await obtenerTokenRequerido();

  const response = await fetchConTiempoLimite(`${urlApiAgendas}/${idAgenda}/seleccionar`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al seleccionar la agenda.", response.status);
  }

  return data;
};

/**
 * Cambia el nombre de una agenda.
 *
 * @param idAgenda - Identificador de la agenda a editar.
 * @param nombre - Nuevo nombre.
 * @returns Respuesta del servidor.
 * @throws {ErrorApi} Si el servidor rechaza la petición (incluye sesión inválida).
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const editarAgenda = async (idAgenda: number, nombre: string) => {
  const token = await obtenerTokenRequerido();

  const response = await fetchConTiempoLimite(`${urlApiAgendas}/${idAgenda}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ nombre }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al editar la agenda.", response.status);
  }

  return data;
};

/**
 * Elimina una agenda.
 *
 * @param idAgenda - Identificador de la agenda a eliminar.
 * @returns Respuesta del servidor.
 * @throws {ErrorApi} Si el servidor rechaza la petición (incluye sesión inválida).
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const eliminarAgenda = async (idAgenda: number) => {
  const token = await obtenerTokenRequerido();

  const response = await fetchConTiempoLimite(`${urlApiAgendas}/${idAgenda}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al eliminar la agenda.", response.status);
  }

  return data;
};
