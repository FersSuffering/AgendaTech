/**
 * Vista de inicio de sesión.
 * Solo contiene la interfaz; el estado y las acciones están en `useLoginViewModel`.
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
import { LockIcon, LogoIcon, MailIcon } from "@/components/icons";
import Tarjeta from "@/components/tarjeta";
import { Color } from "@/constants/theme";
import { useLoginViewModel } from "@/viewModels/auth/useLoginViewModel";

export default function LoginView() {
  const {
    correo,
    setCorreo,
    password,
    setPassword,
    passwordOculta,
    cargando,
    alternarVisibilidadPassword,
    irARecuperar,
    irARegistrar,
    manejarInicioSesion,
  } = useLoginViewModel();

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
          {/* Encabezado */}
          <View style={styles.encabezado}>
            <View style={styles.logo}>
              <LogoIcon fill={Color.white} style={styles.iconoLogo} />
            </View>

            <Text style={styles.titulo}>AgendaTech</Text>

            <Text style={styles.subtitulo}>APRENDE. ORGANIZA. PLANEA.</Text>
          </View>

          {/* Tarjeta de login */}
          <Tarjeta>
            <View style={styles.encabezadoTarjeta}>
              <Text style={styles.tarjetaTitulo}>Inicia Sesión</Text>

              <Text style={styles.tarjetaDescripcion}>
                Tu vida escolar en la palma de tu mano.
              </Text>
            </View>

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
              placeholder="Ingresa tu contraseña"
              value={password}
              onChangeText={setPassword}
              accessoryLeft={LockIcon}
              secureTextEntry={passwordOculta}
              onToggleVisibility={alternarVisibilidadPassword}
            />

            {/* Recuperar */}
            <View style={styles.recuperarContenedor}>
              <Text style={styles.recuperarTexto}>
                ¿Olvidaste tu contraseña?
              </Text>
              <Text style={styles.recuperarEnlace} onPress={irARecuperar}>
                Recupérala
              </Text>
            </View>

            {/* Botón de Iniciar Sesión */}
            <BotonPrimario onPress={manejarInicioSesion} disabled={cargando}>
              {cargando ? "Iniciando Sesión..." : "Iniciar Sesión"}
            </BotonPrimario>

            <Divididor />

            {/* Registro */}
            <View style={styles.registrarContenedor}>
              <Text style={styles.registrarTexto}>
                ¿Aún no tienes una cuenta?
              </Text>

              <Text style={styles.registrarEnlace} onPress={irARegistrar}>
                Crear cuenta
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

  encabezado: {
    alignItems: "center",
    marginBottom: 32,
  },

  logo: {
    width: 76,
    height: 76,
    borderRadius: 25,
    backgroundColor: Color.primary,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
    shadowColor: Color.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },

  iconoLogo: {
    width: 50,
    height: 45,
  },

  titulo: {
    fontSize: 28,
    fontWeight: "800",
    color: Color.text,
    letterSpacing: -0.8,
  },

  subtitulo: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
    color: Color.secondaryText,
    marginTop: 7,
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
  },

  recuperarContenedor: {
    marginTop: -5,
    marginBottom: 25,
    flexDirection: "row",
    justifyContent: "space-between",
    // Misma línea base: el texto y el enlace se leen como un solo renglón.
    alignItems: "baseline",
  },

  recuperarTexto: {
    fontSize: 12,
    lineHeight: 16,
    color: Color.secondaryText,
  },

  recuperarEnlace: {
    fontSize: 12,
    lineHeight: 16,
    color: Color.primary,
    fontWeight: "700",
  },

  registrarContenedor: {
    alignItems: "center",
    gap: 7,
  },

  registrarTexto: {
    fontSize: 13,
    color: Color.secondaryText,
  },

  registrarEnlace: {
    fontSize: 14,
    fontWeight: "800",
    color: Color.primary,
  },
});
