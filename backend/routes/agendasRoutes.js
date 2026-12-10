const express = require("express");
const router = express.Router();

const agendasController = require("../controllers/agendasController");
const semestresController = require("../controllers/semestresController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

// Listar agendas
router.get("/", agendasController.listarAgendas);

// Crear agenda
router.post("/", agendasController.crearAgenda);

// Agenda con toda su jerarquía (semestres, asignaturas, clases, tareas,
// exámenes y recordatorios) en una sola respuesta
router.get("/:idAgenda/completa", agendasController.obtenerAgendaCompleta);

// Crear recordatorio de la agenda
router.post("/:idAgenda/recordatorios", agendasController.crearRecordatorio);

// Crear semestre en una agenda
router.post("/:idAgenda/semestres", semestresController.crearSemestre);

// Controlador de selección
router.put("/:idAgenda/seleccionar", agendasController.seleccionarAgenda);

// Editar agenda
router.put("/:idAgenda", agendasController.editarAgenda);

// Eliminar agenda
router.delete("/:idAgenda", agendasController.eliminarAgenda);

module.exports = router;
