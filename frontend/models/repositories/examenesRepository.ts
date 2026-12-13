/**
 * Repositorio local de exámenes. Las escrituras se guardan primero en SQLite y se
 * encolan para sincronización (Offline First). Un examen siempre pertenece a una
 * asignatura; su color es el de esa asignatura. Todavía no se pueden crear
 * exámenes desde la app: aquí solo se listan, editan, archivan y eliminan.
 */
import { ejecutarEnSerie, obtenerBaseDatos, type BaseDatos } from "@/models/database/baseDatos";
import {
  actualizarNombreOperacion,
  buscarCreacionPendiente,
  eliminarOperacionesDeEntidad,
  encolarOperacion,
} from "@/models/repositories/colaSincronizacionRepository";
import type { Estado, Examen, Prioridad, TipoExamen } from "@/models/jerarquia";

export interface NuevoExamen {
  /** Identificador LOCAL de la asignatura. Al editar no cambia (se ignora). */
  idAsignatura: number;
  nombre: string;
  /** Si no se indica se conserva el actual. */
  tipo?: TipoExamen;
  nota: string | null;
  fechaVencimiento: string;
  horaVencimiento: string;
  prioridad: Prioridad;
  estado: Estado;
  /** Si no se indica se conserva el valor actual. */
  archivado?: boolean;
}

export interface FilaExamen extends Examen {
  idServidor: number | null;
  eliminada: number;
}

/** Examen para listar: incluye el nombre y color de su asignatura. */
export interface ExamenListado extends Examen {
  asignatura: string;
  color: string;
}

export const listarExamenesLocales = async (idUsuario: number): Promise<ExamenListado[]> => {
  const db = await obtenerBaseDatos();
  return db.getAllAsync<ExamenListado>(
    `SELECT t.idExamen, t.idAsignatura, t.nombre, t.tipo, t.fechaVencimiento, t.horaVencimiento,
            t.prioridad, t.estado, t.archivado, t.nota,
            s.nombre AS asignatura, s.color AS color
     FROM examen t
     INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE a.idUsuario = ? AND a.estatus = 1
       AND t.eliminada = 0 AND s.eliminada = 0 AND m.eliminada = 0
     ORDER BY t.fechaVencimiento, t.horaVencimiento, t.idExamen`,
    [idUsuario],
  );
};

export const obtenerExamenPorId = async (idExamen: number): Promise<FilaExamen | null> => {
  const db = await obtenerBaseDatos();
  return db.getFirstAsync<FilaExamen>("SELECT * FROM examen WHERE idExamen = ?", [idExamen]);
};

/** Obtiene un examen visible (no eliminado) que pertenezca al usuario. */
const obtenerDelUsuario = async (db: BaseDatos, idUsuario: number, idExamen: number): Promise<FilaExamen> => {
  const fila = await db.getFirstAsync<FilaExamen>(
    `SELECT t.* FROM examen t
     INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE t.idExamen = ? AND a.idUsuario = ? AND t.eliminada = 0`,
    [idExamen, idUsuario],
  );
  if (!fila) throw new Error("Examen no encontrado.");
  return fila;
};

/**
 * Cambia los datos de un examen y la encola. La asignatura no cambia.
 * Si aún no se creó en el servidor, la creación pendiente leerá los datos
 * nuevos al enviarse, así que no se agrega otra operación.
 */
export const editarExamenLocal = (
  idUsuario: number,
  idExamen: number,
  datos: NuevoExamen,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      await obtenerDelUsuario(db, idUsuario, idExamen);

      await db.runAsync(
        `UPDATE examen
         SET nombre = ?, tipo = COALESCE(?, tipo), fechaVencimiento = ?, horaVencimiento = ?, prioridad = ?,
             estado = ?, archivado = COALESCE(?, archivado), nota = ?
         WHERE idExamen = ?`,
        [
          datos.nombre, datos.tipo ?? null, datos.fechaVencimiento, datos.horaVencimiento, datos.prioridad,
          datos.estado, datos.archivado === undefined ? null : datos.archivado ? 1 : 0,
          datos.nota, idExamen,
        ],
      );

      const creacion = await buscarCreacionPendiente(db, "examen", idExamen);
      if (creacion) {
        await actualizarNombreOperacion(db, creacion.idOperacion, datos.nombre);
      } else {
        await encolarOperacion(db, {
          idUsuario, entidad: "examen", accion: "editar", idLocal: idExamen, nombre: datos.nombre,
        });
      }
    });
  });

const cambiarCamposExamen = async (
  idUsuario: number,
  idExamen: number,
  cambios: { estado?: Estado; archivado?: boolean },
): Promise<void> => {
  const actual = await obtenerExamenPorId(idExamen);
  if (!actual) throw new Error("Examen no encontrado.");

  await editarExamenLocal(idUsuario, idExamen, {
    idAsignatura: actual.idAsignatura,
    nombre: actual.nombre,
    tipo: actual.tipo,
    nota: actual.nota,
    fechaVencimiento: actual.fechaVencimiento,
    horaVencimiento: actual.horaVencimiento,
    prioridad: actual.prioridad,
    estado: cambios.estado ?? actual.estado,
    archivado: cambios.archivado ?? !!actual.archivado,
  });
};

/** Cambia solo el estado (Pendiente / Hecho) y lo encola. */
export const cambiarEstadoExamenLocal = (idUsuario: number, idExamen: number, estado: Estado) =>
  cambiarCamposExamen(idUsuario, idExamen, { estado });

/** Archiva o desarchiva un examen (no modifica su estado) y lo encola. */
export const cambiarArchivadoExamenLocal = (idUsuario: number, idExamen: number, archivado: boolean) =>
  cambiarCamposExamen(idUsuario, idExamen, { archivado });

/**
 * Elimina un examen del dispositivo y la encola.
 * - Si nunca se sincronizó, se borra con sus operaciones pendientes.
 * - Si ya existe en el servidor, se oculta hasta que el servidor confirme.
 */
export const eliminarExamenLocal = (idUsuario: number, idExamen: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const fila = await db.getFirstAsync<FilaExamen>(
        `SELECT t.* FROM examen t
         INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
         INNER JOIN semestre m ON m.idSemestre = s.idSemestre
         INNER JOIN agenda a ON a.idAgenda = m.idAgenda
         WHERE t.idExamen = ? AND a.idUsuario = ? AND t.eliminada = 0`,
        [idExamen, idUsuario],
      );
      if (!fila) return;

      await eliminarOperacionesDeEntidad(db, "examen", idExamen);

      if (fila.idServidor === null) {
        await db.runAsync("DELETE FROM examen WHERE idExamen = ?", [idExamen]);
        return;
      }

      await db.runAsync("UPDATE examen SET eliminada = 1 WHERE idExamen = ?", [idExamen]);
      await encolarOperacion(db, {
        idUsuario, entidad: "examen", accion: "eliminar", idLocal: idExamen, nombre: fila.nombre,
      });
    });
  });

/** Vuelve a mostrar un examen cuya eliminación rechazó el servidor. */
export const restaurarExamenEliminado = (idExamen: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("UPDATE examen SET eliminada = 0 WHERE idExamen = ?", [idExamen]);
  });

/** Borra definitivamente un examen del dispositivo. */
export const eliminarExamenDefinitivamente = (idExamen: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("DELETE FROM examen WHERE idExamen = ?", [idExamen]);
  });
