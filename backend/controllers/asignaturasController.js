const pool = require("../config/database");
const {
  esIdValido,
  esColorValido,
  textoOpcional,
} = require("../utils/validaciones");

const COLUMNAS_ASIGNATURA =
  "idAsignatura, idSemestre, nombre, color, profesor, aula, notas";

const MAX_NOMBRE = 100;
const MAX_PROFESOR = 100;
const MAX_AULA = 50;
const MAX_NOTAS = 2000;

/**
 * Valida y limpia los datos de una asignatura.
 *
 * @param {object} cuerpo - req.body.
 * @returns {{error?: string, datos?: object}}
 */
const validarDatos = (cuerpo) => {
  const { nombre, color, profesor, aula, notas } = cuerpo ?? {};

  if (typeof nombre !== "string" || !nombre.trim()) {
    return { error: "El nombre de la asignatura es obligatorio." };
  }

  if (nombre.trim().length > MAX_NOMBRE) {
    return {
      error: `El nombre no puede superar los ${MAX_NOMBRE} caracteres.`,
    };
  }

  if (!esColorValido(color)) {
    return { error: "El color debe tener formato #RRGGBB." };
  }

  const profesorLimpio = textoOpcional(profesor, MAX_PROFESOR);
  const aulaLimpia = textoOpcional(aula, MAX_AULA);
  const notasLimpias = textoOpcional(notas, MAX_NOTAS);

  if (!profesorLimpio.valido) {
    return {
      error: `El profesor no puede superar los ${MAX_PROFESOR} caracteres.`,
    };
  }

  if (!aulaLimpia.valido) {
    return { error: `El aula no puede superar los ${MAX_AULA} caracteres.` };
  }

  if (!notasLimpias.valido) {
    return {
      error: `Las notas no pueden superar los ${MAX_NOTAS} caracteres.`,
    };
  }

  return {
    datos: {
      nombre: nombre.trim(),
      color: color.toUpperCase(),
      profesor: profesorLimpio.valor,
      aula: aulaLimpia.valor,
      notas: notasLimpias.valor,
    },
  };
};

/**
 * Busca una asignatura que pertenezca al usuario.
 *
 * @returns {Promise<object|undefined>} La asignatura o `undefined`.
 */
const buscarAsignaturaDelUsuario = async (idAsignatura, idUsuario) => {
  const [filas] = await pool.execute(
    `SELECT a.idAsignatura
     FROM asignatura a
     INNER JOIN semestre s ON s.idSemestre = a.idSemestre
     INNER JOIN agenda g ON g.idAgenda = s.idAgenda
     WHERE a.idAsignatura = ? AND g.idUsuario = ?`,
    [idAsignatura, idUsuario],
  );

  return filas[0];
};

/**
 * Lee una asignatura por su identificador.
 *
 * @returns {Promise<object>} La asignatura.
 */
const leerAsignatura = async (idAsignatura) => {
  const [filas] = await pool.execute(
    `SELECT ${COLUMNAS_ASIGNATURA} FROM asignatura WHERE idAsignatura = ?`,
    [idAsignatura],
  );

  return filas[0];
};

const mensajeDuplicada =
  "Ya existe una asignatura con ese nombre en este semestre.";

// CREAR ASIGNATURA (en un semestre del usuario)
exports.crearAsignatura = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idSemestre } = req.params;

    if (!esIdValido(idSemestre)) {
      return res.status(400).json({
        mensaje: "El ID del semestre no es válido.",
      });
    }

    const { error, datos } = validarDatos(req.body);

    if (error) {
      return res.status(400).json({ mensaje: error });
    }

    const [semestres] = await pool.execute(
      `SELECT s.idSemestre
       FROM semestre s
       INNER JOIN agenda a ON a.idAgenda = s.idAgenda
       WHERE s.idSemestre = ? AND a.idUsuario = ?`,
      [idSemestre, idUsuario],
    );

    if (semestres.length === 0) {
      return res.status(404).json({ mensaje: "Semestre no encontrado." });
    }

    const [resultado] = await pool.execute(
      `INSERT INTO asignatura (idSemestre, nombre, color, profesor, aula, notas)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        idSemestre,
        datos.nombre,
        datos.color,
        datos.profesor,
        datos.aula,
        datos.notas,
      ],
    );

    return res.status(201).json({
      mensaje: "Asignatura creada correctamente.",
      asignatura: await leerAsignatura(resultado.insertId),
    });
  } catch (error) {
    console.error("Error creando asignatura:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ mensaje: mensajeDuplicada });
    }

    return res.status(500).json({
      mensaje: "Error al crear la asignatura.",
    });
  }
};

// EDITAR ASIGNATURA
exports.editarAsignatura = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAsignatura } = req.params;

    if (!esIdValido(idAsignatura)) {
      return res.status(400).json({
        mensaje: "El ID de la asignatura no es válido.",
      });
    }

    const { error, datos } = validarDatos(req.body);

    if (error) {
      return res.status(400).json({ mensaje: error });
    }

    if (!(await buscarAsignaturaDelUsuario(idAsignatura, idUsuario))) {
      return res.status(404).json({ mensaje: "Asignatura no encontrada." });
    }

    await pool.execute(
      `UPDATE asignatura
       SET nombre = ?, color = ?, profesor = ?, aula = ?, notas = ?
       WHERE idAsignatura = ?`,
      [
        datos.nombre,
        datos.color,
        datos.profesor,
        datos.aula,
        datos.notas,
        idAsignatura,
      ],
    );

    return res.json({
      mensaje: "Asignatura actualizada correctamente.",
      asignatura: await leerAsignatura(idAsignatura),
    });
  } catch (error) {
    console.error("Error editando asignatura:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ mensaje: mensajeDuplicada });
    }

    return res.status(500).json({
      mensaje: "Error al editar la asignatura.",
    });
  }
};

// ELIMINAR ASIGNATURA (se borran en cascada sus clases, tareas y exámenes)
exports.eliminarAsignatura = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAsignatura } = req.params;

    if (!esIdValido(idAsignatura)) {
      return res.status(400).json({
        mensaje: "El ID de la asignatura no es válido.",
      });
    }

    if (!(await buscarAsignaturaDelUsuario(idAsignatura, idUsuario))) {
      return res.status(404).json({ mensaje: "Asignatura no encontrada." });
    }

    await pool.execute("DELETE FROM asignatura WHERE idAsignatura = ?", [
      idAsignatura,
    ]);

    return res.json({ mensaje: "Asignatura eliminada correctamente." });
  } catch (error) {
    console.error("Error eliminando asignatura:", error);

    return res.status(500).json({
      mensaje: "Error al eliminar la asignatura.",
    });
  }
};
