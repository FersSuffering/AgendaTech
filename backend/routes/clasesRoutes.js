const express = require("express");
const router = express.Router();

const clasesController = require("../controllers/clasesController");
const verificarToken = require("../middleware/authMiddleware");

router.use(verificarToken);

// Editar clase
router.put("/:idClase", clasesController.editarClase);

// Eliminar clase
router.delete("/:idClase", clasesController.eliminarClase);

module.exports = router;
