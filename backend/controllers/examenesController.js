const pool = require("../config/database");
const { esIdValido } = require("../utils/validaciones");
const { validarTarea, resolverAsignaturaNueva } = require("./tareasController");

const TIPOS = ["Escrito", "Oral", "Practico"];

/** Valida un examen: los campos de una tarea más su tipo. */
const validarExamen = (cuerpo) => {
  const resultado = validarTarea(cuerpo);
  if (resultado.error) return resultado;

  const { tipo = "Escrito" } = cuerpo ?? {};
  if (!TIPOS.includes(tipo)) return { error: "El tipo de examen no es válido." };

  return { datos: { ...resultado.datos, tipo } };
};

/** ¿El examen pertenece a una agenda del usuario? */
const buscarExamenDelUsuario = async (idExamen, idUsuario) => {
  const [filas] = await pool.execute(
    `SELECT e.idExamen
     FROM examen e
     INNER JOIN asignatura s ON s.idAsignatura = e.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE e.idExamen = ? AND a.idUsuario = ?`,
    [idExamen, idUsuario],
  );
  return filas.length > 0;
};

// CREAR EXAMEN (en una asignatura del usuario)
exports.crearExamen = async (req, res) => {
  try {
    const { idAsignatura } = req.params;

    if (!esIdValido(idAsignatura)) {
      return res.status(400).json({ mensaje: "El ID de la asignatura no es válido." });
    }

    const { error, datos } = validarExamen(req.body);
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
      `INSERT INTO examen
        (idAsignatura, nombre, tipo, fechaVencimiento, horaVencimiento, prioridad,
         estado, archivado, vencido, nota)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idAsignatura, datos.nombre, datos.tipo, datos.fechaVencimiento, datos.horaVencimiento,
        datos.prioridad, datos.estado, datos.archivado ? 1 : 0, datos.vencido ? 1 : 0, datos.nota,
      ],
    );

    return res.status(201).json({
      mensaje: "Examen creado correctamente.",
      examen: { idExamen: resultado.insertId },
    });
  } catch (error) {
    console.error("Error creando examen:", error);
    return res.status(500).json({ mensaje: "Error al crear el examen." });
  }
};

// EDITAR EXAMEN (la asignatura no cambia)
exports.editarExamen = async (req, res) => {
  try {
    const { idExamen } = req.params;

    if (!esIdValido(idExamen)) {
      return res.status(400).json({ mensaje: "El ID del examen no es válido." });
    }

    const { error, datos } = validarExamen(req.body);
    if (error) return res.status(400).json({ mensaje: error });

    if (!(await buscarExamenDelUsuario(idExamen, req.usuario.idUsuario))) {
      return res.status(404).json({ mensaje: "Examen no encontrado." });
    }

    const nueva = await resolverAsignaturaNueva(req.body, req.usuario.idUsuario);
    if (nueva.error) return res.status(nueva.error.status).json({ mensaje: nueva.error.mensaje });

    await pool.execute(
      `UPDATE examen
       SET idAsignatura = COALESCE(?, idAsignatura),
           nombre = ?, tipo = ?, fechaVencimiento = ?, horaVencimiento = ?,
           prioridad = ?, estado = ?, archivado = ?, vencido = ?, nota = ?
       WHERE idExamen = ?`,
      [
        nueva.idAsignatura, datos.nombre, datos.tipo, datos.fechaVencimiento, datos.horaVencimiento,
        datos.prioridad, datos.estado, datos.archivado ? 1 : 0, datos.vencido ? 1 : 0, datos.nota, idExamen,
      ],
    );

    return res.json({
      mensaje: "Examen actualizado correctamente.",
      examen: { idExamen: Number(idExamen), idAsignatura: nueva.idAsignatura },
    });
  } catch (error) {
    console.error("Error editando examen:", error);
    return res.status(500).json({ mensaje: "Error al editar el examen." });
  }
};

// ELIMINAR EXAMEN
exports.eliminarExamen = async (req, res) => {
  try {
    const { idExamen } = req.params;

    if (!esIdValido(idExamen)) {
      return res.status(400).json({ mensaje: "El ID del examen no es válido." });
    }

    if (!(await buscarExamenDelUsuario(idExamen, req.usuario.idUsuario))) {
      return res.status(404).json({ mensaje: "Examen no encontrado." });
    }

    await pool.execute("DELETE FROM examen WHERE idExamen = ?", [idExamen]);

    return res.json({ mensaje: "Examen eliminado correctamente." });
  } catch (error) {
    console.error("Error eliminando examen:", error);
    return res.status(500).json({ mensaje: "Error al eliminar el examen." });
  }
};
