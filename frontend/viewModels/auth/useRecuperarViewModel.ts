/**
 * ViewModel de la pantalla de recuperación de contraseña.
 *
 * Flujo: el usuario captura su correo, se envía un código y se verifica en un
 * modal. Si el código es correcto, navega a la pantalla de restablecer.
 */
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";
import {
  recuperarPassword,
  verificarCodigoRecuperacion,
} from "@/models/services/authService";
import { obtenerMensajeError } from "@/utils/errores";
import {
  esCodigoVerificacionValido,
  esCorreoValido,
} from "@/utils/validaciones";

export function useRecuperarViewModel() {
  const router = useRouter();

  const [correo, setCorreo] = useState("");
  const [codigo, setCodigo] = useState("");

  const [cargando, setCargando] = useState(false);
  const [verificando, setVerificando] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);

  /** Navega a la pantalla de inicio de sesión. */
  const irALogin = () => router.push("/login");

  /**
   * Actualiza el código permitiendo solo dígitos y un máximo de 6 caracteres.
   *
   * @param valor - Texto capturado en el campo del código.
   */
  const manejarCambioCodigo = (valor: string) =>
    setCodigo(valor.replace(/\D/g, "").slice(0, 6));

  /**
   * Valida el correo y solicita el envío del código de verificación.
   * Si es correcto, abre el modal para capturar el código.
   */
  const manejarRecuperacion = async () => {
    if (!correo.trim()) {
      Alert.alert(
        "Campo incompleto",
        "Ingresa tu correo electrónico para continuar.",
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

      const correoNormalizado = correo.trim().toLowerCase();

      await recuperarPassword(correoNormalizado);

      setCorreo(correoNormalizado);
      setCodigo("");
      setModalVisible(true);
    } catch (error: unknown) {
      const mensaje = obtenerMensajeError(
        error,
        "Ocurrió un error inesperado.",
      );

      Alert.alert("Error al recuperar contraseña", mensaje);
    } finally {
      setCargando(false);
    }
  };

  /**
   * Cierra el modal de verificación y limpia el código.
   * No hace nada mientras se está verificando.
   */
  const cerrarModal = () => {
    if (verificando) return;

    setModalVisible(false);
    setCodigo("");
  };

  /**
   * Valida y verifica el código recibido por correo.
   * Si es correcto, cierra el modal y navega a restablecer la contraseña.
   */
  const manejarVerificacionCodigo = async () => {
    if (!codigo.trim()) {
      Alert.alert(
        "Campo incompleto",
        "Ingresa el código que recibiste en tu correo.",
      );
      return;
    }

    if (!esCodigoVerificacionValido(codigo)) {
      Alert.alert(
        "Código inválido",
        "El código debe contener exactamente 6 dígitos.",
      );
      return;
    }

    try {
      setVerificando(true);

      await verificarCodigoRecuperacion(correo, codigo.trim());

      setModalVisible(false);

      router.push({
        pathname: "/restablecer",
        params: {
          correo,
          codigo: codigo.trim(),
        },
      });
    } catch (error: unknown) {
      const mensaje = obtenerMensajeError(
        error,
        "No fue posible verificar el código.",
      );

      Alert.alert("Error de verificación", mensaje);
    } finally {
      setVerificando(false);
    }
  };

  return {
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
  };
}
