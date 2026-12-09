/**
 * Vista de inicio (pestaña "Inicio").
 * Muestra la bienvenida al usuario. La protección por sesión la hace el
 * layout de las pestañas.
 */
import { Avatar, Text } from "@ui-kitten/components";
import { SafeAreaView, StyleSheet, View } from "react-native";
import { Color } from "@/constants/theme";
import { useInicioViewModel } from "@/viewModels/tabs/useInicioViewModel";

export default function InicioView() {
  const { nombreCompleto } = useInicioViewModel();

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.contenido}>
        {/* BIENVENIDA */}
        <View style={styles.bienvenida}>
          <Avatar
            name={nombreCompleto}
            status="primary"
            shape="round"
            size="giant"
          />
          <Text category="h4" style={styles.textoBienvenida}>
            ¡Hola, {nombreCompleto}!
          </Text>
        </View>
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

  bienvenida: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
  },

  textoBienvenida: {
    flex: 1,
    flexShrink: 1,
    marginLeft: 16,
  },
});
