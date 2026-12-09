/**
 * Vista para restablecer la contraseña.
 * Solo contiene la interfaz; el estado y las acciones están en `useRestablecerViewModel`.
 */
import { Layout, Text } from "@ui-kitten/components";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import BotonPrimario from "@/components/botonPrimario";
import CampoContrasena from "@/components/campoContrasena";
import Divididor from "@/components/divididor";
import { LockIcon } from "@/components/icons";
import Tarjeta from "@/components/tarjeta";
import { Color } from "@/constants/theme";
import { useRestablecerViewModel } from "@/viewModels/auth/useRestablecerViewModel";

export default function RestablecerView() {
  const {
    password,
    setPassword,
    confirmarPassword,
    setConfirmarPassword,
    passwordOculta,
    confirmarPasswordOculta,
    cargando,
    alternarVisibilidadPassword,
    alternarVisibilidadConfirmarPassword,
    manejarRestablecimiento,
  } = useRestablecerViewModel();

  return (
    <Layout style={styles.contenedor}>
      <KeyboardAvoidingView
        style={styles.teclado}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.contenidoScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* TARJETA DE RESTABLECIMIENTO */}
          <Tarjeta>
            {/* ENCABEZADO */}
            <View style={styles.encabezadoTarjeta}>
              <Text style={styles.tarjetaTitulo}>Restablecer Contraseña</Text>

              <Text style={styles.tarjetaDescripcion}>
                Ingresa tu nueva contraseña para recuperar el acceso a tu
                cuenta.
              </Text>
            </View>

            {/* NUEVA CONTRASEÑA */}
            <CampoContrasena
              label="Nueva Contraseña"
              placeholder="Mínimo 8 caracteres"
              value={password}
              onChangeText={setPassword}
              accessoryLeft={LockIcon}
              secureTextEntry={passwordOculta}
              onToggleVisibility={alternarVisibilidadPassword}
            />

            {/* CONFIRMAR CONTRASEÑA */}
            <CampoContrasena
              label="Confirmar Contraseña"
              placeholder="Repite tu contraseña"
              value={confirmarPassword}
              onChangeText={setConfirmarPassword}
              accessoryLeft={LockIcon}
              secureTextEntry={confirmarPasswordOculta}
              onToggleVisibility={alternarVisibilidadConfirmarPassword}
            />

            {/* BOTÓN RESTABLECER */}
            <BotonPrimario onPress={manejarRestablecimiento} disabled={cargando}>
              {cargando ? "Restableciendo..." : "Restablecer contraseña"}
            </BotonPrimario>

            <Divididor />
          </Tarjeta>
        </ScrollView>
      </KeyboardAvoidingView>
    </Layout>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: Color.background,
  },

  teclado: {
    flex: 1,
  },

  contenidoScroll: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 35,
  },

  encabezadoTarjeta: {
    marginBottom: 25,
  },

  tarjetaTitulo: {
    fontSize: 25,
    fontWeight: "800",
    color: Color.text,
    marginBottom: 10,
    letterSpacing: -0.6,
    textAlign: "center",
  },

  tarjetaDescripcion: {
    fontSize: 14,
    color: Color.secondaryText,
    lineHeight: 22,
  },
});
