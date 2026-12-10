/**
 * Repositorio de semestres (capa Model, acceso a SQLite).
 *
 * Igual que el de agendas: todo se lee y se escribe en el dispositivo y cada
 * cambio deja una operación en la cola de sincronización.
 *
 * Reglas que antes aplicaba solo el servidor y que ahora se replican aquí:
 * - No puede haber dos semestres con el mismo nombre en una agenda.
 * - Solo un semestre de la agenda es el activo.
 * - La agenda siempre conserva al menos un semestre.
 * - Un semestre nuevo nace inactivo.
 */
import {
  ejecutarEnSerie,
  obtenerBaseDatos,
  type BaseDatos,
} from "@/models/database/baseDatos";
import {
  validarDatosSemestre,
  type DatosSemestre,
  type SemestreLocal,
} from "@/models/semestre";
import {
  actualizarNombreOperacion,
  buscarCreacionPendiente,
  eliminarOperacionesDeEntidad,
  eliminarOperacionesDeHijosDeSemestre,
  encolarOperacion,
} from "@/models/repositories/colaSincronizacionRepository";
import { normalizarNombre } from "@/utils/texto";

/** Mensaje cuando el nombre del semestre ya existe (igual al del servidor). */
const mensajeNombreDuplicado =
  "Ya existe un semestre con ese nombre en esta agenda.";

/** Fila de la tabla `semestre` tal como la devuelve SQLite. */
interface FilaSemestre {
  idSemestre: number;
  idServidor: number | null;
  idAgenda: number;
  nombre: string;
  estatus: number;
  fechaInicio: string;
  fechaFin: string;
  eliminada: number;
}

/**
 * Convierte una fila de SQLite en un `SemestreLocal` para los ViewModels.
 *
 * @param fila - Fila de la tabla `semestre`.
 */
const aSemestre = (fila: FilaSemestre): SemestreLocal => ({
  idSemestre: fila.idSemestre,
  idServidor: fila.idServidor,
  idAgenda: fila.idAgenda,
  nombre: fila.nombre,
  estatus: fila.estatus,
  fechaInicio: fila.fechaInicio,
  fechaFin: fila.fechaFin,
});

/**
 * Indica si la agenda ya tiene otro semestre (no eliminado) con ese nombre.
 * Se compara sin acentos ni mayúsculas, igual que MySQL.
 *
 * @param baseDatos - Conexión.
 * @param idAgenda - Agenda dueña de los semestres.
 * @param nombre - Nombre a buscar.
 * @param idSemestreExcluido - Semestre que se ignora (el que se edita).
 */
const existeNombre = async (
  baseDatos: BaseDatos,
  idAgenda: number,
  nombre: string,
  idSemestreExcluido: number = -1,
): Promise<boolean> => {
  const objetivo = normalizarNombre(nombre);

  const filas = await baseDatos.getAllAsync<{ nombre: string }>(
    `SELECT nombre FROM semestre
     WHERE idAgenda = ? AND eliminada = 0 AND idSemestre <> ?`,
    [idAgenda, idSemestreExcluido],
  );

  return filas.some(
    (fila: { nombre: string }) => normalizarNombre(fila.nombre) === objetivo,
  );
};

/**
 * Comprueba que la agenda exista, sea del usuario y no esté eliminada.
 *
 * @throws {Error} Si la agenda no existe.
 */
const verificarAgendaDelUsuario = async (
  baseDatos: BaseDatos,
  idUsuario: number,
  idAgenda: number,
): Promise<void> => {
  const fila = await baseDatos.getFirstAsync<{ idAgenda: number }>(
    `SELECT idAgenda FROM agenda
     WHERE idAgenda = ? AND idUsuario = ? AND eliminada = 0`,
    [idAgenda, idUsuario],
  );

  if (!fila) throw new Error("Agenda no encontrada.");
};

/**
 * Obtiene un semestre no eliminado que pertenezca al usuario.
 *
 * @throws {Error} Si el semestre no existe.
 */
const obtenerSemestreDelUsuario = async (
  baseDatos: BaseDatos,
  idUsuario: number,
  idSemestre: number,
): Promise<FilaSemestre> => {
  const fila = await baseDatos.getFirstAsync<FilaSemestre>(
    `SELECT s.* FROM semestre s
     INNER JOIN agenda a ON a.idAgenda = s.idAgenda
     WHERE s.idSemestre = ? AND a.idUsuario = ?
       AND s.eliminada = 0 AND a.eliminada = 0`,
    [idSemestre, idUsuario],
  );

  if (!fila) throw new Error("Semestre no encontrado.");

  return fila;
};

/**
 * Valida los datos y devuelve una copia limpia (nombre sin espacios sobrantes).
 *
 * @throws {Error} Con el mensaje de validación.
 */
