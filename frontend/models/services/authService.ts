/**
 * Servicio de autenticación (capa Model).
 *
 * Se comunica con la API de autenticación y administra el token de sesión
 * guardado de forma segura en el dispositivo.
 */
import * as SecureStore from "expo-secure-store";
import type { PerfilUsuario } from "@/models/usuario";
import { ErrorApi, esErrorApi } from "./errorApi";
import { solicitarJson } from "./http";
import { URL_BASE_API } from "../../constants/api";

/** URL base de la API de autenticación. */
const urlApiAuth = `${URL_BASE_API}/api/auth`;

/** Clave con la que se guarda el token en el almacenamiento seguro. */
const claveToken = "agendaToken";

/** Tiempo máximo (ms) para verificar la sesión al abrir la app sin bloquearla si no hay red. */
const tiempoEsperaPerfilMs = 5000;

/** Respuesta del servidor al iniciar sesión. */
interface RespuestaLogin {
  mensaje: string;
  token: string;
  usuario: PerfilUsuario;
}

/** Respuesta del servidor al registrar un usuario. */
interface RespuestaRegistro {
  mensaje: string;
  usuario: PerfilUsuario;
}

/** Respuesta genérica con un mensaje. */
interface RespuestaMensaje {
  mensaje?: string;
}

/**
 * Guarda el token de sesión en el almacenamiento seguro.
 *
 * @param token - Token JWT recibido del servidor.
 */
const guardarToken = async (token: string): Promise<void> => {
  await SecureStore.setItemAsync(claveToken, token);
};

/**
 * Hace una petición POST con cuerpo JSON a la API de autenticación.
 *
 * @param ruta - Ruta dentro de `/api/auth` (por ejemplo `/login`).
 * @param cuerpo - Datos a enviar.
 * @param mensajeError - Mensaje si el servidor rechaza sin explicar el motivo.
 * @returns Cuerpo JSON de la respuesta.
 */
const publicarJson = <T>(
  ruta: string,
  cuerpo: unknown,
  mensajeError: string,
): Promise<T> =>
  solicitarJson<T>(
    `${urlApiAuth}${ruta}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(cuerpo),
    },
    mensajeError,
  );

/**
 * Obtiene el token de sesión guardado.
 *
 * @returns El token, o `null` si no hay sesión.
 */
export const obtenerToken = async (): Promise<string | null> => {
  return await SecureStore.getItemAsync(claveToken);
};

/**
 * Cierra la sesión eliminando el token guardado.
 */
export const cerrarSesion = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(claveToken);
};

/**
 * Inicia sesión y guarda el token recibido.
 *
 * @param correo - Correo electrónico del usuario.
 * @param password - Contraseña del usuario.
 * @returns Respuesta del servidor.
 * @throws {ErrorApi} Si las credenciales son incorrectas o la cuenta está bloqueada.
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const iniciarSesion = async (
  correo: string,
  password: string,
): Promise<RespuestaLogin> => {
  const data = await publicarJson<RespuestaLogin>(
    "/login",
    { correo, password },
    "Error al iniciar sesión.",
  );

  if (typeof data.token !== "string" || !data.token) {
    throw new TypeError("La respuesta del servidor no incluye el token.");
  }

  await guardarToken(data.token);

  return data;
};

/**
 * Registra un nuevo usuario.
 *
 * @param nombre - Nombre completo.
 * @param correo - Correo electrónico.
 * @param password - Contraseña.
 * @returns Respuesta del servidor (incluye `usuario`).
 * @throws {ErrorApi} Si el servidor rechaza el registro.
 * @throws {Error} Si no se pudo contactar al servidor.
 */
export const registrarUsuario = (
  nombre: string,
  correo: string,
  password: string,
): Promise<RespuestaRegistro> =>
  publicarJson<RespuestaRegistro>(
    "/registro",
    { nombre, correo, password },
    "Error al registrarse.",
  );

/**
 * Solicita el envío de un código de recuperación al correo del usuario.
 *
 * @param correo - Correo electrónico de la cuenta.
 * @returns Respuesta del servidor.
 * @throws {ErrorApi} Si no se puede enviar el código.
 */
export const recuperarPassword = (correo: string): Promise<RespuestaMensaje> =>
  publicarJson<RespuestaMensaje>(
    "/recuperar",
    { correo },
    "Error al enviar el código.",
  );

/**
 * Verifica que el código de recuperación sea correcto y no haya expirado.
 *
 * @param correo - Correo electrónico de la cuenta.
 * @param codigo - Código de 6 dígitos recibido por correo.
 * @returns Respuesta del servidor.
 * @throws {ErrorApi} Si el código es incorrecto o expiró.
 */
export const verificarCodigoRecuperacion = (
  correo: string,
  codigo: string,
): Promise<RespuestaMensaje> =>
  publicarJson<RespuestaMensaje>(
    "/verificar-codigo",
    { correo, codigo },
    "Código incorrecto o expirado.",
  );

/**
 * Cambia la contraseña de la cuenta usando un código de recuperación válido.
 *
 * @param correo - Correo electrónico de la cuenta.
 * @param codigo - Código de recuperación verificado.
 * @param nuevaPassword - Nueva contraseña.
 * @returns Respuesta del servidor (puede incluir `mensaje`).
 * @throws {ErrorApi} Si no se puede cambiar la contraseña.
 */
export const restablecerPassword = (
  correo: string,
  codigo: string,
  nuevaPassword: string,
): Promise<RespuestaMensaje> =>
  publicarJson<RespuestaMensaje>(
    "/restablecer",
    { correo, codigo, nuevaPassword },
    "Error al cambiar contraseña.",
  );

/**
 * Obtiene el perfil del usuario con sesión activa.
 *
 * El token solo se elimina cuando el servidor confirma que la sesión ya no es
 * válida (401, 403 o 404). Si no hay conexión o el servidor falla (5xx), el
 * token se conserva para poder seguir trabajando sin conexión.
 *
 * @returns Datos del usuario autenticado.
 * @throws {ErrorApi} Si no hay sesión activa (401) o el servidor rechaza la petición.
 * @throws {Error} Si no se pudo contactar al servidor (sin conexión o tiempo agotado).
 */
export const obtenerPerfil = async (): Promise<PerfilUsuario> => {
  const token = await obtenerToken();

  if (!token) {
    throw new ErrorApi("No existe una sesión activa.", 401);
  }

  try {
    const data = await solicitarJson<{ usuario?: PerfilUsuario }>(
      `${urlApiAuth}/perfil`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      "Sesión inválida.",
      tiempoEsperaPerfilMs,
    );

    if (!data.usuario) {
      throw new TypeError("La respuesta del servidor no incluye el perfil.");
    }

    return data.usuario;
  } catch (error) {
    if (esErrorApi(error) && [401, 403, 404].includes(error.estado)) {
      await cerrarSesion();
    }

    throw error;
  }
};
