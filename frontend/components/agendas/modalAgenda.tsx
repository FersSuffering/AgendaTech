import { Button, Card, Input, Text } from "@ui-kitten/components";
import AvisoHost from "@/components/avisoHost";
import {
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Color } from "@/constants/theme";

interface ModalAgendaProps {
  visible: boolean;
  /** `true` si se está editando una agenda existente; `false` si se crea una nueva. */
  editando: boolean;
  nombre: string;
  guardando: boolean;
  onCambiarNombre: (nombre: string) => void;
  onCerrar: () => void;
  onGuardar: () => void;
}

/**
 * Modal para crear o editar una agenda.
 * Muestra un campo con el nombre y los botones "Cancelar" y "Crear"/"Guardar".
 * Usa el `Modal` de React Native (pantalla completa), igual que el de verificación
 * de correo, para que el teclado levante la tarjeta.
 *
 * @param props.visible - Indica si el modal está visible.
 * @param props.editando - Define los textos del título y del botón principal.
 * @param props.nombre - Valor actual del campo de nombre.
 * @param props.guardando - Deshabilita los botones mientras se guarda.
 * @param props.onCambiarNombre - Se ejecuta al escribir en el campo.
 * @param props.onCerrar - Se ejecuta al cancelar.
 * @param props.onGuardar - Se ejecuta al confirmar.
 */
export default function ModalAgenda({
  visible,
  editando,
  nombre,
  guardando,
  onCambiarNombre,
  onCerrar,
  onGuardar,
}: ModalAgendaProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (!guardando) onCerrar();
      }}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.teclado}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.contenidoScroll}
        >
          <Card disabled style={styles.tarjeta}>
            <Text category="h5" style={styles.titulo}>
              {editando ? "Editar Agenda" : "Nueva Agenda"}
            </Text>

            <Input
              label="Nombre de la Agenda"
              placeholder="Ej. Agenda Personal"
              value={nombre}
              onChangeText={onCambiarNombre}
              maxLength={100}
              autoCapitalize="sentences"
              autoFocus
              size="large"
              style={styles.campoNombre}
              textStyle={styles.textoCampoNombre}
            />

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
                {editando ? "Guardar" : "Crear"}
              </Button>
            </View>
          </Card>
        </ScrollView>
        <AvisoHost />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  teclado: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(30, 25, 50, 0.42)",
  },

  contenidoScroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 15,
  },

  tarjeta: {
    width: 330,
    maxWidth: "100%",
    borderRadius: 26,
    padding: 12,
    paddingTop: 22,
    backgroundColor: "#FFFFFF",
  },

  titulo: {
    textAlign: "center",
    color: "#292832",
    fontWeight: "bold",
    paddingBottom: 15,
  },

  campoNombre: {
    marginBottom: 24,
  },

  textoCampoNombre: {
    fontSize: 15,
  },

  acciones: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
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
