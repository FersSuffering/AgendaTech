/**
 * Repositorio de la sesión local.
 *
 * Guarda una copia del perfil del usuario para poder reabrir la app sin
 * conexión. Nunca se almacena la contraseña ni su hash.
 */
import { ejecutarEnSerie, obtenerBaseDatos } from "@/models/database/baseDatos";

/** Perfil del usuario, con la misma forma que devuelve el servidor. */
export interface PerfilUsuario {
  idUsuario: number;
  nombre: string;
  correo: string;
  tipo: string;
}

/**
 * Guarda (o reemplaza) el perfil del usuario con sesión iniciada.
 *
 * @param perfil - Perfil devuelto por el servidor.
 */
export const guardarPerfil = (perfil: PerfilUsuario): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.runAsync(
      `INSERT OR REPLACE INTO sesion (id, idUsuario, correo, nombre, tipo)
       VALUES (1, ?, ?, ?, ?)`,
      [perfil.idUsuario, perfil.correo, perfil.nombre, perfil.tipo],
    );
  });

/**
 * Obtiene el perfil guardado en el dispositivo.
 *
 * @returns El perfil, o `null` si no hay ninguno guardado.
 */
export const obtenerPerfilGuardado =
  async (): Promise<PerfilUsuario | null> => {
    const baseDatos = await obtenerBaseDatos();

    return await baseDatos.getFirstAsync<PerfilUsuario>(
      `SELECT idUsuario, nombre, correo, tipo
       FROM sesion
       WHERE id = 1`,
    );
  };

/**
 * Elimina el perfil guardado (al cerrar sesión).
 * Las agendas y los cambios pendientes del usuario se conservan.
 */
export const borrarPerfilGuardado = (): Promise<void> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();

    await baseDatos.runAsync("DELETE FROM sesion WHERE id = 1");
  });
