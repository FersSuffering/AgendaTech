/**
 * Layout raíz de la aplicación.
 * Registra los iconos Eva, aplica el tema y el mapeo personalizado de
 * UI Kitten, y envuelve la navegación con los proveedores de autenticación
 * y de sincronización (Offline First).
 */
import { ApplicationProvider, IconRegistry } from "@ui-kitten/components";
import { EvaIconsPack } from "@ui-kitten/eva-icons";
import { Stack } from "expo-router";
import AvisoHost from "@/components/avisoHost";
import customMapping from "@/constants/customMapping";
import { LightTheme } from "@/constants/theme";
import { configurarNotificaciones } from "@/models/services/notificacionesService";
import { AuthProvider } from "@/viewModels/auth/authContext";
import { SyncProvider } from "@/viewModels/sync/syncContext";

export const unstable_settings = {
  anchor: "(tabs)",
};

// Cómo se muestran los avisos con la app abierta (debe fijarse al arrancar).
configurarNotificaciones();

export default function RootLayout() {
  return (
    <>
      <IconRegistry icons={EvaIconsPack} />

      <ApplicationProvider mapping={customMapping} theme={LightTheme}>
        <AuthProvider>
          <SyncProvider>
            <Stack screenOptions={{ headerShown: false }}>
              {/* Sin gesto de regresar: del inicio no se vuelve al login. */}
              <Stack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
              <Stack.Screen
                name="recordatorios/crear"
                options={{ presentation: "modal", animation: "slide_from_bottom" }}
              />
              <Stack.Screen
                name="tareas/crear"
                options={{ presentation: "modal", animation: "slide_from_bottom" }}
              />
              <Stack.Screen
                name="clases/crear"
                options={{ presentation: "modal", animation: "slide_from_bottom" }}
              />
              <Stack.Screen
                name="examenes/crear"
                options={{ presentation: "modal", animation: "slide_from_bottom" }}
              />
            </Stack>
            {/* Avisos de la app (reemplazan a las alertas del sistema). */}
            <AvisoHost />
          </SyncProvider>
        </AuthProvider>
      </ApplicationProvider>
    </>
  );
}
