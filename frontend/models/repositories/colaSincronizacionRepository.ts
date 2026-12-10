/**
 * Repositorio de la cola de sincronización.
 *
 * Cada cambio hecho en el dispositivo (crear, editar, seleccionar o eliminar un
 * registro) deja una operación en esta cola. El motor de sincronización las
 * envía al servidor en el mismo orden en que se hicieron.
 *
 * Una operación se identifica por la entidad a la que afecta (`agenda`,
 * `semestre`...), la acción y el identificador LOCAL del registro.
 */
import {
  ejecutarEnSerie,
  obtenerBaseDatos,
  type BaseDatos,
} from "@/models/database/baseDatos";

/** Entidades que se pueden sincronizar. */
export type Entidad =
  | "agenda"
  | "semestre"
  | "asignatura"
  | "clase"
  | "tarea"
  | "examen"
  | "recordatorio";

/** Acciones que se pueden encolar. */
export type Accion = "crear" | "editar" | "seleccionar" | "eliminar";

/** Operación pendiente de enviar al servidor. */
export interface OperacionPendiente {
  idOperacion: number;
  idUsuario: number;
  entidad: Entidad;
  accion: Accion;
  /** Identificador LOCAL del registro al que se refiere. */
  idLocal: number;
  /** Nombre del registro (para crear y editar, y para los avisos al usuario). */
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
    entidad: Entidad;
    accion: Accion;
    idLocal: number;
    nombre?: string | null;
  },
): Promise<void> => {
  await baseDatos.runAsync(
    `INSERT INTO colaSincronizacion (idUsuario, entidad, accion, idLocal, nombre)
     VALUES (?, ?, ?, ?, ?)`,
    [
      operacion.idUsuario,
      operacion.entidad,
      operacion.accion,
      operacion.idLocal,
      operacion.nombre ?? null,
    ],
  );
};

/**
 * Busca una operación de creación que aún no se haya enviado.
 *
 * @param baseDatos - Conexión.
 * @param entidad - Entidad del registro.
 * @param idLocal - Identificador local del registro.
 * @returns La operación pendiente o `null`.
 */
export const buscarCreacionPendiente = async (
  baseDatos: BaseDatos,
  entidad: Entidad,
  idLocal: number,
): Promise<OperacionPendiente | null> =>
  await baseDatos.getFirstAsync<OperacionPendiente>(
    `SELECT * FROM colaSincronizacion
     WHERE accion = 'crear' AND entidad = ? AND idLocal = ?`,
    [entidad, idLocal],
  );

/**
 * Actualiza el nombre de una operación pendiente.
 * Se usa cuando se edita un registro que todavía no se ha creado en el servidor.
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
 * Elimina todas las operaciones pendientes de un registro.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param entidad - Entidad del registro.
 * @param idLocal - Identificador local del registro.
 */
export const eliminarOperacionesDeEntidad = async (
  baseDatos: BaseDatos,
  entidad: Entidad,
  idLocal: number,
): Promise<void> => {
  await baseDatos.runAsync(
    "DELETE FROM colaSincronizacion WHERE entidad = ? AND idLocal = ?",
    [entidad, idLocal],
  );
};

/**
 * Condición SQL que selecciona, dentro de una consulta sobre `asignatura`, las
 * asignaturas de un semestre. Se usa para localizar lo que cuelga de ellas.
 */
const asignaturasDeSemestre =
  "SELECT idAsignatura FROM asignatura WHERE idSemestre = ?";

/**
 * Elimina las operaciones pendientes de TODO lo que cuelga de unas asignaturas
 * (clases, tareas y exámenes). `consultaAsignaturas` devuelve sus ids locales.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param consultaAsignaturas - Subconsulta que devuelve `idAsignatura`.
 * @param parametros - Parámetros de la subconsulta.
 */
const eliminarOperacionesDeHijosDeAsignaturas = async (
  baseDatos: BaseDatos,
  consultaAsignaturas: string,
  parametros: number[],
): Promise<void> => {
  const hijos: [Entidad, string, string][] = [
    ["clase", "clase", "idClase"],
    ["tarea", "tarea", "idTarea"],
    ["examen", "examen", "idExamen"],
  ];

  for (const [entidad, tabla, columna] of hijos) {
    await baseDatos.runAsync(
      `DELETE FROM colaSincronizacion
       WHERE entidad = ? AND idLocal IN (
         SELECT ${columna} FROM ${tabla}
         WHERE idAsignatura IN (${consultaAsignaturas})
       )`,
      [entidad, ...parametros],
    );
  }
};

