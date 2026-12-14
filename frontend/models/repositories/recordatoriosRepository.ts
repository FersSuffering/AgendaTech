/**
 * Repositorio local de recordatorios. Las escrituras se guardan primero en
 * SQLite y se encolan para sincronización (Offline First).
 */
import { ejecutarEnSerie, obtenerBaseDatos } from "@/models/database/baseDatos";
import {
  actualizarNombreOperacion,
  buscarCreacionPendiente,
  eliminarOperacionesDeEntidad,
  encolarOperacion,
} from "@/models/repositories/colaSincronizacionRepository";
import type { Recordatorio, Repeticion, Prioridad, Estado } from "@/models/jerarquia";
import {
  agregarDiaExcluido, agregarExcepcion, numeroDiaSemana, primeraFechaDelDia,
} from "@/models/recurrencia";
import { calcularVencido } from "@/models/vencimiento";

export interface NuevoRecordatorio {
  nombre: string;
  nota: string | null;
  color: string;
  fechaBase: string;
  horaVencimiento: string;
  repeticion: Repeticion;
  prioridad: Prioridad;
  estado: Estado;
  /** Al crear es `false`; al editar, si no se indica se conserva el valor actual. */
  archivado?: boolean;
}

export interface FilaRecordatorio extends Recordatorio {
  idServidor: number | null;
  eliminada: number;
}

export const listarRecordatoriosLocales = async (
  idUsuario: number,
): Promise<Recordatorio[]> => {
  const db = await obtenerBaseDatos();
  return db.getAllAsync<Recordatorio>(
    `SELECT r.idRecordatorio, r.idAgenda, r.nombre, r.color, r.repeticion,
            r.fechaBase, r.horaVencimiento, r.prioridad, r.estado, r.archivado, r.vencido, r.nota,
            r.excepciones
     FROM recordatorio r
     INNER JOIN agenda a ON a.idAgenda = r.idAgenda
     WHERE a.idUsuario = ? AND a.estatus = 1
       AND r.eliminada = 0
     ORDER BY r.fechaBase, r.horaVencimiento, r.idRecordatorio`,
    [idUsuario],
  );
};

