import { Button, Text } from "@ui-kitten/components";
import { StyleSheet, View } from "react-native";
import { DeleteIcon, EditIcon } from "@/components/icons";
import { Color } from "@/constants/theme";
import type { AsignaturaLocal } from "@/models/asignatura";
import { colorSobre, conOpacidad } from "@/utils/colores";

interface TarjetaAsignaturaProps {
  asignatura: AsignaturaLocal;
  onEditar: (asignatura: AsignaturaLocal) => void;
  onEliminar: (asignatura: AsignaturaLocal) => void;
}

/**
 * Tarjeta de una asignatura, del color de la asignatura (igual que las del
 * tablero de inicio): su inicial, el nombre, profesor y aula, y las acciones
 * de editar y eliminar.
 *
 * @param props.asignatura - Asignatura a mostrar.
 * @param props.onEditar - Se ejecuta al presionar el botón de editar.
 * @param props.onEliminar - Se ejecuta al presionar el botón de eliminar.
 */
export default function TarjetaAsignatura({
  asignatura,
  onEditar,
  onEliminar,
}: TarjetaAsignaturaProps) {
  const color = asignatura.color || Color.primary;
  const detalle = [asignatura.profesor, asignatura.aula]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={[styles.tarjeta, { backgroundColor: conOpacidad(color, 0.14) }]}>
      <View style={[styles.insignia, { backgroundColor: color }]}>
        <Text style={[styles.inicial, { color: colorSobre(color, Color.text) }]}>
          {asignatura.nombre.trim().charAt(0).toUpperCase()}
        </Text>
      </View>

      <View style={styles.informacion}>
        <Text numberOfLines={1} style={styles.nombre}>
          {asignatura.nombre}
        </Text>

        {detalle !== "" && (
          <Text numberOfLines={1} style={styles.detalle}>
            {detalle}
          </Text>
        )}
      </View>

      {/* ACCIONES (a la derecha, en la misma fila) */}
      <View style={styles.acciones}>
        <Button
          size="small"
          appearance="ghost"
          status="basic"
          accessoryLeft={(props) => (
            <EditIcon {...props} style={styles.iconoAccion} />
          )}
          onPress={() => onEditar(asignatura)}
          style={styles.botonIcono}
          accessibilityLabel="Editar asignatura"
        />

        <Button
          size="small"
          appearance="ghost"
          status="danger"
          accessoryLeft={(props) => (
            <DeleteIcon {...props} fill={Color.danger} style={styles.iconoAccion} />
          )}
          onPress={() => onEliminar(asignatura)}
          style={styles.botonIcono}
          accessibilityLabel="Eliminar asignatura"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 14,
  },

  insignia: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  inicial: {
    fontSize: 18,
    fontWeight: "700",
  },

  informacion: {
    flex: 1,
    marginHorizontal: 14,
  },

  nombre: {
    color: Color.text,
    fontSize: 16,
    fontWeight: "700",
  },

  detalle: {
    color: Color.secondaryText,
    fontSize: 13,
    marginTop: 3,
  },

  // ACCIONES
  acciones: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
  },

  botonIcono: {
    borderRadius: 12,
  },

  iconoAccion: {
    width: 20,
    height: 20,
  },
});
