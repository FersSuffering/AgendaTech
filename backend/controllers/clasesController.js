const pool = require("../config/database");
const { esIdValido, esFechaValida, textoOpcional } = require("../utils/validaciones");

const DIAS = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado", "Domingo"];
const REPETICIONES = ["Nula", "Diaria", "Semanal", "Mensual", "Semestral", "Anual"];
const MAX_AULA = 50;
const MAX_NOTA = 2000;
const MAX_EXCEPCIONES = 500;
const MENSAJE_FUERA_DE_SEMESTRE = "La clase debe empezar antes de que termine su semestre.";

const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const completarHora = (hora) => (hora.length === 5 ? `${hora}:00` : hora);

/**
 * Valida el cuerpo de una clase. Los días llegan como texto separado por comas
 * ("Lunes,Miercoles") o como arreglo; se devuelven sin repetir y en orden de semana.
 * Si se manda una hora, deben mandarse ambas (igual que el esquema de la base).
 * @returns {{ error?: string, datos?: object }}
 */
const validarClase = (cuerpo) => {
  const {
    dias, horaInicio = "07:00:00", horaFin = "08:00:00", repeticion = "Semanal",
    fechaBase, aula = null, nota = null, excepciones = null,
  } = cuerpo ?? {};

  const lista = Array.isArray(dias)
    ? dias
    : typeof dias === "string" ? dias.split(",") : null;
  const limpios = lista?.map((d) => (typeof d === "string" ? d.trim() : d));

  if (!limpios || limpios.length === 0 || limpios.some((d) => !DIAS.includes(d))) {
    return { error: "Selecciona al menos un día válido." };
  }
  const diasOrdenados = DIAS.filter((d) => limpios.includes(d)).join(",");

  if (typeof horaInicio !== "string" || typeof horaFin !== "string" ||
      !REGEX_HORA.test(horaInicio) || !REGEX_HORA.test(horaFin)) {
    return { error: "La hora de inicio o de fin no es válida." };
  }
  const inicio = completarHora(horaInicio);
  const fin = completarHora(horaFin);
  if (fin <= inicio) {
    return { error: "La hora de fin debe ser posterior a la de inicio." };
  }

  if (!REPETICIONES.includes(repeticion)) {
    return { error: "La repetición no es válida." };
  }
  if (typeof fechaBase !== "string" || !esFechaValida(fechaBase)) {
    return { error: "La fecha base no es válida." };
  }

  const aulaLimpia = textoOpcional(aula, MAX_AULA);
  if (!aulaLimpia.valido) {
    return { error: `El aula no puede superar ${MAX_AULA} caracteres.` };
  }
  const notaLimpia = textoOpcional(nota, MAX_NOTA);
  if (!notaLimpia.valido) {
    return { error: `La nota no puede superar ${MAX_NOTA} caracteres.` };
  }

  // excepciones: fechas (YYYY-MM-DD) de la repetición que ya no se muestran.
  let fechasExcepcion = [];
  if (excepciones !== null && excepciones !== "") {
    fechasExcepcion = typeof excepciones === "string" ? excepciones.split(",") : null;
    if (!fechasExcepcion || fechasExcepcion.length > MAX_EXCEPCIONES ||
        fechasExcepcion.some((f) => !esFechaValida(f))) {
      return { error: "Las fechas excluidas no son válidas." };
    }
  }

  return {
    datos: {
      dias: diasOrdenados, horaInicio: inicio, horaFin: fin, repeticion,
      fechaBase, aula: aulaLimpia.valor, nota: notaLimpia.valor,
      excepciones: fechasExcepcion.length ? [...new Set(fechasExcepcion)].sort().join(",") : null,
    },
  };
};

