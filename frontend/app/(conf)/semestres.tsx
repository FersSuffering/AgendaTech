/**
 * Vista "Semestres" de la agenda activa.
 * Solo contiene la interfaz; el estado y las acciones están en `useSemestresViewModel`.
 */
import { Button, Text } from "@ui-kitten/components";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackIcon, PlusIcon } from "@/components/icons";
import ModalSemestre from "@/components/semestres/modalSemestre";
import TarjetaSemestre from "@/components/semestres/tarjetaSemestre";
import { Color } from "@/constants/theme";
import { useSemestresViewModel } from "@/viewModels/semestres/useSemestresViewModel";

export default function SemestresView() {
  const {
    agenda,
    semestresOrdenados,
    guardando,
    modalVisible,
    semestreEditando,
    nombre,
    setNombre,
    fechaInicio,
    setFechaInicio,
    fechaFin,
    setFechaFin,
    regresar,
    cerrarModal,
    abrirCrear,
    abrirEditar,
    guardarSemestre,
    manejarSeleccion,
    manejarEliminacion,
  } = useSemestresViewModel();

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
            Semestres
          </Text>

          {agenda && (
            <Text style={styles.subtitulo} numberOfLines={1}>
              {agenda.nombre}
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
          {semestresOrdenados.map((semestre) => (
            <TarjetaSemestre
              key={semestre.idSemestre}
              semestre={semestre}
              onSeleccionar={manejarSeleccion}
              onEditar={abrirEditar}
              onEliminar={manejarEliminacion}
            />
          ))}

          {!agenda && (
            <Text style={styles.vacio}>
              Aún no hay una agenda activa. Crea o selecciona una agenda para
              administrar sus semestres.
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
          disabled={!agenda}
        >
          Crear Semestre
        </Button>
      </View>

      {/* MODAL CREAR / EDITAR */}
      <ModalSemestre
        visible={modalVisible}
        editando={Boolean(semestreEditando)}
        nombre={nombre}
        fechaInicio={fechaInicio}
        fechaFin={fechaFin}
        guardando={guardando}
        onCambiarNombre={setNombre}
        onCambiarFechaInicio={setFechaInicio}
        onCambiarFechaFin={setFechaFin}
        onCerrar={cerrarModal}
        onGuardar={guardarSemestre}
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
    gap: 18,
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
