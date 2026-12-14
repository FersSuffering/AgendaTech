/**
 * Vista de la pestaña "Horario": cuadrícula semanal (horas en filas, días en
 * columnas). Solo se muestran los días de la semana que tienen clases. La
 * semana cambia deslizando horizontalmente; tocar un bloque abre su edición.
 */
import { Text } from "@ui-kitten/components";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated, Dimensions, PanResponder, Pressable, ScrollView, StyleSheet, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Color } from "@/constants/theme";
import { ALTO_HORA, type BloqueClase } from "@/models/horarioSemanal";
import { formatearFecha, formatearHora, fechaATexto } from "@/utils/fechas";
import { useHorarioViewModel } from "@/viewModels/clases/useHorarioViewModel";

/** Ancho de la columna de horas: lo justo para "12:00 PM", para dar más espacio a los bloques. */
const ANCHO_HORAS = 48;
const UMBRAL_DESLIZE = 60;

/** Texto oscuro o claro según el fondo, para que el bloque se lea. */
const colorTexto = (fondo: string): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(fondo);
  if (!m) return Color.white;
  const n = parseInt(m[1], 16);
  const luz = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return luz > 170 ? Color.text : Color.white;
};

const etiquetaHora = (h: number) => formatearHora(`${String(h % 24).padStart(2, "0")}:00`);

