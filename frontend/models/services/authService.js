/**
 * Servicio de autenticación (capa Model).
 *
 * Se comunica con la API de autenticación y administra el token de sesión
 * guardado de forma segura en el dispositivo.
 */
import * as SecureStore from "expo-secure-store";
import { ErrorApi } from "./errorApi";
import { fetchConTiempoLimite } from "./http";
import { URL_BASE_API } from "../../constants/api";

/** URL base de la API de autenticación. */
const urlApiAuth = `${URL_BASE_API}/api/auth`;

/** Clave con la que se guarda el token en el almacenamiento seguro. */
const claveToken = "agendaToken";

/** Tiempo máximo (ms) para verificar la sesión al abrir la app sin bloquearla si no hay red. */
const tiempoEsperaPerfilMs = 5000;

/**
 * Guarda el token de sesión en el almacenamiento seguro.
 *
 * @param {string} token - Token JWT recibido del servidor.
 * @returns {Promise<void>}
 */
const guardarToken = async (token) => {
  await SecureStore.setItemAsync(claveToken, token);
};

/**
 * Obtiene el token de sesión guardado.
 *
 * @returns {Promise<string | null>} El token, o `null` si no hay sesión.
 */
export const obtenerToken = async () => {
  return await SecureStore.getItemAsync(claveToken);
};

/**
 * Cierra la sesión eliminando el token guardado.
 *
 * @returns {Promise<void>}
 */
export const cerrarSesion = async () => {
  await SecureStore.deleteItemAsync(claveToken);
};

/**
 * Inicia sesión y guarda el token recibido.
 *
 * @param {string} correo - Correo electrónico del usuario.
 * @param {string} password - Contraseña del usuario.
 * @returns {Promise<any>} Respuesta del servidor.
 * @throws {Error} Si las credenciales son incorrectas o falla la petición.
 */
export const iniciarSesion = async (correo, password) => {
  const response = await fetch(`${urlApiAuth}/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      correo,
      password,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al iniciar sesión.", response.status);
  }

  await guardarToken(data.token);

  return data;
};

/**
 * Registra un nuevo usuario.
 *
 * @param {string} nombre - Nombre completo.
 * @param {string} correo - Correo electrónico.
 * @param {string} password - Contraseña.
 * @returns {Promise<any>} Respuesta del servidor (incluye `usuario`).
 * @throws {Error} Si el registro falla.
 */
export const registrarUsuario = async (nombre, correo, password) => {
  const response = await fetch(`${urlApiAuth}/registro`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      nombre,
      correo,
      password,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al registrarse.", response.status);
  }

  return data;
};

/**
 * Solicita el envío de un código de recuperación al correo del usuario.
 *
 * @param {string} correo - Correo electrónico de la cuenta.
 * @returns {Promise<any>} Respuesta del servidor.
 * @throws {Error} Si no se puede enviar el código.
 */
export const recuperarPassword = async (correo) => {
  const response = await fetch(`${urlApiAuth}/recuperar`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ correo }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al enviar el código.", response.status);
  }

  return data;
};

/**
 * Verifica que el código de recuperación sea correcto y no haya expirado.
 *
 * @param {string} correo - Correo electrónico de la cuenta.
 * @param {string} codigo - Código de 6 dígitos recibido por correo.
 * @returns {Promise<any>} Respuesta del servidor.
 * @throws {Error} Si el código es incorrecto o expiró.
 */
export const verificarCodigoRecuperacion = async (correo, codigo) => {
  const response = await fetch(`${urlApiAuth}/verificar-codigo`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      correo,
      codigo,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Código incorrecto o expirado.", response.status);
  }

  return data;
};

/**
 * Cambia la contraseña de la cuenta usando un código de recuperación válido.
 *
 * @param {string} correo - Correo electrónico de la cuenta.
 * @param {string} codigo - Código de recuperación verificado.
 * @param {string} nuevaPassword - Nueva contraseña.
 * @returns {Promise<any>} Respuesta del servidor (puede incluir `mensaje`).
 * @throws {Error} Si no se puede cambiar la contraseña.
 */
export const restablecerPassword = async (correo, codigo, nuevaPassword) => {
  const response = await fetch(`${urlApiAuth}/restablecer`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      correo,
      codigo,
      nuevaPassword,
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new ErrorApi(data.mensaje || "Error al cambiar contraseña.", response.status);
  }

  return data;
};

/**
 * Obtiene el perfil del usuario con sesión activa.
 *
 * El token solo se elimina cuando el servidor confirma que la sesión ya no es
 * válida (401, 403 o 404). Si no hay conexión o el servidor falla (5xx), el
 * token se conserva para poder seguir trabajando sin conexión.
 *
 * @returns {Promise<any>} Datos del usuario autenticado.
 * @throws {ErrorApi} Si no hay sesión activa (401) o el servidor rechaza la petición.
 * @throws {Error} Si no se pudo contactar al servidor (sin conexión o tiempo agotado).
 */
export const obtenerPerfil = async () => {
  const token = await obtenerToken();

  if (!token) {
    throw new ErrorApi("No existe una sesión activa.", 401);
  }

  const response = await fetchConTiempoLimite(
    `${urlApiAuth}/perfil`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    tiempoEsperaPerfilMs,
  );

  const data = await response.json();

  if (!response.ok) {
    if ([401, 403, 404].includes(response.status)) {
      await cerrarSesion();
    }
    throw new ErrorApi(data.mensaje || "Sesión inválida.", response.status);
  }

  return data.usuario;
};
