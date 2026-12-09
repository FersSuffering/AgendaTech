/**
 * Vista de registro de usuario.
 * Solo contiene la interfaz; el estado y las acciones están en `useRegistrarViewModel`.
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
import Campo from "@/components/campo";
import CampoContrasena from "@/components/campoContrasena";
import Divididor from "@/components/divididor";
import { LockIcon, MailIcon, PersonIcon } from "@/components/icons";
import Tarjeta from "@/components/tarjeta";
import { Color } from "@/constants/theme";
import { useRegistrarViewModel } from "@/viewModels/auth/useRegistrarViewModel";

export default function RegistrarView() {
  const {
    nombre,
    setNombre,
    correo,
    setCorreo,
    password,
    setPassword,
    confirmarPassword,
    setConfirmarPassword,
    passwordOculta,
    confirmarPasswordOculta,
    cargando,
    alternarVisibilidadPassword,
    alternarVisibilidadConfirmarPassword,
    irALogin,
    manejarRegistro,
  } = useRegistrarViewModel();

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
          {/* Tarjeta de registro */}
          <Tarjeta>
            <View style={styles.encabezadoTarjeta}>
              <Text style={styles.tarjetaTitulo}>Crear Cuenta</Text>

              <Text style={styles.tarjetaDescripcion}>
                Regístrate y comienza a organizar tu vida escolar.
              </Text>
            </View>

            {/* Nombre */}
            <Campo
              label="Nombre Completo"
              placeholder="Ingresa tu nombre"
              value={nombre}
              onChangeText={setNombre}
              accessoryLeft={PersonIcon}
              autoCapitalize="words"
              autoCorrect={false}
            />

            {/* Correo */}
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

            {/* Contraseña */}
            <CampoContrasena
              label="Contraseña"
              placeholder="Mínimo 8 caracteres"
              value={password}
              onChangeText={setPassword}
              accessoryLeft={LockIcon}
              secureTextEntry={passwordOculta}
              onToggleVisibility={alternarVisibilidadPassword}
            />

            {/* Confirmar contraseña */}
            <CampoContrasena
              label="Confirmar Contraseña"
              placeholder="Repite tu contraseña"
              value={confirmarPassword}
              onChangeText={setConfirmarPassword}
              accessoryLeft={LockIcon}
              secureTextEntry={confirmarPasswordOculta}
              onToggleVisibility={alternarVisibilidadConfirmarPassword}
            />

            {/* Botón Registrar */}
            <BotonPrimario onPress={manejarRegistro} disabled={cargando}>
              {cargando ? "Creando Cuenta..." : "Crear Cuenta"}
            </BotonPrimario>

            <Divididor />

            {/* Ir a login */}
            <View style={styles.loginContenedor}>
              <Text style={styles.loginTexto}>¿Ya tienes una cuenta?</Text>

              <Text style={styles.loginEnlace} onPress={irALogin}>
                Iniciar sesión
              </Text>
            </View>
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
