import { Button, Text } from "@ui-kitten/components";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import AvisoHost from "@/components/avisoHost";
import { Color } from "@/constants/theme";

interface ModalFormularioProps {
  visible: boolean;
  titulo: string;
  /** Texto del botón principal ("Crear" o "Guardar"). */
  textoGuardar: string;
  guardando: boolean;
  onCerrar: () => void;
  onGuardar: () => void;
  /** Campos del formulario. */
  children: ReactNode;
}

/**
 * Modal para formularios largos (varios campos, calendarios desplegables).
 *
 * A diferencia de `ModalAgenda`, que solo tiene un campo:
 * - La tarjeta tiene una altura máxima y los campos se desplazan dentro de
 *   ella; el título y los botones siempre quedan a la vista.
 * - Al abrir el teclado, el contenido se reduce y se vuelve a centrar en el
 *   espacio libre, en vez de salirse de la pantalla.
 *
 * Usa el `Modal` nativo de React Native (no el de UI Kitten): el de UI Kitten se
 * dibuja en la raíz de la app y queda DETRÁS de las pantallas presentadas como modal
 * (por ejemplo, Asignaturas abierta desde el formulario de una tarea), de modo que
 * "no pasaba nada" al intentar abrirlo.
 *
 * @param props.visible - Indica si el modal está visible.
 * @param props.titulo - Título del formulario.
 * @param props.textoGuardar - Texto del botón principal.
 * @param props.guardando - Deshabilita los botones mientras se guarda.
 * @param props.onCerrar - Se ejecuta al cancelar.
 * @param props.onGuardar - Se ejecuta al confirmar.
 * @param props.children - Campos del formulario.
 */
export default function ModalFormulario({
  visible,
  titulo,
  textoGuardar,
  guardando,
  onCerrar,
  onGuardar,
  children,
}: ModalFormularioProps) {
  const { width, height } = useWindowDimensions();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCerrar}
    >
      <View style={[styles.fondo, { width, height }]}>
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.teclado, { width, height }]}
        pointerEvents="box-none"
      >
        <View style={[styles.tarjeta, { maxHeight: height * 0.88 }]}>
          <Text category="h5" style={styles.titulo}>
            {titulo}
          </Text>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.campos}
          >
            {children}
          </ScrollView>

          <View style={styles.acciones}>
            <Button
              appearance="outline"
              status="basic"
              style={styles.botonCancelar}
              onPress={onCerrar}
              disabled={guardando}
            >
              <Text style={styles.textoCancelar}>Cancelar</Text>
            </Button>

            <Button
              style={styles.botonPrincipal}
              onPress={onGuardar}
              disabled={guardando}
            >
              {textoGuardar}
            </Button>
          </View>
        </View>
        <AvisoHost />
      </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: {
    flex: 1,
    backgroundColor: "rgba(30, 25, 50, 0.42)",
  },

  teclado: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 15,
  },

  tarjeta: {
    width: 330,
    maxWidth: "100%",
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#F3F2F6",
    padding: 16,
    paddingTop: 24,
    backgroundColor: "#FFFFFF",
    elevation: 6,
    shadowColor: "#77718A",
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: {
      width: 0,
      height: 6,
    },
  },

  titulo: {
    textAlign: "center",
    color: "#292832",
    fontWeight: "bold",
    paddingBottom: 15,
  },

  // Se encoge cuando el contenido no cabe (teclado abierto, calendario abierto).
  campos: {
    flexGrow: 0,
    flexShrink: 1,
  },

  acciones: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 8,
  },

  botonCancelar: {
    flex: 1,
    borderRadius: 13,
    borderColor: Color.secondary,
  },

  textoCancelar: {
    color: Color.secondary,
    fontWeight: "bold",
  },

  botonPrincipal: {
    flex: 1,
    borderRadius: 13,
    backgroundColor: "#6038E8",
    borderColor: "#6038E8",
  },
});
