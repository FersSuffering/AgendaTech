import { CheckBox, Text } from "@ui-kitten/components";
import { useRef } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, View } from "react-native";
import {
  ArchiveIcon, BellIcon, ClockIcon, DeleteIcon, ExamIcon, FlagIcon, RepeatIcon, TaskIcon, UnarchiveIcon,
} from "@/components/icons";
import { Color } from "@/constants/theme";
import type { ElementoAgenda, TipoElemento } from "@/models/elementoAgenda";
import type { Estado, Prioridad } from "@/models/jerarquia";

/** Mismos iconos que el menú "Agregar". */
const ICONO_TIPO: Record<TipoElemento, typeof BellIcon> = {
  Recordatorio: BellIcon,
  Tarea: TaskIcon,
  Examen: ExamIcon,
};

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
  elemento: ElementoAgenda;
  onEditar: (elemento: ElementoAgenda) => void;
  onCambiarEstado: (elemento: ElementoAgenda, estado: Estado) => void;
  onCambiarArchivado: (elemento: ElementoAgenda, archivado: boolean) => void | Promise<void>;
  onEliminar: (elemento: ElementoAgenda) => void | Promise<void>;
}

/**
 * Tarjeta de un elemento de la agenda (recordatorio, tarea o examen) con:
 * - checkbox: marca Hecho / Pendiente,
 * - toque: abre la edición,
 * - deslizar a la derecha: archiva (o desarchiva si ya estaba archivado),
 * - deslizar a la izquierda: elimina (el ViewModel pide confirmación; si el elemento se repite,
 *   pregunta si se elimina una sola instancia o todas).
 * Un elemento archivado conserva su estado real (Pendiente / Hecho) pero su
 * checkbox queda deshabilitado hasta que se desarchive.
 * El botón de cada acción solo aparece mientras se desliza.
 */
export default function TarjetaElemento({
  elemento, onEditar, onCambiarEstado, onCambiarArchivado, onEliminar,
}: Props) {
  const desplazamiento = useRef(new Animated.Value(0)).current;
  // El PanResponder se crea una sola vez: lee siempre las props más recientes.
  const propsRef = useRef({ elemento, onCambiarArchivado, onEliminar });
  propsRef.current = { elemento, onCambiarArchivado, onEliminar };

  const volver = () =>
    Animated.spring(desplazamiento, { toValue: 0, useNativeDriver: true }).start();

  /**
   * Saca la tarjeta de la pantalla, ejecuta la acción y, al terminar, la deja
   * en su sitio. Así, si el elemento sigue en la lista (p. ej. en "Todos")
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
        const { elemento: r, onCambiarArchivado: archivar, onEliminar: eliminar } = propsRef.current;
        if (g.dx >= UMBRAL) {
          // Alterna: archiva si no lo estaba, desarchiva si ya lo estaba.
          salir(500, () => archivar(r, !r.archivado));
        } else if (g.dx <= -UMBRAL) {
          // La pregunta (cancelar / una instancia / todas) la hace el ViewModel.
          volver();
          eliminar(r);
        } else {
          volver();
        }
      },
      onPanResponderTerminate: volver,
    }),
  ).current;

  const hecho = elemento.estado === "Hecho";
  const archivado = elemento.archivado;
  const IconoTipo = ICONO_TIPO[elemento.tipo];

  // Tercer renglón: tarea y examen muestran asignatura y prioridad; el recordatorio,
  // repetición y prioridad. La prioridad y la repetición solo si no son Nula.
  const esRecordatorio = elemento.tipo === "Recordatorio";
  const hayRepeticion = esRecordatorio && !!elemento.repeticion && elemento.repeticion !== "Nula";
  const hayPrioridad = elemento.prioridad !== "Nula";
  const hayDatosExtra = (!esRecordatorio && !!elemento.asignatura) || hayRepeticion || hayPrioridad;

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
        {archivado
          ? <UnarchiveIcon fill={Color.white} style={styles.iconoAccion} />
          : <ArchiveIcon fill={Color.white} style={styles.iconoAccion} />}
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.accion, styles.accionEliminar, { opacity: opacidadEliminar }]}
      >
        <DeleteIcon fill={Color.white} style={styles.iconoAccion} />
      </Animated.View>

      <Animated.View
        style={{ transform: [{ translateX: desplazamiento }] }}
        {...panResponder.panHandlers}
      >
        <Pressable style={[styles.tarjeta, archivado && styles.tarjetaArchivada]} onPress={() => onEditar(elemento)}>
          <View style={[styles.franja, { backgroundColor: elemento.color }]} />

          <CheckBox
            checked={hecho}
            disabled={archivado}
            status="primary"
            onChange={(marcado) =>
              onCambiarEstado(elemento, marcado ? "Hecho" : "Pendiente")
            }
          />

          {/* Renglón 1: nombre. Renglón 2: hora. Renglón 3: datos extra (si hay). */}
          <View style={styles.informacion}>
            <Text style={[styles.nombre, hecho && styles.tachado]} numberOfLines={1}>
              {elemento.nombre}
            </Text>

            {/* Reloj del color de la hora; rojo si el elemento está vencido. */}
            <View style={styles.dato}>
              <ClockIcon
                fill={elemento.vencido ? Color.danger : Color.secondaryText}
                style={styles.iconoMeta}
              />
              <Text style={[styles.hora, elemento.vencido && styles.horaVencida]}>
                {formatoHora(elemento.hora)}
              </Text>
            </View>

            {hayDatosExtra && (
              <View style={styles.meta}>
                {/* Tarea o examen: asignatura. */}
                {!!elemento.asignatura && (
                  <Text style={[styles.textoMeta, styles.asignatura]} numberOfLines={1}>
                    {elemento.asignatura}
                  </Text>
                )}
                {/* Recordatorio: repetición (si no es Nula). */}
                {hayRepeticion && (
                  <View style={styles.dato}>
                    <RepeatIcon fill={Color.secondaryText} style={styles.iconoMeta} />
                    <Text style={styles.textoMeta}>{elemento.repeticion}</Text>
                  </View>
                )}
                {hayPrioridad && (
                  <View style={styles.dato}>
                    <FlagIcon fill={COLOR_PRIORIDAD[elemento.prioridad]} style={styles.iconoMeta} />
                    <Text style={styles.textoMeta}>{elemento.prioridad}</Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Icono del tipo (el mismo del menú "Agregar") en el color del elemento */}
          <IconoTipo fill={elemento.color} style={styles.iconoTipo} />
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
  informacion: { flex: 1, gap: 4, minWidth: 0 },
  nombre: { color: Color.text, fontSize: 16, fontWeight: "bold" },
  tachado: { textDecorationLine: "line-through", color: Color.secondaryText },
  meta: { flexDirection: "row", alignItems: "center", gap: 12 },
  asignatura: { flexShrink: 1 },
  hora: { color: Color.secondaryText, fontSize: 13, fontWeight: "700" },
  /** Vencido: la hora va en rojo y tachada. */
  horaVencida: { color: Color.danger, textDecorationLine: "line-through" },
  dato: { flexDirection: "row", alignItems: "center", gap: 4 },
  iconoMeta: { width: 14, height: 14 },
  iconoTipo: { width: 24, height: 24 },
  textoMeta: { color: Color.secondaryText, fontSize: 12 },
});