export const crearRecordatorioLocal = (
  idUsuario: number,
  datos: NuevoRecordatorio,
): Promise<number> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    let idRecordatorio = 0;

    await db.withTransactionAsync(async () => {
      const agenda = await db.getFirstAsync<{ idAgenda: number }>(
        `SELECT idAgenda FROM agenda
         WHERE idUsuario = ? AND estatus = 1 AND eliminada = 0 LIMIT 1`,
        [idUsuario],
      );
      if (!agenda) throw new Error("No hay una agenda activa para guardar el recordatorio.");

      const resultado = await db.runAsync(
        `INSERT INTO recordatorio
          (idAgenda, nombre, color, repeticion, fechaBase, horaVencimiento,
           prioridad, estado, archivado, vencido, nota)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          agenda.idAgenda, datos.nombre, datos.color, datos.repeticion,
          datos.fechaBase, datos.horaVencimiento, datos.prioridad, datos.estado,
          datos.archivado ? 1 : 0,
          calcularVencido(datos.estado, datos.fechaBase, datos.horaVencimiento),
          datos.nota,
        ],
      );
      idRecordatorio = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario,
        entidad: "recordatorio",
        accion: "crear",
        idLocal: idRecordatorio,
        nombre: datos.nombre,
      });
    });

    return idRecordatorio;
  });

export const obtenerRecordatorioPorId = async (
  idRecordatorio: number,
): Promise<FilaRecordatorio | null> => {
  const db = await obtenerBaseDatos();
  return db.getFirstAsync<FilaRecordatorio>(
    "SELECT * FROM recordatorio WHERE idRecordatorio = ?",
    [idRecordatorio],
  );
};

export const asignarIdServidorRecordatorio = (
  idRecordatorio: number,
  idServidor: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync(
      "UPDATE recordatorio SET idServidor = ? WHERE idRecordatorio = ?",
      [idServidor, idRecordatorio],
    );
  });

/** Obtiene un recordatorio visible (no eliminado) que pertenezca al usuario. */
const obtenerDelUsuario = async (
  db: Awaited<ReturnType<typeof obtenerBaseDatos>>,
  idUsuario: number,
  idRecordatorio: number,
): Promise<FilaRecordatorio> => {
  const fila = await db.getFirstAsync<FilaRecordatorio>(
    `SELECT r.* FROM recordatorio r
     INNER JOIN agenda a ON a.idAgenda = r.idAgenda
     WHERE r.idRecordatorio = ? AND a.idUsuario = ? AND r.eliminada = 0`,
    [idRecordatorio, idUsuario],
  );
  if (!fila) throw new Error("Recordatorio no encontrado.");
  return fila;
};

/**
 * Cambia los datos de un recordatorio y lo encola.
 * Si aún no se creó en el servidor, la creación pendiente leerá los datos
 * nuevos al enviarse, así que no se agrega otra operación.
 */
export const editarRecordatorioLocal = (
  idUsuario: number,
  idRecordatorio: number,
  datos: NuevoRecordatorio,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      await obtenerDelUsuario(db, idUsuario, idRecordatorio);

      await db.runAsync(
        `UPDATE recordatorio
         SET nombre = ?, color = ?, repeticion = ?, fechaBase = ?,
             horaVencimiento = ?, prioridad = ?, estado = ?,
             archivado = COALESCE(?, archivado), vencido = ?, nota = ?
         WHERE idRecordatorio = ?`,
        [
          datos.nombre, datos.color, datos.repeticion, datos.fechaBase,
          datos.horaVencimiento, datos.prioridad, datos.estado,
          datos.archivado === undefined ? null : datos.archivado ? 1 : 0,
          calcularVencido(datos.estado, datos.fechaBase, datos.horaVencimiento), datos.nota,
          idRecordatorio,
        ],
      );

      const creacion = await buscarCreacionPendiente(db, "recordatorio", idRecordatorio);
      if (creacion) {
        await actualizarNombreOperacion(db, creacion.idOperacion, datos.nombre);
      } else {
        await encolarOperacion(db, {
          idUsuario,
          entidad: "recordatorio",
          accion: "editar",
          idLocal: idRecordatorio,
          nombre: datos.nombre,
        });
      }
    });
  });

/** Cambia solo uno o ambos campos de estado (`estado`, `archivado`) y lo encola. */
const cambiarCamposRecordatorio = async (
  idUsuario: number,
  idRecordatorio: number,
  cambios: { estado?: Estado; archivado?: boolean },
): Promise<void> => {
  const actual = await obtenerRecordatorioPorId(idRecordatorio);
  if (!actual) throw new Error("Recordatorio no encontrado.");

  await editarRecordatorioLocal(idUsuario, idRecordatorio, {
    nombre: actual.nombre,
    nota: actual.nota,
    color: actual.color,
    fechaBase: actual.fechaBase,
    horaVencimiento: actual.horaVencimiento,
    repeticion: actual.repeticion,
    prioridad: actual.prioridad,
    estado: cambios.estado ?? actual.estado,
    archivado: cambios.archivado ?? !!actual.archivado,
  });
};

/** Cambia solo el estado (Pendiente / Hecho) y lo encola. */
export const cambiarEstadoRecordatorioLocal = (
  idUsuario: number,
  idRecordatorio: number,
  estado: Estado,
): Promise<void> => cambiarCamposRecordatorio(idUsuario, idRecordatorio, { estado });

/** Archiva o desarchiva un recordatorio (no modifica su estado) y lo encola. */
export const cambiarArchivadoRecordatorioLocal = (
  idUsuario: number,
  idRecordatorio: number,
  archivado: boolean,
): Promise<void> => cambiarCamposRecordatorio(idUsuario, idRecordatorio, { archivado });

/**
 * Elimina un recordatorio del dispositivo y lo encola.
 * - Si nunca se sincronizó, se borra con sus operaciones pendientes.
 * - Si ya existe en el servidor, se oculta hasta que el servidor confirme.
 */
export const eliminarRecordatorioLocal = (
  idUsuario: number,
  idRecordatorio: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const fila = await db.getFirstAsync<FilaRecordatorio>(
        `SELECT r.* FROM recordatorio r
         INNER JOIN agenda a ON a.idAgenda = r.idAgenda
         WHERE r.idRecordatorio = ? AND a.idUsuario = ? AND r.eliminada = 0`,
        [idRecordatorio, idUsuario],
      );
      if (!fila) return;

      if (fila.idServidor === null) {
        await eliminarOperacionesDeEntidad(db, "recordatorio", idRecordatorio);
        await db.runAsync("DELETE FROM recordatorio WHERE idRecordatorio = ?", [idRecordatorio]);
        return;
      }

      // Las ediciones pendientes ya no tienen sentido: solo se envía la eliminación.
      await eliminarOperacionesDeEntidad(db, "recordatorio", idRecordatorio);
      await db.runAsync("UPDATE recordatorio SET eliminada = 1 WHERE idRecordatorio = ?", [idRecordatorio]);
      await encolarOperacion(db, {
        idUsuario,
        entidad: "recordatorio",
        accion: "eliminar",
        idLocal: idRecordatorio,
        nombre: fila.nombre,
      });
    });
  });

/** Vuelve a mostrar un recordatorio cuya eliminación rechazó el servidor. */
export const restaurarRecordatorioEliminado = (idRecordatorio: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("UPDATE recordatorio SET eliminada = 0 WHERE idRecordatorio = ?", [idRecordatorio]);
  });

/** Borra definitivamente un recordatorio del dispositivo. */
export const eliminarRecordatorioDefinitivamente = (idRecordatorio: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("DELETE FROM recordatorio WHERE idRecordatorio = ?", [idRecordatorio]);
  });

export const obtenerAgendaServidorDeRecordatorio = async (
  idRecordatorio: number,
): Promise<number | null> => {
  const db = await obtenerBaseDatos();
  const fila = await db.getFirstAsync<{ idServidor: number | null }>(
    `SELECT a.idServidor FROM recordatorio r
     INNER JOIN agenda a ON a.idAgenda = r.idAgenda
     WHERE r.idRecordatorio = ?`,
    [idRecordatorio],
  );
  return fila?.idServidor ?? null;
};

export const eliminarRecordatorioLocalTrasRechazo = (
  idRecordatorio: number,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("DELETE FROM recordatorio WHERE idRecordatorio = ?", [idRecordatorio]);
  });

/** Pone en cola la edición de un recordatorio (o deja que la creación pendiente lo lea al enviarse). */
const encolarEdicion = async (
  db: Awaited<ReturnType<typeof obtenerBaseDatos>>,
  idUsuario: number,
  fila: Pick<FilaRecordatorio, "idRecordatorio" | "nombre">,
) => {
  if (await buscarCreacionPendiente(db, "recordatorio", fila.idRecordatorio)) return;
  await encolarOperacion(db, {
    idUsuario, entidad: "recordatorio", accion: "editar", idLocal: fila.idRecordatorio, nombre: fila.nombre,
  });
};

/**
 * Deja de mostrar UNA instancia de una repetición: su fecha se agrega a las
 * excepciones de la serie (el registro de la serie sigue existiendo).
 */
export const excluirInstanciaRecordatorioLocal = (
  idUsuario: number,
  idSerie: number,
  fecha: string,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const serie = await obtenerDelUsuario(db, idUsuario, idSerie);
      await db.runAsync(
        "UPDATE recordatorio SET excepciones = ? WHERE idRecordatorio = ?",
        [agregarExcepcion(serie.excepciones, fecha), idSerie],
      );
      await encolarEdicion(db, idUsuario, serie);
    });
  });

/**
 * Separa una instancia de una repetición como un recordatorio propio (de la
 * sin repetición) con los cambios indicados, y la excluye de la
 * serie para que no aparezca dos veces. Se usa al marcar o archivar una
 * instancia que todavía no tenía registro propio.
 *
 * @returns Identificador local del recordatorio nuevo.
 */
export const separarInstanciaRecordatorioLocal = (
  idUsuario: number,
  idSerie: number,
  fecha: string,
  cambios: { estado?: Estado; archivado?: boolean },
): Promise<number> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    let idNuevo = 0;

    await db.withTransactionAsync(async () => {
      const origen = await obtenerDelUsuario(db, idUsuario, idSerie);
      const estado = cambios.estado ?? "Pendiente";
      const resultado = await db.runAsync(
        `INSERT INTO recordatorio
          (idAgenda, nombre, color, repeticion, fechaBase, horaVencimiento,
           prioridad, estado, archivado, vencido, nota)
         VALUES (?, ?, ?, 'Nula', ?, ?, ?, ?, ?, ?, ?)`,
        [
          origen.idAgenda, origen.nombre, origen.color, fecha, origen.horaVencimiento,
          origen.prioridad, estado, cambios.archivado ? 1 : 0,
          calcularVencido(estado, fecha, origen.horaVencimiento), origen.nota,
        ],
      );
      idNuevo = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario, entidad: "recordatorio", accion: "crear", idLocal: idNuevo, nombre: origen.nombre,
      });

      await db.runAsync(
        "UPDATE recordatorio SET excepciones = ? WHERE idRecordatorio = ?",
        [agregarExcepcion(origen.excepciones, fecha), idSerie],
      );
      // Va después de la creación de la instancia: el servidor la recibe antes de la edición.
      await encolarEdicion(db, idUsuario, origen);
    });

    return idNuevo;
  });

/**
 * Elimina TODAS las instancias de una repetición. Las instancias que se separaron
 * antes (editadas o marcadas por separado) son recordatorios independientes y NO
 * se eliminan.
 */
export const eliminarSerieRecordatorioLocal = (idUsuario: number, idRecordatorio: number): Promise<void> =>
  eliminarRecordatorioLocal(idUsuario, idRecordatorio);

/**
 * Última fecha hasta la que se muestran las repeticiones: el fin del semestre
 * activo de la agenda activa (`null` si no hay).
 */
export const obtenerLimiteRepeticion = async (idUsuario: number): Promise<string | null> => {
  const db = await obtenerBaseDatos();
  const fila = await db.getFirstAsync<{ fechaFin: string }>(
    `SELECT m.fechaFin FROM semestre m
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE a.idUsuario = ? AND a.estatus = 1 AND a.eliminada = 0
       AND m.estatus = 1 AND m.eliminada = 0
     LIMIT 1`,
    [idUsuario],
  );
  return fila?.fechaFin ?? null;
};

/**
 * Edita UNA sola instancia de una repetición: la instancia de `fecha` se separa
 * como un recordatorio propio (sin repetición, en la fecha
 * de `datos.fechaBase`) con los datos indicados, y `fecha` se excluye de la
 * repetición original para que no aparezca dos veces.
 *
 * @returns Identificador local del recordatorio nuevo.
 */
export const separarEdicionRecordatorioLocal = (
  idUsuario: number,
  idSerie: number,
  fecha: string,
  datos: NuevoRecordatorio,
): Promise<number> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    let idNuevo = 0;

    await db.withTransactionAsync(async () => {
      const origen = await obtenerDelUsuario(db, idUsuario, idSerie);
      const resultado = await db.runAsync(
        `INSERT INTO recordatorio
          (idAgenda, nombre, color, repeticion, fechaBase, horaVencimiento,
           prioridad, estado, archivado, vencido, nota)
         VALUES (?, ?, ?, 'Nula', ?, ?, ?, ?, ?, ?, ?)`,
        [
          origen.idAgenda, datos.nombre, datos.color, datos.fechaBase, datos.horaVencimiento,
          datos.prioridad, datos.estado, datos.archivado ? 1 : 0,
          calcularVencido(datos.estado, datos.fechaBase, datos.horaVencimiento),
          datos.nota,
        ],
      );
      idNuevo = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario, entidad: "recordatorio", accion: "crear", idLocal: idNuevo, nombre: datos.nombre,
      });

      await db.runAsync(
        "UPDATE recordatorio SET excepciones = ? WHERE idRecordatorio = ?",
        [agregarExcepcion(origen.excepciones, fecha), idSerie],
      );
      // Va después de la creación de la instancia: el servidor la recibe antes de la edición.
      await encolarEdicion(db, idUsuario, origen);
    });

    return idNuevo;
  });

/**
 * Elimina todas las instancias de un día de la semana de una repetición diaria
 * (p. ej. todos los martes): ese día deja de mostrarse y los demás siguen.
 */
export const eliminarDiaSemanaRecordatorioLocal = (
  idUsuario: number,
  idSerie: number,
  fecha: string,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const serie = await obtenerDelUsuario(db, idUsuario, idSerie);
      await db.runAsync(
        "UPDATE recordatorio SET excepciones = ? WHERE idRecordatorio = ?",
        [agregarDiaExcluido(serie.excepciones, numeroDiaSemana(fecha)), idSerie],
      );
      await encolarEdicion(db, idUsuario, serie);
    });
  });

/**
 * Edita todas las instancias de un día de la semana de una repetición diaria
 * (p. ej. todos los sábados): ese día pasa a un recordatorio semanal nuevo con
 * los datos indicados y la repetición original deja de mostrarlo; los demás
 * días no cambian.
 *
 * @returns Identificador local del recordatorio semanal nuevo.
 */
export const editarDiaSemanaRecordatorioLocal = (
  idUsuario: number,
  idSerie: number,
  fecha: string,
  datos: NuevoRecordatorio,
): Promise<number> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    let idNuevo = 0;

    await db.withTransactionAsync(async () => {
      const origen = await obtenerDelUsuario(db, idUsuario, idSerie);
      const dia = numeroDiaSemana(fecha);
      // Si no se movió la fecha, empieza en el primer día de esa semana desde la fecha base.
      const fechaBase = datos.fechaBase === fecha ? primeraFechaDelDia(origen.fechaBase, dia) : datos.fechaBase;
      const repeticion = datos.repeticion === "Diaria" || datos.repeticion === "Nula" ? "Semanal" : datos.repeticion;

      const resultado = await db.runAsync(
        `INSERT INTO recordatorio
          (idAgenda, nombre, color, repeticion, fechaBase, horaVencimiento,
           prioridad, estado, archivado, vencido, nota)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          origen.idAgenda, datos.nombre, datos.color, repeticion, fechaBase, datos.horaVencimiento,
          datos.prioridad, datos.estado, datos.archivado ? 1 : 0,
          calcularVencido(datos.estado, fechaBase, datos.horaVencimiento),
          datos.nota,
        ],
      );
      idNuevo = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario, entidad: "recordatorio", accion: "crear", idLocal: idNuevo, nombre: datos.nombre,
      });

      await db.runAsync(
        "UPDATE recordatorio SET excepciones = ? WHERE idRecordatorio = ?",
        [agregarDiaExcluido(origen.excepciones, dia), idSerie],
      );
      // Va después de la creación: el servidor recibe primero el recordatorio nuevo.
      await encolarEdicion(db, idUsuario, origen);
    });

    return idNuevo;
  });

