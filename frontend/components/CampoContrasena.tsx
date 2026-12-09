import { TouchableOpacity, StyleSheet } from "react-native";
import { Icon, InputProps } from "@ui-kitten/components";
import Campo from "./campo";

interface CampoContrasenaProps extends InputProps {
  label: string;
  onToggleVisibility: () => void;
}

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
  ...inputProps
}: CampoContrasenaProps) {
  return (
    <Campo
      label={label}
      secureTextEntry={secureTextEntry}
      accessoryRight={() => (
        <TouchableOpacity onPress={onToggleVisibility}>
          <Icon
            name={secureTextEntry ? "eye-off" : "eye"}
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
});
