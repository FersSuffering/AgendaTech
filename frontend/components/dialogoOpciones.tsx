import { Text } from "@ui-kitten/components";
import { useEffect } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Color } from "@/constants/theme";
import { marcarCambioDeModal } from "@/viewModels/comun/avisos";

/** Una opción del diálogo. `peligro` la muestra con texto rojo (acciones que eliminan). */
export interface OpcionDialogo {
  clave: string;
  texto: string;
  peligro?: boolean;
}

interface Props {
  visible: boolean;
  titulo: string;
  mensaje?: string;
  opciones: OpcionDialogo[];
  onElegir: (clave: string) => void;
  /** Se llama al tocar "Cancelar" o el botón atrás. */
  onCancelar: () => void;
}

/**
 * Diálogo con una lista de opciones y un botón "Cancelar". A diferencia de
 * `Alert`, las opciones peligrosas se ven en rojo en iOS y en Android.
 */
export default function DialogoOpciones({
  visible, titulo, mensaje, opciones, onElegir, onCancelar,
}: Props) {
  // Los avisos esperan a que termine la animación de este diálogo.
  useEffect(() => { marcarCambioDeModal(); }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancelar}>
      <View style={styles.fondo}>
        <Pressable style={styles.contenido} onPress={(e) => e.stopPropagation()}>
          <Text category="h6" style={styles.titulo}>{titulo}</Text>
          {!!mensaje && <Text style={styles.mensaje}>{mensaje}</Text>}

          <View style={styles.lista}>
            {opciones.map((opcion) => (
              <Pressable
                key={opcion.clave}
                accessibilityRole="button"
                style={styles.opcion}
                onPress={() => onElegir(opcion.clave)}
              >
                <Text style={[styles.textoOpcion, opcion.peligro && styles.textoPeligro]}>
                  {opcion.texto}
                </Text>
              </Pressable>
            ))}
            <Pressable accessibilityRole="button" style={[styles.opcion, styles.ultima]} onPress={onCancelar}>
              <Text style={styles.textoCancelar}>Cancelar</Text>
            </Pressable>
          </View>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "center", padding: 25 },
  contenido: { backgroundColor: Color.white, borderRadius: 22, padding: 20, elevation: 8 },
  titulo: { color: Color.text, fontWeight: "bold", marginBottom: 8 },
  mensaje: { color: Color.secondaryText, fontSize: 14, marginBottom: 8 },
  lista: { marginTop: 6 },
  opcion: {
    minHeight: 48, justifyContent: "center", alignItems: "center",
    borderBottomWidth: 1, borderBottomColor: Color.border,
  },
  ultima: { borderBottomWidth: 0 },
  textoOpcion: { color: Color.primary, fontSize: 15, fontWeight: "600", textAlign: "center" },
  textoPeligro: { color: Color.danger },
  textoCancelar: { color: Color.secondaryText, fontSize: 15, fontWeight: "600" },
});
