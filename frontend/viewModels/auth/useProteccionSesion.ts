/**
 * ViewModel de la protección de rutas.
 *
 * Indica a los layouts de las pantallas privadas si deben esperar (se está
 * verificando la sesión), mostrar el contenido o enviar al inicio de sesión.
 */
import { useAuth } from "@/viewModels/auth/authContext";

/** Qué debe hacer un layout privado según el estado de la sesión. */
export type EstadoProteccion = "esperar" | "permitir" | "iniciarSesion";

export function useProteccionSesion(): EstadoProteccion {
  const { usuario, cargando } = useAuth();

  if (cargando) return "esperar";

  return usuario ? "permitir" : "iniciarSesion";
}
