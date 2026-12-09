/**
 * Repositorio de la cola de sincronización.
 *
 * Cada cambio hecho en el dispositivo (crear, editar, seleccionar o eliminar
 * una agenda) deja una operación en esta cola. El motor de sincronización las
 * envía al servidor en el mismo orden en que se hicieron.
 */
import {
  ejecutarEnSerie,
  obtenerBaseDatos,
  type BaseDatos,
} from "@/models/database/baseDatos";

/** Tipos de operación que se pueden encolar. */
export type TipoOperacion =
  | "crearAgenda"
  | "editarAgenda"
  | "seleccionarAgenda"
  | "eliminarAgenda";

/** Operación pendiente de enviar al servidor. */
export interface OperacionPendiente {
  idOperacion: number;
  idUsuario: number;
  tipo: TipoOperacion;
  /** Identificador LOCAL de la agenda a la que se refiere. */
  idAgenda: number;
  /** Nombre (solo para crear y editar). */
  nombre: string | null;
  intentos: number;
  ultimoError: string | null;
}

/**
 * Agrega una operación al final de la cola.
 * Debe llamarse dentro de la misma transacción que el cambio local.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param operacion - Datos de la operación.
 */
export const encolarOperacion = async (
  baseDatos: BaseDatos,
  operacion: {
    idUsuario: number;
    tipo: TipoOperacion;
    idAgenda: number;
    nombre?: string | null;
  },
): Promise<void> => {
  await baseDatos.runAsync(
    `INSERT INTO colaSincronizacion (idUsuario, tipo, idAgenda, nombre)
     VALUES (?, ?, ?, ?)`,
    [
      operacion.idUsuario,
      operacion.tipo,
      operacion.idAgenda,
      operacion.nombre ?? null,
    ],
  );
};

/**
 * Busca una operación `crearAgenda` que aún no se haya enviado.
 *
 * @param baseDatos - Conexión.
 * @param idAgenda - Identificador local de la agenda.
 * @returns La operación pendiente o `null`.
 */
export const buscarCreacionPendiente = async (
  baseDatos: BaseDatos,
  idAgenda: number,
): Promise<OperacionPendiente | null> =>
  await baseDatos.getFirstAsync<OperacionPendiente>(
    `SELECT * FROM colaSincronizacion
     WHERE tipo = 'crearAgenda' AND idAgenda = ?`,
    [idAgenda],
  );

/**
 * Actualiza el nombre de una operación pendiente.
 * Se usa cuando se edita una agenda que todavía no se ha creado en el servidor.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param idOperacion - Operación a modificar.
 * @param nombre - Nuevo nombre.
 */
export const actualizarNombreOperacion = async (
  baseDatos: BaseDatos,
  idOperacion: number,
  nombre: string,
): Promise<void> => {
  await baseDatos.runAsync(
    "UPDATE colaSincronizacion SET nombre = ? WHERE idOperacion = ?",
    [nombre, idOperacion],
  );
};

/**
 * Elimina todas las operaciones pendientes de una agenda.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param idAgenda - Identificador local de la agenda.
 */
export const eliminarOperacionesDeAgenda = async (
  baseDatos: BaseDatos,
  idAgenda: number,
): Promise<void> => {
  await baseDatos.runAsync(
    "DELETE FROM colaSincronizacion WHERE idAgenda = ?",
    [idAgenda],
  );
};

/**
 * Obtiene la operación más antigua del usuario que sigue pendiente.
 *
 * @param idUsuario - Usuario dueño de la cola.
 * @returns La operación o `null` si la cola está vacía.
 */
export const obtenerPrimeraOperacion = async (
  idUsuario: number,
): Promise<OperacionPendiente | null> => {
  const baseDatos = await obtenerBaseDatos();

  return await baseDatos.getFirstAsync<OperacionPendiente>(
    `SELECT * FROM colaSincronizacion
     WHERE idUsuario = ?
     ORDER BY idOperacion ASC
     LIMIT 1`,
    [idUsuario],
  );
};

/**
 * Cuenta las operaciones pendientes de un usuario.
 *
 * @param idUsuario - Usuario dueño de la cola.
 * @returns Número de operaciones sin enviar.
 */
export const contarOperacionesPendientes = async (
  idUsuario: number,
): Promise<number> => {
  const baseDatos = await obtenerBaseDatos();

  const fila = await baseDatos.getFirstAsync<{ total: number }>(
    "SELECT COUNT(*) AS total FROM colaSincronizacion WHERE idUsuario = ?",
    [idUsuario],
  );

  return fila?.total ?? 0;
};

/**
 * Elimina una operación de la cola (porque ya se envió o se descartó).
 *
 * @param idOperacion - Operación a eliminar.
 */
export const eliminarOperacion = (idOperacion: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.runAsync(
      "DELETE FROM colaSincronizacion WHERE idOperacion = ?",
      [idOperacion],
    );
  });

/**
 * Registra que un intento de envío falló.
 *
 * @param idOperacion - Operación que falló.
 * @param mensaje - Descripción del error.
 */
export const registrarFallo = (
  idOperacion: number,
  mensaje: string,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.runAsync(
      `UPDATE colaSincronizacion
       SET intentos = intentos + 1, ultimoError = ?
       WHERE idOperacion = ?`,
      [mensaje, idOperacion],
    );
  });
