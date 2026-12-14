import { Calendar, Input, Text } from "@ui-kitten/components";
import { useState } from "react";
import {
  Keyboard,
  StyleSheet,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { CalendarIcon } from "@/components/icons";
import { servicioFechas } from "@/constants/fechas";
import { Color } from "@/constants/theme";
import { fechaATexto, formatearFecha, textoAFecha } from "@/utils/fechas";

/** Rango de fechas que se puede elegir. */
const fechaMinima = new Date(2000, 0, 1);
const fechaMaxima = new Date(2100, 11, 31);

interface CampoFechaProps {
  label: string;
  /** Fecha con formato `YYYY-MM-DD`. */
  valor: string;
  /** Se ejecuta con la fecha elegida (`YYYY-MM-DD`). */
  onCambiar: (valor: string) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Selector de fecha con etiqueta superior (mismo estilo que `Campo`).
 * Al tocarlo, el calendario se despliega DENTRO del formulario (no como una
 * ventana flotante), porque un calendario flotante dentro de un modal no
 * recibe bien los toques. Al elegir un día, el calendario se cierra.
 * Trabaja con texto `YYYY-MM-DD`, que es el formato que guarda la base.
 *
 * @param props.label - Etiqueta que se muestra sobre el selector.
 * @param props.valor - Fecha actual en formato `YYYY-MM-DD`.
 * @param props.onCambiar - Recibe la nueva fecha en formato `YYYY-MM-DD`.
 */
export default function CampoFecha({
  label,
  valor,
  onCambiar,
  style,
}: CampoFechaProps) {
  const [abierto, setAbierto] = useState(false);

  const fecha = textoAFecha(valor);

  /** Abre o cierra el calendario (y oculta el teclado si estaba abierto). */
  const alternar = () => {
    Keyboard.dismiss();
    setAbierto((actual) => !actual);
  };

  return (
    <View style={[styles.contenedor, style]}>
      <Text style={styles.etiqueta}>{label}</Text>

      <TouchableOpacity
        onPress={alternar}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatearFecha(valor)}`}
      >
        {/* Solo muestra la fecha: el toque lo recibe el contenedor. */}
        <View pointerEvents="none">
          <Input
            size="large"
            status="basic"
            value={formatearFecha(valor)}
            editable={false}
            accessoryLeft={(props) => (
              <CalendarIcon {...props} selected={abierto} fill={Color.primary} />
            )}
            style={styles.input}
            textStyle={styles.textoInput}
          />
        </View>
      </TouchableOpacity>

      {abierto && (
        <View style={styles.calendario}>
          <Calendar
            date={fecha ?? undefined}
            initialVisibleDate={fecha ?? undefined}
            min={fechaMinima}
            max={fechaMaxima}
            dateService={servicioFechas}
            onSelect={(elegida) => {
              onCambiar(fechaATexto(elegida));
              setAbierto(false);
            }}
            style={styles.calendarioInterno}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    marginBottom: 23,
  },
  etiqueta: {
    fontSize: 14,
    fontWeight: "700",
    color: Color.text,
    marginBottom: 10,
  },
  input: {
    backgroundColor: Color.inputBackground,
    borderRadius: 15,
    borderColor: Color.border,
  },
  textoInput: {
    fontSize: 14,
    color: Color.text,
  },
  calendario: {
    marginTop: 10,
    alignItems: "center",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Color.border,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  calendarioInterno: {
    alignSelf: "stretch",
    borderWidth: 0,
  },
});
