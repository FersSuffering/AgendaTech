const express = require("express");
const router = express.Router();

const asignaturasController = require("../controllers/asignaturasController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

// Editar asignatura
router.put("/:idAsignatura", asignaturasController.editarAsignatura);

// Eliminar asignatura
router.delete("/:idAsignatura", asignaturasController.eliminarAsignatura);

module.exports = router;
