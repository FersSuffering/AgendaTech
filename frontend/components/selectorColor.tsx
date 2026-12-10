import { useState } from "react";
import { Pressable, StyleSheet, TouchableOpacity, View } from "react-native";
import { Icon, Text, type IconProps } from "@ui-kitten/components";
import { paletaColores } from "@/constants/colores";
import { Color } from "@/constants/theme";

const CheckIcon = (props: IconProps) => <Icon {...props} name="checkmark" />;
const ChevronDownIcon = (props: IconProps) => <Icon {...props} name="chevron-down" />;

interface SelectorColorProps {
  label: string;
  /** Color elegido (`#RRGGBB`). */
  valor: string;
  onCambiar: (color: string) => void;
}

/**
 * Selector de color: una fila con el color actual y su nombre que, al tocarla,
 * despliega la paleta dentro del formulario (no como ventana flotante, para
 * que funcione también dentro de otros modales). Al elegir se cierra.
 *
 * @param props.label - Etiqueta que se muestra sobre el selector.
 * @param props.valor - Color elegido.
 * @param props.onCambiar - Recibe el color tocado.
 */
export default function SelectorColor({ label, valor, onCambiar }: SelectorColorProps) {
  const [abierto, setAbierto] = useState(false);
  const actual = paletaColores.find((c) => c.valor.toUpperCase() === valor.toUpperCase());

  return (
    <View style={styles.contenedor}>
      <Text style={styles.etiqueta}>{label}</Text>

      <Pressable
        style={styles.selector}
        onPress={() => setAbierto((a) => !a)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${actual?.nombre ?? "Personalizado"}`}
      >
        <View style={[styles.muestra, { backgroundColor: valor }]} />
        <Text style={styles.valor}>{actual?.nombre ?? "Personalizado"}</Text>
        <ChevronDownIcon
          fill={Color.secondaryText}
          style={[styles.flecha, abierto && styles.flechaAbierta]}
        />
      </Pressable>

      {abierto && (
        <View style={styles.paleta}>
          {paletaColores.map((opcion) => {
            const elegido = opcion.valor === actual?.valor;
            return (
              <TouchableOpacity
                key={opcion.valor}
                style={styles.opcion}
                activeOpacity={0.7}
                onPress={() => { onCambiar(opcion.valor); setAbierto(false); }}
                accessibilityRole="button"
                accessibilityLabel={`Color ${opcion.nombre}`}
                accessibilityState={{ selected: elegido }}
              >
                <View style={[styles.muestraGrande, { backgroundColor: opcion.valor }]} />
                <Text category="c1" style={styles.nombre}>{opcion.nombre}</Text>
                {elegido && <CheckIcon fill={Color.primary} style={styles.palomita} />}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { marginBottom: 23 },
  etiqueta: { fontSize: 14, fontWeight: "700", color: Color.text, marginBottom: 10 },
  selector: {
    minHeight: 56, backgroundColor: Color.inputBackground, borderWidth: 1,
    borderColor: Color.border, borderRadius: 15, flexDirection: "row",
    alignItems: "center", paddingHorizontal: 15,
  },
  muestra: { width: 20, height: 20, borderRadius: 10, marginRight: 13 },
  valor: { flex: 1, color: Color.text, fontSize: 14 },
  flecha: { width: 20, height: 20 },
  flechaAbierta: { transform: [{ rotate: "180deg" }] },
  paleta: {
    marginTop: 10, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between",
    backgroundColor: Color.white, borderWidth: 1, borderColor: Color.border,
    borderRadius: 15, paddingHorizontal: 14, paddingVertical: 6,
  },
  opcion: { width: "48%", flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 10 },
  muestraGrande: { width: 28, height: 28, borderRadius: 14 },
  nombre: { color: Color.text },
  palomita: { width: 18, height: 18, marginLeft: "auto" },
});
