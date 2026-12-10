/**
 * ViewModel de la pantalla de inicio de sesión.
 *
 * Contiene el estado del formulario, las validaciones y las acciones
 * (iniciar sesión, navegar). La vista solo consume lo que este hook devuelve.
 */
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { useAuth } from "@/viewModels/auth/authContext";
import { irSinHistorial } from "@/viewModels/auth/navegacionSesion";
import { obtenerMensajeError } from "@/utils/errores";
import { esCorreoValido } from "@/utils/validaciones";

export function useLoginViewModel() {
  const router = useRouter();
  const { iniciarSesion } = useAuth();

  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [passwordOculta, setPasswordOculta] = useState(true);
  const [cargando, setCargando] = useState(false);

  /** Muestra u oculta el texto de la contraseña. */
  const alternarVisibilidadPassword = () =>
    setPasswordOculta((actual) => !actual);

  /** Navega a la pantalla de recuperación de contraseña. */
  const irARecuperar = () => router.push("/recuperar");

  /** Navega a la pantalla de registro. */
  const irARegistrar = () => router.push("/registrar");

  /**
   * Valida el formulario e inicia sesión.
   * Si es correcto, muestra un aviso y redirige a las pestañas principales.
   * Si falla, muestra el mensaje de error.
   */
  const manejarInicioSesion = async () => {
    if (!correo.trim() || !password.trim()) {
      Alert.alert(
        "Campos incompletos",
        "Ingresa tu correo electrónico y contraseña.",
      );
      return;
    }

    if (!esCorreoValido(correo)) {
      Alert.alert(
        "Correo inválido",
        "Verifica que tu correo electrónico sea correcto.",
      );
      return;
    }

    try {
      setCargando(true);

      // Iniciar sesión y actualizar el contexto
      await iniciarSesion(correo.trim().toLowerCase(), password);

      Alert.alert("¡Bienvenido!", "Se ha iniciado sesión correctamente.", [
        {
          text: "Continuar",
          onPress: () => irSinHistorial(router, "/(tabs)"),
        },
      ]);
    } catch (error: unknown) {
      const mensaje = obtenerMensajeError(
        error,
        "Ocurrió un error inesperado.",
      );

      Alert.alert("Error", mensaje);
    } finally {
      setCargando(false);
    }
  };

  return {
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
  };
}
