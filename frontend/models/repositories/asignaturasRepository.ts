/**
 * Repositorio de asignaturas (capa Model, acceso a SQLite).
 *
 * Igual que el de agendas y semestres: todo se lee y se escribe en el
 * dispositivo y cada cambio deja una operación en la cola de sincronización.
 *
 * Regla replicada del servidor: no puede haber dos asignaturas con el mismo
 * nombre en un semestre.
 */
import {
  limpiarTextoOpcional,
  validarDatosAsignatura,
  type AsignaturaLocal,
  type DatosAsignatura,
} from "@/models/asignatura";
import {
  ejecutarEnSerie,
  obtenerBaseDatos,
  type BaseDatos,
} from "@/models/database/baseDatos";
import {
  actualizarNombreOperacion,
  buscarCreacionPendiente,
  eliminarOperacionesDeEntidad,
  eliminarOperacionesDeHijosDeAsignatura,
  encolarOperacion,
} from "@/models/repositories/colaSincronizacionRepository";
import { normalizarNombre } from "@/utils/texto";

/** Mensaje cuando el nombre ya existe (igual al del servidor). */
const mensajeNombreDuplicado =
  "Ya existe una asignatura con ese nombre en este semestre.";

/** Fila de la tabla `asignatura` tal como la devuelve SQLite. */
interface FilaAsignatura {
  idAsignatura: number;
  idServidor: number | null;
  idSemestre: number;
  nombre: string;
  color: string;
  profesor: string | null;
  aula: string | null;
  notas: string | null;
  eliminada: number;
}

/**
 * Convierte una fila de SQLite en una `AsignaturaLocal` para los ViewModels.
 *
 * @param fila - Fila de la tabla `asignatura`.
 */
const aAsignatura = (fila: FilaAsignatura): AsignaturaLocal => ({
  idAsignatura: fila.idAsignatura,
  idServidor: fila.idServidor,
  idSemestre: fila.idSemestre,
  nombre: fila.nombre,
  color: fila.color,
  profesor: fila.profesor,
  aula: fila.aula,
  notas: fila.notas,
});

/**
 * Indica si el semestre ya tiene otra asignatura (no eliminada) con ese nombre.
 * Se compara sin acentos ni mayúsculas, igual que MySQL.
 *
 * @param baseDatos - Conexión.
 * @param idSemestre - Semestre dueño de las asignaturas.
 * @param nombre - Nombre a buscar.
 * @param idAsignaturaExcluida - Asignatura que se ignora (la que se edita).
 */
const existeNombre = async (
  baseDatos: BaseDatos,
  idSemestre: number,
  nombre: string,
  idAsignaturaExcluida: number = -1,
): Promise<boolean> => {
  const objetivo = normalizarNombre(nombre);

  const filas = await baseDatos.getAllAsync<{ nombre: string }>(
    `SELECT nombre FROM asignatura
     WHERE idSemestre = ? AND eliminada = 0 AND idAsignatura <> ?`,
    [idSemestre, idAsignaturaExcluida],
  );

  return filas.some(
    (fila: { nombre: string }) => normalizarNombre(fila.nombre) === objetivo,
  );
};

/**
 * Valida los datos y devuelve una copia limpia (textos sin espacios sobrantes,
 * opcionales vacíos como `null` y color en mayúsculas).
 *
 * @throws {Error} Con el mensaje de validación.
 */
const limpiarDatos = (
  datos: DatosAsignatura,
): Required<DatosAsignatura> => {
  const error = validarDatosAsignatura(datos);

  if (error) throw new Error(error);

  return {
    nombre: datos.nombre.trim(),
    color: datos.color.toUpperCase(),
    profesor: limpiarTextoOpcional(datos.profesor),
    aula: limpiarTextoOpcional(datos.aula),
    notas: limpiarTextoOpcional(datos.notas),
  };
};

/**
 * Obtiene una asignatura no eliminada que pertenezca al usuario.
 *
 * @throws {Error} Si la asignatura no existe.
 */
const obtenerAsignaturaDelUsuario = async (
  baseDatos: BaseDatos,
  idUsuario: number,
  idAsignatura: number,
): Promise<FilaAsignatura> => {
  const fila = await baseDatos.getFirstAsync<FilaAsignatura>(
    `SELECT a.* FROM asignatura a
     INNER JOIN semestre s ON s.idSemestre = a.idSemestre
     INNER JOIN agenda g ON g.idAgenda = s.idAgenda
     WHERE a.idAsignatura = ? AND g.idUsuario = ?
       AND a.eliminada = 0 AND s.eliminada = 0 AND g.eliminada = 0`,
    [idAsignatura, idUsuario],
  );

  if (!fila) throw new Error("Asignatura no encontrada.");

  return fila;
};

