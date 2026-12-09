/**
 * Bloqueo del inicio de sesión (tabla bloqueoLogin).
 *
 * Regla: 3 inicios de sesión fallidos para un mismo correo bloquean los
 * siguientes intentos durante 60 minutos.
 *
 * - Se cuenta POR CORREO, exista o no el usuario, para no revelar qué correos
 *   están registrados.
 * - El contador caduca: si pasan 60 minutos sin fallar otra vez, vuelve a empezar.
 * - Un inicio de sesión correcto borra el contador.
 * - Mientras el correo está bloqueado ni siquiera se comprueba la contraseña.
 */
const pool = require("../config/database");

const MAX_INTENTOS = 3;
const MINUTOS_BLOQUEO = 60;

/** Mensaje para el usuario cuando el inicio de sesión está bloqueado. */
const mensajeBloqueoLogin = (minutos) =>
  `Demasiados intentos fallidos. Por seguridad, el inicio de sesión está bloqueado. ` +
  `Inténtalo de nuevo en ${minutos} minuto${minutos === 1 ? "" : "s"}.`;

/**
 * Minutos que le faltan al bloqueo de un correo (0 si no está bloqueado).
 *
 * @param {string} correo - Correo ya normalizado (minúsculas, sin espacios).
 * @returns {Promise<number>}
 */
const minutosDeBloqueoLogin = async (correo) => {
  const [filas] = await pool.execute(
    `SELECT CEIL(TIMESTAMPDIFF(SECOND, NOW(), bloqueadoHasta) / 60) AS minutos
     FROM bloqueoLogin
     WHERE correo = ? AND bloqueadoHasta > NOW()`,
    [correo],
  );

  return filas.length > 0 ? Number(filas[0].minutos) : 0;
};

/**
 * Registra un inicio de sesión fallido. Si es el tercero, bloquea el correo.
 * Se ejecuta en una transacción con la fila bloqueada para que dos intentos
 * simultáneos no se salten el límite.
 *
 * @param {string} correo - Correo ya normalizado.
 * @returns {Promise<{bloqueado: boolean, minutos?: number, restantes?: number}>}
 */
const registrarLoginFallido = async (correo) => {
  const conexion = await pool.getConnection();

  try {
    await conexion.beginTransaction();

    await conexion.execute(
      "INSERT IGNORE INTO bloqueoLogin (correo) VALUES (?)",
      [correo],
    );

    const [filas] = await conexion.execute(
      `SELECT intentos,
              (bloqueadoHasta IS NOT NULL AND bloqueadoHasta > NOW()) AS bloqueado,
              CEIL(TIMESTAMPDIFF(SECOND, NOW(), bloqueadoHasta) / 60) AS minutos,
              (ultimoIntento IS NULL
               OR ultimoIntento < DATE_SUB(NOW(), INTERVAL ${MINUTOS_BLOQUEO} MINUTE)) AS caducado
       FROM bloqueoLogin
       WHERE correo = ?
       FOR UPDATE`,
      [correo],
    );

    const fila = filas[0];

    // Ya estaba bloqueado: no se suma nada.
    if (Number(fila.bloqueado) === 1) {
      await conexion.commit();
      return { bloqueado: true, minutos: Number(fila.minutos) };
    }

    const intentos = (Number(fila.caducado) === 1 ? 0 : fila.intentos) + 1;

    if (intentos >= MAX_INTENTOS) {
      await conexion.execute(
        `UPDATE bloqueoLogin
         SET intentos = 0,
             ultimoIntento = NOW(),
             bloqueadoHasta = DATE_ADD(NOW(), INTERVAL ${MINUTOS_BLOQUEO} MINUTE)
         WHERE correo = ?`,
        [correo],
      );

      await conexion.commit();
      return { bloqueado: true, minutos: MINUTOS_BLOQUEO };
    }

    await conexion.execute(
      `UPDATE bloqueoLogin
       SET intentos = ?, ultimoIntento = NOW(), bloqueadoHasta = NULL
       WHERE correo = ?`,
      [intentos, correo],
    );

    await conexion.commit();
    return { bloqueado: false, restantes: MAX_INTENTOS - intentos };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

/**
 * Borra el contador de un correo (tras iniciar sesión correctamente).
 *
 * @param {string} correo - Correo ya normalizado.
 */
const limpiarBloqueoLogin = async (correo) => {
  await pool.execute("DELETE FROM bloqueoLogin WHERE correo = ?", [correo]);
};

module.exports = {
  MAX_INTENTOS,
  MINUTOS_BLOQUEO,
  mensajeBloqueoLogin,
  minutosDeBloqueoLogin,
  registrarLoginFallido,
  limpiarBloqueoLogin,
};
