/**
 * Repositorio local de clases. Las escrituras se guardan primero en SQLite y se
 * encolan para sincronización (Offline First). Una clase siempre pertenece a una
 * asignatura.
 */
import { ejecutarEnSerie, obtenerBaseDatos } from "@/models/database/baseDatos";
import { diasATexto, validarDatosClase, type DatosClase } from "@/models/clase";
import {
  buscarCreacionPendiente,
  encolarOperacion,
  eliminarOperacionesDeEntidad,
} from "@/models/repositories/colaSincronizacionRepository";
import type { Clase } from "@/models/jerarquia";

export interface FilaClase extends Clase {
  idServidor: number | null;
  eliminada: number;
}

/** Clase para listar: incluye el nombre y color de su asignatura. */
export interface ClaseListada extends Clase {
  asignatura: string;
  color: string;
}

/** Clases de la agenda activa, ordenadas por asignatura y hora de inicio. */
export const listarClasesLocales = async (idUsuario: number): Promise<ClaseListada[]> => {
  const db = await obtenerBaseDatos();
  return db.getAllAsync<ClaseListada>(
    `SELECT c.idClase, c.idAsignatura, c.dias, c.horaInicio, c.horaFin, c.repeticion,
            c.fechaBase, c.aula, c.nota, s.nombre AS asignatura, s.color AS color
     FROM clase c
     INNER JOIN asignatura s ON s.idAsignatura = c.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE a.idUsuario = ? AND a.estatus = 1
       AND c.eliminada = 0 AND s.eliminada = 0 AND m.eliminada = 0
     ORDER BY s.nombre COLLATE NOCASE, c.horaInicio, c.idClase`,
    [idUsuario],
  );
};

/**
 * Crea una clase en el dispositivo y la encola.
 *
 * @throws {Error} Si los datos no son válidos o la asignatura no existe.
 */