export default function HorarioView() {
  const router = useRouter();
  const { cargando, semana, moverSemana, irAHoy, esSemanaActual } = useHorarioViewModel();
  const [ancho, setAncho] = useState(Dimensions.get("window").width);
  const desplazamiento = useRef(new Animated.Value(0)).current;

  // Hora actual: se refresca cada minuto para mover la fila iluminada.
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const temporizador = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(temporizador);
  }, []);

  // El PanResponder se crea una vez; lee siempre la versión más reciente de estos valores.
  const moverRef = useRef(moverSemana);
  moverRef.current = moverSemana;
  const anchoRef = useRef(ancho);
  anchoRef.current = ancho;

  const respuesta = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dx) > 15 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_e, g) => desplazamiento.setValue(g.dx),
        onPanResponderRelease: (_e, g) => {
          const direccion = g.dx <= -UMBRAL_DESLIZE ? 1 : g.dx >= UMBRAL_DESLIZE ? -1 : 0;
          if (direccion === 0) {
            Animated.spring(desplazamiento, { toValue: 0, useNativeDriver: true }).start();
            return;
          }
          const salida = -direccion * anchoRef.current;
          Animated.timing(desplazamiento, { toValue: salida, duration: 140, useNativeDriver: true }).start(() => {
            moverRef.current(direccion);
            desplazamiento.setValue(-salida);
            Animated.timing(desplazamiento, { toValue: 0, duration: 140, useNativeDriver: true }).start();
          });
        },
        onPanResponderTerminate: () =>
          Animated.spring(desplazamiento, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [desplazamiento],
  );

  const { dias, horaInicio, horaFin } = semana;
  const hoy = fechaATexto(ahora);
  // La fila de la hora actual solo se ilumina al ver la semana actual y si cae dentro de la cuadrícula.
  const horaActual = ahora.getHours();
  const filaActual =
    esSemanaActual && horaInicio !== null && horaFin !== null && horaActual >= horaInicio && horaActual < horaFin
      ? horaActual - horaInicio
      : null;
  // `horas` son las filas; las etiquetas incluyen además la hora final (donde termina la última clase).
  const horas: number[] = [];
  if (horaInicio !== null && horaFin !== null) {
    for (let h = horaInicio; h < horaFin; h++) horas.push(h);
  }
  const etiquetas = horaFin !== null && horas.length > 0 ? [...horas, horaFin] : horas;
  const altoTotal = horas.length * ALTO_HORA;

  // `fecha` = el día del bloque tocado: al editar una repetición se sabe qué instancia es.
  const abrir = (b: BloqueClase, fecha: string) =>
    router.push({ pathname: "/clases/crear", params: { id: String(b.clase.idClase), fecha } });

  return (
    <SafeAreaView
      style={styles.contenedor}
      edges={["top"]}
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
    >
      <View style={styles.encabezado}>
        <Text category="h4" style={styles.titulo}>Horario</Text>

        {!esSemanaActual && (
          <Pressable onPress={irAHoy} accessibilityRole="button">
            <Text style={styles.irAHoy}>Ir a semana actual</Text>
          </Pressable>
        )}
      </View>

      <Animated.View
        style={[styles.zonaDeslizable, { transform: [{ translateX: desplazamiento }] }]}
        {...respuesta.panHandlers}
      >
        {dias.length === 0 ? (
          <View style={styles.vacio}>
            <Text style={styles.textoVacio}>
              {cargando ? "Cargando..." : "No hay clases en esta semana."}
            </Text>
            {!cargando && (
              <Text style={styles.pista}>Desliza para cambiar de semana, o usa el botón + para crear una clase.</Text>
            )}
          </View>
        ) : (
          <>
            <View style={styles.filaDias}>
              <View style={{ width: ANCHO_HORAS }} />
              {dias.map((d) => (
                <View key={d.texto} style={styles.cabeceraDia}>
                  <Text style={[styles.nombreDia, d.texto === hoy && styles.textoHoy]}>{d.etiqueta}</Text>
                  <Text style={[styles.numeroDia, d.texto === hoy && styles.textoHoy]}>{d.fecha.getDate()}</Text>
                </View>
              ))}
            </View>

            <ScrollView contentContainerStyle={styles.cuadricula} showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: "row", height: altoTotal }}>
                <View style={{ width: ANCHO_HORAS }}>
                  {etiquetas.map((h, i) => (
                    <Text
                      key={h}
                      numberOfLines={1}
                      allowFontScaling={false}
                      style={[
                        styles.etiquetaHora,
                        { top: i * ALTO_HORA - 7 },
                        i === filaActual && styles.etiquetaHoraActual,
                      ]}
                    >
                      {etiquetaHora(h)}
                    </Text>
                  ))}
                </View>

                <View style={styles.columnas}>
                  {/* Fila de la hora actual (como la columna del día actual). */}
                  {filaActual !== null && (
                    <View pointerEvents="none" style={[styles.filaHoy, { top: filaActual * ALTO_HORA, height: ALTO_HORA }]} />
                  )}

                  {etiquetas.map((h, i) => (
                    <View key={h} style={[styles.lineaHora, { top: i * ALTO_HORA }]} />
                  ))}

                  {dias.map((d) => (
                    <View key={d.texto} style={[styles.columna, d.texto === hoy && styles.columnaHoy]}>
                      {d.bloques.map((b) => {
                        const top = ((b.inicioMin - (horaInicio ?? 0) * 60) / 60) * ALTO_HORA;
                        const alto = Math.max(((b.finMin - b.inicioMin) / 60) * ALTO_HORA, 22);
                        const fondo = b.clase.color || Color.primary;
                        const texto = colorTexto(fondo);
                        return (
                          <Pressable
                            key={`${b.clase.idClase}-${d.texto}`}
                            onPress={() => abrir(b, d.texto)}
                            accessibilityRole="button"
                            accessibilityLabel={`${b.clase.asignatura}, ${formatearHora(b.clase.horaInicio)} a ${formatearHora(b.clase.horaFin)}`}
                            style={[
                              styles.bloque,
                              {
                                top,
                                height: alto - 2,
                                backgroundColor: fondo,
                                width: `${100 / b.columnas}%`,
                                left: `${(100 / b.columnas) * b.columna}%`,
                              },
                            ]}
                          >
                            <Text numberOfLines={2} style={[styles.bloqueTitulo, { color: texto }]}>
                              {b.clase.asignatura}
                            </Text>
                            {!!b.clase.aula && alto >= 50 && (
                              <Text numberOfLines={1} style={[styles.bloqueAula, { color: texto }]}>
                                {b.clase.aula}
                              </Text>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </View>
            </ScrollView>
          </>
        )}
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: Color.background },
  encabezado: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12 },
  titulo: { color: Color.text, fontWeight: "bold" },
  rango: { color: Color.secondaryText, fontSize: 14, marginTop: 6 },
  irAHoy: { color: Color.primary, fontSize: 13, fontWeight: "600", marginTop: 6 },
  zonaDeslizable: { flex: 1, paddingLeft: 4, paddingRight: 8 },
  vacio: { flex: 1, alignItems: "center", paddingTop: 60, paddingHorizontal: 20 },
  textoVacio: { color: Color.secondaryText, fontSize: 15, textAlign: "center" },
  pista: { color: Color.secondaryText, fontSize: 13, textAlign: "center", marginTop: 8 },
  filaDias: { flexDirection: "row", paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: Color.border },
  cabeceraDia: { flex: 1, alignItems: "center" },
  nombreDia: { color: Color.secondaryText, fontSize: 12, fontWeight: "600" },
  numeroDia: { color: Color.text, fontSize: 16, fontWeight: "bold", marginTop: 2 },
  textoHoy: { color: Color.primary },
  cuadricula: { paddingTop: 16, paddingBottom: 40 },
  etiquetaHora: { position: "absolute", left: 0, right: 0, color: Color.secondaryText, fontSize: 10, lineHeight: 14, textAlign: "right", paddingRight: 4 },
  etiquetaHoraActual: { color: Color.primary, fontWeight: "700" },
  columnas: { flex: 1, flexDirection: "row" },
  lineaHora: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: Color.border },
  columna: { flex: 1, borderLeftWidth: 1, borderLeftColor: Color.border },
  columnaHoy: { backgroundColor: Color.primaryLight + "66" },
  filaHoy: { position: "absolute", left: 0, right: 0, backgroundColor: Color.primaryLight + "66" },
  bloque: { position: "absolute", borderRadius: 8, paddingHorizontal: 4, paddingVertical: 3, overflow: "hidden" },
  bloqueTitulo: { fontSize: 11, fontWeight: "700" },
  bloqueAula: { fontSize: 10, marginTop: 1, opacity: 0.9 },
});
