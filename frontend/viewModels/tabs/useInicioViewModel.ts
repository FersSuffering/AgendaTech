/**
 * ViewModel de la pestaña de inicio.
 *
 * Expone el estado de la sesión que necesita la vista para decidir si
 * muestra la bienvenida, no muestra nada (cargando) o redirige al login.
 */
import { useAuth } from "@/viewModels/auth/authContext";

export function useInicioViewModel() {
  const { usuario, cargando } = useAuth();

  /** Nombre del usuario autenticado (undefined si no hay sesión). */
  const nombreCompleto = usuario?.nombre;

  return { usuario, cargando, nombreCompleto };
}
