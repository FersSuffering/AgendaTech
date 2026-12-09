/**
 * Bloqueos de la recuperación de contraseña (tabla bloqueoRecuperacion).
 *
 * Regla 1: 3 códigos incorrectos seguidos bloquean la recuperación de ese
 * correo durante 30 minutos.
 * Regla 2: 3 solicitudes de código por correo; despues, 30 minutos de bloqueo
 * para nuevas solicitudes (ver registrarSolicitud). El contador se lleva POR CORREO (no por código),
 * así que pedir un código nuevo no lo reinicia. Funciona igual para correos
 * que no existen, de modo que no se revela qué correos están registrados.
 *
 * - Los intentos fallidos "caducan": si pasan 30 minutos sin fallar otra vez,
 *   el contador vuelve a empezar.
 * - Al bloquear, los códigos vigentes del usuario quedan invalidados.
 * - Un cambio de contraseña exitoso limpia el contador.
 */
const pool = require("../config/database");

const MAX_INTENTOS = 3;
const MAX_SOLICITUDES = 3;
const MINUTOS_BLOQUEO = 30;

/** Mensaje para el usuario cuando la recuperación está bloqueada. */
const mensajeBloqueo = (minutos) =>
  `Demasiados intentos fallidos. Por seguridad, la recuperación está bloqueada. ` +
  `Inténtalo de nuevo en ${minutos} minuto${minutos === 1 ? "" : "s"}.`;

/** Mensaje cuando se alcanzo el limite de solicitudes de codigo. */
const mensajeBloqueoSolicitudes = (minutos) =>
  `Alcanzaste el límite de solicitudes de código. ` +
  `Inténtalo de nuevo en ${minutos} minuto${minutos === 1 ? "" : "s"}.`;

/**
 * Minutos que le faltan al bloqueo de un correo (0 si no está bloqueado).
 *
 * @param {string} correo - Correo ya normalizado (minúsculas, sin espacios).
 * @returns {Promise<number>}
 */
const minutosDeBloqueo = async (correo) => {
  const [filas] = await pool.execute(
    `SELECT CEIL(TIMESTAMPDIFF(SECOND, NOW(), bloqueadoHasta) / 60) AS minutos
     FROM bloqueoRecuperacion
     WHERE correo = ? AND bloqueadoHasta > NOW()`,
    [correo],
  );

  return filas.length > 0 ? Number(filas[0].minutos) : 0;
};

/**
 * Registra un código incorrecto. Si es el tercero, bloquea el correo.
 * Se ejecuta en una transacción con la fila bloqueada para que dos intentos
 * simultáneos no se salten el límite.
 *
 * @param {string} correo - Correo ya normalizado.
 * @returns {Promise<{bloqueado: boolean, minutos?: number, restantes?: number}>}
 */
const registrarIntentoFallido = async (correo) => {
  const conexion = await pool.getConnection();

  try {
    await conexion.beginTransaction();

    await conexion.execute(
      "INSERT IGNORE INTO bloqueoRecuperacion (correo) VALUES (?)",
      [correo],
    );

    const [filas] = await conexion.execute(
      `SELECT intentos,
              (bloqueadoHasta IS NOT NULL AND bloqueadoHasta > NOW()) AS bloqueado,
              CEIL(TIMESTAMPDIFF(SECOND, NOW(), bloqueadoHasta) / 60) AS minutos,
              (ultimoIntento IS NULL
               OR ultimoIntento < DATE_SUB(NOW(), INTERVAL ${MINUTOS_BLOQUEO} MINUTE)) AS caducado
       FROM bloqueoRecuperacion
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
        `UPDATE bloqueoRecuperacion
         SET intentos = 0,
             ultimoIntento = NOW(),
             bloqueadoHasta = DATE_ADD(NOW(), INTERVAL ${MINUTOS_BLOQUEO} MINUTE)
         WHERE correo = ?`,
        [correo],
      );

      // Los códigos que estuvieran vigentes ya no sirven.
      await conexion.execute(
        `UPDATE recuperacion r
         INNER JOIN usuario u ON u.idUsuario = r.idUsuario
         SET r.usado = TRUE
         WHERE u.correo = ? AND r.usado = FALSE`,
        [correo],
      );

      await conexion.commit();
      return { bloqueado: true, minutos: MINUTOS_BLOQUEO };
    }

    await conexion.execute(
      `UPDATE bloqueoRecuperacion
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
 * Cuenta una solicitud de codigo. Se permiten 3 por correo: la 3.a se atiende
 * y a partir de ahi se bloquean las nuevas solicitudes durante 30 minutos.
 * Igual que con los intentos, el conteo caduca tras 30 minutos sin actividad.
 * Este bloqueo es independiente del de intentos: no impide escribir un codigo
 * ya recibido.
 *
 * @param {string} correo - Correo ya normalizado.
 * @returns {Promise<{permitida: boolean, minutos?: number}>}
 */
const registrarSolicitud = async (correo) => {
  const conexion = await pool.getConnection();

  try {
    await conexion.beginTransaction();

    await conexion.execute(
      "INSERT IGNORE INTO bloqueoRecuperacion (correo) VALUES (?)",
      [correo],
    );

    const [filas] = await conexion.execute(
      `SELECT solicitudes,
              (bloqueoSolicitudHasta IS NOT NULL AND bloqueoSolicitudHasta > NOW()) AS bloqueado,
              CEIL(TIMESTAMPDIFF(SECOND, NOW(), bloqueoSolicitudHasta) / 60) AS minutos,
              (ultimaSolicitud IS NULL
               OR ultimaSolicitud < DATE_SUB(NOW(), INTERVAL ${MINUTOS_BLOQUEO} MINUTE)) AS caducada
       FROM bloqueoRecuperacion
       WHERE correo = ?
       FOR UPDATE`,
      [correo],
    );

    const fila = filas[0];

    if (Number(fila.bloqueado) === 1) {
      await conexion.commit();
      return { permitida: false, minutos: Number(fila.minutos) };
    }

    const solicitudes = (Number(fila.caducada) === 1 ? 0 : fila.solicitudes) + 1;

    if (solicitudes >= MAX_SOLICITUDES) {
      await conexion.execute(
        `UPDATE bloqueoRecuperacion
         SET solicitudes = 0,
             ultimaSolicitud = NOW(),
             bloqueoSolicitudHasta = DATE_ADD(NOW(), INTERVAL ${MINUTOS_BLOQUEO} MINUTE)
         WHERE correo = ?`,
        [correo],
      );
    } else {
      await conexion.execute(
        `UPDATE bloqueoRecuperacion
         SET solicitudes = ?, ultimaSolicitud = NOW(), bloqueoSolicitudHasta = NULL
         WHERE correo = ?`,
        [solicitudes, correo],
      );
    }

    await conexion.commit();
    return { permitida: true };
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

/**
 * Borra el contador de un correo (tras cambiar la contraseña con éxito).
 *
 * @param {string} correo - Correo ya normalizado.
 */
const limpiarBloqueo = async (correo) => {
  await pool.execute("DELETE FROM bloqueoRecuperacion WHERE correo = ?", [
    correo,
  ]);
};

module.exports = {
  MAX_INTENTOS,
  MAX_SOLICITUDES,
  MINUTOS_BLOQUEO,
  mensajeBloqueo,
  mensajeBloqueoSolicitudes,
  minutosDeBloqueo,
  registrarSolicitud,
  registrarIntentoFallido,
  limpiarBloqueo,
};
