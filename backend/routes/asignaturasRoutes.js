const express = require("express");
const router = express.Router();

const asignaturasController = require("../controllers/asignaturasController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

const tareasController = require("../controllers/tareasController");

// Crear tarea en una asignatura
router.post("/:idAsignatura/tareas", tareasController.crearTarea);

const examenesController = require("../controllers/examenesController");

// Crear examen en una asignatura
router.post("/:idAsignatura/examenes", examenesController.crearExamen);

const clasesController = require("../controllers/clasesController");

// Crear clase en una asignatura
router.post("/:idAsignatura/clases", clasesController.crearClase);

// Editar asignatura
router.put("/:idAsignatura", asignaturasController.editarAsignatura);

// Eliminar asignatura
router.delete("/:idAsignatura", asignaturasController.eliminarAsignatura);

module.exports = router;
