import { Text } from "@ui-kitten/components";
import { StyleSheet, View } from "react-native";
import CirculoProgreso from "@/components/inicio/circuloProgreso";
import { Color } from "@/constants/theme";
import { detalleProgreso, type ProgresoAsignatura } from "@/models/inicio";
import { colorSobre, conOpacidad } from "@/utils/colores";

interface Props {
  progreso: ProgresoAsignatura;
}

/**
 * Tarjeta del progreso semanal de una asignatura, del color de la asignatura:
 * su inicial, el nombre, cuántas tareas y exámenes tiene la semana y, a la
 * derecha, el círculo con el porcentaje de los que ya están hechos.
 */
export default function TarjetaProgresoAsignatura({ progreso }: Props) {
  const color = progreso.color || Color.primary;

  return (
    <View style={[styles.tarjeta, { backgroundColor: conOpacidad(color, 0.14) }]}>
      <View style={[styles.insignia, { backgroundColor: color }]}>
        <Text style={[styles.inicial, { color: colorSobre(color, Color.text) }]}>
          {progreso.asignatura.trim().charAt(0).toUpperCase()}
        </Text>
      </View>

      <View style={styles.informacion}>
        <Text numberOfLines={1} style={styles.nombre}>{progreso.asignatura}</Text>
        <Text numberOfLines={1} style={styles.detalle}>{detalleProgreso(progreso)}</Text>
      </View>

      <CirculoProgreso
        porcentaje={progreso.porcentaje}
        tamano={58}
        grosor={6}
        colorProgreso={color}
        colorPista={conOpacidad(color, 0.22)}
        colorTexto={Color.text}
        tamanoTexto={13}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  insignia: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  inicial: { fontSize: 18, fontWeight: "700" },
  informacion: { flex: 1, marginHorizontal: 14 },
  nombre: { color: Color.text, fontSize: 16, fontWeight: "700" },
  detalle: { color: Color.secondaryText, fontSize: 13, marginTop: 3 },
});
