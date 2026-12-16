/**
 * Vista "Asignaturas" del semestre activo.
 * Solo contiene la interfaz; el estado y las acciones están en `useAsignaturasViewModel`.
 */
import { Button, Text } from "@ui-kitten/components";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AvisoHost from "@/components/avisoHost";
import ModalAsignatura from "@/components/asignaturas/modalAsignatura";
import TarjetaAsignatura from "@/components/asignaturas/tarjetaAsignatura";
import { BackIcon, PlusIcon } from "@/components/icons";
import { Color } from "@/constants/theme";
import { useAsignaturasViewModel } from "@/viewModels/asignaturas/useAsignaturasViewModel";

export default function AsignaturasView() {
  const {
    semestre,
    asignaturas,
    guardando,
    modalVisible,
    asignaturaEditando,
    formulario,
    cambiarCampo,
    regresar,
    cerrarModal,
    abrirCrear,
    abrirEditar,
    guardarAsignatura,
    manejarEliminacion,
  } = useAsignaturasViewModel();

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

        <View style={styles.titulos}>
          <Text category="h4" style={styles.titulo}>
            Asignaturas
          </Text>

          {semestre && (
            <Text style={styles.subtitulo} numberOfLines={1}>
              {semestre.nombre}
            </Text>
          )}
        </View>

        <View style={styles.encabezadoLateral} />
      </View>

      {/* LISTADO */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.contenido}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.listado}>
          {asignaturas.map((asignatura) => (
            <TarjetaAsignatura
              key={asignatura.idAsignatura}
              asignatura={asignatura}
              onEditar={abrirEditar}
              onEliminar={manejarEliminacion}
            />
          ))}

          {semestre && asignaturas.length === 0 && (
            <Text style={styles.vacio}>
              Este semestre aún no tiene asignaturas.
            </Text>
          )}

          {!semestre && (
            <Text style={styles.vacio}>
              Aún no hay un semestre activo. Crea o selecciona un semestre para
              administrar sus asignaturas.
            </Text>
          )}
        </View>
      </ScrollView>

      {/* BOTÓN INFERIOR */}
      <View style={styles.pie}>
        <Button
          accessoryLeft={PlusIcon}
          onPress={abrirCrear}
          style={styles.botonCrear}
          size="giant"
          disabled={!semestre}
        >
          Crear Asignatura
        </Button>
      </View>

      {/* MODAL CREAR / EDITAR */}
      <ModalAsignatura
        visible={modalVisible}
        editando={Boolean(asignaturaEditando)}
        formulario={formulario}
        guardando={guardando}
        onCambiarCampo={cambiarCampo}
        onCerrar={cerrarModal}
        onGuardar={guardarAsignatura}
      />

      {/* Avisos de esta pantalla: si se abrió desde un formulario (modal nativo), el aviso debe dibujarse aquí y no en el formulario que quedó debajo. */}
      <AvisoHost />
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

  titulos: {
    flex: 1,
    alignItems: "center",
  },

  titulo: {
    fontSize: 29,
    fontWeight: "bold",
    color: "#25252E",
    textAlign: "center",
  },

  subtitulo: {
    color: Color.secondaryText,
    fontSize: 13,
    marginTop: 2,
  },

  // CONTENIDO
  contenido: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 30,
    flexGrow: 1,
  },

  listado: {
    gap: 12,
  },

  vacio: {
    textAlign: "center",
    color: Color.secondaryText,
    paddingVertical: 30,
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
