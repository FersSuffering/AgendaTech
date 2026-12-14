import { Platform, StyleSheet, TouchableOpacity } from "react-native";
import { InputProps } from "@ui-kitten/components";
import { EyeIcon } from "@/components/icons";
import Campo from "./campo";

interface CampoContrasenaProps extends InputProps {
  label: string;
  onToggleVisibility: () => void;
}

/**
 * En Android, un `TextInput` con `secureTextEntry` usa por defecto una fuente
 * monoespaciada, y el texto de ejemplo (placeholder) se ve con un interletrado
 * muy amplio. Fijar la fuente explícitamente evita ese cambio.
 */
const FUENTE_CAMPO = Platform.OS === "android" ? { fontFamily: "sans-serif" } : null;

/**
 * Campo de contraseña con botón (ojo) para mostrar u ocultar el texto.
 *
 * @param props.secureTextEntry - `true` si la contraseña está oculta.
 * @param props.onToggleVisibility - Se ejecuta al presionar el icono del ojo.
 */
export default function CampoContrasena({
  label,
  secureTextEntry,
  onToggleVisibility,
  textStyle,
  ...inputProps
}: CampoContrasenaProps) {
  return (
    <Campo
      label={label}
      secureTextEntry={secureTextEntry}
      autoCapitalize="none"
      autoCorrect={false}
      textStyle={[FUENTE_CAMPO, styles.textoSinInterletrado, textStyle]}
      accessoryRight={() => (
        <TouchableOpacity onPress={onToggleVisibility}>
          <EyeIcon
            selected={!secureTextEntry}
            fill="#8F9BB3"
            style={styles.icono}
          />
        </TouchableOpacity>
      )}
      {...inputProps}
    />
  );
}

const styles = StyleSheet.create({
  icono: {
    width: 22,
    height: 22,
  },
  textoSinInterletrado: {
    letterSpacing: 0,
  },
});
