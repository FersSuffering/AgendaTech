/**
 * Vista "Mis Agendas".
 * Solo contiene la interfaz; el estado y las acciones están en `useAgendasViewModel`.
 */
import { Button, Text } from "@ui-kitten/components";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import ModalAgenda from "@/components/agendas/modalAgenda";
import TarjetaAgenda from "@/components/agendas/tarjetaAgenda";
import { BackIcon, PlusIcon } from "@/components/icons";
import { useAgendasViewModel } from "@/viewModels/agendas/useAgendasViewModel";

export default function AgendasView() {
  const {
    agendasOrdenadas,
    guardando,
    modalVisible,
    agendaEditando,
    nombre,
    setNombre,
    regresar,
    cerrarModal,
    abrirCrear,
    abrirEditar,
    guardarAgenda,
    manejarSeleccion,
    manejarEliminacion,
  } = useAgendasViewModel();

  return (
    <SafeAreaView style={styles.contenedor}>
      {/* HEADER */}
      <View style={styles.encabezado}>
        <TouchableOpacity
          style={styles.botonRegresar}
          onPress={regresar}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Regresar"
        >
          <BackIcon fill="#25252E" style={styles.iconoRegresar} />
        </TouchableOpacity>

        <Text category="h4" style={styles.titulo}>
          Mis Agendas
        </Text>

        <View style={styles.encabezadoLateral} />
      </View>

      {/* LISTADO */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.contenedorListado}>
          <View style={styles.listado}>
            {agendasOrdenadas.map((agenda) => (
              <TarjetaAgenda
                key={agenda.idAgenda}
                agenda={agenda}
                onSeleccionar={manejarSeleccion}
                onEditar={abrirEditar}
                onEliminar={manejarEliminacion}
              />
            ))}
          </View>
        </View>
      </ScrollView>

      {/* BOTÓN INFERIOR */}
      <View style={styles.pie}>
        <Button
          accessoryLeft={PlusIcon}
          onPress={abrirCrear}
          style={styles.botonCrear}
          size="giant"
        >
          Crear Agenda
        </Button>
      </View>

      {/* MODAL CREAR / EDITAR */}
      <ModalAgenda
        visible={modalVisible}
        editando={Boolean(agendaEditando)}
        nombre={nombre}
        guardando={guardando}
        onCambiarNombre={setNombre}
        onCerrar={cerrarModal}
        onGuardar={guardarAgenda}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },

  // HEADER
  encabezado: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
    backgroundColor: "#FFFFFF",
  },

  botonRegresar: {
    width: 42,
    height: 42,
    alignItems: "flex-start",
    justifyContent: "center",
  },

  iconoRegresar: {
    width: 27,
    height: 27,
  },

  encabezadoLateral: {
    width: 42,
    height: 42,
  },

  titulo: {
    flex: 1,
    fontSize: 29,
    fontWeight: "bold",
    color: "#25252E",
    textAlign: "center",
  },

  // CONTENIDO
  contenido: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 30,
    flexGrow: 1,
  },

  contenedorListado: {
    marginBottom: 20,
  },

  listado: {
    gap: 18,
  },

  // FOOTER
  pie: {
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 14,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F5F4F7",
  },

  botonCrear: {
    height: 76,
    borderRadius: 25,
    backgroundColor: "#6038E8",
    borderColor: "#6038E8",
    elevation: 4,
    shadowColor: "#6038E8",
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: {
      width: 0,
      height: 6,
    },
  },
});
