/**
 * Servicio de agendas (capa Model).
 *
 * Se comunica con la API de agendas. Todas las peticiones requieren una
 * sesión activa: se envía el token como `Bearer` en la cabecera.
 */
import type { Agenda } from "@/models/agenda";
import type { AgendaCompleta, Semestre } from "@/models/jerarquia";
import { solicitarConSesion } from "./apiConSesion";

/** Respuesta del servidor al crear una agenda. */
export interface RespuestaCrearAgenda {
  mensaje: string;
  agenda: Agenda;
  /** "Semestre 1" activo que el servidor crea junto con la agenda. */
  semestre?: Semestre;
}

/** Hace una petición autenticada a `/api/agendas`. */
const solicitarAgendas = <T = any>(
  ruta: string,
  metodo: "GET" | "POST" | "PUT" | "DELETE",
  cuerpo: unknown,
  mensajeError: string,
): Promise<T> =>
  solicitarConSesion<T>(`/agendas${ruta}`, metodo, cuerpo, mensajeError);

/**
 * Lista las agendas del usuario.
 *
 * @returns Arreglo de agendas.
 */
export const listarAgendas = async (): Promise<Agenda[]> => {
  const data = await solicitarAgendas<{ agendas?: Agenda[] }>(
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
  const data = await solicitarAgendas<Partial<AgendaCompleta>>(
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
  solicitarAgendas<RespuestaCrearAgenda>(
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
  solicitarAgendas(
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
  solicitarAgendas(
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
  solicitarAgendas(
    `/${idAgenda}`,
    "DELETE",
    undefined,
    "Error al eliminar la agenda.",
  );

/** Crea un recordatorio dentro de una agenda del servidor. */
export const crearRecordatorio = (
  idAgenda: number,
  datos: {
    nombre: string;
    color: string;
    repeticion: string;
    fechaBase: string;
    horaVencimiento: string;
    prioridad: string;
    estado: string;
    archivado: boolean;
    vencido: boolean;
    nota: string | null;
  },
): Promise<{ mensaje: string; recordatorio: { idRecordatorio: number } }> =>
  solicitarAgendas(
    `/${idAgenda}/recordatorios`,
    "POST",
    datos,
    "Error al crear el recordatorio.",
  );
