const express = require("express");
const router = express.Router();

const semestresController = require("../controllers/semestresController");
const asignaturasController = require("../controllers/asignaturasController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

// Editar semestre (nombre y fechas)
router.put("/:idSemestre", semestresController.editarSemestre);

// Seleccionar semestre (queda como el activo de su agenda)
router.put("/:idSemestre/seleccionar", semestresController.seleccionarSemestre);

// Eliminar semestre
router.delete("/:idSemestre", semestresController.eliminarSemestre);

// Crear asignatura en un semestre
router.post("/:idSemestre/asignaturas", asignaturasController.crearAsignatura);

module.exports = router;