/**
 * Elimina las operaciones pendientes de una asignatura y de todo lo que
 * contiene (clases, tareas y exámenes), sin tocar las de la asignatura misma.
 * Se usa cuando la asignatura se elimina: el servidor borra esos datos en
 * cascada, así que enviarlos antes sería inútil.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param idAsignatura - Identificador local de la asignatura.
 */
export const eliminarOperacionesDeHijosDeAsignatura = (
  baseDatos: BaseDatos,
  idAsignatura: number,
): Promise<void> =>
  eliminarOperacionesDeHijosDeAsignaturas(
    baseDatos,
    "SELECT ?",
    [idAsignatura],
  );

/**
 * Elimina las operaciones pendientes de todo lo que cuelga de un semestre:
 * sus asignaturas y lo que ellas contienen.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param idSemestre - Identificador local del semestre.
 */
export const eliminarOperacionesDeHijosDeSemestre = async (
  baseDatos: BaseDatos,
  idSemestre: number,
): Promise<void> => {
  await eliminarOperacionesDeHijosDeAsignaturas(
    baseDatos,
    asignaturasDeSemestre,
    [idSemestre],
  );

  await baseDatos.runAsync(
    `DELETE FROM colaSincronizacion
     WHERE entidad = 'asignatura' AND idLocal IN (${asignaturasDeSemestre})`,
    [idSemestre],
  );
};

/**
 * Elimina las operaciones pendientes de todo lo que cuelga de una agenda:
 * sus semestres, asignaturas, clases, tareas, exámenes y recordatorios.
 * Debe llamarse ANTES de borrar las filas (las consultas las necesitan).
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param idAgenda - Identificador local de la agenda.
 */
export const eliminarOperacionesDeHijosDeAgenda = async (
  baseDatos: BaseDatos,
  idAgenda: number,
): Promise<void> => {
  const asignaturasDeAgenda = `SELECT a.idAsignatura FROM asignatura a
     INNER JOIN semestre s ON s.idSemestre = a.idSemestre
     WHERE s.idAgenda = ?`;

  await eliminarOperacionesDeHijosDeAsignaturas(
    baseDatos,
    asignaturasDeAgenda,
    [idAgenda],
  );

  await baseDatos.runAsync(
    `DELETE FROM colaSincronizacion
     WHERE entidad = 'asignatura' AND idLocal IN (${asignaturasDeAgenda})`,
    [idAgenda],
  );

  await baseDatos.runAsync(
    `DELETE FROM colaSincronizacion
     WHERE entidad = 'semestre' AND idLocal IN (
       SELECT idSemestre FROM semestre WHERE idAgenda = ?
     )`,
    [idAgenda],
  );

  await baseDatos.runAsync(
    `DELETE FROM colaSincronizacion
     WHERE entidad = 'recordatorio' AND idLocal IN (
       SELECT idRecordatorio FROM recordatorio WHERE idAgenda = ?
     )`,
    [idAgenda],
  );
};

/**
 * Obtiene la operación más antigua del usuario que sigue pendiente.
 *
 * @param idUsuario - Usuario dueño de la cola.
 * @param excluir - Operaciones que se omiten (las diferidas en este ciclo).
 * @returns La operación o `null` si no queda ninguna por enviar.
 */
export const obtenerPrimeraOperacion = async (
  idUsuario: number,
  excluir: number[] = [],
): Promise<OperacionPendiente | null> => {
  const baseDatos = await obtenerBaseDatos();
  const marcas = excluir.map(() => "?").join(", ");

  return await baseDatos.getFirstAsync<OperacionPendiente>(
    `SELECT * FROM colaSincronizacion
     WHERE idUsuario = ?${excluir.length ? ` AND idOperacion NOT IN (${marcas})` : ""}
     ORDER BY idOperacion ASC
     LIMIT 1`,
    [idUsuario, ...excluir],
  );
};

/**
 * Cuenta las operaciones pendientes de un usuario usando una conexión dada
 * (útil dentro de una transacción).
 *
 * @param baseDatos - Conexión.
 * @param idUsuario - Usuario dueño de la cola.
 * @returns Número de operaciones sin enviar.
 */
export const contarOperacionesPendientesEn = async (
  baseDatos: BaseDatos,
  idUsuario: number,
): Promise<number> => {
  const fila = await baseDatos.getFirstAsync<{ total: number }>(
    "SELECT COUNT(*) AS total FROM colaSincronizacion WHERE idUsuario = ?",
    [idUsuario],
  );

  return fila?.total ?? 0;
};

/**
 * Cuenta las operaciones pendientes de un usuario.
 *
 * @param idUsuario - Usuario dueño de la cola.
 * @returns Número de operaciones sin enviar.
 */
export const contarOperacionesPendientes = async (
  idUsuario: number,
): Promise<number> =>
  contarOperacionesPendientesEn(await obtenerBaseDatos(), idUsuario);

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
