/**
 * Vista "Notificaciones" (Ajustes).
 * Solo contiene la interfaz; el estado y las acciones están en `useNotificacionesViewModel`.
 */
import { Radio, RadioGroup, Text, Toggle } from "@ui-kitten/components";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import CampoHora from "@/components/campoHora";
import { BackIcon } from "@/components/icons";
import Tarjeta from "@/components/tarjeta";
import { Color } from "@/constants/theme";
import { useNotificacionesViewModel } from "@/viewModels/notificaciones/useNotificacionesViewModel";

export default function NotificacionesView() {
  const {
    activadas,
    permiso,
    cargando,
    opcionesClase,
    opcionesElementos,
    indiceClase,
    indiceElementos,
    pedirHoraAviso,
    horaAviso,
    elegirHoraAviso,
    alternarActivadas,
    elegirAntelacionClase,
    elegirAntelacionElementos,
    regresar,
  } = useNotificacionesViewModel();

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
            Notificaciones
          </Text>
        </View>

        <View style={styles.encabezadoLateral} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.contenido}
      >
        {/* INTERRUPTOR GENERAL */}
        <Tarjeta>
          <View style={styles.filaInterruptor}>
            <View style={styles.textoInterruptor}>
              <Text category="h6">Avisos de la Agenda</Text>
              <Text style={styles.descripcion}>
                Clases, Tareas, Exámenes y recordatorios pendientes.
              </Text>
            </View>

            <Toggle
              checked={activadas}
              onChange={alternarActivadas}
              disabled={cargando}
            />
          </View>

          {permiso === "denegado" && (
            <Text style={styles.advertencia}>
              Las notificaciones están bloqueadas para AgendaTech en los ajustes del
              sistema. Permítelas ahí y vuelve a activar los avisos.
            </Text>
          )}
        </Tarjeta>

        {/* ANTELACIÓN DE CLASES */}
        <Tarjeta style={!activadas ? styles.apagada : undefined}>
          <Text category="h6" style={styles.tituloSeccion}>
            Clases
          </Text>

          <RadioGroup
            selectedIndex={indiceClase}
            onChange={elegirAntelacionClase}
          >
            {opcionesClase.map((etiqueta) => (
              <Radio key={etiqueta} disabled={!activadas}>
                {etiqueta}
              </Radio>
            ))}
          </RadioGroup>
        </Tarjeta>

        {/* ANTELACIÓN DE TAREAS, EXÁMENES Y RECORDATORIOS */}
        <Tarjeta style={!activadas ? styles.apagada : undefined}>
          <Text category="h6" style={styles.tituloSeccion}>
            Tareas, Exámenes y Recordatorios
          </Text>

          <RadioGroup
            selectedIndex={indiceElementos}
            onChange={elegirAntelacionElementos}
          >
            {opcionesElementos.map((etiqueta) => (
              <Radio key={etiqueta} disabled={!activadas}>
                {etiqueta}
              </Radio>
            ))}
          </RadioGroup>

          {pedirHoraAviso && (
            <CampoHora
              label="Hora del aviso"
              valor={horaAviso}
              onCambiar={elegirHoraAviso}
              style={styles.campoHora}
            />
          )}
        </Tarjeta>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: Color.background,
  },

  // HEADER
  encabezado: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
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

  // CONTENIDO
  contenido: {
    paddingHorizontal: 22,
    paddingBottom: 30,
    gap: 18,
  },

  filaInterruptor: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },

  textoInterruptor: {
    flex: 1,
  },

  descripcion: {
    color: Color.secondaryText,
    fontSize: 13,
    marginTop: 4,
  },

  advertencia: {
    color: Color.danger,
    fontSize: 13,
    marginTop: 16,
  },

  apagada: {
    opacity: 0.5,
  },

  tituloSeccion: {
    marginBottom: 12,
  },

  campoHora: {
    marginTop: 16,
  },
});
