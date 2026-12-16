import DateTimePicker, { type DateTimePickerChangeEvent } from "@react-native-community/datetimepicker";
import { Button, Text } from "@ui-kitten/components";
import { useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { ChevronDownIcon, ClockIcon } from "@/components/icons";
import { Color } from "@/constants/theme";
import { abrirSelectorHoraAndroid } from "@/utils/selectorHora";

interface CampoHoraProps {
  label: string;
  /** Hora actual (solo importan la hora y los minutos). */
  valor: Date;
  /** Se ejecuta con la hora elegida. */
  onCambiar: (valor: Date) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Selector de hora con etiqueta superior: mismo estilo y mismo selector nativo
 * que "Hora de Vencimiento" de los formularios. En iOS el reloj se despliega
 * debajo del campo con un botón "Aceptar"; en Android es un diálogo nativo.
 *
 * @param props.label - Etiqueta que se muestra sobre el selector.
 * @param props.valor - Hora actual.
 * @param props.onCambiar - Recibe la hora elegida.
 */
export default function CampoHora({ label, valor, onCambiar, style }: CampoHoraProps) {
  const [abierto, setAbierto] = useState(false);

  const texto = valor.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });

  const seleccionar = (_evento: DateTimePickerChangeEvent, hora: Date) => {
    onCambiar(hora);
  };

  return (
    <View style={style}>
      <Text style={styles.etiqueta}>{label}</Text>

      <Pressable
        style={styles.selector}
        onPress={() => (Platform.OS === "ios" ? setAbierto(true) : abrirSelectorHoraAndroid(valor, onCambiar))}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${texto}`}
      >
        <ClockIcon fill={Color.primary} style={styles.icono} />
        <Text style={styles.valor}>{texto}</Text>
        <ChevronDownIcon fill={Color.secondaryText} style={styles.flecha} />
      </Pressable>

      {abierto && Platform.OS === "ios" && (
        <View style={styles.selectorHora}>
          <DateTimePicker
            value={valor}
            mode="time"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onValueChange={seleccionar}
            onDismiss={() => setAbierto(false)}
            is24Hour={false}
            themeVariant="light"
            textColor="#000000"
          />
          {Platform.OS === "ios" && (
            <Button size="small" appearance="ghost" onPress={() => setAbierto(false)}>
              Aceptar
            </Button>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  etiqueta: { fontSize: 14, fontWeight: "700", color: Color.text, marginBottom: 10 },
  selector: {
    minHeight: 56,
    backgroundColor: Color.inputBackground,
    borderWidth: 1,
    borderColor: Color.border,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
  },
  icono: { width: 22, height: 22, marginRight: 13 },
  flecha: { width: 20, height: 20 },
  valor: { flex: 1, color: Color.text, fontSize: 15 },
  selectorHora: {
    backgroundColor: Color.inputBackground,
    borderRadius: 15,
    padding: 10,
    marginTop: 10,
    alignItems: "center",
  },
});