// CREAR CLASE (en una asignatura del usuario)
exports.crearClase = async (req, res) => {
  try {
    const { idAsignatura } = req.params;

    if (!esIdValido(idAsignatura)) {
      return res.status(400).json({ mensaje: "El ID de la asignatura no es válido." });
    }

    const { error, datos } = validarClase(req.body);
    if (error) return res.status(400).json({ mensaje: error });

    const [asignaturas] = await pool.execute(
      `SELECT s.idAsignatura, m.fechaFin
       FROM asignatura s
       INNER JOIN semestre m ON m.idSemestre = s.idSemestre
       INNER JOIN agenda a ON a.idAgenda = m.idAgenda
       WHERE s.idAsignatura = ? AND a.idUsuario = ?`,
      [idAsignatura, req.usuario.idUsuario],
    );
    if (!asignaturas.length) {
      return res.status(404).json({ mensaje: "Asignatura no encontrada." });
    }

    if (datos.fechaBase > asignaturas[0].fechaFin) {
      return res.status(400).json({ mensaje: MENSAJE_FUERA_DE_SEMESTRE });
    }

    const [resultado] = await pool.execute(
      `INSERT INTO clase
        (idAsignatura, dias, horaInicio, horaFin, repeticion, fechaBase, aula, nota,
         excepciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idAsignatura, datos.dias, datos.horaInicio, datos.horaFin,
        datos.repeticion, datos.fechaBase, datos.aula, datos.nota,
        datos.excepciones,
      ],
    );

    return res.status(201).json({
      mensaje: "Clase creada correctamente.",
      clase: { idClase: resultado.insertId },
    });
  } catch (error) {
    console.error("Error creando clase:", error);
    return res.status(500).json({ mensaje: "Error al crear la clase." });
  }
};

/** Devuelve la clase (con el fin de su semestre) si pertenece al usuario, o `null`. */
const buscarClaseDelUsuario = async (idClase, idUsuario) => {
  const [filas] = await pool.execute(
    `SELECT c.idClase, m.fechaFin
     FROM clase c
     INNER JOIN asignatura s ON s.idAsignatura = c.idAsignatura
     INNER JOIN semestre m ON m.idSemestre = s.idSemestre
     INNER JOIN agenda a ON a.idAgenda = m.idAgenda
     WHERE c.idClase = ? AND a.idUsuario = ?`,
    [idClase, idUsuario],
  );
  return filas[0] ?? null;
};

// EDITAR CLASE (la asignatura no cambia)
exports.editarClase = async (req, res) => {
  try {
    const { idClase } = req.params;

    if (!esIdValido(idClase)) {
      return res.status(400).json({ mensaje: "El ID de la clase no es válido." });
    }

    const { error, datos } = validarClase(req.body);
    if (error) return res.status(400).json({ mensaje: error });

    const existente = await buscarClaseDelUsuario(idClase, req.usuario.idUsuario);
    if (!existente) {
      return res.status(404).json({ mensaje: "Clase no encontrada." });
    }

    // La asignatura se puede cambiar: debe ser del usuario. Si no se manda, se conserva.
    let fechaFin = existente.fechaFin;
    let idAsignatura = null;
    if (req.body?.idAsignatura !== undefined && req.body.idAsignatura !== null) {
      if (!esIdValido(req.body.idAsignatura)) {
        return res.status(400).json({ mensaje: "El ID de la asignatura no es válido." });
      }
      const [asignaturas] = await pool.execute(
        `SELECT s.idAsignatura, m.fechaFin
         FROM asignatura s
         INNER JOIN semestre m ON m.idSemestre = s.idSemestre
         INNER JOIN agenda a ON a.idAgenda = m.idAgenda
         WHERE s.idAsignatura = ? AND a.idUsuario = ?`,
        [req.body.idAsignatura, req.usuario.idUsuario],
      );
      if (!asignaturas.length) {
        return res.status(404).json({ mensaje: "Asignatura no encontrada." });
      }
      idAsignatura = Number(req.body.idAsignatura);
      fechaFin = asignaturas[0].fechaFin;
    }

    if (datos.fechaBase > fechaFin) {
      return res.status(400).json({ mensaje: MENSAJE_FUERA_DE_SEMESTRE });
    }

    await pool.execute(
      `UPDATE clase
       SET idAsignatura = COALESCE(?, idAsignatura),
           dias = ?, horaInicio = ?, horaFin = ?, repeticion = ?,
           fechaBase = ?, aula = ?, nota = ?, excepciones = ?
       WHERE idClase = ?`,
      [
        idAsignatura, datos.dias, datos.horaInicio, datos.horaFin, datos.repeticion,
        datos.fechaBase, datos.aula, datos.nota, datos.excepciones, idClase,
      ],
    );

    return res.json({
      mensaje: "Clase actualizada correctamente.",
      clase: { idClase: Number(idClase), idAsignatura, excepciones: datos.excepciones },
    });
  } catch (error) {
    console.error("Error editando clase:", error);
    return res.status(500).json({ mensaje: "Error al editar la clase." });
  }
};

// ELIMINAR CLASE
exports.eliminarClase = async (req, res) => {
  try {
    const { idClase } = req.params;

    if (!esIdValido(idClase)) {
      return res.status(400).json({ mensaje: "El ID de la clase no es válido." });
    }

    if (!(await buscarClaseDelUsuario(idClase, req.usuario.idUsuario))) {
      return res.status(404).json({ mensaje: "Clase no encontrada." });
    }

    await pool.execute("DELETE FROM clase WHERE idClase = ?", [idClase]);

    return res.json({ mensaje: "Clase eliminada correctamente." });
  } catch (error) {
    console.error("Error eliminando clase:", error);
    return res.status(500).json({ mensaje: "Error al eliminar la clase." });
  }
};

exports.validarClase = validarClase;
