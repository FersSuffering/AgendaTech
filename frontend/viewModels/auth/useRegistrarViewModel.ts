/**
 * ViewModel de la pantalla de registro de usuario.
 *
 * Contiene el estado del formulario, las validaciones y la acción de
 * registrar. La vista solo consume lo que este hook devuelve.
 */
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import { registrarUsuario } from "@/models/services/authService";
import { obtenerMensajeError } from "@/utils/errores";
import { esCorreoValido } from "@/utils/validaciones";

export function useRegistrarViewModel() {
  const router = useRouter();

  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [confirmarPassword, setConfirmarPassword] = useState("");

  const [passwordOculta, setPasswordOculta] = useState(true);
  const [confirmarPasswordOculta, setConfirmarPasswordOculta] = useState(true);

  const [cargando, setCargando] = useState(false);

  /** Muestra u oculta el texto de la contraseña. */
  const alternarVisibilidadPassword = () =>
    setPasswordOculta((actual) => !actual);

  /** Muestra u oculta el texto de la confirmación de contraseña. */
  const alternarVisibilidadConfirmarPassword = () =>
    setConfirmarPasswordOculta((actual) => !actual);

  /** Navega a la pantalla de inicio de sesión. */
  const irALogin = () => router.push("/login");

  /**
   * Valida el formulario y registra al usuario.
   * Si es correcto, muestra un aviso y lleva a la pantalla de inicio de sesión.
   * Si falla, muestra el mensaje de error.
   */
  const manejarRegistro = async () => {
    if (
      !nombre.trim() ||
      !correo.trim() ||
      !password.trim() ||
      !confirmarPassword.trim()
    ) {
      Alert.alert(
        "Campos incompletos",
        "Completa todos los campos para continuar.",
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

    if (password.length < 8) {
      Alert.alert(
        "Contraseña débil",
        "La contraseña debe tener al menos 8 caracteres.",
      );
      return;
    }

    if (password !== confirmarPassword) {
      Alert.alert("Contraseñas diferentes", "Las contraseñas no coinciden.");
      return;
    }

    try {
      setCargando(true);

      const respuesta = await registrarUsuario(
        nombre.trim(),
        correo.trim().toLowerCase(),
        password,
      );

      Alert.alert(
        "¡Registro exitoso!",
        `Tu cuenta ha sido creada, ${respuesta.usuario.nombre}.`,
        [
          {
            text: "Continuar",
            onPress: () => router.replace("/login"),
          },
        ],
      );
    } catch (error: unknown) {
      const mensaje = obtenerMensajeError(
        error,
        "Ocurrió un error inesperado.",
      );

      Alert.alert("Error al registrar", mensaje);
    } finally {
      setCargando(false);
    }
  };

  return {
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
  };
}
