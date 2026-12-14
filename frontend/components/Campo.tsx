import { StyleSheet, StyleProp, TextStyle, ViewStyle } from "react-native";
import { Text, Input, InputProps } from "@ui-kitten/components";
import { Color } from "@/constants/theme";

interface CampoProps extends InputProps {
  label: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

/**
 * Campo de texto con etiqueta superior.
 * Acepta todas las props de `Input` de UI Kitten; `style` y `textStyle`
 * se combinan con los estilos base.
 */
export default function Campo({
  label,
  style,
  textStyle,
  ...inputProps
}: CampoProps) {
  return (
    <>
      <Text style={styles.etiqueta}>{label}</Text>
      <Input
        size="large"
        status="basic"
        style={[styles.input, style]}
        textStyle={[styles.textoInput, textStyle]}
        placeholderTextColor={Color.secondaryText}
        // Por defecto empieza con mayúscula; los campos de correo/contraseña lo anulan.
        autoCapitalize="sentences"
        {...inputProps}
      />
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
  input: {
    backgroundColor: Color.inputBackground,
    borderRadius: 15,
    borderColor: Color.border,
    marginBottom: 23,
  },
  textoInput: {
    fontSize: 14,
    color: Color.text,
  },
});
