const pool = require("../config/database");
const { esIdValido } = require("../utils/validaciones");

const PRIORIDADES = ["Alta", "Media", "Baja", "Nula"];
const ESTADOS = ["Pendiente", "Hecho"];

/**
 * Valida el cuerpo de una tarea o un examen (comparten estos campos).
 * Crear y editar usan las mismas reglas.
 * @returns {{ error?: string, datos?: object }}
 */
const validarTarea = (cuerpo) => {
  const {
    nombre, fechaVencimiento, horaVencimiento = "23:59:00", prioridad = "Nula",
    estado = "Pendiente", archivado = false, vencido = false, nota = null,
  } = cuerpo ?? {};

  if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 150) {
    return { error: "El nombre es obligatorio y no puede superar 150 caracteres." };
  }
  if (!PRIORIDADES.includes(prioridad) || !ESTADOS.includes(estado)) {
    return { error: "La prioridad o el estado no es válido." };
  }
  if (typeof archivado !== "boolean" || typeof vencido !== "boolean") {
    return { error: "El valor de archivado o de vencido no es válido." };
  }
  if (typeof fechaVencimiento !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fechaVencimiento)) {
    return { error: "La fecha de vencimiento no es válida." };
  }
  if (typeof horaVencimiento !== "string" || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(horaVencimiento)) {
    return { error: "La hora de vencimiento no es válida." };
  }
  if (nota !== null && typeof nota !== "string") {
    return { error: "La nota no es válida." };
  }

  return {
    datos: {
      nombre: nombre.trim(),
      fechaVencimiento,
      horaVencimiento: horaVencimiento.length === 5 ? `${horaVencimiento}:00` : horaVencimiento,
      prioridad,
      estado,
      archivado,
      vencido,
      nota: nota?.trim() || null,
    },
  };
};

/**
 * Lee el `idAsignatura` opcional del cuerpo al editar (para cambiar de asignatura).
 * @returns {Promise<{ error?: {status: number, mensaje: string}, idAsignatura: number|null }>}
 */
const resolverAsignaturaNueva = async (cuerpo, idUsuario) => {
  const valor = cuerpo?.idAsignatura;
  if (valor === undefined || valor === null) return { idAsignatura: null };

  if (!esIdValido(valor)) {
    return { error: { status: 400, mensaje: "El ID de la asignatura no es válido." }, idAsignatura: null };
  }

  const [filas] = await pool.execute(
    `SELECT s.idAsignatura
     FROM asignatura s
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE s.idAsignatura = ? AND a.idUsuario = ?`,
    [valor, idUsuario],
  );
  if (!filas.length) {
    return { error: { status: 404, mensaje: "Asignatura no encontrada." }, idAsignatura: null };
  }
  return { idAsignatura: Number(valor) };
};

/** ¿La tarea pertenece a una agenda del usuario? */
const buscarTareaDelUsuario = async (idTarea, idUsuario) => {
  const [filas] = await pool.execute(
    `SELECT t.idTarea
     FROM tarea t
     INNER JOIN asignatura s ON s.idAsignatura = t.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE t.idTarea = ? AND a.idUsuario = ?`,
    [idTarea, idUsuario],
  );
  return filas.length > 0;
};

// CREAR TAREA (en una asignatura del usuario)
exports.crearTarea = async (req, res) => {
  try {
    const { idAsignatura } = req.params;

    if (!esIdValido(idAsignatura)) {
      return res.status(400).json({ mensaje: "El ID de la asignatura no es válido." });
    }

    const { error, datos } = validarTarea(req.body);
    if (error) return res.status(400).json({ mensaje: error });

    const [asignaturas] = await pool.execute(
      `SELECT s.idAsignatura
       FROM asignatura s
       INNER JOIN semestre m ON m.idSemestre = s.idSemestre
       INNER JOIN agenda a ON a.idAgenda = m.idAgenda
       WHERE s.idAsignatura = ? AND a.idUsuario = ?`,
      [idAsignatura, req.usuario.idUsuario],
    );
    if (!asignaturas.length) {
      return res.status(404).json({ mensaje: "Asignatura no encontrada." });
    }

    const [resultado] = await pool.execute(
      `INSERT INTO tarea
        (idAsignatura, nombre, fechaVencimiento, horaVencimiento, prioridad,
         estado, archivado, vencido, nota)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idAsignatura, datos.nombre, datos.fechaVencimiento, datos.horaVencimiento,
        datos.prioridad, datos.estado, datos.archivado ? 1 : 0, datos.vencido ? 1 : 0, datos.nota,
      ],
    );

    return res.status(201).json({
      mensaje: "Tarea creada correctamente.",
      tarea: { idTarea: resultado.insertId },
    });
  } catch (error) {
    console.error("Error creando tarea:", error);
    return res.status(500).json({ mensaje: "Error al crear la tarea." });
  }
};

// EDITAR TAREA (la asignatura no cambia)
exports.editarTarea = async (req, res) => {
  try {
    const { idTarea } = req.params;

    if (!esIdValido(idTarea)) {
      return res.status(400).json({ mensaje: "El ID de la tarea no es válido." });
    }

    const { error, datos } = validarTarea(req.body);
    if (error) return res.status(400).json({ mensaje: error });

    if (!(await buscarTareaDelUsuario(idTarea, req.usuario.idUsuario))) {
      return res.status(404).json({ mensaje: "Tarea no encontrada." });
    }

    const nueva = await resolverAsignaturaNueva(req.body, req.usuario.idUsuario);
    if (nueva.error) return res.status(nueva.error.status).json({ mensaje: nueva.error.mensaje });

    await pool.execute(
      `UPDATE tarea
       SET idAsignatura = COALESCE(?, idAsignatura),
           nombre = ?, fechaVencimiento = ?, horaVencimiento = ?, prioridad = ?,
           estado = ?, archivado = ?, vencido = ?, nota = ?
       WHERE idTarea = ?`,
      [
        nueva.idAsignatura, datos.nombre, datos.fechaVencimiento, datos.horaVencimiento, datos.prioridad,
        datos.estado, datos.archivado ? 1 : 0, datos.vencido ? 1 : 0, datos.nota, idTarea,
      ],
    );

    return res.json({
      mensaje: "Tarea actualizada correctamente.",
      tarea: { idTarea: Number(idTarea), idAsignatura: nueva.idAsignatura },
    });
  } catch (error) {
    console.error("Error editando tarea:", error);
    return res.status(500).json({ mensaje: "Error al editar la tarea." });
  }
};

// ELIMINAR TAREA
exports.eliminarTarea = async (req, res) => {
  try {
    const { idTarea } = req.params;

    if (!esIdValido(idTarea)) {
      return res.status(400).json({ mensaje: "El ID de la tarea no es válido." });
    }

    if (!(await buscarTareaDelUsuario(idTarea, req.usuario.idUsuario))) {
      return res.status(404).json({ mensaje: "Tarea no encontrada." });
    }

    await pool.execute("DELETE FROM tarea WHERE idTarea = ?", [idTarea]);

    return res.json({ mensaje: "Tarea eliminada correctamente." });
  } catch (error) {
    console.error("Error eliminando tarea:", error);
    return res.status(500).json({ mensaje: "Error al eliminar la tarea." });
  }
};

exports.validarTarea = validarTarea;
exports.resolverAsignaturaNueva = resolverAsignaturaNueva;
