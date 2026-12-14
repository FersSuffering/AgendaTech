import { Text } from "@ui-kitten/components";
import { StyleSheet, View } from "react-native";
import { ClassIcon } from "@/components/icons";
import { Color } from "@/constants/theme";
import type { ClaseDeHoy } from "@/models/inicio";
import { conOpacidad } from "@/utils/colores";
import { formatearHora } from "@/utils/fechas";

/** Ancho de la tarjeta (px); la vista lo usa para colocar la lista sobre la clase en curso. */
export const ANCHO_TARJETA_CLASE = 200;

interface Props {
  claseDeHoy: ClaseDeHoy;
}

/**
 * Tarjeta de una clase de hoy, del color de su asignatura: hora de inicio,
 * nombre y una barra con lo que va de la clase. Las clases que ya terminaron se
 * ven atenuadas y la que está en curso lleva un borde del color de la asignatura.
 */
export default function TarjetaClaseHoy({ claseDeHoy }: Props) {
  const { clase, estado, progreso } = claseDeHoy;
  const color = clase.color || Color.primary;

  return (
    <View
      accessible
      accessibilityLabel={`${clase.asignatura}, ${formatearHora(clase.horaInicio)}${
        estado === "actual" ? ", en curso" : estado === "pasada" ? ", terminada" : ""
      }`}
      style={[
        styles.tarjeta,
        { backgroundColor: conOpacidad(color, 0.14), borderColor: estado === "actual" ? color : "transparent" },
        estado === "pasada" && styles.atenuada,
      ]}
    >
      <View style={styles.fila}>
        <Text style={styles.hora}>{formatearHora(clase.horaInicio)}</Text>
        <View style={[styles.icono, { backgroundColor: conOpacidad(color, 0.2) }]}>
          <ClassIcon fill={color} style={styles.iconoClase} />
        </View>
      </View>

      <Text numberOfLines={2} style={styles.nombre}>{clase.asignatura}</Text>

      <View style={styles.pista}>
        <View style={[styles.avance, { backgroundColor: color, width: `${Math.round(progreso * 100)}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    width: ANCHO_TARJETA_CLASE,
    minHeight: 132,
    justifyContent: "space-between",
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 16,
  },
  atenuada: { opacity: 0.5 },
  fila: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  hora: { color: Color.secondaryText, fontSize: 13, fontWeight: "600" },
  icono: { width: 32, height: 32, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  iconoClase: { width: 18, height: 18 },
  nombre: { color: Color.text, fontSize: 16, fontWeight: "700", marginVertical: 10 },
  pista: { height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: Color.white },
  avance: { height: "100%", borderRadius: 4 },
});
