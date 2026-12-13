const express = require("express");
const router = express.Router();

const examenesController = require("../controllers/examenesController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

// Editar examen
router.put("/:idExamen", examenesController.editarExamen);

// Eliminar examen
router.delete("/:idExamen", examenesController.eliminarExamen);

module.exports = router;
