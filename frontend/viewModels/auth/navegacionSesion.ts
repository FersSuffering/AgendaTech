/**
 * Navegación al iniciar o cerrar sesión.
 *
 * Al cambiar de "zona" (pantallas de acceso <-> app) se vacía el historial de
 * navegación antes de reemplazar la pantalla, para que el gesto de regresar
 * (deslizar o el botón atrás de Android) nunca lleve de la app al inicio de
 * sesión: la única forma de volver al login es cerrar sesión.
 */
import type { Href, useRouter } from "expo-router";

/**
 * Va a una ruta y borra el historial de navegación anterior.
 *
 * @param router - Router obtenido con `useRouter()`.
 * @param ruta - Ruta de destino (por ejemplo `/(tabs)` o `/login`).
 */
export const irSinHistorial = (
  router: ReturnType<typeof useRouter>,
  ruta: Href,
): void => {
  if (router.canDismiss()) {
    router.dismissAll();
  }

  router.replace(ruta);
};
