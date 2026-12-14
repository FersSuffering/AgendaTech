/**
 * Repositorio local de tareas. Las escrituras se guardan primero en SQLite y se
 * encolan para sincronización (Offline First). Una tarea siempre pertenece a una
 * asignatura; su color es el de esa asignatura.
 */
import { ejecutarEnSerie, obtenerBaseDatos, type BaseDatos } from "@/models/database/baseDatos";
import {
  actualizarNombreOperacion,
  buscarCreacionPendiente,
  eliminarOperacionesDeEntidad,
  encolarOperacion,
} from "@/models/repositories/colaSincronizacionRepository";
import type { Estado, Prioridad, Tarea } from "@/models/jerarquia";
import { calcularVencido } from "@/models/vencimiento";

export interface NuevaTarea {
  /** Identificador LOCAL de la asignatura (al editar se puede cambiar). */
  idAsignatura: number;
  nombre: string;
  nota: string | null;
  fechaVencimiento: string;
  horaVencimiento: string;
  prioridad: Prioridad;
  estado: Estado;
  /** Al crear es `false`; al editar, si no se indica se conserva el valor actual. */
  archivado?: boolean;
}

export interface FilaTarea extends Tarea {
  idServidor: number | null;
  eliminada: number;
}

/** Tarea para listar: incluye el nombre y color de su asignatura. */
export interface TareaListada extends Tarea {
  asignatura: string;
  color: string;
}

export const listarTareasLocales = async (idUsuario: number): Promise<TareaListada[]> => {
  const db = await obtenerBaseDatos();
  return db.getAllAsync<TareaListada>(
    `SELECT t.idTarea, t.idAsignatura, t.nombre, t.fechaVencimiento, t.horaVencimiento,
            t.prioridad, t.estado, t.archivado, t.vencido, t.nota,
            s.nombre AS asignatura, s.color AS color
     FROM tarea t
     INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE a.idUsuario = ? AND a.estatus = 1
       AND t.eliminada = 0 AND s.eliminada = 0 AND m.eliminada = 0
     ORDER BY t.fechaVencimiento, t.horaVencimiento, t.idTarea`,
    [idUsuario],
  );
};

/** Asignatura de la agenda activa en la que se puede crear una tarea. */
export interface AsignaturaElegible {
  idAsignatura: number;
  nombre: string;
  color: string;
  semestre: string;
}

/**
 * Asignaturas del semestre ACTIVO de la agenda activa, para elegir a cuál
 * pertenece una tarea, un examen o una clase.
 */
export const listarAsignaturasElegibles = async (idUsuario: number): Promise<AsignaturaElegible[]> => {
  const db = await obtenerBaseDatos();
  return db.getAllAsync<AsignaturaElegible>(
    `SELECT s.idAsignatura, s.nombre, s.color, m.nombre AS semestre
     FROM asignatura s
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE a.idUsuario = ? AND a.estatus = 1
       AND s.eliminada = 0 AND m.eliminada = 0 AND m.estatus = 1
     ORDER BY s.nombre COLLATE NOCASE`,
    [idUsuario],
  );
};

/**
 * Una asignatura del usuario, sea o no del semestre activo. Sirve para seguir
 * mostrando en el selector la que ya tiene un elemento que se edita.
 */
export const obtenerAsignaturaElegible = async (
  idUsuario: number,
  idAsignatura: number,
): Promise<AsignaturaElegible | null> => {
  const db = await obtenerBaseDatos();
  return db.getFirstAsync<AsignaturaElegible>(
    `SELECT s.idAsignatura, s.nombre, s.color, m.nombre AS semestre
     FROM asignatura s
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE s.idAsignatura = ? AND a.idUsuario = ? AND s.eliminada = 0`,
    [idAsignatura, idUsuario],
  );
};

/** La asignatura debe existir y ser del usuario. */
const verificarAsignatura = async (db: BaseDatos, idUsuario: number, idAsignatura: number) => {
  const fila = await db.getFirstAsync<{ idAsignatura: number }>(
    `SELECT s.idAsignatura FROM asignatura s
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE s.idAsignatura = ? AND a.idUsuario = ?
       AND s.eliminada = 0 AND m.eliminada = 0 AND a.eliminada = 0`,
    [idAsignatura, idUsuario],
  );
  if (!fila) throw new Error("Asignatura no encontrada.");
};

