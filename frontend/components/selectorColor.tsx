import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Text } from "@ui-kitten/components";
import { CheckIcon } from "@/components/icons";
import { Color } from "@/constants/theme";

interface SelectorColorProps {
  label: string;
  /** Color elegido (`#RRGGBB`). */
  valor: string;
  /** Colores disponibles (`#RRGGBB`). */
  colores: readonly string[];
  onCambiar: (color: string) => void;
}

/**
 * Selector de color: una fila de círculos, el elegido lleva una palomita.
 *
 * @param props.label - Etiqueta que se muestra sobre los colores.
 * @param props.valor - Color elegido.
 * @param props.colores - Colores que se ofrecen.
 * @param props.onCambiar - Recibe el color tocado.
 */
export default function SelectorColor({
  label,
  valor,
  colores,
  onCambiar,
}: SelectorColorProps) {
  return (
    <>
      <Text style={styles.etiqueta}>{label}</Text>

      <View style={styles.fila}>
        {colores.map((color) => {
          const elegido = color.toUpperCase() === valor.toUpperCase();

          return (
            <TouchableOpacity
              key={color}
              onPress={() => onCambiar(color)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={`Color ${color}`}
              accessibilityState={{ selected: elegido }}
              style={[styles.color, { backgroundColor: color }]}
            >
              {elegido && <CheckIcon fill="#FFFFFF" style={styles.palomita} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  etiqueta: {
    fontSize: 14,
    fontWeight: "700",
    color: Color.text,
    marginBottom: 10,
  },
  fila: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 23,
  },
  color: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  palomita: {
    width: 20,
    height: 20,
  },
});
