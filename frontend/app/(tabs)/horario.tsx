/**
 * Vista de la pestaña "Horario" (pendiente de desarrollo).
 * Por ahora solo muestra un texto de marcador.
 */
import { Text } from "@ui-kitten/components";
import { SafeAreaView, StyleSheet, View } from "react-native";
import { Color } from "@/constants/theme";

export default function HorarioView() {
  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.contenido}>
        <Text> Página de Horario </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: Color.background,
  },

  contenido: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 25,
    paddingBottom: 20,
    justifyContent: "space-between",
  },
});
