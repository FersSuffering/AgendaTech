import { Button, Card, Text } from "@ui-kitten/components";
import { StyleSheet, View } from "react-native";
import { DeleteIcon, EditIcon } from "@/components/icons";
import { Color } from "@/constants/theme";
import type { AsignaturaLocal } from "@/models/asignatura";

interface TarjetaAsignaturaProps {
  asignatura: AsignaturaLocal;
  onEditar: (asignatura: AsignaturaLocal) => void;
  onEliminar: (asignatura: AsignaturaLocal) => void;
}

/**
 * Tarjeta que muestra una asignatura con su color, la inicial de su nombre,
 * profesor y aula, y las acciones de editar y eliminar.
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
  const detalle = [asignatura.profesor, asignatura.aula]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card style={styles.tarjeta}>
      <View style={styles.contenido}>
        <View
          style={[styles.insignia, { backgroundColor: asignatura.color }]}
        >
          <Text style={styles.inicial}>
            {asignatura.nombre.trim().charAt(0).toUpperCase()}
          </Text>
        </View>

        <View style={styles.informacion}>
          <Text category="h6" style={styles.nombre}>
            {asignatura.nombre}
          </Text>

          {detalle !== "" && <Text style={styles.detalle}>{detalle}</Text>}
        </View>
      </View>

      {/* ACCIONES */}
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
        />

        <Button
          size="small"
          appearance="ghost"
          status="danger"
          accessoryLeft={(props) => (
            <DeleteIcon {...props} fill="red" style={styles.iconoAccion} />
          )}
          onPress={() => onEliminar(asignatura)}
          style={styles.botonIcono}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#F3F2F6",
    backgroundColor: "#FFFFFF",
    padding: 13,
    elevation: 1,
    shadowColor: "#77718A",
    shadowOpacity: 0.045,
    shadowRadius: 12,
    shadowOffset: {
      width: 0,
      height: 4,
    },
  },

  contenido: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingBottom: 7,
    paddingHorizontal: 5,
  },

  insignia: {
    width: 54,
    height: 54,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },

  inicial: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "bold",
  },

  informacion: {
    flex: 1,
    gap: 6,
  },

  nombre: {
    color: "#292832",
    fontWeight: "bold",
    fontSize: 18,
    flexShrink: 1,
  },

  detalle: {
    color: Color.secondaryText,
    fontSize: 13,
  },

  // ACCIONES
  acciones: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    paddingHorizontal: 5,
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: "#F5F4F7",
  },

  botonIcono: {
    borderRadius: 12,
  },

  iconoAccion: {
    width: 20,
    height: 20,
  },
});
