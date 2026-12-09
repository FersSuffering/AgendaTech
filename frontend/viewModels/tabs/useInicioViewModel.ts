/**
 * ViewModel de la pestaña de inicio.
 *
 * Expone el nombre del usuario para la bienvenida. La protección por sesión
 * (cargando / sin sesión) la hace el layout de las pestañas.
 */
import { useAuth } from "@/viewModels/auth/authContext";

export function useInicioViewModel() {
  const { usuario } = useAuth();

  /** Nombre del usuario autenticado (undefined si no hay sesión). */
  const nombreCompleto = usuario?.nombre;

  return { nombreCompleto };
}
