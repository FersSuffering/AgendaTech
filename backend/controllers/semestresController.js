const pool = require("../config/database");
const { esIdValido, esFechaValida } = require("../utils/validaciones");

const COLUMNAS_SEMESTRE =
  "idSemestre, idAgenda, nombre, estatus, fechaInicio, fechaFin";

const MAX_NOMBRE = 20;

/**
 * Valida nombre y fechas del cuerpo de la petición.
 *
 * @param {object} cuerpo - req.body.
 * @param {boolean} fechasObligatorias - Si faltan las fechas es un error.
 * @returns {{error?: string, nombre?: string, fechas?: {inicio: string, fin: string}|null}}
 */
const validarDatos = (cuerpo, fechasObligatorias) => {
  const { nombre, fechaInicio, fechaFin } = cuerpo ?? {};

  if (typeof nombre !== "string" || !nombre.trim()) {
    return { error: "El nombre del semestre es obligatorio." };
  }

  const nombreLimpio = nombre.trim();

  if (nombreLimpio.length > MAX_NOMBRE) {
    return {
      error: `El nombre no puede superar los ${MAX_NOMBRE} caracteres.`,
    };
  }

  const hayInicio = fechaInicio !== undefined && fechaInicio !== null;
  const hayFin = fechaFin !== undefined && fechaFin !== null;

  if (!hayInicio && !hayFin && !fechasObligatorias) {
    return { nombre: nombreLimpio, fechas: null };
  }

  if (!esFechaValida(fechaInicio) || !esFechaValida(fechaFin)) {
    return {
      error: "Las fechas deben ser válidas y tener formato AAAA-MM-DD.",
    };
  }

  // AAAA-MM-DD se puede comparar como texto.
  if (fechaFin <= fechaInicio) {
    return { error: "La fecha de fin debe ser posterior a la de inicio." };
  }

  return {
    nombre: nombreLimpio,
    fechas: { inicio: fechaInicio, fin: fechaFin },
  };
};

/**
 * Responde a los errores de MySQL que tienen un mensaje propio.
 *
 * @returns {boolean} `true` si ya respondió.
 */
const responderErrorConocido = (error, res) => {
  if (error.code === "ER_DUP_ENTRY") {
    res.status(409).json({
      mensaje: "Ya existe un semestre con ese nombre en esta agenda.",
    });
    return true;
  }

  if (error.code === "ER_CHECK_CONSTRAINT_VIOLATED") {
    res.status(400).json({
      mensaje: "La fecha de fin debe ser posterior a la de inicio.",
    });
    return true;
  }

  return false;
};

/**
 * Busca un semestre que pertenezca al usuario.
 *
 * @param {object} ejecutor - Pool o conexión con `execute`.
 * @returns {Promise<object|undefined>} El semestre o `undefined`.
 */
const buscarSemestreDelUsuario = async (ejecutor, idSemestre, idUsuario) => {
  const [filas] = await ejecutor.execute(
    `SELECT s.idSemestre, s.idAgenda
     FROM semestre s
     INNER JOIN agenda a ON a.idAgenda = s.idAgenda
     WHERE s.idSemestre = ? AND a.idUsuario = ?`,
    [idSemestre, idUsuario],
  );

  return filas[0];
};

/**
 * Lee un semestre por su identificador.
 *
 * @returns {Promise<object>} El semestre.
 */
const leerSemestre = async (ejecutor, idSemestre) => {
  const [filas] = await ejecutor.execute(
    `SELECT ${COLUMNAS_SEMESTRE} FROM semestre WHERE idSemestre = ?`,
    [idSemestre],
  );

  return filas[0];
};

// CREAR SEMESTRE (nace inactivo: la agenda ya tiene uno activo)
exports.crearSemestre = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAgenda } = req.params;

    if (!esIdValido(idAgenda)) {
      return res.status(400).json({
        mensaje: "El ID de la agenda no es válido.",
      });
    }

    const datos = validarDatos(req.body, false);

    if (datos.error) {
      return res.status(400).json({ mensaje: datos.error });
    }

    const [agendas] = await pool.execute(
      "SELECT idAgenda FROM agenda WHERE idAgenda = ? AND idUsuario = ?",
      [idAgenda, idUsuario],
    );

    if (agendas.length === 0) {
      return res.status(404).json({ mensaje: "Agenda no encontrada." });
    }

    // Sin fechas, la base usa sus valores por defecto (hoy y 6 meses después).
    const [resultado] = datos.fechas
      ? await pool.execute(
          `INSERT INTO semestre (idAgenda, nombre, estatus, fechaInicio, fechaFin)
           VALUES (?, ?, 0, ?, ?)`,
          [idAgenda, datos.nombre, datos.fechas.inicio, datos.fechas.fin],
        )
      : await pool.execute(
          `INSERT INTO semestre (idAgenda, nombre, estatus)
           VALUES (?, ?, 0)`,
          [idAgenda, datos.nombre],
        );

    return res.status(201).json({
      mensaje: "Semestre creado correctamente.",
      semestre: await leerSemestre(pool, resultado.insertId),
    });
  } catch (error) {
    console.error("Error creando semestre:", error);

    if (responderErrorConocido(error, res)) return;

    return res.status(500).json({ mensaje: "Error al crear el semestre." });
  }
};

