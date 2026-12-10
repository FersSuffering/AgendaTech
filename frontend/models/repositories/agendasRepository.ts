/**
 * Repositorio de agendas (capa Model, acceso a SQLite).
 *
 * Es la ÚNICA fuente de datos que usan los ViewModels: todo se lee y se
 * escribe en el dispositivo, de modo que la app funciona sin conexión.
 * Cada cambio se guarda localmente y deja una operación en la cola de
 * sincronización; el motor de sincronización la envía después al servidor.
 *
 * Reglas que antes aplicaba solo el servidor y que ahora se replican aquí
 * para poder trabajar sin conexión:
 * - No puede haber dos agendas con el mismo nombre para un usuario.
 * - Solo una agenda es la activa.
 * - No se puede eliminar la única agenda del usuario.
 */
import { esAgendaActiva, type Agenda } from "@/models/agenda";
import {
  ejecutarEnSerie,
  obtenerBaseDatos,
  type BaseDatos,
} from "@/models/database/baseDatos";
import {
  actualizarNombreOperacion,
  buscarCreacionPendiente,
  contarOperacionesPendientesEn,
  encolarOperacion,
  eliminarOperacionesDeEntidad,
  eliminarOperacionesDeHijosDeAgenda,
} from "@/models/repositories/colaSincronizacionRepository";
import { normalizarNombre } from "@/utils/texto";

/** Mensaje cuando el nombre de la agenda ya existe (igual al del servidor). */
const mensajeNombreDuplicado = "Ya existe una agenda con ese nombre.";

/** Nombre del semestre que toda agenda nueva trae activo (igual al del servidor). */
const nombreSemestreInicial = "Semestre 1";

/** Fila de la tabla `agenda` tal como la devuelve SQLite. */
interface FilaAgenda {
  idAgenda: number;
  idServidor: number | null;
  idUsuario: number;
  nombre: string;
  estatus: number;
  eliminada: number;
}

/**
 * Convierte una fila de SQLite en una `Agenda` para los ViewModels.
 *
 * @param fila - Fila de la tabla `agenda`.
 */
const aAgenda = (fila: FilaAgenda): Agenda => ({
  idAgenda: fila.idAgenda,
  idServidor: fila.idServidor,
  idUsuario: fila.idUsuario,
  nombre: fila.nombre,
  estatus: fila.estatus,
});

/**
 * Indica si el usuario ya tiene otra agenda (no eliminada) con ese nombre.
 * Se compara sin acentos ni mayúsculas, igual que lo hace MySQL, para que el
 * servidor no rechace después un nombre que la app aceptó sin conexión.
 *
 * @param baseDatos - Conexión.
 * @param idUsuario - Dueño de las agendas.
 * @param nombre - Nombre a buscar.
 * @param idAgendaExcluida - Agenda que se ignora (la que se está editando).
 */
const existeNombre = async (
  baseDatos: BaseDatos,
  idUsuario: number,
  nombre: string,
  idAgendaExcluida: number = -1,
): Promise<boolean> => {
  const objetivo = normalizarNombre(nombre);

  const filas = await baseDatos.getAllAsync<{ nombre: string }>(
    `SELECT nombre FROM agenda
     WHERE idUsuario = ? AND eliminada = 0 AND idAgenda <> ?`,
    [idUsuario, idAgendaExcluida],
  );

  return filas.some(
    (fila: { nombre: string }) => normalizarNombre(fila.nombre) === objetivo,
  );
};

/**
 * Obtiene una agenda de un usuario que no esté eliminada.
 *
 * @param baseDatos - Conexión.
 * @param idUsuario - Dueño de la agenda.
 * @param idAgenda - Identificador local.
 * @throws {Error} Si la agenda no existe.
 */