export const crearClaseLocal = (idUsuario: number, datos: DatosClase): Promise<number> =>
  ejecutarEnSerie(async () => {
    const error = validarDatosClase(datos);
    if (error) throw new Error(error);

    const db = await obtenerBaseDatos();
    let idClase = 0;

    await db.withTransactionAsync(async () => {
      const asignatura = await db.getFirstAsync<{ idAsignatura: number }>(
        `SELECT s.idAsignatura FROM asignatura s
         INNER JOIN semestre m ON m.idSemestre = s.idSemestre
         INNER JOIN agenda a ON a.idAgenda = m.idAgenda
         WHERE s.idAsignatura = ? AND a.idUsuario = ?
           AND s.eliminada = 0 AND m.eliminada = 0 AND a.eliminada = 0`,
        [datos.idAsignatura, idUsuario],
      );
      if (!asignatura) throw new Error("Asignatura no encontrada.");

      const resultado = await db.runAsync(
        `INSERT INTO clase
          (idAsignatura, dias, horaInicio, horaFin, repeticion, fechaBase, aula, nota)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          datos.idAsignatura, diasATexto(datos.dias), datos.horaInicio, datos.horaFin,
          datos.repeticion, datos.fechaBase, datos.aula?.trim() || null, datos.nota?.trim() || null,
        ],
      );
      idClase = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario, entidad: "clase", accion: "crear", idLocal: idClase, nombre: null,
      });
    });

    return idClase;
  });

const SQL_CLASE_DEL_USUARIO = `
  SELECT c.* FROM clase c
  INNER JOIN asignatura s ON s.idAsignatura = c.idAsignatura
  INNER JOIN semestre m ON m.idSemestre = s.idSemestre
  INNER JOIN agenda a ON a.idAgenda = m.idAgenda
  WHERE c.idClase = ? AND a.idUsuario = ? AND c.eliminada = 0`;

/** Una clase del usuario con su asignatura y color (para editarla). */
export const obtenerClaseListada = async (
  idUsuario: number,
  idClase: number,
): Promise<ClaseListada | null> => {
  const db = await obtenerBaseDatos();
  return db.getFirstAsync<ClaseListada>(
    `SELECT c.idClase, c.idAsignatura, c.dias, c.horaInicio, c.horaFin, c.repeticion,
            c.fechaBase, c.aula, c.nota, s.nombre AS asignatura, s.color AS color
     FROM clase c
     INNER JOIN asignatura s ON s.idAsignatura = c.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE c.idClase = ? AND a.idUsuario = ? AND c.eliminada = 0`,
    [idClase, idUsuario],
  );
};

/**
 * Cambia los datos de una clase y la encola. La asignatura no cambia.
 * Si aún no se creó en el servidor, la creación pendiente leerá los datos
 * nuevos al enviarse, así que no se agrega otra operación.
 */
export const editarClaseLocal = (
  idUsuario: number,
  idClase: number,
  datos: DatosClase,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const error = validarDatosClase(datos);
    if (error) throw new Error(error);

    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const fila = await db.getFirstAsync<FilaClase>(SQL_CLASE_DEL_USUARIO, [idClase, idUsuario]);
      if (!fila) throw new Error("Clase no encontrada.");

      await db.runAsync(
        `UPDATE clase
         SET dias = ?, horaInicio = ?, horaFin = ?, repeticion = ?, fechaBase = ?, aula = ?, nota = ?
         WHERE idClase = ?`,
        [
          diasATexto(datos.dias), datos.horaInicio, datos.horaFin, datos.repeticion,
          datos.fechaBase, datos.aula?.trim() || null, datos.nota?.trim() || null, idClase,
        ],
      );

      if (await buscarCreacionPendiente(db, "clase", idClase)) return;

      await encolarOperacion(db, {
        idUsuario, entidad: "clase", accion: "editar", idLocal: idClase, nombre: null,
      });
    });
  });

/**
 * Elimina una clase. Si el servidor aún no la conoce se borra sin más; si no,
 * se oculta y se encola la eliminación.
 */
export const eliminarClaseLocal = (idUsuario: number, idClase: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const fila = await db.getFirstAsync<FilaClase>(SQL_CLASE_DEL_USUARIO, [idClase, idUsuario]);
      if (!fila) return;

      await eliminarOperacionesDeEntidad(db, "clase", idClase);

      if (fila.idServidor === null) {
        await db.runAsync("DELETE FROM clase WHERE idClase = ?", [idClase]);
        return;
      }

      await db.runAsync("UPDATE clase SET eliminada = 1 WHERE idClase = ?", [idClase]);
      await encolarOperacion(db, {
        idUsuario, entidad: "clase", accion: "eliminar", idLocal: idClase, nombre: null,
      });
    });
  });

/** Vuelve a mostrar una clase cuya eliminación rechazó el servidor. */
export const restaurarClaseEliminada = (idClase: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("UPDATE clase SET eliminada = 0 WHERE idClase = ?", [idClase]);
  });

export const obtenerClasePorId = async (idClase: number): Promise<FilaClase | null> => {
  const db = await obtenerBaseDatos();
  return db.getFirstAsync<FilaClase>("SELECT * FROM clase WHERE idClase = ?", [idClase]);
};

export const asignarIdServidorClase = (idClase: number, idServidor: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("UPDATE clase SET idServidor = ? WHERE idClase = ?", [idServidor, idClase]);
  });

/** Identificador EN EL SERVIDOR de la asignatura de una clase (o `null` si aún no se sincroniza). */
export const obtenerAsignaturaServidorDeClase = async (idClase: number): Promise<number | null> => {
  const db = await obtenerBaseDatos();
  const fila = await db.getFirstAsync<{ idServidor: number | null }>(
    `SELECT s.idServidor FROM clase c
     INNER JOIN asignatura s ON s.idAsignatura = c.idAsignatura
     WHERE c.idClase = ?`,
    [idClase],
  );
  return fila?.idServidor ?? null;
};

/** Borra definitivamente una clase del dispositivo (p. ej. si el servidor rechazó su creación). */
export const eliminarClaseDefinitivamente = (idClase: number): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync("DELETE FROM clase WHERE idClase = ?", [idClase]);
  });
