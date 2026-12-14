import { Text } from "@ui-kitten/components";
import { Pressable, ScrollView, StyleSheet } from "react-native";
import { Color } from "@/constants/theme";

/** Opciones del filtro de la agenda: "Todos", un estado, "Vencido" o "Archivado". */
export type FiltroAgenda = "Todos" | "Pendiente" | "Hecho" | "Vencido" | "Archivado";

/** Filtro con el que se abre la agenda. */
export const FILTRO_POR_DEFECTO: FiltroAgenda = "Pendiente";

export const OPCIONES_FILTRO: { valor: FiltroAgenda; etiqueta: string }[] = [
  { valor: "Pendiente", etiqueta: "Pendientes" },
  { valor: "Todos", etiqueta: "Todos" },
  { valor: "Hecho", etiqueta: "Hechos" },
  { valor: "Vencido", etiqueta: "Vencidos" },
  { valor: "Archivado", etiqueta: "Archivados" },
];

interface Props {
  seleccionado: FiltroAgenda;
  onSeleccionar: (filtro: FiltroAgenda) => void;
}

/** Fila horizontal de "chips" para filtrar los recordatorios por estado. */
export default function FiltroEstados({ seleccionado, onSeleccionar }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.fila}
    >
      {OPCIONES_FILTRO.map(({ valor, etiqueta }) => {
        const activo = valor === seleccionado;
        return (
          <Pressable
            key={valor}
            accessibilityRole="button"
            accessibilityState={{ selected: activo }}
            onPress={() => onSeleccionar(valor)}
            style={[styles.chip, activo && styles.chipActivo]}
          >
            <Text style={[styles.texto, activo && styles.textoActivo]}>{etiqueta}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Se extiende hasta los bordes de la pantalla para que el scroll no se corte.
  scroll: { marginHorizontal: -24, flexGrow: 0, marginBottom: 18 },
  fila: { paddingHorizontal: 24, gap: 10 },
  chip: {
    backgroundColor: Color.primaryLight, borderRadius: 16,
    paddingHorizontal: 22, paddingVertical: 10,
  },
  chipActivo: { backgroundColor: Color.primary },
  texto: { color: Color.primary, fontSize: 15, fontWeight: "500" },
  textoActivo: { color: Color.white, fontWeight: "bold" },
});
