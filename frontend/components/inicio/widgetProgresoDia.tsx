import { Text } from "@ui-kitten/components";
import { Pressable, StyleSheet, View } from "react-native";
import CirculoProgreso from "@/components/inicio/circuloProgreso";
import { Color } from "@/constants/theme";

interface Props {
  mensaje: string;
  /** Entero de 0 a 100. */
  porcentaje: number;
  onVer: () => void;
}

/**
 * Widget principal del tablero: mensaje de ánimo, círculo con el progreso de los
 * elementos de agenda de hoy y botón "Ver" que lleva a la pestaña Agenda.
 */
export default function WidgetProgresoDia({ mensaje, porcentaje, onVer }: Props) {
  return (
    <View style={styles.widget}>
      <View style={styles.texto}>
        <Text style={styles.mensaje}>{mensaje}</Text>
        <Pressable
          onPress={onVer}
          accessibilityRole="button"
          accessibilityLabel="Ver la agenda"
          style={({ pressed }) => [styles.boton, pressed && styles.botonPresionado]}
        >
          <Text style={styles.textoBoton}>Ver</Text>
        </Pressable>
      </View>

      <CirculoProgreso
        porcentaje={porcentaje}
        tamano={108}
        grosor={12}
        colorProgreso={Color.white}
        colorPista="rgba(255,255,255,0.25)"
        colorTexto={Color.white}
        tamanoTexto={22}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  widget: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Color.primary,
    borderRadius: 30,
    paddingHorizontal: 24,
    paddingVertical: 24,
    shadowColor: Color.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 6,
  },
  texto: { flex: 1, marginRight: 16 },
  mensaje: { color: Color.white, fontSize: 18, fontWeight: "700", lineHeight: 24 },
  boton: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    marginTop: 18,
    borderRadius: 16,
    backgroundColor: Color.primaryLight,
  },
  botonPresionado: { opacity: 0.8 },
  textoBoton: { color: Color.primary, fontSize: 16, fontWeight: "700" },
});
