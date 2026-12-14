/**
 * ViewModel de la pestaña de configuración (Ajustes).
 *
 * Expone los datos del perfil, el elemento seleccionado del menú y las
 * acciones de cerrar sesión y navegar a "Agendas", "Semestres", "Asignaturas"
 * y "Notificaciones".
 */
import type { IndexPath } from "@ui-kitten/components";
import { useRouter } from "expo-router";
import { useState } from "react";
import { useAuth } from "@/viewModels/auth/authContext";
import { irSinHistorial } from "@/viewModels/auth/navegacionSesion";

export function useConfiguracionViewModel() {
  const router = useRouter();
  const { usuario, cargando, cerrarSesion } = useAuth();

  const nombreCompleto = usuario?.nombre;
  const correo = usuario?.correo;

  // Elemento resaltado: `grupo` 0 = "Términos Escolares", 1 = "Personalización".
  const [seleccion, setSeleccion] = useState<
    { grupo: number; indice: IndexPath } | undefined
  >(undefined);

  /** Elemento seleccionado de un grupo del menú (`undefined` si es de otro grupo). */
  const indiceDeGrupo = (grupo: number): IndexPath | undefined =>
    seleccion?.grupo === grupo ? seleccion.indice : undefined;

  /** Selecciona un elemento de un grupo y deja sin selección a los demás. */
  const seleccionar = (grupo: number, indice: IndexPath) =>
    setSeleccion({ grupo, indice });

  /** Navega a la pantalla de agendas. */
  const irAAgendas = () => router.push("/agendas");

  /** Navega a la pantalla de semestres de la agenda activa. */
  const irASemestres = () => router.push("/semestres");

  /** Navega a la pantalla de asignaturas del semestre activo. */
  const irAAsignaturas = () => router.push("/asignaturas");

  /** Navega a la pantalla de notificaciones. */
  const irANotificaciones = () => router.push("/notificaciones");

  /**
   * Cierra la sesión y redirige al inicio de sesión.
   * Si ocurre un error, solo se registra en consola.
   */
  const manejarCierreSesion = async () => {
    try {
      await cerrarSesion();
      irSinHistorial(router, "/login");
    } catch (error) {
      console.log("Error al cerrar sesión:", error);
    }
  };

  return {
    nombreCompleto,
    correo,
    cargando,
    indiceTerminos: indiceDeGrupo(0),
    indicePersonalizacion: indiceDeGrupo(1),
    seleccionar,
    irAAgendas,
    irASemestres,
    irAAsignaturas,
    irANotificaciones,
    manejarCierreSesion,
  };
}