// ---------------------------------------------------------------------------
// LECTURA
// ---------------------------------------------------------------------------

/**
 * Lista las asignaturas (no eliminadas) de un semestre guardadas en el
 * dispositivo, ordenadas por nombre.
 *
 * @param idSemestre - Identificador LOCAL del semestre.
 */
export const listarAsignaturasLocales = async (
  idSemestre: number,
): Promise<AsignaturaLocal[]> => {
  const baseDatos = await obtenerBaseDatos();

  const filas = await baseDatos.getAllAsync<FilaAsignatura>(
    `SELECT * FROM asignatura
     WHERE idSemestre = ? AND eliminada = 0
     ORDER BY nombre COLLATE NOCASE, idAsignatura`,
    [idSemestre],
  );

  return filas.map(aAsignatura);
};

/**
 * Busca una asignatura por su identificador local (incluso si está marcada
 * como eliminada, porque el motor de sincronización aún la necesita).
 *
 * @param idAsignatura - Identificador local.
 * @returns La asignatura o `null`.
 */
export const obtenerAsignaturaPorId = async (
  idAsignatura: number,
): Promise<AsignaturaLocal | null> => {
  const baseDatos = await obtenerBaseDatos();

  const fila = await baseDatos.getFirstAsync<FilaAsignatura>(
    "SELECT * FROM asignatura WHERE idAsignatura = ?",
    [idAsignatura],
  );

  return fila ? aAsignatura(fila) : null;
};

// ---------------------------------------------------------------------------
// ESCRITURA (cada cambio deja una operación en la cola de sincronización)
// ---------------------------------------------------------------------------

/**
 * Crea una asignatura en el dispositivo y la encola.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idSemestre - Identificador LOCAL del semestre.
 * @param datos - Datos de la asignatura.
 * @returns La asignatura creada (con `idServidor` en `null`).
 * @throws {Error} Si los datos no son válidos, el semestre no existe o el nombre está en uso.
 */
