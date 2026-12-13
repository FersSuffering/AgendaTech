const express = require("express");
const router = express.Router();

const asignaturasController = require("../controllers/asignaturasController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

const tareasController = require("../controllers/tareasController");

// Crear tarea en una asignatura
router.post("/:idAsignatura/tareas", tareasController.crearTarea);

// Editar asignatura
router.put("/:idAsignatura", asignaturasController.editarAsignatura);

// Eliminar asignatura
router.delete("/:idAsignatura", asignaturasController.eliminarAsignatura);

module.exports = router;
