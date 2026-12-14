/**
 * Repositorio local de clases. Las escrituras se guardan primero en SQLite y se
 * encolan para sincronización (Offline First). Una clase siempre pertenece a una
 * asignatura.
 */
import { ejecutarEnSerie, obtenerBaseDatos } from "@/models/database/baseDatos";
import { diasATexto, diaDeFecha, validarDatosClase, type DatosClase } from "@/models/clase";
import { agregarExcepcion, leerExcepciones } from "@/models/recurrencia";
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

/** Clase para listar: incluye el nombre y color de su asignatura y el fin de su semestre. */
export interface ClaseListada extends Clase {
  asignatura: string;
  color: string;
  /** `YYYY-MM-DD`: la clase no se repite después de esta fecha. */
  fechaFin: string;
}

export const MENSAJE_FUERA_DE_SEMESTRE = "La clase debe empezar antes de que termine su semestre.";

/** Clases de la agenda activa, ordenadas por asignatura y hora de inicio. */
export const listarClasesLocales = async (idUsuario: number): Promise<ClaseListada[]> => {
  const db = await obtenerBaseDatos();
  return db.getAllAsync<ClaseListada>(
    `SELECT c.idClase, c.idAsignatura, c.dias, c.horaInicio, c.horaFin, c.repeticion,
            c.fechaBase, c.aula, c.nota, c.excepciones,
            s.nombre AS asignatura, s.color AS color, m.fechaFin AS fechaFin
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

/** Una clase solo puede empezar antes de que termine el semestre de su asignatura. */
const validarDentroDelSemestre = async (
  db: Awaited<ReturnType<typeof obtenerBaseDatos>>,
  idAsignatura: number,
  fechaBase: string,
): Promise<void> => {
  const semestre = await db.getFirstAsync<{ fechaFin: string }>(
    `SELECT m.fechaFin FROM asignatura s
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     WHERE s.idAsignatura = ?`,
    [idAsignatura],
  );
  if (semestre && fechaBase > semestre.fechaFin) throw new Error(MENSAJE_FUERA_DE_SEMESTRE);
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
      await validarDentroDelSemestre(db, datos.idAsignatura, datos.fechaBase);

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

/** La asignatura debe existir y ser del usuario. */
const verificarAsignaturaDelUsuario = async (
  db: Awaited<ReturnType<typeof obtenerBaseDatos>>,
  idUsuario: number,
  idAsignatura: number,
): Promise<void> => {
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

const SQL_CLASE_DEL_USUARIO = `
  SELECT c.* FROM clase c
  INNER JOIN asignatura s ON s.idAsignatura = c.idAsignatura
  INNER JOIN semestre m ON m.idSemestre = s.idSemestre
  INNER JOIN agenda a ON a.idAgenda = m.idAgenda
  WHERE c.idClase = ? AND a.idUsuario = ? AND c.eliminada = 0`;

/**
 * Cambia los datos de una clase (incluida su asignatura) y la encola.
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
      await verificarAsignaturaDelUsuario(db, idUsuario, datos.idAsignatura);
      await validarDentroDelSemestre(db, datos.idAsignatura, datos.fechaBase);

      await db.runAsync(
        `UPDATE clase
         SET idAsignatura = ?, dias = ?, horaInicio = ?, horaFin = ?, repeticion = ?, fechaBase = ?, aula = ?, nota = ?
         WHERE idClase = ?`,
        [
          datos.idAsignatura, diasATexto(datos.dias), datos.horaInicio, datos.horaFin, datos.repeticion,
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

type Db = Awaited<ReturnType<typeof obtenerBaseDatos>>;

/** Pone en cola la edición de una clase (o deja que la creación pendiente la lea al enviarse). */
const encolarEdicionClase = async (db: Db, idUsuario: number, idClase: number) => {
  if (await buscarCreacionPendiente(db, "clase", idClase)) return;
  await encolarOperacion(db, {
    idUsuario, entidad: "clase", accion: "editar", idLocal: idClase, nombre: null,
  });
};

/**
 * Deja de mostrar UNA instancia de una repetición: su fecha se agrega a las
 * excepciones de la clase (la clase sigue existiendo).
 */
export const excluirInstanciaClaseLocal = (
  idUsuario: number,
  idClase: number,
  fecha: string,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();

    await db.withTransactionAsync(async () => {
      const fila = await db.getFirstAsync<FilaClase>(SQL_CLASE_DEL_USUARIO, [idClase, idUsuario]);
      if (!fila) throw new Error("Clase no encontrada.");

      await db.runAsync(
        "UPDATE clase SET excepciones = ? WHERE idClase = ?",
        [agregarExcepcion(fila.excepciones, fecha), idClase],
      );
      await encolarEdicionClase(db, idUsuario, idClase);
    });
  });

/**
 * Edita UNA sola instancia de una repetición: la instancia de `fecha` se separa
 * como una clase totalmente independiente (sin repetición, en el día de
 * `datos.fechaBase`) con los datos indicados, y `fecha` se excluye de la
 * repetición original para que no aparezca dos veces.
 *
 * @returns Identificador local de la clase nueva.
 */
export const separarInstanciaClaseLocal = (
  idUsuario: number,
  idClase: number,
  fecha: string,
  datos: DatosClase,
): Promise<number> =>
  ejecutarEnSerie(async () => {
    const dia = diaDeFecha(datos.fechaBase);
    const error = validarDatosClase({ ...datos, dias: dia ? [dia] : [] });
    if (error) throw new Error(error);

    const db = await obtenerBaseDatos();
    let idNueva = 0;

    await db.withTransactionAsync(async () => {
      const origen = await db.getFirstAsync<FilaClase>(SQL_CLASE_DEL_USUARIO, [idClase, idUsuario]);
      if (!origen) throw new Error("Clase no encontrada.");
      await verificarAsignaturaDelUsuario(db, idUsuario, datos.idAsignatura);
      await validarDentroDelSemestre(db, datos.idAsignatura, datos.fechaBase);

      const resultado = await db.runAsync(
        `INSERT INTO clase
          (idAsignatura, dias, horaInicio, horaFin, repeticion, fechaBase, aula, nota)
         VALUES (?, ?, ?, ?, 'Nula', ?, ?, ?)`,
        [
          datos.idAsignatura, dia, datos.horaInicio, datos.horaFin, datos.fechaBase,
          datos.aula?.trim() || null, datos.nota?.trim() || null,
        ],
      );
      idNueva = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario, entidad: "clase", accion: "crear", idLocal: idNueva, nombre: null,
      });

      await db.runAsync(
        "UPDATE clase SET excepciones = ? WHERE idClase = ?",
        [agregarExcepcion(origen.excepciones, fecha), idClase],
      );
      // Va después de la creación de la instancia: el servidor la recibe antes de la edición.
      await encolarEdicionClase(db, idUsuario, idClase);
    });

    return idNueva;
  });

/**
 * Elimina un día de la semana de una clase con varios días (p. ej. todos los
 * martes de una clase de lunes y martes): ese día se quita de la clase y los
 * demás siguen.
 */
export const eliminarDiaClaseLocal = (
  idUsuario: number,
  idClase: number,
  fecha: string,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    const dia = diaDeFecha(fecha);

    await db.withTransactionAsync(async () => {
      const fila = await db.getFirstAsync<FilaClase>(SQL_CLASE_DEL_USUARIO, [idClase, idUsuario]);
      if (!fila) throw new Error("Clase no encontrada.");
      const restantes = fila.dias.split(",").filter((d) => d !== dia);
      if (restantes.length === 0 || restantes.length === fila.dias.split(",").length) {
        throw new Error("La clase no tiene ese día.");
      }
      await db.runAsync("UPDATE clase SET dias = ? WHERE idClase = ?", [restantes.join(","), idClase]);
      await encolarEdicionClase(db, idUsuario, idClase);
    });
  });

/**
 * Edita un día de la semana de una clase con varios días (p. ej. todos los
 * martes): ese día pasa a una clase nueva con los datos indicados (misma
 * repetición) y se quita de la clase original; los demás días no cambian.
 *
 * @returns Identificador local de la clase nueva.
 */
export const editarDiaClaseLocal = (
  idUsuario: number,
  idClase: number,
  fecha: string,
  datos: DatosClase,
): Promise<number> =>
  ejecutarEnSerie(async () => {
    const diaOriginal = diaDeFecha(fecha);
    const fechaMovida = datos.fechaBase !== fecha;
    const diaNuevo = fechaMovida ? diaDeFecha(datos.fechaBase) : diaOriginal;
    const error = validarDatosClase({ ...datos, dias: diaNuevo ? [diaNuevo] : [] });
    if (error) throw new Error(error);

    const db = await obtenerBaseDatos();
    let idNueva = 0;

    await db.withTransactionAsync(async () => {
      const origen = await db.getFirstAsync<FilaClase>(SQL_CLASE_DEL_USUARIO, [idClase, idUsuario]);
      if (!origen) throw new Error("Clase no encontrada.");
      const restantes = origen.dias.split(",").filter((d) => d !== diaOriginal);
      if (restantes.length === 0 || restantes.length === origen.dias.split(",").length) {
        throw new Error("La clase no tiene ese día.");
      }

      const fechaBase = fechaMovida ? datos.fechaBase : origen.fechaBase;
      await verificarAsignaturaDelUsuario(db, idUsuario, datos.idAsignatura);
      await validarDentroDelSemestre(db, datos.idAsignatura, fechaBase);

      // La clase nueva conserva solo las exclusiones de ese día de la semana.
      const excepciones = leerExcepciones(origen.excepciones).filter((f) => diaDeFecha(f) === diaOriginal);

      const resultado = await db.runAsync(
        `INSERT INTO clase
          (idAsignatura, dias, horaInicio, horaFin, repeticion, fechaBase, aula, nota, excepciones)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          datos.idAsignatura, diaNuevo, datos.horaInicio, datos.horaFin, datos.repeticion, fechaBase,
          datos.aula?.trim() || null, datos.nota?.trim() || null,
          excepciones.length ? excepciones.join(",") : null,
        ],
      );
      idNueva = resultado.lastInsertRowId;

      await encolarOperacion(db, {
        idUsuario, entidad: "clase", accion: "crear", idLocal: idNueva, nombre: null,
      });

      await db.runAsync("UPDATE clase SET dias = ? WHERE idClase = ?", [restantes.join(","), idClase]);
      // Va después de la creación: el servidor recibe primero la clase nueva.
      await encolarEdicionClase(db, idUsuario, idClase);
    });

    return idNueva;
  });

