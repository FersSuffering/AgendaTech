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

interface ModalVerificacionCodigoProps {
  visible: boolean;
  codigo: string;
  verificando: boolean;
  onCambiarCodigo: (codigo: string) => void;
  onCerrar: () => void;
  onVerificar: () => void;
}

/**
 * Modal para capturar y verificar el código de 6 dígitos enviado al correo.
 * El botón "Continuar" solo se habilita cuando el código tiene 6 dígitos.
 * Usa el `Modal` de React Native (pantalla completa) para que
 * `KeyboardAvoidingView` pueda levantar la tarjeta cuando se abre el teclado
 * numérico y el código se vea mientras se escribe.
 *
 * @param props.visible - Indica si el modal está visible.
 * @param props.codigo - Valor actual del código.
 * @param props.verificando - Deshabilita los botones mientras se verifica.
 * @param props.onCambiarCodigo - Se ejecuta al escribir en el campo.
 * @param props.onCerrar - Se ejecuta al cancelar.
 * @param props.onVerificar - Se ejecuta al presionar "Continuar".
 */
export default function ModalVerificacionCodigo({
  visible,
  codigo,
  verificando,
  onCambiarCodigo,
  onCerrar,
  onVerificar,
}: ModalVerificacionCodigoProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        if (!verificando) onCerrar();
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
              Verificar Correo
            </Text>

            <Text style={styles.descripcion}>
              Introduce el código que recibiste para continuar.
            </Text>

            <Input
              label="Código de Verificación"
              placeholder="000000"
              value={codigo}
              onChangeText={onCambiarCodigo}
              keyboardType="number-pad"
              maxLength={6}
              size="large"
              autoFocus
              textStyle={styles.textoCodigo}
            />

            <Text style={styles.textoValidez}>
              El código tiene una validez de 10 minutos.
            </Text>

            <View style={styles.acciones}>
              <Button
                size="small"
                appearance="outline"
                status="basic"
                style={styles.botonCancelar}
                onPress={onCerrar}
                disabled={verificando}
              >
                <Text style={styles.textoCancelar}>Cancelar</Text>
              </Button>

              <Button
                size="small"
                style={styles.botonPrincipal}
                onPress={onVerificar}
                disabled={verificando || codigo.length !== 6}
              >
                {verificando ? "Verificando..." : "Continuar"}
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
    paddingBottom: 12,
  },

  descripcion: {
    fontSize: 14,
    color: Color.secondaryText,
    lineHeight: 21,
    textAlign: "left",
    marginBottom: 20,
  },

  textoCodigo: {
    textAlign: "center",
    fontSize: 23,
    fontWeight: "bold",
    letterSpacing: 8,
  },

  textoValidez: {
    textAlign: "center",
    color: Color.secondaryText,
    fontSize: 12,
    marginTop: 12,
  },

  acciones: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 16,
  },

  botonCancelar: {
    flex: 1,
    borderRadius: 11,
    borderColor: Color.secondary,
    minHeight: 38,
  },

  botonPrincipal: {
    flex: 1,
    borderRadius: 11,
    backgroundColor: "#6038E8",
    borderColor: "#6038E8",
    minHeight: 38,
  },

  textoCancelar: {
    color: Color.secondary,
    fontWeight: "bold",
    fontSize: 12,
  },
});
