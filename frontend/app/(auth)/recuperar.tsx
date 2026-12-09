/**
 * Vista de recuperación de contraseña.
 * Solo contiene la interfaz; el estado y las acciones están en `useRecuperarViewModel`.
 */
import { Layout, Text } from "@ui-kitten/components";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import ModalVerificacionCodigo from "@/components/auth/modalVerificacionCodigo";
import BotonPrimario from "@/components/botonPrimario";
import Campo from "@/components/campo";
import Divididor from "@/components/divididor";
import { MailIcon } from "@/components/icons";
import Tarjeta from "@/components/tarjeta";
import { Color } from "@/constants/theme";
import { useRecuperarViewModel } from "@/viewModels/auth/useRecuperarViewModel";

export default function RecuperarView() {
  const {
    correo,
    setCorreo,
    codigo,
    cargando,
    verificando,
    modalVisible,
    irALogin,
    manejarCambioCodigo,
    manejarRecuperacion,
    cerrarModal,
    manejarVerificacionCodigo,
  } = useRecuperarViewModel();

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
          {/* TARJETA DE RECUPERACIÓN */}
          <Tarjeta>
            {/* ENCABEZADO */}
            <View style={styles.encabezadoTarjeta}>
              <Text style={styles.tarjetaTitulo}>Recuperar Contraseña</Text>

              <Text style={styles.tarjetaDescripcion}>
                Se enviará un código a tu correo electrónico para que puedas
                restablecer tu contraseña.
              </Text>
            </View>

            {/* CORREO ELECTRÓNICO */}
            <Campo
              label="Correo Electrónico"
              placeholder="ejemplo@correo.com"
              value={correo}
              onChangeText={setCorreo}
              accessoryLeft={MailIcon}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            {/* BOTÓN RECUPERAR */}
            <BotonPrimario onPress={manejarRecuperacion} disabled={cargando}>
              {cargando ? "Enviando..." : "Enviar"}
            </BotonPrimario>

            <Divididor />

            {/* REGRESAR AL LOGIN */}
            <View style={styles.loginContenedor}>
              <Text style={styles.loginTexto}>¿Recordaste tu contraseña?</Text>

              <Text style={styles.loginEnlace} onPress={irALogin}>
                Iniciar sesión
              </Text>
            </View>
          </Tarjeta>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* MODAL DE VERIFICACIÓN */}
      <ModalVerificacionCodigo
        visible={modalVisible}
        codigo={codigo}
        verificando={verificando}
        onCambiarCodigo={manejarCambioCodigo}
        onCerrar={cerrarModal}
        onVerificar={manejarVerificacionCodigo}
      />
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
    marginBottom: 30,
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
    textAlign: "center",
  },

  loginContenedor: {
    alignItems: "center",
    gap: 7,
  },

  loginTexto: {
    fontSize: 13,
    color: Color.secondaryText,
  },

  loginEnlace: {
    fontSize: 14,
    fontWeight: "800",
    color: Color.primary,
  },
});
