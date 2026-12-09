/**
 * Modelo de dominio: Agenda.
 *
 * Define la forma de los datos de una agenda y las reglas de negocio puras
 * (sin estado ni efectos) que se aplican sobre ellas.
 */

/**
 * Representa una agenda.
 *
 * Con la arquitectura Offline First, `idAgenda` es el identificador LOCAL
 * (el que usa la interfaz). El identificador del servidor se guarda aparte en
 * `idServidor` y es `null` mientras la agenda no se haya sincronizado.
 * Cuando la agenda llega directamente del servidor, `idAgenda` es su id remoto.
 */
export interface Agenda {
  idAgenda: number;
  /** Identificador en MySQL; `null` si la agenda aún no se sincroniza. */
  idServidor?: number | null;
  idUsuario: number;
  nombre: string;
  /** Indica si la agenda es la activa (el servidor puede enviar 0/1 o true/false). */
  estatus: number | boolean;
}

/**
 * Indica si una agenda es la agenda activa del usuario.
 *
 * @param agenda - Agenda a evaluar.
 * @returns `true` si la agenda está activa.
 */
export const esAgendaActiva = (agenda: Agenda): boolean =>
  Boolean(agenda.estatus);

/**
 * Devuelve una copia de las agendas con la agenda activa al principio.
 * No modifica el arreglo original.
 *
 * @param agendas - Lista de agendas a ordenar.
 * @returns Nueva lista ordenada (activa primero).
 */
export const ordenarAgendasActivaPrimero = (agendas: Agenda[]): Agenda[] =>
  [...agendas].sort(
    (a, b) => Number(Boolean(b.estatus)) - Number(Boolean(a.estatus)),
  );