const obtenerAgendaDelUsuario = async (
  baseDatos: BaseDatos,
  idUsuario: number,
  idAgenda: number,
): Promise<FilaAgenda> => {
  const fila = await baseDatos.getFirstAsync<FilaAgenda>(
    `SELECT * FROM agenda
     WHERE idAgenda = ? AND idUsuario = ? AND eliminada = 0`,
    [idAgenda, idUsuario],
  );

  if (!fila) {
    throw new Error("Agenda no encontrada.");
  }

  return fila;
};

// ---------------------------------------------------------------------------
// LECTURA
// ---------------------------------------------------------------------------

/**
 * Lista las agendas del usuario guardadas en el dispositivo.
 * Primero van las que aún no se sincronizan (las más nuevas) y después el
 * resto, de la más reciente a la más antigua (mismo orden que el servidor).
 *
 * @param idUsuario - Dueño de las agendas.
 * @returns Agendas no eliminadas.
 */
export const listarAgendasLocales = async (
  idUsuario: number,
): Promise<Agenda[]> => {
  const baseDatos = await obtenerBaseDatos();

  const filas = await baseDatos.getAllAsync<FilaAgenda>(
    `SELECT * FROM agenda
     WHERE idUsuario = ? AND eliminada = 0
     ORDER BY (idServidor IS NULL) DESC, idServidor DESC, idAgenda DESC`,
    [idUsuario],
  );

  return filas.map(aAgenda);
};

/**
 * Busca una agenda por su identificador local (incluso si está marcada como
 * eliminada, porque el motor de sincronización aún la necesita).
 *
 * @param idAgenda - Identificador local.
 * @returns La agenda o `null`.
 */
export const obtenerAgendaPorId = async (
  idAgenda: number,
): Promise<Agenda | null> => {
  const baseDatos = await obtenerBaseDatos();

  const fila = await baseDatos.getFirstAsync<FilaAgenda>(
    "SELECT * FROM agenda WHERE idAgenda = ?",
    [idAgenda],
  );

  return fila ? aAgenda(fila) : null;
};

/**
 * Obtiene la agenda activa del usuario guardada en el dispositivo.
 *
 * @param idUsuario - Dueño de las agendas.
 * @returns La agenda activa o `null` si no hay ninguna.
 */
export const obtenerAgendaActivaLocal = async (
  idUsuario: number,
): Promise<Agenda | null> => {
  const baseDatos = await obtenerBaseDatos();

  const fila = await baseDatos.getFirstAsync<FilaAgenda>(
    `SELECT * FROM agenda
     WHERE idUsuario = ? AND eliminada = 0 AND estatus = 1
     ORDER BY idAgenda DESC
     LIMIT 1`,
    [idUsuario],
  );

  return fila ? aAgenda(fila) : null;
};

// ---------------------------------------------------------------------------
// ESCRITURA (cada cambio deja una operación en la cola de sincronización)
// ---------------------------------------------------------------------------

/**
 * Crea una agenda en el dispositivo y la encola para enviarla al servidor.
 * Igual que el servidor, toda agenda nace con un "Semestre 1" activo, creado
 * en la misma transacción.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param nombre - Nombre ya validado y sin espacios sobrantes.
 * @returns La agenda creada (con `idServidor` en `null`).
 * @throws {Error} Si el usuario ya tiene una agenda con ese nombre.
 */
export const crearAgendaLocal = (
  idUsuario: number,
  nombre: string,
): Promise<Agenda> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();
    let idAgenda = 0;

    await baseDatos.withTransactionAsync(async () => {
      if (await existeNombre(baseDatos, idUsuario, nombre)) {
        throw new Error(mensajeNombreDuplicado);
      }

      const resultado = await baseDatos.runAsync(
        "INSERT INTO agenda (idUsuario, nombre, estatus) VALUES (?, ?, 0)",
        [idUsuario, nombre],
      );

      idAgenda = resultado.lastInsertRowId;

      await baseDatos.runAsync(
        "INSERT INTO semestre (idAgenda, nombre, estatus) VALUES (?, ?, 1)",
        [idAgenda, nombreSemestreInicial],
      );

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "agenda",
        accion: "crear",
        idLocal: idAgenda,
        nombre,
      });
    });

    return (await obtenerAgendaPorId(idAgenda)) as Agenda;
  });