// EDITAR SEMESTRE (nombre y fechas)
exports.editarSemestre = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idSemestre } = req.params;

    if (!esIdValido(idSemestre)) {
      return res.status(400).json({
        mensaje: "El ID del semestre no es válido.",
      });
    }

    const datos = validarDatos(req.body, true);

    if (datos.error) {
      return res.status(400).json({ mensaje: datos.error });
    }

    const semestre = await buscarSemestreDelUsuario(
      pool,
      idSemestre,
      idUsuario,
    );

    if (!semestre) {
      return res.status(404).json({ mensaje: "Semestre no encontrado." });
    }

    await pool.execute(
      `UPDATE semestre
       SET nombre = ?, fechaInicio = ?, fechaFin = ?
       WHERE idSemestre = ?`,
      [datos.nombre, datos.fechas.inicio, datos.fechas.fin, idSemestre],
    );

    return res.json({
      mensaje: "Semestre actualizado correctamente.",
      semestre: await leerSemestre(pool, idSemestre),
    });
  } catch (error) {
    console.error("Error editando semestre:", error);

    if (responderErrorConocido(error, res)) return;

    return res.status(500).json({ mensaje: "Error al editar el semestre." });
  }
};

// SELECCIONAR SEMESTRE (queda como el único activo de su agenda)
exports.seleccionarSemestre = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idSemestre } = req.params;

    if (!esIdValido(idSemestre)) {
      return res.status(400).json({
        mensaje: "El ID del semestre no es válido.",
      });
    }

    const conexion = await pool.getConnection();

    try {
      await conexion.beginTransaction();

      const semestre = await buscarSemestreDelUsuario(
        conexion,
        idSemestre,
        idUsuario,
      );

      if (!semestre) {
        await conexion.rollback();

        return res.status(404).json({ mensaje: "Semestre no encontrado." });
      }

      // Se bloquean los semestres de la agenda para que dos selecciones
      // simultáneas no choquen con el índice de "un solo activo".
      await conexion.execute(
        "SELECT idSemestre FROM semestre WHERE idAgenda = ? FOR UPDATE",
        [semestre.idAgenda],
      );

      await conexion.execute(
        "UPDATE semestre SET estatus = 0 WHERE idAgenda = ?",
        [semestre.idAgenda],
      );

      await conexion.execute(
        "UPDATE semestre SET estatus = 1 WHERE idSemestre = ?",
        [idSemestre],
      );

      await conexion.commit();

      return res.json({
        mensaje: "Semestre seleccionado correctamente.",
        semestre: await leerSemestre(pool, idSemestre),
      });
    } catch (error) {
      await conexion.rollback();
      throw error;
    } finally {
      conexion.release();
    }
  } catch (error) {
    console.error("Error seleccionando semestre:", error);

    return res.status(500).json({
      mensaje: "Error al seleccionar el semestre.",
    });
  }
};

// ELIMINAR SEMESTRE (siempre debe quedar uno, y uno activo)
exports.eliminarSemestre = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idSemestre } = req.params;

    if (!esIdValido(idSemestre)) {
      return res.status(400).json({
        mensaje: "El ID del semestre no es válido.",
      });
    }

    const conexion = await pool.getConnection();

    try {
      await conexion.beginTransaction();

      const semestre = await buscarSemestreDelUsuario(
        conexion,
        idSemestre,
        idUsuario,
      );

      if (!semestre) {
        await conexion.rollback();

        return res.status(404).json({ mensaje: "Semestre no encontrado." });
      }

      // Se bloquean TODOS los semestres de la agenda: dos eliminaciones
      // simultáneas se atienden una tras otra y no se puede dejar la agenda
      // sin semestres.
      const [semestres] = await conexion.execute(
        `SELECT idSemestre, estatus
         FROM semestre
         WHERE idAgenda = ?
         ORDER BY idSemestre DESC
         FOR UPDATE`,
        [semestre.idAgenda],
      );

      if (semestres.length <= 1) {
        await conexion.rollback();

        return res.status(400).json({
          mensaje: "No puedes eliminar tu único semestre.",
        });
      }

      const actual = semestres.find((s) => s.idSemestre === Number(idSemestre));

      await conexion.execute("DELETE FROM semestre WHERE idSemestre = ?", [
        idSemestre,
      ]);

      // Si era el activo, se activa el más reciente de los que quedan.
      if (Number(actual.estatus) === 1) {
        const reemplazo = semestres.find(
          (s) => s.idSemestre !== Number(idSemestre),
        );

        await conexion.execute(
          "UPDATE semestre SET estatus = 1 WHERE idSemestre = ?",
          [reemplazo.idSemestre],
        );
      }

      await conexion.commit();

      return res.json({ mensaje: "Semestre eliminado correctamente." });
    } catch (error) {
      await conexion.rollback();
      throw error;
    } finally {
      conexion.release();
    }
  } catch (error) {
    console.error("Error eliminando semestre:", error);

    return res.status(500).json({
      mensaje: "Error al eliminar el semestre.",
    });
  }
};