/**
 * Edita TODAS las instancias de una repetición. La clase indicada recibe todos
 * los cambios. Las instancias separadas antes son independientes y no cambian.
 */
export const editarSerieClaseLocal = (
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
      await verificarAsignaturaDelUsuario(db, idUsuario, datos.idAsignatura);
      await validarDentroDelSemestre(db, datos.idAsignatura, datos.fechaBase);

      const aula = datos.aula?.trim() || null;
      const nota = datos.nota?.trim() || null;

      await db.runAsync(
        `UPDATE clase
         SET idAsignatura = ?, dias = ?, horaInicio = ?, horaFin = ?, repeticion = ?,
             fechaBase = ?, aula = ?, nota = ?
         WHERE idClase = ?`,
        [
          datos.idAsignatura, diasATexto(datos.dias), datos.horaInicio, datos.horaFin,
          datos.repeticion, datos.fechaBase, aula, nota, idClase,
        ],
      );
      await encolarEdicionClase(db, idUsuario, idClase);
    });
  });

/**
 * Elimina TODAS las instancias de una repetición. Las instancias que se separaron
 * antes son clases independientes y NO se eliminan.
 */
export const eliminarSerieClaseLocal = (idUsuario: number, idClase: number): Promise<void> =>
  eliminarClaseLocal(idUsuario, idClase);
