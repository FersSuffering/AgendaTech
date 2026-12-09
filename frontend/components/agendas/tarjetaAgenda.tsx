import { Button, Card, Text } from "@ui-kitten/components";
import { StyleSheet, View } from "react-native";
import {
  AgendasIcon,
  AgendaStatusIcon,
  DeleteIcon,
  EditIcon,
} from "@/components/icons";
import { Color } from "@/constants/theme";
import { esAgendaActiva, type Agenda } from "@/models/agenda";

interface TarjetaAgendaProps {
  agenda: Agenda;
  onSeleccionar: (agenda: Agenda) => void;
  onEditar: (agenda: Agenda) => void;
  onEliminar: (agenda: Agenda) => void;
}

/**
 * Tarjeta que muestra una agenda con sus acciones: seleccionar, editar y eliminar.
 * La agenda activa se resalta con borde de color primario.
 *
 * @param props.agenda - Agenda a mostrar.
 * @param props.onSeleccionar - Se ejecuta al presionar "Seleccionar".
 * @param props.onEditar - Se ejecuta al presionar el botón de editar.
 * @param props.onEliminar - Se ejecuta al presionar el botón de eliminar.
 */
export default function TarjetaAgenda({
  agenda,
  onSeleccionar,
  onEditar,
  onEliminar,
}: TarjetaAgendaProps) {
  const activa = esAgendaActiva(agenda);

  return (
    <Card style={[styles.tarjeta, activa && styles.tarjetaActiva]}>
      <View style={styles.contenido}>
        <View style={styles.contenedorIcono}>
          <AgendasIcon
            selected={activa}
            fill={Color.primary}
            style={styles.icono}
          />
        </View>

        <View style={styles.informacion}>
          <Text category="h6" style={styles.nombre}>
            {agenda.nombre}
          </Text>
        </View>
      </View>

      {/* ACCIONES */}
      <View style={styles.acciones}>
        <Button
          size="small"
          appearance="outline"
          status="basic"
          accessoryLeft={(props) => (
            <AgendaStatusIcon
              {...props}
              selected={activa}
              fill={activa ? Color.primary : Color.secondary}
              style={styles.iconoAccion}
            />
          )}
          disabled={activa}
          onPress={() => onSeleccionar(agenda)}
          style={[
            styles.botonSeleccionar,
            activa && styles.botonSeleccionada,
          ]}
        >
          <Text
            style={[
              styles.textoSeleccionar,
              activa && styles.textoSeleccionada,
            ]}
          >
            {activa ? "Seleccionada" : "Seleccionar"}
          </Text>
        </Button>

        <Button
          size="small"
          appearance="ghost"
          status="basic"
          accessoryLeft={(props) => (
            <EditIcon {...props} style={styles.iconoAccion} />
          )}
          onPress={() => onEditar(agenda)}
          style={styles.botonIcono}
        />

        <Button
          size="small"
          appearance="ghost"
          status="danger"
          accessoryLeft={(props) => (
            <DeleteIcon {...props} fill="red" style={styles.iconoAccion} />
          )}
          onPress={() => onEliminar(agenda)}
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

  tarjetaActiva: {
    borderColor: Color.primary,
    borderWidth: 1.5,
    backgroundColor: "#FFFFFF",
  },

  contenido: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingBottom: 7,
    paddingHorizontal: 5,
  },

  contenedorIcono: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: "#F0EAFF",
    alignItems: "center",
    justifyContent: "center",
  },

  icono: {
    width: 27,
    height: 27,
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

  botonSeleccionar: {
    marginRight: "auto",
    borderRadius: 13,
    borderColor: Color.secondary,
  },

  botonSeleccionada: {
    borderColor: Color.primary,
  },

  textoSeleccionar: {
    color: Color.secondary,
    fontSize: 12,
  },

  textoSeleccionada: {
    color: Color.primary,
    fontSize: 12,
  },

  botonIcono: {
    borderRadius: 12,
  },

  iconoAccion: {
    width: 20,
    height: 20,
  },
});
