/**
 * Layout de las pestañas principales.
 * Define la barra de navegación inferior (UI Kitten) con las pestañas
 * Inicio, Agenda, Horario y Ajustes, en ese orden. Si no hay sesión, redirige
 * al inicio de sesión.
 */
import { BottomNavigation, BottomNavigationTab, Text } from "@ui-kitten/components";
import { Redirect, Tabs, useRouter } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import {
  CalendarIcon, HomeIcon, PlannerIcon, PlusIcon, SettingsIcon,
} from "@/components/icons";
import { BellIcon, ClassIcon, ExamIcon, TaskIcon } from "@/components/iconosFormulario";
import { useProteccionSesion } from "@/viewModels/auth/useProteccionSesion";
import { Color } from "@/constants/theme";

const OPCIONES_AGREGAR = [
  { nombre: "Recordatorio", Icono: BellIcon },
  { nombre: "Tarea", Icono: TaskIcon },
  { nombre: "Examen", Icono: ExamIcon },
  { nombre: "Clase", Icono: ClassIcon },
];

export default function TabsLayout() {
  const proteccion = useProteccionSesion();
  const router = useRouter();
  const [menuAgregar, setMenuAgregar] = useState(false);

  if (proteccion === "esperar") return null;
  if (proteccion === "iniciarSesion") return <Redirect href="/login" />;

  return (
    <>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={({ state, navigateToTab }) => (
          <BottomNavigation
            style={styles.barraNavegacion}
            selectedIndex={state.index >= 2 ? state.index + 1 : state.index}
            onSelect={(indice) => {
              if (indice === 2) {
                setMenuAgregar(true);
                return;
              }
              const indiceRuta = indice > 2 ? indice - 1 : indice;
              navigateToTab(state.routes[indiceRuta].key);
            }}
          >
            <BottomNavigationTab title="Inicio" icon={(props) => <HomeIcon {...props} selected={state.index === 0} />} />
            <BottomNavigationTab title="Agenda" icon={(props) => <PlannerIcon {...props} selected={state.index === 1} />} />
            <BottomNavigationTab title="" icon={() => (
              <View style={styles.botonAgregar}>
                <PlusIcon fill={Color.white} style={styles.iconoAgregar} />
              </View>
            )} />
            <BottomNavigationTab title="Horario" icon={(props) => <CalendarIcon {...props} selected={state.index === 2} />} />
            <BottomNavigationTab title="Ajustes" icon={(props) => <SettingsIcon {...props} selected={state.index === 3} />} />
          </BottomNavigation>
        )}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="agenda" />
        <Tabs.Screen name="horario" />
        <Tabs.Screen name="configuracion" />
      </Tabs>

      <Modal visible={menuAgregar} transparent animationType="fade" onRequestClose={() => setMenuAgregar(false)}>
        <Pressable style={styles.fondoMenu} onPress={() => setMenuAgregar(false)}>
          <Pressable style={styles.menuAgregar} onPress={(evento) => evento.stopPropagation()}>
            <Text category="h6" style={styles.tituloMenu}>Agregar</Text>
            {OPCIONES_AGREGAR.map(({ nombre, Icono }) => (
              <Pressable
                key={nombre}
                style={styles.opcionMenu}
                onPress={() => {
                  setMenuAgregar(false);
                  if (nombre === "Recordatorio") router.push("/recordatorios/crear");
                }}
              >
                <View style={styles.circuloIcono}>
                  <Icono fill={Color.primary} style={styles.iconoOpcion} />
                </View>
                <Text style={styles.textoOpcion}>{nombre}</Text>
                {nombre !== "Recordatorio" && <Text style={styles.proximamente}>Próximamente</Text>}
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  barraNavegacion: { paddingBottom: 25 },
  botonAgregar: {
    width: 56, height: 38, borderRadius: 14,
    alignItems: "center", justifyContent: "center",
    backgroundColor: Color.primary,
    shadowColor: Color.primary, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 4,
  },
  iconoAgregar: { width: 20, height: 20 },
  fondoMenu: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.28)" },
  menuAgregar: {
    backgroundColor: Color.white, paddingHorizontal: 22, paddingTop: 22,
    paddingBottom: 35, borderTopLeftRadius: 24, borderTopRightRadius: 24,
  },
  tituloMenu: { color: Color.text, fontWeight: "bold", marginBottom: 10 },
  opcionMenu: {
    minHeight: 56, flexDirection: "row", alignItems: "center",
    borderBottomWidth: 1, borderBottomColor: Color.border,
  },
  circuloIcono: {
    width: 36, height: 36, borderRadius: 12, marginRight: 14,
    alignItems: "center", justifyContent: "center", backgroundColor: Color.primaryLight,
  },
  iconoOpcion: { width: 20, height: 20 },
  textoOpcion: { flex: 1, color: Color.text, fontSize: 16, fontWeight: "600" },
  proximamente: { color: Color.secondaryText, fontSize: 12 },
});
