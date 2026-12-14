/**
 * ViewModel de la pantalla de restablecer contraseña.
 *
 * Recibe el correo y el código verificados desde la pantalla de recuperar
 * (parámetros de ruta) y envía la nueva contraseña al servidor.
 */
import { avisar } from "@/viewModels/comun/avisos";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { restablecerPassword } from "@/models/services/authService";
import { obtenerMensajeError } from "@/utils/errores";
import { obtenerLongitudEnBytes } from "@/utils/validaciones";

export function useRestablecerViewModel() {
  const router = useRouter();

  // Recibe los parámetros de recuperar
  const { correo, codigo } = useLocalSearchParams<{
    correo: string;
    codigo: string;
  }>();

  const [password, setPassword] = useState("");
  const [confirmarPassword, setConfirmarPassword] = useState("");

  const [passwordOculta, setPasswordOculta] = useState(true);
  const [confirmarPasswordOculta, setConfirmarPasswordOculta] = useState(true);

  const [cargando, setCargando] = useState(false);

  /** Muestra u oculta el texto de la nueva contraseña. */
  const alternarVisibilidadPassword = () =>
    setPasswordOculta((actual) => !actual);

  /** Muestra u oculta el texto de la confirmación de contraseña. */
  const alternarVisibilidadConfirmarPassword = () =>
    setConfirmarPasswordOculta((actual) => !actual);

  /**
   * Valida los datos y restablece la contraseña.
   * Si es correcto, muestra un aviso y regresa al inicio de sesión.
   */
  const manejarRestablecimiento = async () => {
    if (!correo || !codigo) {
      avisar(
        "Solicitud inválida",
        "No se encontraron los datos de recuperación. Vuelve a solicitar un código.",
      );
      return;
    }

    if (!password.trim() || !confirmarPassword.trim()) {
      avisar(
        "Campos incompletos",
        "Ingresa y confirma tu nueva contraseña.",
      );
      return;
    }

    if (password.length < 8) {
      avisar(
        "Contraseña inválida",
        "La contraseña debe tener al menos 8 caracteres.",
      );
      return;
    }

    if (obtenerLongitudEnBytes(password) > 72) {
      avisar(
        "Contraseña demasiado larga",
        "La contraseña no debe superar los 72 bytes.",
      );
      return;
    }

    if (password !== confirmarPassword) {
      avisar(
        "Contraseñas diferentes",
        "Las contraseñas ingresadas no coinciden.",
      );
      return;
    }

    try {
      setCargando(true);

      const respuesta = await restablecerPassword(correo, codigo, password);

      avisar(
        "¡Contraseña actualizada!",
        respuesta.mensaje || "Tu contraseña se ha restablecido correctamente.",
        [
          {
            text: "Iniciar sesión",
            onPress: () => router.replace("/login"),
          },
        ],
      );
    } catch (error: unknown) {
      const mensaje = obtenerMensajeError(
        error,
        "No fue posible restablecer la contraseña.",
      );

      avisar("Error al restablecer", mensaje);
    } finally {
      setCargando(false);
    }
  };

  return {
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
  };
}
