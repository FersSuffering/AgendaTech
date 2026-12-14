const pool = require("../config/database");
const { validarRecordatorio } = require("./recordatoriosController");

// LISTAR AGENDAS DEL USUARIO
exports.listarAgendas = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;

    const [agendas] = await pool.execute(
      `SELECT idAgenda, idUsuario, nombre, estatus
       FROM agenda
       WHERE idUsuario = ?
       ORDER BY idAgenda DESC`,
      [idUsuario],
    );

    return res.json({
      mensaje: "Agendas obtenidas correctamente.",
      agendas,
    });
  } catch (error) {
    console.error("Error listando agendas:", error);

    return res.status(500).json({
      mensaje: "Error al obtener las agendas.",
    });
  }
};

// CREAR AGENDA
exports.crearAgenda = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { nombre } = req.body ?? {};

    if (typeof nombre !== "string" || !nombre.trim()) {
      return res.status(400).json({
        mensaje: "El nombre de la agenda es obligatorio.",
      });
    }

    const nombreLimpio = nombre.trim();

    if (nombreLimpio.length > 100) {
      return res.status(400).json({
        mensaje: "El nombre no puede superar los 100 caracteres.",
      });
    }

    const [existente] = await pool.execute(
      `SELECT idAgenda
       FROM agenda
       WHERE nombre = ?
       AND idUsuario = ?`,
      [nombreLimpio, idUsuario],
    );

    if (existente.length > 0) {
      return res.status(409).json({
        mensaje: "Ya existe una agenda con ese nombre.",
      });
    }

    const conexion = await pool.getConnection();
    let resultado;
    let semestre;

    try {
      await conexion.beginTransaction();

      [resultado] = await conexion.execute(
        `INSERT INTO agenda (idUsuario, nombre, estatus)
         VALUES (?, ?, 0)`,
        [idUsuario, nombreLimpio],
      );

      // Toda agenda debe tener siempre un semestre activo.
      const [insercionSemestre] = await conexion.execute(
        `INSERT INTO semestre (idAgenda, nombre, estatus)
         VALUES (?, 'Semestre 1', 1)`,
        [resultado.insertId],
      );

      // El cliente guarda el semestre inicial que crea sin conexión y necesita
      // su identificador para no duplicarlo al sincronizar.
      const [semestres] = await conexion.execute(
        `SELECT idSemestre, idAgenda, nombre, estatus, fechaInicio, fechaFin
         FROM semestre
         WHERE idSemestre = ?`,
        [insercionSemestre.insertId],
      );

      semestre = semestres[0];

      await conexion.commit();
    } catch (error) {
      await conexion.rollback();
      throw error;
    } finally {
      conexion.release();
    }

    return res.status(201).json({
      mensaje: "Agenda creada correctamente.",
      agenda: {
        idAgenda: resultado.insertId,
        idUsuario,
        nombre: nombreLimpio,
        estatus: 0,
      },
      semestre,
    });
  } catch (error) {
    console.error("Error creando agenda:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "Ya existe una agenda con ese nombre.",
      });
    }

    return res.status(500).json({
      mensaje: "Error al crear la agenda.",
    });
  }
};

// SELECCIONAR AGENDA
exports.seleccionarAgenda = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAgenda } = req.params;

    if (!Number.isInteger(Number(idAgenda)) || Number(idAgenda) <= 0) {
      return res.status(400).json({
        mensaje: "El ID de la agenda no es válido.",
      });
    }

    const conexion = await pool.getConnection();

    try {
      await conexion.beginTransaction();

      // Verificar que la agenda pertenezca al usuario
      const [agendas] = await conexion.execute(
        `SELECT idAgenda, nombre
         FROM agenda
         WHERE idAgenda = ? AND idUsuario = ?
         FOR UPDATE`,
        [idAgenda, idUsuario],
      );

      if (agendas.length === 0) {
        await conexion.rollback();

        return res.status(404).json({
          mensaje: "Agenda no encontrada.",
        });
      }

      // Desactivar las demás agendas del usuario
      await conexion.execute(
        `UPDATE agenda
         SET estatus = 0
         WHERE idUsuario = ?`,
        [idUsuario],
      );

      // Activar la agenda seleccionada
      await conexion.execute(
        `UPDATE agenda
         SET estatus = 1
         WHERE idAgenda = ? AND idUsuario = ?`,
        [idAgenda, idUsuario],
      );

      await conexion.commit();

      return res.json({
        mensaje: "Agenda seleccionada correctamente.",
        agenda: {
          idAgenda: Number(idAgenda),
          nombre: agendas[0].nombre,
          estatus: 1,
        },
      });
    } catch (error) {
      await conexion.rollback();
      throw error;
    } finally {
      conexion.release();
    }
  } catch (error) {
    console.error("Error seleccionando agenda:", error);

    return res.status(500).json({
      mensaje: "Error al seleccionar la agenda.",
    });
  }
};

