import { Text } from "@ui-kitten/components";
import { StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

interface Props {
  /** Entero de 0 a 100. */
  porcentaje: number;
  /** Diámetro total (px). */
  tamano: number;
  /** Grosor del anillo (px). */
  grosor: number;
  colorProgreso: string;
  colorPista: string;
  colorTexto: string;
  tamanoTexto: number;
}

/**
 * Círculo de progreso: un anillo que se llena según el porcentaje y, al centro,
 * el número (por ejemplo `85%`).
 */
export default function CirculoProgreso({
  porcentaje, tamano, grosor, colorProgreso, colorPista, colorTexto, tamanoTexto,
}: Props) {
  const valor = Math.min(100, Math.max(0, porcentaje));
  const radio = (tamano - grosor) / 2;
  const circunferencia = 2 * Math.PI * radio;
  const centro = tamano / 2;

  return (
    <View
      style={{ width: tamano, height: tamano }}
      accessible
      accessibilityLabel={`Progreso ${valor} por ciento`}
    >
      <Svg width={tamano} height={tamano}>
        <Circle cx={centro} cy={centro} r={radio} stroke={colorPista} strokeWidth={grosor} fill="none" />
        {valor > 0 && (
          <Circle
            cx={centro}
            cy={centro}
            r={radio}
            stroke={colorProgreso}
            strokeWidth={grosor}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circunferencia} ${circunferencia}`}
            strokeDashoffset={circunferencia * (1 - valor / 100)}
            // El anillo empieza arriba (las 12) y avanza en sentido horario.
            transform={`rotate(-90 ${centro} ${centro})`}
          />
        )}
      </Svg>
      <View style={styles.centro} pointerEvents="none">
        <Text style={{ color: colorTexto, fontSize: tamanoTexto, fontWeight: "700" }}>{valor}%</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
