const express = require("express");
const router = express.Router();

const authController = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");

// Registro
router.post("/registro", authController.registrar);

// Inicio de sesión
router.post("/login", authController.login);

// Recuperar contraseña
router.post("/recuperar", authController.recuperarPassword);

// Restablecer contraseña
router.post("/restablecer", authController.restablecerPassword);

// Verificar código de recuperación
router.post("/verificar-codigo", authController.verificarCodigoRecuperacion);

// Verificar sesión y obtener perfil
router.get("/perfil", authMiddleware, authController.obtenerPerfil);

module.exports = router;
