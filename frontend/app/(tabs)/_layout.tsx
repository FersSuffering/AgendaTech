/**
 * Layout de las pestañas principales.
 * Define la barra de navegación inferior (UI Kitten) con las pestañas
 * Inicio, Agenda, Horario y Ajustes, en ese orden. Si no hay sesión, redirige
 * al inicio de sesión.
 */
import { BottomNavigation, BottomNavigationTab } from "@ui-kitten/components";
import { Redirect, Tabs } from "expo-router";
import { StyleSheet } from "react-native";
import {
  CalendarIcon,
  HomeIcon,
  PlannerIcon,
  SettingsIcon,
} from "@/components/icons";
import { useProteccionSesion } from "@/viewModels/auth/useProteccionSesion";

export default function TabsLayout() {
  const proteccion = useProteccionSesion();

  if (proteccion === "esperar") return null;

  if (proteccion === "iniciarSesion") return <Redirect href="/login" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
      }}
      tabBar={({ state, navigateToTab }) => (
        <BottomNavigation
          style={styles.barraNavegacion}
          selectedIndex={state.index}
          onSelect={(indice) => {
            navigateToTab(state.routes[indice].key);
          }}
        >
          <BottomNavigationTab
            title="Inicio"
            icon={(props) => (
              <HomeIcon {...props} selected={state.index === 0} />
            )}
          />

          <BottomNavigationTab
            title="Agenda"
            icon={(props) => (
              <PlannerIcon {...props} selected={state.index === 1} />
            )}
          />

          <BottomNavigationTab
            title="Horario"
            icon={(props) => (
              <CalendarIcon {...props} selected={state.index === 2} />
            )}
          />

          <BottomNavigationTab
            title="Ajustes"
            icon={(props) => (
              <SettingsIcon {...props} selected={state.index === 3} />
            )}
          />
        </BottomNavigation>
      )}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="agenda" />
      <Tabs.Screen name="horario" />
      <Tabs.Screen name="configuracion" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barraNavegacion: {
    paddingBottom: 25,
  },
});