/**
 * Cambia el nombre de una agenda y lo encola para enviarlo al servidor.
 * Si la agenda aún no se ha creado en el servidor, solo se actualiza el nombre
 * de la operación de creación pendiente.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAgenda - Identificador local.
 * @param nombre - Nuevo nombre ya validado.
 * @throws {Error} Si la agenda no existe o el nombre ya está en uso.
 */
export const editarAgendaLocal = (
  idUsuario: number,
  idAgenda: number,
  nombre: string,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      await obtenerAgendaDelUsuario(baseDatos, idUsuario, idAgenda);

      if (await existeNombre(baseDatos, idUsuario, nombre, idAgenda)) {
        throw new Error(mensajeNombreDuplicado);
      }

      await baseDatos.runAsync(
        "UPDATE agenda SET nombre = ? WHERE idAgenda = ?",
        [nombre, idAgenda],
      );

      const creacionPendiente = await buscarCreacionPendiente(
        baseDatos,
        "agenda",
        idAgenda,
      );

      if (creacionPendiente) {
        await actualizarNombreOperacion(
          baseDatos,
          creacionPendiente.idOperacion,
          nombre,
        );
      } else {
        await encolarOperacion(baseDatos, {
          idUsuario,
          entidad: "agenda",
          accion: "editar",
          idLocal: idAgenda,
          nombre,
        });
      }
    });
  });

/**
 * Marca una agenda como la activa (y desactiva las demás) y lo encola.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAgenda - Identificador local.
 * @throws {Error} Si la agenda no existe.
 */
export const seleccionarAgendaLocal = (
  idUsuario: number,
  idAgenda: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      await obtenerAgendaDelUsuario(baseDatos, idUsuario, idAgenda);

      await baseDatos.runAsync(
        "UPDATE agenda SET estatus = 0 WHERE idUsuario = ?",
        [idUsuario],
      );

      await baseDatos.runAsync(
        "UPDATE agenda SET estatus = 1 WHERE idAgenda = ?",
        [idAgenda],
      );

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "agenda",
        accion: "seleccionar",
        idLocal: idAgenda,
      });
    });
  });

/**
 * Elimina una agenda del dispositivo y lo encola para el servidor.
 * - Si nunca se sincronizó, se borra junto con sus operaciones pendientes y
 *   no se envía nada al servidor.
 * - Si ya existe en el servidor, se marca como eliminada (se oculta) hasta que
 *   el servidor confirme la eliminación.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAgenda - Identificador local.
 * @throws {Error} Si es la única agenda del usuario.
 */
export const eliminarAgendaLocal = (
  idUsuario: number,
  idAgenda: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      const agenda = await baseDatos.getFirstAsync<FilaAgenda>(
        `SELECT * FROM agenda
         WHERE idAgenda = ? AND idUsuario = ? AND eliminada = 0`,
        [idAgenda, idUsuario],
      );

      // Ya no existe: no hay nada que hacer.
      if (!agenda) return;

      const total = await baseDatos.getFirstAsync<{ total: number }>(
        `SELECT COUNT(*) AS total FROM agenda
         WHERE idUsuario = ? AND eliminada = 0`,
        [idUsuario],
      );

      if ((total?.total ?? 0) <= 1) {
        throw new Error("No puedes eliminar tu única agenda.");
      }

      // Lo que cuelga de la agenda se borra en cascada en el servidor.
      await eliminarOperacionesDeHijosDeAgenda(baseDatos, idAgenda);

      if (agenda.idServidor === null) {
        await eliminarOperacionesDeEntidad(baseDatos, "agenda", idAgenda);
        await baseDatos.runAsync("DELETE FROM agenda WHERE idAgenda = ?", [
          idAgenda,
        ]);
        return;
      }

      await baseDatos.runAsync(
        "UPDATE agenda SET eliminada = 1 WHERE idAgenda = ?",
        [idAgenda],
      );

      await encolarOperacion(baseDatos, {
        idUsuario,
        entidad: "agenda",
        accion: "eliminar",
        idLocal: idAgenda,
        nombre: agenda.nombre,
      });
    });
  });