/**
 * Edita TODAS las instancias de una repetición. El recordatorio indicado (la
 * base de la repetición) recibe todos los cambios, salvo su estado y su
 * archivado, que son de una instancia. Las instancias que se separaron antes son
 * independientes y NO cambian.
 */
export const editarSerieRecordatorioLocal = (
  idUsuario: number,
  idRecordatorio: number,
  datos: NuevoRecordatorio,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const fila = await obtenerDelUsuario(db, idUsuario, idRecordatorio);

      if (fila.repeticion !== "Nula") {
        await db.runAsync(
          `UPDATE recordatorio
           SET nombre = ?, color = ?, repeticion = ?, fechaBase = ?,
               horaVencimiento = ?, prioridad = ?, vencido = ?, nota = ?
           WHERE idRecordatorio = ?`,
          [
            datos.nombre, datos.color, datos.repeticion, datos.fechaBase,
            datos.horaVencimiento, datos.prioridad,
            calcularVencido(fila.estado, datos.fechaBase, datos.horaVencimiento), datos.nota,
            idRecordatorio,
          ],
        );
      } else {
        await db.runAsync(
          `UPDATE recordatorio
           SET nombre = ?, color = ?, horaVencimiento = ?, prioridad = ?, vencido = ?, nota = ?
           WHERE idRecordatorio = ?`,
          [
            datos.nombre, datos.color, datos.horaVencimiento, datos.prioridad,
            calcularVencido(fila.estado, fila.fechaBase, datos.horaVencimiento), datos.nota,
            idRecordatorio,
          ],
        );
      }
      await encolarEdicion(db, idUsuario, { idRecordatorio, nombre: datos.nombre });

    });
  });
