import { CheckBox, Icon, Text } from "@ui-kitten/components";
import { useRef } from "react";
import { Alert, Animated, PanResponder, Pressable, StyleSheet, View } from "react-native";
import { FlagIcon, RepeatIcon } from "@/components/iconosFormulario";
import { Color } from "@/constants/theme";
import type { Estado, Prioridad, Recordatorio } from "@/models/jerarquia";

/** Desplazamiento (px) a partir del cual el gesto se confirma. */
const UMBRAL = 90;
const ARCHIVAR_COLOR = "#4DC3F7";
const ELIMINAR_COLOR = "#EB5757";

const COLOR_PRIORIDAD: Record<Prioridad, string> = {
  Nula: Color.secondaryText,
  Baja: "#39A9DB",
  Media: "#F2994A",
  Alta: "#EB5757",
};

/** "13:05:00" -> "01:05 PM" (formato de 12 horas). */
const formatoHora = (hora: string) => {
  const [h, m] = hora.split(":").map(Number);
  const sufijo = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${sufijo}`;
};

interface Props {
  recordatorio: Recordatorio;
  onEditar: (id: number) => void;
  onCambiarEstado: (id: number, estado: Estado) => void;
  onCambiarArchivado: (id: number, archivado: boolean) => void | Promise<void>;
  onEliminar: (id: number) => void | Promise<void>;
}

/**
 * Tarjeta de recordatorio con:
 * - checkbox: marca Hecho / Pendiente,
 * - toque: abre la edición,
 * - deslizar a la derecha: archiva (o desarchiva si ya estaba archivado),
 * - deslizar a la izquierda: elimina (pide confirmación).
 * Un recordatorio archivado conserva su estado real (Pendiente / Hecho) pero su
 * checkbox queda deshabilitado hasta que se desarchive.
 * El botón de cada acción solo aparece mientras se desliza.
 */
export default function TarjetaRecordatorio({
  recordatorio, onEditar, onCambiarEstado, onCambiarArchivado, onEliminar,
}: Props) {
  const desplazamiento = useRef(new Animated.Value(0)).current;
  // El PanResponder se crea una sola vez: lee siempre las props más recientes.
  const propsRef = useRef({ recordatorio, onCambiarArchivado, onEliminar });
  propsRef.current = { recordatorio, onCambiarArchivado, onEliminar };

  const volver = () =>
    Animated.spring(desplazamiento, { toValue: 0, useNativeDriver: true }).start();

  /**
   * Saca la tarjeta de la pantalla, ejecuta la acción y, al terminar, la deja
   * en su sitio. Así, si el recordatorio sigue en la lista (p. ej. en "Todos")
   * no queda desplazado con el botón de la acción a la vista; si ya no se
   * muestra, el componente se desmonta y todo desaparece con él.
   */
  const salir = (hacia: number, accion: () => void | Promise<void>) =>
    Animated.timing(desplazamiento, { toValue: hacia, duration: 160, useNativeDriver: true })
      .start(() => {
        Promise.resolve(accion()).finally(() => desplazamiento.setValue(0));
      });

  const panResponder = useRef(
    PanResponder.create({
      // Solo toma el gesto si es claramente horizontal (no estorba al scroll).
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_e, g) => desplazamiento.setValue(g.dx),
      onPanResponderRelease: (_e, g) => {
        const { recordatorio: r, onCambiarArchivado: archivar, onEliminar: eliminar } = propsRef.current;
        if (g.dx >= UMBRAL) {
          // Alterna: archiva si no lo estaba, desarchiva si ya lo estaba.
          salir(500, () => archivar(r.idRecordatorio, !r.archivado));
        } else if (g.dx <= -UMBRAL) {
          volver();
          Alert.alert(
            "Eliminar recordatorio",
            `¿Eliminar "${r.nombre}"?`,
            [
              { text: "Cancelar", style: "cancel" },
              {
                text: "Eliminar",
                style: "destructive",
                onPress: () => salir(-500, () => eliminar(r.idRecordatorio)),
              },
            ],
          );
        } else {
          volver();
        }
      },
      onPanResponderTerminate: volver,
    }),
  ).current;

  const hecho = recordatorio.estado === "Hecho";
  const archivado = !!recordatorio.archivado;

  // Cada botón es invisible en reposo y aparece al deslizar hacia su lado.
  const opacidadArchivar = desplazamiento.interpolate({
    inputRange: [0, 8], outputRange: [0, 1], extrapolate: "clamp",
  });
  const opacidadEliminar = desplazamiento.interpolate({
    inputRange: [-8, 0], outputRange: [1, 0], extrapolate: "clamp",
  });

  return (
    <View style={styles.contenedor}>
      {/* Botones que se ven al deslizar (solo icono, alto de la tarjeta) */}
      <Animated.View
        pointerEvents="none"
        style={[styles.accion, styles.accionArchivar, { opacity: opacidadArchivar }]}
      >
        <Icon
          name={archivado ? "undo-outline" : "archive-outline"}
          fill={Color.white}
          style={styles.iconoAccion}
        />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.accion, styles.accionEliminar, { opacity: opacidadEliminar }]}
      >
        <Icon name="trash-2-outline" fill={Color.white} style={styles.iconoAccion} />
      </Animated.View>

      <Animated.View
        style={{ transform: [{ translateX: desplazamiento }] }}
        {...panResponder.panHandlers}
      >
        <Pressable style={[styles.tarjeta, archivado && styles.tarjetaArchivada]} onPress={() => onEditar(recordatorio.idRecordatorio)}>
          <View style={[styles.franja, { backgroundColor: recordatorio.color }]} />

          <CheckBox
            checked={hecho}
            disabled={archivado}
            status="primary"
            onChange={(marcado) =>
              onCambiarEstado(recordatorio.idRecordatorio, marcado ? "Hecho" : "Pendiente")
            }
          />

          <View style={styles.informacion}>
            <Text style={[styles.nombre, hecho && styles.tachado]} numberOfLines={2}>
              {recordatorio.nombre}
            </Text>
            {!!recordatorio.nota && (
              <Text style={styles.nota} numberOfLines={2}>{recordatorio.nota}</Text>
            )}
            <View style={styles.meta}>
              <Text style={styles.hora}>{formatoHora(recordatorio.horaVencimiento)}</Text>
              {recordatorio.repeticion !== "Nula" && (
                <View style={styles.dato}>
                  <RepeatIcon fill={Color.secondaryText} style={styles.iconoMeta} />
                  <Text style={styles.textoMeta}>{recordatorio.repeticion}</Text>
                </View>
              )}
              {recordatorio.prioridad !== "Nula" && (
                <View style={styles.dato}>
                  <FlagIcon fill={COLOR_PRIORIDAD[recordatorio.prioridad]} style={styles.iconoMeta} />
                  <Text style={styles.textoMeta}>{recordatorio.prioridad}</Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { marginBottom: 10 },
  // Ancho = icono (24) + 13 de margen a cada lado; alto = el de la tarjeta.
  accion: {
    position: "absolute", top: 0, bottom: 0, width: 50, borderRadius: 20,
    alignItems: "center", justifyContent: "center",
  },
  accionArchivar: { left: 0, backgroundColor: ARCHIVAR_COLOR },
  accionEliminar: { right: 0, backgroundColor: ELIMINAR_COLOR },
  iconoAccion: { width: 24, height: 24 },
  tarjeta: {
    flexDirection: "row", alignItems: "center", backgroundColor: Color.white,
    borderRadius: 20, borderWidth: 1, borderColor: Color.cardBorder,
    padding: 14, gap: 12,
    shadowColor: Color.cardShadow, shadowOpacity: 0.05, shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 }, elevation: 1,
  },
  tarjetaArchivada: { opacity: 0.6 },
  franja: { width: 6, alignSelf: "stretch", borderRadius: 3 },
  informacion: { flex: 1, gap: 4 },
  nombre: { color: Color.text, fontSize: 16, fontWeight: "bold" },
  tachado: { textDecorationLine: "line-through", color: Color.secondaryText },
  nota: { color: Color.secondaryText, fontSize: 13 },
  meta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12, marginTop: 2 },
  hora: { color: Color.secondaryText, fontSize: 13, fontWeight: "700" },
  dato: { flexDirection: "row", alignItems: "center", gap: 4 },
  iconoMeta: { width: 14, height: 14 },
  textoMeta: { color: Color.secondaryText, fontSize: 12 },
});