const limpiarDatos = (datos: DatosSemestre): DatosSemestre => {
  const error = validarDatosSemestre(datos);

  if (error) throw new Error(error);

  return { ...datos, nombre: datos.nombre.trim() };
};

// ---------------------------------------------------------------------------
// LECTURA
// ---------------------------------------------------------------------------

/**
 * Lista los semestres (no eliminados) de una agenda guardados en el dispositivo.
 * Primero van los que aún no se sincronizan y después el resto, del más
 * reciente al más antiguo (mismo orden que el servidor).
 *
 * @param idAgenda - Identificador LOCAL de la agenda.
 */
export const listarSemestresLocales = async (
  idAgenda: number,
): Promise<SemestreLocal[]> => {
  const baseDatos = await obtenerBaseDatos();

  const filas = await baseDatos.getAllAsync<FilaSemestre>(
    `SELECT * FROM semestre
     WHERE idAgenda = ? AND eliminada = 0
     ORDER BY (idServidor IS NULL) DESC, idServidor DESC, idSemestre DESC`,
    [idAgenda],
  );

  return filas.map(aSemestre);
};

/**
 * Obtiene el semestre activo de una agenda.
 *
 * @param idAgenda - Identificador LOCAL de la agenda.
 * @returns El semestre activo o `null` si no hay ninguno.
 */
export const obtenerSemestreActivoLocal = async (
  idAgenda: number,
): Promise<SemestreLocal | null> => {
  const baseDatos = await obtenerBaseDatos();

  const fila = await baseDatos.getFirstAsync<FilaSemestre>(
    `SELECT * FROM semestre
     WHERE idAgenda = ? AND eliminada = 0 AND estatus = 1
     ORDER BY idSemestre DESC
     LIMIT 1`,
    [idAgenda],
  );

  return fila ? aSemestre(fila) : null;
};

/**
 * Busca un semestre por su identificador local (incluso si está marcado como
 * eliminado, porque el motor de sincronización aún lo necesita).
 *
 * @param idSemestre - Identificador local.
 * @returns El semestre o `null`.
 */
export const obtenerSemestrePorId = async (
  idSemestre: number,
): Promise<SemestreLocal | null> => {
  const baseDatos = await obtenerBaseDatos();

  const fila = await baseDatos.getFirstAsync<FilaSemestre>(
    "SELECT * FROM semestre WHERE idSemestre = ?",
    [idSemestre],
  );

  return fila ? aSemestre(fila) : null;
};

// ---------------------------------------------------------------------------
// ESCRITURA (cada cambio deja una operación en la cola de sincronización)
// ---------------------------------------------------------------------------

/**
 * Crea un semestre inactivo en el dispositivo y lo encola.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAgenda - Identificador LOCAL de la agenda.
 * @param datos - Nombre y fechas.
 * @returns El semestre creado (con `idServidor` en `null`).
 * @throws {Error} Si los datos no son válidos o el nombre ya está en uso.
 */
export const crearSemestreLocal = (
  idUsuario: number,
  idAgenda: number,
  datos: DatosSemestre,
): Promise<SemestreLocal> =>
  ejecutarEnSerie(async () => {
    const limpios = limpiarDatos(datos);
    const baseDatos = await obtenerBaseDatos();
    let idSemestre = 0;

    await baseDatos.withTransactionAsync(async () => {
      await verificarAgendaDelUsuario(baseDatos, idUsuario, idAgenda);

      if (await existeNombre(baseDatos, idAgenda, limpios.nombre)) {
        throw new Error(mensajeNombreDuplicado);
      }

      const resultado = await baseDatos.runAsync(
        `INSERT INTO semestre (idAgenda, nombre, estatus, fechaInicio, fechaFin)
         VALUES (?, ?, 0, ?, ?)`,
        [idAgenda, limpios.nombre, limpios.fechaInicio, limpios.fechaFin],
      );

      idSemestre = resultado.lastInsertRowId;

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "semestre",
        accion: "crear",
        idLocal: idSemestre,
        nombre: limpios.nombre,
      });
    });

    return (await obtenerSemestrePorId(idSemestre)) as SemestreLocal;
  });

/**
 * Cambia el nombre y las fechas de un semestre y lo encola.
 * Si el semestre aún no se ha creado en el servidor, la creación pendiente
 * leerá los datos nuevos al enviarse: solo se actualiza su nombre.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idSemestre - Identificador local.
 * @param datos - Nuevos datos.
 * @throws {Error} Si el semestre no existe, los datos no son válidos o el nombre está en uso.
 */