export const crearTareaLocal = (idUsuario: number, datos: NuevaTarea): Promise<number> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    let idTarea = 0;

    await db.withTransactionAsync(async () => {
      await verificarAsignatura(db, idUsuario, datos.idAsignatura);

      const resultado = await db.runAsync(
        `INSERT INTO tarea
          (idAsignatura, nombre, fechaVencimiento, horaVencimiento, prioridad,
           estado, archivado, vencido, nota)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          datos.idAsignatura, datos.nombre, datos.fechaVencimiento, datos.horaVencimiento,
          datos.prioridad, datos.estado, datos.archivado ? 1 : 0,
          calcularVencido(datos.estado, datos.fechaVencimiento, datos.horaVencimiento), datos.nota,
        ],
      );
      idTarea = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario, entidad: "tarea", accion: "crear", idLocal: idTarea, nombre: datos.nombre,
      });
    });

    return idTarea;
  });

export const obtenerTareaPorId = async (idTarea: number): Promise<FilaTarea | null> => {
  const db = await obtenerBaseDatos();
  return db.getFirstAsync<FilaTarea>("SELECT * FROM tarea WHERE idTarea = ?", [idTarea]);
};

export const asignarIdServidorTarea = (idTarea: number, idServidor: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("UPDATE tarea SET idServidor = ? WHERE idTarea = ?", [idServidor, idTarea]);
  });

/** Identificador EN EL SERVIDOR de la asignatura de una tarea (o `null` si aún no se sincroniza). */
export const obtenerAsignaturaServidorDeTarea = async (idTarea: number): Promise<number | null> => {
  const db = await obtenerBaseDatos();
  const fila = await db.getFirstAsync<{ idServidor: number | null }>(
    `SELECT s.idServidor FROM tarea t
     INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
     WHERE t.idTarea = ?`,
    [idTarea],
  );
  return fila?.idServidor ?? null;
};

/** Obtiene una tarea visible (no eliminada) que pertenezca al usuario. */
const obtenerDelUsuario = async (db: BaseDatos, idUsuario: number, idTarea: number): Promise<FilaTarea> => {
  const fila = await db.getFirstAsync<FilaTarea>(
    `SELECT t.* FROM tarea t
     INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE t.idTarea = ? AND a.idUsuario = ? AND t.eliminada = 0`,
    [idTarea, idUsuario],
  );
  if (!fila) throw new Error("Tarea no encontrada.");
  return fila;
};

/**
 * Cambia los datos de una tarea (incluida su asignatura) y la encola.
 * Si aún no se creó en el servidor, la creación pendiente leerá los datos
 * nuevos al enviarse, así que no se agrega otra operación.
 */
export const editarTareaLocal = (
  idUsuario: number,
  idTarea: number,
  datos: NuevaTarea,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      await obtenerDelUsuario(db, idUsuario, idTarea);
      await verificarAsignatura(db, idUsuario, datos.idAsignatura);

      await db.runAsync(
        `UPDATE tarea
         SET idAsignatura = ?, nombre = ?, fechaVencimiento = ?, horaVencimiento = ?, prioridad = ?,
             estado = ?, archivado = COALESCE(?, archivado), vencido = ?, nota = ?
         WHERE idTarea = ?`,
        [
          datos.idAsignatura, datos.nombre, datos.fechaVencimiento, datos.horaVencimiento, datos.prioridad,
          datos.estado, datos.archivado === undefined ? null : datos.archivado ? 1 : 0,
          calcularVencido(datos.estado, datos.fechaVencimiento, datos.horaVencimiento),
          datos.nota, idTarea,
        ],
      );

      const creacion = await buscarCreacionPendiente(db, "tarea", idTarea);
      if (creacion) {
        await actualizarNombreOperacion(db, creacion.idOperacion, datos.nombre);
      } else {
        await encolarOperacion(db, {
          idUsuario, entidad: "tarea", accion: "editar", idLocal: idTarea, nombre: datos.nombre,
        });
      }
    });
  });

const cambiarCamposTarea = async (
  idUsuario: number,
  idTarea: number,
  cambios: { estado?: Estado; archivado?: boolean },
): Promise<void> => {
  const actual = await obtenerTareaPorId(idTarea);
  if (!actual) throw new Error("Tarea no encontrada.");

  await editarTareaLocal(idUsuario, idTarea, {
    idAsignatura: actual.idAsignatura,
    nombre: actual.nombre,
    nota: actual.nota,
    fechaVencimiento: actual.fechaVencimiento,
    horaVencimiento: actual.horaVencimiento,
    prioridad: actual.prioridad,
    estado: cambios.estado ?? actual.estado,
    archivado: cambios.archivado ?? !!actual.archivado,
  });
};

/** Cambia solo el estado (Pendiente / Hecho) y lo encola. */
export const cambiarEstadoTareaLocal = (idUsuario: number, idTarea: number, estado: Estado) =>
  cambiarCamposTarea(idUsuario, idTarea, { estado });

/** Archiva o desarchiva una tarea (no modifica su estado) y lo encola. */
export const cambiarArchivadoTareaLocal = (idUsuario: number, idTarea: number, archivado: boolean) =>
  cambiarCamposTarea(idUsuario, idTarea, { archivado });

/**
 * Elimina una tarea del dispositivo y la encola.
 * - Si nunca se sincronizó, se borra con sus operaciones pendientes.
 * - Si ya existe en el servidor, se oculta hasta que el servidor confirme.
 */
export const eliminarTareaLocal = (idUsuario: number, idTarea: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const fila = await db.getFirstAsync<FilaTarea>(
        `SELECT t.* FROM tarea t
         INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
         INNER JOIN semestre m ON m.idSemestre = s.idSemestre
         INNER JOIN agenda a ON a.idAgenda = m.idAgenda
         WHERE t.idTarea = ? AND a.idUsuario = ? AND t.eliminada = 0`,
        [idTarea, idUsuario],
      );
      if (!fila) return;

      await eliminarOperacionesDeEntidad(db, "tarea", idTarea);

      if (fila.idServidor === null) {
        await db.runAsync("DELETE FROM tarea WHERE idTarea = ?", [idTarea]);
        return;
      }

      await db.runAsync("UPDATE tarea SET eliminada = 1 WHERE idTarea = ?", [idTarea]);
      await encolarOperacion(db, {
        idUsuario, entidad: "tarea", accion: "eliminar", idLocal: idTarea, nombre: fila.nombre,
      });
    });
  });

/** Vuelve a mostrar una tarea cuya eliminación rechazó el servidor. */
export const restaurarTareaEliminada = (idTarea: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("UPDATE tarea SET eliminada = 0 WHERE idTarea = ?", [idTarea]);
  });

/** Borra definitivamente una tarea del dispositivo. */
export const eliminarTareaDefinitivamente = (idTarea: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("DELETE FROM tarea WHERE idTarea = ?", [idTarea]);
  });