/**
 * Garantiza que el usuario tenga exactamente una agenda activa.
 * Si hay cero o varias, activa la primera activa (o, si no hay ninguna, la
 * primera de la lista) y encola el cambio.
 *
 * @param idUsuario - Dueño de las agendas.
 * @returns `true` si hubo que corregir el estado.
 */
export const garantizarUnaAgendaActiva = async (
  idUsuario: number,
): Promise<boolean> => {
  const agendas = await listarAgendasLocales(idUsuario);

  if (agendas.length === 0) return false;

  const activas = agendas.filter(esAgendaActiva);

  if (activas.length === 1) return false;

  const agendaCorrecta = activas[0] ?? agendas[0];

  await seleccionarAgendaLocal(idUsuario, agendaCorrecta.idAgenda);

  return true;
};

// ---------------------------------------------------------------------------
// APOYO PARA LA SINCRONIZACIÓN
// ---------------------------------------------------------------------------

/**
 * Guarda el identificador que el servidor asignó a una agenda creada sin
 * conexión y, si el servidor lo informa, el de su "Semestre 1" inicial (el que
 * se creó localmente junto con la agenda).
 *
 * @param idAgenda - Identificador local.
 * @param idServidor - Identificador asignado por el servidor a la agenda.
 * @param idSemestreServidor - Identificador asignado al semestre inicial.
 */
export const asignarIdServidor = (
  idAgenda: number,
  idServidor: number,
  idSemestreServidor: number | null = null,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      // Por seguridad, evita un choque con un duplicado local de ese id.
      await baseDatos.runAsync(
        "DELETE FROM agenda WHERE idServidor = ? AND idAgenda <> ?",
        [idServidor, idAgenda],
      );

      await baseDatos.runAsync(
        "UPDATE agenda SET idServidor = ? WHERE idAgenda = ?",
        [idServidor, idAgenda],
      );

      if (idSemestreServidor === null) return;

      await baseDatos.runAsync("DELETE FROM semestre WHERE idServidor = ?", [
        idSemestreServidor,
      ]);

      await baseDatos.runAsync(
        `UPDATE semestre SET idServidor = ?
         WHERE idSemestre = (
           SELECT idSemestre FROM semestre
           WHERE idAgenda = ? AND idServidor IS NULL
           ORDER BY idSemestre
           LIMIT 1
         )`,
        [idSemestreServidor, idAgenda],
      );
    });
  });

/**
 * Borra definitivamente una agenda del dispositivo.
 *
 * @param idAgenda - Identificador local.
 */
export const eliminarAgendaDefinitivamente = (
  idAgenda: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.runAsync("DELETE FROM agenda WHERE idAgenda = ?", [
      idAgenda,
    ]);
  });

/**
 * Vuelve a mostrar una agenda cuya eliminación rechazó el servidor.
 * Si su nombre ya lo ocupa otra agenda, la fila se descarta.
 *
 * @param idAgenda - Identificador local.
 */
export const restaurarAgendaEliminada = (idAgenda: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    try {
      await baseDatos.runAsync(
        "UPDATE agenda SET eliminada = 0 WHERE idAgenda = ?",
        [idAgenda],
      );
    } catch {
      await baseDatos.runAsync("DELETE FROM agenda WHERE idAgenda = ?", [
        idAgenda,
      ]);
    }
  });

/**
 * Descarta una agenda que el servidor no aceptó crear, junto con todas las
 * operaciones pendientes que dependían de ella.
 *
 * @param idAgenda - Identificador local.
 */
