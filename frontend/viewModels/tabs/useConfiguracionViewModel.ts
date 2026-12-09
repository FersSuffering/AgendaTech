/**
 * ViewModel de la pestaña de configuración (Ajustes).
 *
 * Expone los datos del perfil, el elemento seleccionado del menú y las
 * acciones de cerrar sesión y navegar a "Agendas".
 */
import type { IndexPath } from "@ui-kitten/components";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useAuth } from "@/viewModels/auth/authContext";

export function useConfiguracionViewModel() {
  const router = useRouter();
  const { usuario, cargando, cerrarSesion } = useAuth();

  const nombreCompleto = usuario?.nombre;
  const correo = usuario?.correo;

  const [indiceSeleccionado, setIndiceSeleccionado] = useState<
    IndexPath | undefined
  >(undefined);

  /** Navega a la pantalla de agendas. */
  const irAAgendas = () => router.push("/agendas");

  /**
   * Cierra la sesión y redirige al inicio de sesión.
   * Si ocurre un error, solo se registra en consola.
   */
  const manejarCierreSesion = async () => {
    try {
      await cerrarSesion();
      router.replace("/login");
    } catch (error) {
      console.log("Error al cerrar sesión:", error);
    }
  };

  return {
    nombreCompleto,
    correo,
    cargando,
    indiceSeleccionado,
    setIndiceSeleccionado,
    irAAgendas,
    manejarCierreSesion,
  };
}
