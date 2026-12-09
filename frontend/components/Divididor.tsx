import { View, StyleSheet } from "react-native";
import { Color } from "@/constants/theme";

/**
 * Línea divisoria horizontal con margen vertical, usada para separar
 * secciones dentro de una tarjeta.
 */
export default function Divididor() {
  return (
    <View style={styles.contenedor}>
      <View style={styles.linea} />
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 28,
    gap: 10,
  },
  linea: {
    flex: 1,
    height: 1,
    backgroundColor: Color.border,
  },
});