// EDITAR AGENDA
exports.editarAgenda = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAgenda } = req.params;
    const { nombre } = req.body ?? {};

    if (!Number.isInteger(Number(idAgenda)) || Number(idAgenda) <= 0) {
      return res.status(400).json({
        mensaje: "El ID de la agenda no es válido.",
      });
    }

    if (typeof nombre !== "string" || !nombre.trim()) {
      return res.status(400).json({
        mensaje: "El nombre de la agenda es obligatorio.",
      });
    }

    const nombreLimpio = nombre.trim();

    if (nombreLimpio.length > 100) {
      return res.status(400).json({
        mensaje: "El nombre no puede superar los 100 caracteres.",
      });
    }

    const [agenda] = await pool.execute(
      `SELECT idAgenda
       FROM agenda
       WHERE idAgenda = ? AND idUsuario = ?`,
      [idAgenda, idUsuario],
    );

    if (agenda.length === 0) {
      return res.status(404).json({
        mensaje: "Agenda no encontrada.",
      });
    }

    await pool.execute(
      `UPDATE agenda
       SET nombre = ?
       WHERE idAgenda = ? AND idUsuario = ?`,
      [nombreLimpio, idAgenda, idUsuario],
    );

    return res.json({
      mensaje: "Agenda actualizada correctamente.",
      agenda: {
        idAgenda: Number(idAgenda),
        nombre: nombreLimpio,
      },
    });
  } catch (error) {
    console.error("Error editando agenda:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        mensaje: "Ya existe una agenda con ese nombre.",
      });
    }

    return res.status(500).json({
      mensaje: "Error al editar la agenda.",
    });
  }
};

// ELIMINAR AGENDA
exports.eliminarAgenda = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAgenda } = req.params;

    if (!Number.isInteger(Number(idAgenda)) || Number(idAgenda) <= 0) {
      return res.status(400).json({
        mensaje: "El ID de la agenda no es válido.",
      });
    }

    const conexion = await pool.getConnection();

    try {
      await conexion.beginTransaction();

      // Se bloquean TODAS las agendas del usuario: dos eliminaciones
      // simultáneas se atienden una tras otra y la regla de "al menos una
      // agenda" no se puede saltar.
      const [agendas] = await conexion.execute(
        `SELECT idAgenda, estatus
         FROM agenda
         WHERE idUsuario = ?
         ORDER BY idAgenda DESC
         FOR UPDATE`,
        [idUsuario],
      );

      const agenda = agendas.find((a) => a.idAgenda === Number(idAgenda));

      if (!agenda) {
        await conexion.rollback();

        return res.status(404).json({
          mensaje: "Agenda no encontrada.",
        });
      }

      // Evitar eliminar la última agenda del usuario
      if (agendas.length <= 1) {
        await conexion.rollback();

        return res.status(400).json({
          mensaje: "No puedes eliminar tu única agenda.",
        });
      }

      await conexion.execute(
        `DELETE FROM agenda
         WHERE idAgenda = ? AND idUsuario = ?`,
        [idAgenda, idUsuario],
      );

      // Si era la activa, el usuario no puede quedarse sin agenda activa:
      // se activa la más reciente de las que quedan.
      if (Number(agenda.estatus) === 1) {
        const reemplazo = agendas.find((a) => a.idAgenda !== Number(idAgenda));

        await conexion.execute(
          `UPDATE agenda
           SET estatus = 1
           WHERE idAgenda = ? AND idUsuario = ?`,
          [reemplazo.idAgenda, idUsuario],
        );
      }

      await conexion.commit();
    } catch (error) {
      await conexion.rollback();
      throw error;
    } finally {
      conexion.release();
    }

    return res.json({
      mensaje: "Agenda eliminada correctamente.",
    });
  } catch (error) {
    console.error("Error eliminando agenda:", error);

    return res.status(500).json({
      mensaje: "Error al eliminar la agenda.",
    });
  }
};

