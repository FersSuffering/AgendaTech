const express = require("express");
const router = express.Router();

const tareasController = require("../controllers/tareasController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

// Editar tarea
router.put("/:idTarea", tareasController.editarTarea);

// Eliminar tarea
router.delete("/:idTarea", tareasController.eliminarTarea);

module.exports = router;