export const crearAsignaturaLocal = (
  idUsuario: number,
  idSemestre: number,
  datos: DatosAsignatura,
): Promise<AsignaturaLocal> =>
  ejecutarEnSerie(async () => {
    const limpios = limpiarDatos(datos);
    const baseDatos = await obtenerBaseDatos();
    let idAsignatura = 0;

    await baseDatos.withTransactionAsync(async () => {
      const semestre = await baseDatos.getFirstAsync<{ idSemestre: number }>(
        `SELECT s.idSemestre FROM semestre s
         INNER JOIN agenda a ON a.idAgenda = s.idAgenda
         WHERE s.idSemestre = ? AND a.idUsuario = ?
           AND s.eliminada = 0 AND a.eliminada = 0`,
        [idSemestre, idUsuario],
      );

      if (!semestre) throw new Error("Semestre no encontrado.");

      if (await existeNombre(baseDatos, idSemestre, limpios.nombre)) {
        throw new Error(mensajeNombreDuplicado);
      }

      const resultado = await baseDatos.runAsync(
        `INSERT INTO asignatura (idSemestre, nombre, color, profesor, aula, notas)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          idSemestre,
          limpios.nombre,
          limpios.color,
          limpios.profesor,
          limpios.aula,
          limpios.notas,
        ],
      );

      idAsignatura = resultado.lastInsertRowId;

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "asignatura",
        accion: "crear",
        idLocal: idAsignatura,
        nombre: limpios.nombre,
      });
    });

    return (await obtenerAsignaturaPorId(idAsignatura)) as AsignaturaLocal;
  });

/**
 * Cambia los datos de una asignatura y lo encola.
 * Si la asignatura aún no se ha creado en el servidor, la creación pendiente
 * leerá los datos nuevos al enviarse: solo se actualiza su nombre.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAsignatura - Identificador local.
 * @param datos - Nuevos datos.
 * @throws {Error} Si la asignatura no existe, los datos no son válidos o el nombre está en uso.
 */
export const editarAsignaturaLocal = (
  idUsuario: number,
  idAsignatura: number,
  datos: DatosAsignatura,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const limpios = limpiarDatos(datos);
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      const asignatura = await obtenerAsignaturaDelUsuario(
        baseDatos,
        idUsuario,
        idAsignatura,
      );

      if (
        await existeNombre(
          baseDatos,
          asignatura.idSemestre,
          limpios.nombre,
          idAsignatura,
        )
      ) {
        throw new Error(mensajeNombreDuplicado);
      }

      await baseDatos.runAsync(
        `UPDATE asignatura
         SET nombre = ?, color = ?, profesor = ?, aula = ?, notas = ?
         WHERE idAsignatura = ?`,
        [
          limpios.nombre,
          limpios.color,
          limpios.profesor,
          limpios.aula,
          limpios.notas,
          idAsignatura,
        ],
      );

      const creacionPendiente = await buscarCreacionPendiente(
        baseDatos,
        "asignatura",
        idAsignatura,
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
          entidad: "asignatura",
          accion: "editar",
          idLocal: idAsignatura,
          nombre: limpios.nombre,
        });
      }
    });
  });

/**
 * Elimina una asignatura del dispositivo y lo encola para el servidor.
 * - Si nunca se sincronizó, se borra junto con sus operaciones pendientes y
 *   no se envía nada al servidor.
 * - Si ya existe en el servidor, se oculta hasta que el servidor confirme.
 *
 * Las operaciones pendientes de sus clases, tareas y exámenes se descartan:
 * el servidor los borra en cascada.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAsignatura - Identificador local.
 */
export const eliminarAsignaturaLocal = (
  idUsuario: number,
  idAsignatura: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      const asignatura = await baseDatos.getFirstAsync<FilaAsignatura>(
        `SELECT a.* FROM asignatura a
         INNER JOIN semestre s ON s.idSemestre = a.idSemestre
         INNER JOIN agenda g ON g.idAgenda = s.idAgenda
         WHERE a.idAsignatura = ? AND g.idUsuario = ? AND a.eliminada = 0`,
        [idAsignatura, idUsuario],
      );

      // Ya no existe: no hay nada que hacer.
      if (!asignatura) return;

      await eliminarOperacionesDeHijosDeAsignatura(baseDatos, idAsignatura);

      if (asignatura.idServidor === null) {
        await eliminarOperacionesDeEntidad(
          baseDatos,
          "asignatura",
          idAsignatura,
        );
        await baseDatos.runAsync(
          "DELETE FROM asignatura WHERE idAsignatura = ?",
          [idAsignatura],
        );
        return;
      }

      await baseDatos.runAsync(
        "UPDATE asignatura SET eliminada = 1 WHERE idAsignatura = ?",
        [idAsignatura],
      );

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "asignatura",
        accion: "eliminar",
        idLocal: idAsignatura,
        nombre: asignatura.nombre,
      });
    });
  });

// ---------------------------------------------------------------------------
// APOYO PARA LA SINCRONIZACIÓN
// ---------------------------------------------------------------------------

/**
 * Guarda el identificador que el servidor asignó a una asignatura creada sin conexión.
 *
 * @param idAsignatura - Identificador local.
 * @param idServidor - Identificador asignado por el servidor.
 */
export const asignarIdServidorAsignatura = (
  idAsignatura: number,
  idServidor: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      // Por seguridad, evita un choque con un duplicado local de ese id.
      await baseDatos.runAsync(
        "DELETE FROM asignatura WHERE idServidor = ? AND idAsignatura <> ?",
        [idServidor, idAsignatura],
      );

      await baseDatos.runAsync(
        "UPDATE asignatura SET idServidor = ? WHERE idAsignatura = ?",
        [idServidor, idAsignatura],
      );
    });
  });

/**
 * Borra definitivamente una asignatura del dispositivo (y, en cascada, lo que contiene).
 *
 * @param idAsignatura - Identificador local.
 */
export const eliminarAsignaturaDefinitivamente = (
  idAsignatura: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.runAsync("DELETE FROM asignatura WHERE idAsignatura = ?", [
      idAsignatura,
    ]);
  });

/**
 * Vuelve a mostrar una asignatura cuya eliminación rechazó el servidor.
 * Si su nombre ya lo ocupa otra asignatura, la fila se descarta.
 *
 * @param idAsignatura - Identificador local.
 */
export const restaurarAsignaturaEliminada = (
  idAsignatura: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    try {
      await baseDatos.runAsync(
        "UPDATE asignatura SET eliminada = 0 WHERE idAsignatura = ?",
        [idAsignatura],
      );
    } catch {
      await baseDatos.runAsync(
        "DELETE FROM asignatura WHERE idAsignatura = ?",
        [idAsignatura],
      );
    }
  });

/**
 * Descarta una asignatura que el servidor no aceptó crear, junto con las
 * operaciones pendientes que dependían de ella.
 *
 * @param idAsignatura - Identificador local.
 */
export const descartarAsignaturaNoSincronizada = (
  idAsignatura: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      await eliminarOperacionesDeHijosDeAsignatura(baseDatos, idAsignatura);
      await eliminarOperacionesDeEntidad(
        baseDatos,
        "asignatura",
        idAsignatura,
      );
      await baseDatos.runAsync(
        "DELETE FROM asignatura WHERE idAsignatura = ?",
        [idAsignatura],
      );
    });
  });
