const pool = require("../config/database");
const { esFechaValida } = require("../utils/validaciones");

const REPETICIONES = ["Nula", "Diaria", "Semanal", "Mensual", "Semestral", "Anual"];
const PRIORIDADES = ["Alta", "Media", "Baja", "Nula"];
const ESTADOS = ["Pendiente", "Hecho"];
const MAX_EXCEPCIONES = 500;

const esIdValido = (id) => Number.isInteger(Number(id)) && Number(id) > 0;

/**
 * Valida el cuerpo de un recordatorio (crear y editar usan las mismas reglas).
 * @returns {{ error?: string, datos?: object }}
 */
const validarRecordatorio = (cuerpo) => {
  const {
    nombre, color, repeticion = "Nula", fechaBase,
    horaVencimiento = "23:59:00", prioridad = "Nula", estado = "Pendiente", archivado = false, vencido = false, nota = null,
    excepciones = null,
  } = cuerpo ?? {};

  if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 150) {
    return { error: "El nombre es obligatorio y no puede superar 150 caracteres." };
  }
  if (typeof color !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(color)) {
    return { error: "Selecciona un color válido." };
  }
  if (!REPETICIONES.includes(repeticion) || !PRIORIDADES.includes(prioridad) || !ESTADOS.includes(estado)) {
    return { error: "La repetición, prioridad o estado no es válido." };
  }
  if (typeof archivado !== "boolean" || typeof vencido !== "boolean") {
    return { error: "El valor de archivado o de vencido no es válido." };
  }
  if (typeof fechaBase !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fechaBase)) {
    return { error: "La fecha base no es válida." };
  }
  if (typeof horaVencimiento !== "string" || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(horaVencimiento)) {
    return { error: "La hora de vencimiento no es válida." };
  }
  if (nota !== null && typeof nota !== "string") {
    return { error: "La nota no es válida." };
  }

  // excepciones: fechas (YYYY-MM-DD) de la repetición que ya no se muestran y días de
  // la semana excluidos (`dia:1` lunes ... `dia:7` domingo).
  let fechasExcepcion = [];
  if (excepciones !== null && excepciones !== "") {
    fechasExcepcion = typeof excepciones === "string" ? excepciones.split(",") : null;
    if (!fechasExcepcion || fechasExcepcion.some((f) => !esFechaValida(f) && !/^dia:[1-7]$/.test(f)) || fechasExcepcion.length > MAX_EXCEPCIONES) {
      return { error: "Las fechas excluidas no son válidas." };
    }
  }

  return {
    datos: {
      excepciones: fechasExcepcion.length ? [...new Set(fechasExcepcion)].sort().join(",") : null,
      nombre: nombre.trim(),
      color,
      repeticion,
      fechaBase,
      horaVencimiento: horaVencimiento.length === 5 ? `${horaVencimiento}:00` : horaVencimiento,
      prioridad,
      estado,
      archivado,
      vencido,
      nota: nota?.trim() || null,
    },
  };
};

/** Busca un recordatorio que pertenezca a una agenda del usuario. */
const buscarRecordatorioDelUsuario = async (idRecordatorio, idUsuario) => {
  const [filas] = await pool.execute(
    `SELECT r.idRecordatorio
     FROM recordatorio r
     INNER JOIN agenda a ON a.idAgenda = r.idAgenda
     WHERE r.idRecordatorio = ? AND a.idUsuario = ?`,
    [idRecordatorio, idUsuario],
  );
  return filas.length > 0;
};

// EDITAR RECORDATORIO
exports.editarRecordatorio = async (req, res) => {
  try {
    const { idRecordatorio } = req.params;

    if (!esIdValido(idRecordatorio)) {
      return res.status(400).json({ mensaje: "El ID del recordatorio no es válido." });
    }

    const { error, datos } = validarRecordatorio(req.body);
    if (error) return res.status(400).json({ mensaje: error });

    if (!(await buscarRecordatorioDelUsuario(idRecordatorio, req.usuario.idUsuario))) {
      return res.status(404).json({ mensaje: "Recordatorio no encontrado." });
    }

    await pool.execute(
      `UPDATE recordatorio
       SET nombre = ?, color = ?, repeticion = ?, fechaBase = ?,
           horaVencimiento = ?, prioridad = ?, estado = ?, archivado = ?, vencido = ?, nota = ?,
           excepciones = ?
       WHERE idRecordatorio = ?`,
      [
        datos.nombre, datos.color, datos.repeticion, datos.fechaBase,
        datos.horaVencimiento, datos.prioridad, datos.estado, datos.archivado ? 1 : 0, datos.vencido ? 1 : 0, datos.nota,
        datos.excepciones,
        idRecordatorio,
      ],
    );

    return res.json({
      mensaje: "Recordatorio actualizado correctamente.",
      recordatorio: { idRecordatorio: Number(idRecordatorio) },
    });
  } catch (error) {
    console.error("Error editando recordatorio:", error);
    return res.status(500).json({ mensaje: "Error al editar el recordatorio." });
  }
};

// ELIMINAR RECORDATORIO
exports.eliminarRecordatorio = async (req, res) => {
  try {
    const { idRecordatorio } = req.params;

    if (!esIdValido(idRecordatorio)) {
      return res.status(400).json({ mensaje: "El ID del recordatorio no es válido." });
    }

    if (!(await buscarRecordatorioDelUsuario(idRecordatorio, req.usuario.idUsuario))) {
      return res.status(404).json({ mensaje: "Recordatorio no encontrado." });
    }

    await pool.execute("DELETE FROM recordatorio WHERE idRecordatorio = ?", [idRecordatorio]);

    return res.json({ mensaje: "Recordatorio eliminado correctamente." });
  } catch (error) {
    console.error("Error eliminando recordatorio:", error);
    return res.status(500).json({ mensaje: "Error al eliminar el recordatorio." });
  }
};

exports.validarRecordatorio = validarRecordatorio;