// OBTENER UNA AGENDA CON TODA SU JERARQUÍA (descarga de la app)
exports.obtenerAgendaCompleta = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAgenda } = req.params;

    if (!Number.isInteger(Number(idAgenda)) || Number(idAgenda) <= 0) {
      return res.status(400).json({
        mensaje: "El ID de la agenda no es válido.",
      });
    }

    const [agendas] = await pool.execute(
      `SELECT idAgenda, idUsuario, nombre, estatus
       FROM agenda
       WHERE idAgenda = ? AND idUsuario = ?`,
      [idAgenda, idUsuario],
    );

    if (agendas.length === 0) {
      return res.status(404).json({
        mensaje: "Agenda no encontrada.",
      });
    }

    const [semestres] = await pool.execute(
      `SELECT idSemestre, idAgenda, nombre, estatus, fechaInicio, fechaFin
       FROM semestre
       WHERE idAgenda = ?
       ORDER BY idSemestre`,
      [idAgenda],
    );

    const [asignaturas] = await pool.execute(
      `SELECT a.idAsignatura, a.idSemestre, a.nombre, a.color,
              a.profesor, a.aula, a.notas
       FROM asignatura a
       INNER JOIN semestre s ON s.idSemestre = a.idSemestre
       WHERE s.idAgenda = ?
       ORDER BY a.idAsignatura`,
      [idAgenda],
    );

    // CAST: el SET de días llega como texto separado por comas ("Lunes,Jueves").
    const [clases] = await pool.execute(
      `SELECT c.idClase, c.idAsignatura, CAST(c.dias AS CHAR) AS dias,
              c.horaInicio, c.horaFin, c.repeticion, c.fechaBase,
              c.aula, c.nota, c.excepciones
       FROM clase c
       INNER JOIN asignatura a ON a.idAsignatura = c.idAsignatura
       INNER JOIN semestre s ON s.idSemestre = a.idSemestre
       WHERE s.idAgenda = ?
       ORDER BY c.idClase`,
      [idAgenda],
    );

    const [tareas] = await pool.execute(
      `SELECT t.idTarea, t.idAsignatura, t.nombre, t.fechaVencimiento,
              t.horaVencimiento, t.prioridad, t.estado, t.archivado, t.vencido, t.nota
       FROM tarea t
       INNER JOIN asignatura a ON a.idAsignatura = t.idAsignatura
       INNER JOIN semestre s ON s.idSemestre = a.idSemestre
       WHERE s.idAgenda = ?
       ORDER BY t.idTarea`,
      [idAgenda],
    );

    const [examenes] = await pool.execute(
      `SELECT e.idExamen, e.idAsignatura, e.nombre, e.tipo,
              e.fechaVencimiento, e.horaVencimiento, e.prioridad,
              e.estado, e.archivado, e.vencido, e.nota
       FROM examen e
       INNER JOIN asignatura a ON a.idAsignatura = e.idAsignatura
       INNER JOIN semestre s ON s.idSemestre = a.idSemestre
       WHERE s.idAgenda = ?
       ORDER BY e.idExamen`,
      [idAgenda],
    );

    const [recordatorios] = await pool.execute(
      `SELECT idRecordatorio, idAgenda, nombre, color, repeticion,
              fechaBase, horaVencimiento, prioridad, estado, archivado, vencido, nota,
              excepciones
       FROM recordatorio
       WHERE idAgenda = ?
       ORDER BY idRecordatorio`,
      [idAgenda],
    );

    return res.json({
      mensaje: "Agenda obtenida correctamente.",
      agenda: agendas[0],
      semestres,
      asignaturas,
      clases,
      tareas,
      examenes,
      recordatorios,
    });
  } catch (error) {
    console.error("Error obteniendo la agenda completa:", error);

    return res.status(500).json({
      mensaje: "Error al obtener los datos de la agenda.",
    });
  }
};

// CREAR RECORDATORIO
exports.crearRecordatorio = async (req, res) => {
  try {
    const idUsuario = req.usuario.idUsuario;
    const { idAgenda } = req.params;

    if (!Number.isInteger(Number(idAgenda)) || Number(idAgenda) <= 0) {
      return res.status(400).json({ mensaje: "El ID de la agenda no es válido." });
    }

    const { error, datos } = validarRecordatorio(req.body);
    if (error) return res.status(400).json({ mensaje: error });

    const [agendas] = await pool.execute(
      "SELECT idAgenda FROM agenda WHERE idAgenda = ? AND idUsuario = ?",
      [idAgenda, idUsuario],
    );
    if (!agendas.length) {
      return res.status(404).json({ mensaje: "Agenda no encontrada." });
    }

    const [resultado] = await pool.execute(
      `INSERT INTO recordatorio
        (idAgenda, nombre, color, repeticion, fechaBase, horaVencimiento,
         prioridad, estado, archivado, vencido, nota, excepciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idAgenda, datos.nombre, datos.color, datos.repeticion, datos.fechaBase,
        datos.horaVencimiento, datos.prioridad, datos.estado, datos.archivado ? 1 : 0, datos.vencido ? 1 : 0, datos.nota,
        datos.excepciones,
      ],
    );

    return res.status(201).json({
      mensaje: "Recordatorio creado correctamente.",
      recordatorio: { idRecordatorio: resultado.insertId },
    });
  } catch (error) {
    console.error("Error creando recordatorio:", error);
    return res.status(500).json({ mensaje: "Error al crear el recordatorio." });
  }
};