export const editarSemestreLocal = (
  idUsuario: number,
  idSemestre: number,
  datos: DatosSemestre,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const limpios = limpiarDatos(datos);
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      const semestre = await obtenerSemestreDelUsuario(
        baseDatos,
        idUsuario,
        idSemestre,
      );

      if (
        await existeNombre(
          baseDatos,
          semestre.idAgenda,
          limpios.nombre,
          idSemestre,
        )
      ) {
        throw new Error(mensajeNombreDuplicado);
      }

      await baseDatos.runAsync(
        `UPDATE semestre
         SET nombre = ?, fechaInicio = ?, fechaFin = ?
         WHERE idSemestre = ?`,
        [limpios.nombre, limpios.fechaInicio, limpios.fechaFin, idSemestre],
      );

      const creacionPendiente = await buscarCreacionPendiente(
        baseDatos,
        "semestre",
        idSemestre,
      );

      if (creacionPendiente) {
        await actualizarNombreOperacion(
          baseDatos,
          creacionPendiente.idOperacion,
          limpios.nombre,
        );
      } else {
        await encolarOperacion(baseDatos, {
          idUsuario,
          entidad: "semestre",
          accion: "editar",
          idLocal: idSemestre,
          nombre: limpios.nombre,
        });
      }
    });
  });

/**
 * Marca un semestre como el activo de su agenda (y desactiva los demás) y lo encola.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idSemestre - Identificador local.
 * @throws {Error} Si el semestre no existe.
 */
export const seleccionarSemestreLocal = (
  idUsuario: number,
  idSemestre: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      const semestre = await obtenerSemestreDelUsuario(
        baseDatos,
        idUsuario,
        idSemestre,
      );

      await baseDatos.runAsync(
        "UPDATE semestre SET estatus = 0 WHERE idAgenda = ?",
        [semestre.idAgenda],
      );

      await baseDatos.runAsync(
        "UPDATE semestre SET estatus = 1 WHERE idSemestre = ?",
        [idSemestre],
      );

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "semestre",
        accion: "seleccionar",
        idLocal: idSemestre,
      });
    });
  });

/**
 * Elimina un semestre del dispositivo y lo encola para el servidor.
 * - Si nunca se sincronizó, se borra junto con lo que contiene y sus
 *   operaciones pendientes; no se envía nada al servidor.
 * - Si ya existe en el servidor, se oculta hasta que el servidor confirme.
 * - Si era el activo, el semestre más reciente de los que quedan pasa a serlo
 *   (igual que hace el servidor) y se encola su selección.
 *
 * Las operaciones pendientes de lo que contiene (asignaturas, clases...) se
 * descartan: el servidor lo borra en cascada.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idSemestre - Identificador local.
 * @throws {Error} Si es el único semestre de la agenda.
 */
export const eliminarSemestreLocal = (
  idUsuario: number,
  idSemestre: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      const semestre = await baseDatos.getFirstAsync<FilaSemestre>(
        `SELECT s.* FROM semestre s
         INNER JOIN agenda a ON a.idAgenda = s.idAgenda
         WHERE s.idSemestre = ? AND a.idUsuario = ? AND s.eliminada = 0`,
        [idSemestre, idUsuario],
      );

      // Ya no existe: no hay nada que hacer.
      if (!semestre) return;

      const total = await baseDatos.getFirstAsync<{ total: number }>(
        `SELECT COUNT(*) AS total FROM semestre
         WHERE idAgenda = ? AND eliminada = 0`,
        [semestre.idAgenda],
      );

      if ((total?.total ?? 0) <= 1) {
        throw new Error("No puedes eliminar tu único semestre.");
      }

      // Lo que cuelga del semestre se borra en cascada en el servidor.
      await eliminarOperacionesDeHijosDeSemestre(baseDatos, idSemestre);

      if (semestre.idServidor === null) {
        await eliminarOperacionesDeEntidad(baseDatos, "semestre", idSemestre);
        await baseDatos.runAsync("DELETE FROM semestre WHERE idSemestre = ?", [
          idSemestre,
        ]);
      } else {
        // Lo que nunca llegó al servidor no volverá si se restaura el semestre.
        await baseDatos.runAsync(
          "DELETE FROM asignatura WHERE idSemestre = ? AND idServidor IS NULL",
          [idSemestre],
        );

        await baseDatos.runAsync(
          "UPDATE semestre SET eliminada = 1, estatus = 0 WHERE idSemestre = ?",
          [idSemestre],
        );

        await encolarOperacion(baseDatos, {
          idUsuario,
          entidad: "semestre",
          accion: "eliminar",
          idLocal: idSemestre,
          nombre: semestre.nombre,
        });
      }

      if (Number(semestre.estatus) !== 1) return;

      // Era el activo: pasa a serlo el más reciente de los que quedan.
      const reemplazo = await baseDatos.getFirstAsync<{ idSemestre: number }>(
        `SELECT idSemestre FROM semestre
         WHERE idAgenda = ? AND eliminada = 0 AND idSemestre <> ?
         ORDER BY (idServidor IS NULL) DESC, idServidor DESC, idSemestre DESC
         LIMIT 1`,
        [semestre.idAgenda, idSemestre],
      );

      if (!reemplazo) return;

      await baseDatos.runAsync(
        "UPDATE semestre SET estatus = 0 WHERE idAgenda = ?",
        [semestre.idAgenda],
      );

      await baseDatos.runAsync(
        "UPDATE semestre SET estatus = 1 WHERE idSemestre = ?",
        [reemplazo.idSemestre],
      );

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "semestre",
        accion: "seleccionar",
        idLocal: reemplazo.idSemestre,
      });
    });
  });

