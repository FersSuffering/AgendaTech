/**
 * Modelo de dominio: Usuario.
 */

/** Perfil del usuario, con la misma forma que devuelve el servidor. */
export interface PerfilUsuario {
  idUsuario: number;
  nombre: string;
  correo: string;
  tipo: string;
}