export const descartarAgendaNoSincronizada = (
  idAgenda: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.withTransactionAsync(async () => {
      await eliminarOperacionesDeHijosDeAgenda(baseDatos, idAgenda);
      await eliminarOperacionesDeEntidad(baseDatos, "agenda", idAgenda);
      await baseDatos.runAsync("DELETE FROM agenda WHERE idAgenda = ?", [
        idAgenda,
      ]);
    });
  });

/**
 * Alinea las agendas locales con la lista del servidor.
 * Solo se aplica cuando NO quedan operaciones pendientes, para no pisar
 * cambios que aún no se enviaron: se comprueba dentro de la misma transacción
 * (las escrituras van en serie), así que un cambio hecho mientras se descargaba
 * la lista nunca se pierde. El servidor es la fuente de verdad:
 * - Se actualizan nombre y estado de las agendas que ya existen (conservando
 *   su identificador local para que la interfaz no pierda referencias).
 * - Se agregan las agendas nuevas (p. ej. creadas desde otro dispositivo).
 * - Se eliminan las que el servidor ya no tiene.
 *
 * @param idUsuario - Dueño de las agendas.
 * @param agendasServidor - Lista completa devuelta por el servidor.
 * @returns `true` si se aplicó; `false` si había cambios pendientes y se omitió.
 */
export const reconciliarConServidor = (
  idUsuario: number,
  agendasServidor: Agenda[],
): Promise<boolean> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();
    let aplicada = false;

    await baseDatos.withTransactionAsync(async () => {
      if ((await contarOperacionesPendientesEn(baseDatos, idUsuario)) > 0) {
        return;
      }

      aplicada = true;

      const locales = await baseDatos.getAllAsync<FilaAgenda>(
        "SELECT * FROM agenda WHERE idUsuario = ?",
        [idUsuario],
      );

      const localesPorIdServidor = new Map<number, FilaAgenda>();
      for (const local of locales) {
        if (local.idServidor !== null) {
          localesPorIdServidor.set(local.idServidor, local);
        }
      }

      const idsServidor = new Set(agendasServidor.map((a) => a.idAgenda));

      // 1. Quitar filas de OTROS usuarios que ocupan estos idServidor (datos viejos
      //    del dispositivo, p. ej. si se recreó la base del servidor). Como
      //    idServidor es UNIQUE en toda la tabla, chocarían al insertar.
      for (const remota of agendasServidor) {
        await baseDatos.runAsync(
          "DELETE FROM agenda WHERE idServidor = ? AND idUsuario <> ?",
          [remota.idAgenda, idUsuario],
        );
      }
      
      // 2. Quitar lo que el servidor ya no tiene (y filas huérfanas sin id remoto).
      for (const local of locales) {
        if (local.idServidor === null || !idsServidor.has(local.idServidor)) {
          await baseDatos.runAsync("DELETE FROM agenda WHERE idAgenda = ?", [
            local.idAgenda,
          ]);
        }
      }

      // 3. Liberar los nombres que van a cambiar (evita choques si se intercambian).
      for (const remota of agendasServidor) {
        const local = localesPorIdServidor.get(remota.idAgenda);

        if (local && local.nombre !== remota.nombre) {
          await baseDatos.runAsync(
            "UPDATE agenda SET nombre = '__tmp__' || idAgenda WHERE idAgenda = ?",
            [local.idAgenda],
          );
        }
      }

      // 4. Actualizar las existentes e insertar las nuevas.
      for (const remota of agendasServidor) {
        const local = localesPorIdServidor.get(remota.idAgenda);
        const estatus = esAgendaActiva(remota) ? 1 : 0;

        if (local) {
          await baseDatos.runAsync(
            `UPDATE agenda SET nombre = ?, estatus = ?, eliminada = 0
             WHERE idAgenda = ?`,
            [remota.nombre, estatus, local.idAgenda],
          );
        } else {
          await baseDatos.runAsync(
            `INSERT INTO agenda (idServidor, idUsuario, nombre, estatus)
             VALUES (?, ?, ?, ?)`,
            [remota.idAgenda, idUsuario, remota.nombre, estatus],
          );
        }
      }
    });

    return aplicada;
  });