/**
 * Garantiza que la agenda tenga exactamente un semestre activo.
 * Si hay cero o varios, activa el primero de los activos (o, si no hay
 * ninguno, el primero de la lista) y encola el cambio.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAgenda - Identificador LOCAL de la agenda.
 * @returns `true` si hubo que corregir el estado.
 */
export const garantizarUnSemestreActivo = async (
  idUsuario: number,
  idAgenda: number,
): Promise<boolean> => {
  const semestres = await listarSemestresLocales(idAgenda);

  if (semestres.length === 0) return false;

  const activos = semestres.filter((semestre) => Boolean(semestre.estatus));

  if (activos.length === 1) return false;

  const correcto = activos[0] ?? semestres[0];

  await seleccionarSemestreLocal(idUsuario, correcto.idSemestre);

  return true;
};

// ---------------------------------------------------------------------------
// APOYO PARA LA SINCRONIZACIÓN
// ---------------------------------------------------------------------------

/**
 * Guarda el identificador que el servidor asignó a un semestre creado sin conexión.
 *
 * @param idSemestre - Identificador local.
 * @param idServidor - Identificador asignado por el servidor.
 */
export const asignarIdServidorSemestre = (
  idSemestre: number,
  idServidor: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      // Por seguridad, evita un choque con un duplicado local de ese id.
      await baseDatos.runAsync(
        "DELETE FROM semestre WHERE idServidor = ? AND idSemestre <> ?",
        [idServidor, idSemestre],
      );

      await baseDatos.runAsync(
        "UPDATE semestre SET idServidor = ? WHERE idSemestre = ?",
        [idServidor, idSemestre],
      );
    });
  });

/**
 * Borra definitivamente un semestre del dispositivo (y, en cascada, lo que contiene).
 *
 * @param idSemestre - Identificador local.
 */
export const eliminarSemestreDefinitivamente = (
  idSemestre: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.runAsync("DELETE FROM semestre WHERE idSemestre = ?", [
      idSemestre,
    ]);
  });

/**
 * Vuelve a mostrar un semestre cuya eliminación rechazó el servidor.
 * Si su nombre ya lo ocupa otro semestre, la fila se descarta.
 *
 * @param idSemestre - Identificador local.
 */
export const restaurarSemestreEliminado = (
  idSemestre: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    try {
      await baseDatos.runAsync(
        "UPDATE semestre SET eliminada = 0 WHERE idSemestre = ?",
        [idSemestre],
      );
    } catch {
      await baseDatos.runAsync("DELETE FROM semestre WHERE idSemestre = ?", [
        idSemestre,
      ]);
    }
  });

/**
 * Descarta un semestre que el servidor no aceptó crear, junto con lo que
 * contiene y las operaciones pendientes que dependían de él. Si era el activo,
 * el más reciente de los que quedan pasa a serlo.
 *
 * @param idSemestre - Identificador local.
 */
export const descartarSemestreNoSincronizado = (
  idSemestre: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      const semestre = await baseDatos.getFirstAsync<FilaSemestre>(
        "SELECT * FROM semestre WHERE idSemestre = ?",
        [idSemestre],
      );

      await eliminarOperacionesDeHijosDeSemestre(baseDatos, idSemestre);
      await eliminarOperacionesDeEntidad(baseDatos, "semestre", idSemestre);
      await baseDatos.runAsync("DELETE FROM semestre WHERE idSemestre = ?", [
        idSemestre,
      ]);

      if (!semestre || Number(semestre.estatus) !== 1) return;

      const reemplazo = await baseDatos.getFirstAsync<{ idSemestre: number }>(
        `SELECT idSemestre FROM semestre
         WHERE idAgenda = ? AND eliminada = 0
         ORDER BY (idServidor IS NULL) DESC, idServidor DESC, idSemestre DESC
         LIMIT 1`,
        [semestre.idAgenda],
      );

      if (reemplazo) {
        await baseDatos.runAsync(
          "UPDATE semestre SET estatus = 1 WHERE idSemestre = ?",
          [reemplazo.idSemestre],
        );
      }
    });
  });
