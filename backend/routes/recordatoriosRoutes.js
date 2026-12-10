const express = require("express");
const router = express.Router();

const recordatoriosController = require("../controllers/recordatoriosController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

// Editar recordatorio
router.put("/:idRecordatorio", recordatoriosController.editarRecordatorio);

// Eliminar recordatorio
router.delete("/:idRecordatorio", recordatoriosController.eliminarRecordatorio);

module.exports = router;
