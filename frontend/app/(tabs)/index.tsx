/**
 * Vista de inicio (pestaña "Inicio"): tablero con la bienvenida, el progreso del
 * día, las clases de hoy y el progreso semanal por asignatura. La protección por
 * sesión la hace el layout de las pestañas.
 */
import { Avatar, Text } from "@ui-kitten/components";
import { useEffect, useRef } from "react";
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import TarjetaClaseHoy, { ANCHO_TARJETA_CLASE } from "@/components/inicio/tarjetaClaseHoy";
import TarjetaProgresoAsignatura from "@/components/inicio/tarjetaProgresoAsignatura";
import WidgetProgresoDia from "@/components/inicio/widgetProgresoDia";
import { Color } from "@/constants/theme";
import { useInicioViewModel } from "@/viewModels/tabs/useInicioViewModel";

const SEPARACION_TARJETAS = 12;

/** Título de sección con su contador. */
const TituloSeccion = ({ titulo, cantidad }: { titulo: string; cantidad: number }) => (
  <View style={styles.tituloSeccion}>
    <Text category="h6" style={styles.textoSeccion}>{titulo}</Text>
    <View style={styles.contador}>
      <Text style={styles.textoContador}>{cantidad}</Text>
    </View>
  </View>
);

export default function InicioView() {
  const {
    nombreCompleto, cargando, progresoDia, clasesHoy, indiceClaseActual, progresoSemanal, verAgenda,
  } = useInicioViewModel();

  // La lista de clases se coloca sobre la clase en curso (o la próxima). Solo se
  // recoloca cuando cambia esa clase, no en cada recarga, para no pelear con el scroll del usuario.
  const listaClases = useRef<ScrollViewInstance>(null);
  const colocar = () =>
    listaClases.current?.scrollTo({
      x: Math.max(0, indiceClaseActual) * (ANCHO_TARJETA_CLASE + SEPARACION_TARJETAS),
      animated: false,
    });
  const pendienteColocar = useRef(true);
  useEffect(() => {
    pendienteColocar.current = true;
    colocar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indiceClaseActual, clasesHoy.length]);

  return (
    <SafeAreaView style={styles.contenedor} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.contenido} showsVerticalScrollIndicator={false}>
        {/* BIENVENIDA */}
        <View style={[styles.bienvenida, styles.margenLateral]}>
          <Avatar
            name={nombreCompleto}
            status="primary"
            shape="round"
            size="giant"
          />
          <Text category="h4" style={styles.textoBienvenida}>
            ¡Hola, {nombreCompleto ?? ""}!
          </Text>
        </View>

        {/* PROGRESO DEL DÍA */}
        <View style={[styles.seccion, styles.margenLateral]}>
          <WidgetProgresoDia
            mensaje={progresoDia.mensaje}
            porcentaje={progresoDia.porcentaje}
            onVer={verAgenda}
          />
        </View>

        {/* CLASES DE HOY */}
        <View style={styles.seccion}>
          <View style={styles.margenLateral}>
            <TituloSeccion titulo="Clases de Hoy" cantidad={clasesHoy.length} />
          </View>
          {clasesHoy.length === 0 ? (
            <Text style={[styles.vacio, styles.margenLateral]}>
              {cargando ? "Cargando..." : "No tienes clases hoy."}
            </Text>
          ) : (
            <ScrollView
              ref={listaClases}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.listaClases}
              onContentSizeChange={() => {
                if (pendienteColocar.current) {
                  pendienteColocar.current = false;
                  colocar();
                }
              }}
            >
              {clasesHoy.map((c) => (
                <TarjetaClaseHoy key={c.clase.idClase} claseDeHoy={c} />
              ))}
            </ScrollView>
          )}
        </View>

        {/* PROGRESO SEMANAL */}
        <View style={[styles.seccion, styles.margenLateral]}>
          <TituloSeccion titulo="Progreso Semanal" cantidad={progresoSemanal.length} />
          {progresoSemanal.length === 0 ? (
            <Text style={styles.vacio}>
              {cargando ? "Cargando..." : "No tienes tareas ni exámenes esta semana."}
            </Text>
          ) : (
            <View style={styles.listaSemanal}>
              {progresoSemanal.map((p) => (
                <TarjetaProgresoAsignatura key={`${p.asignatura}-${p.color}`} progreso={p} />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    backgroundColor: Color.background,
  },

  contenido: {
    paddingTop: 12,
    paddingBottom: 30,
  },

  margenLateral: { marginHorizontal: 24 },

  bienvenida: {
    flexDirection: "row",
    alignItems: "center",
  },

  textoBienvenida: {
    flex: 1,
    flexShrink: 1,
    marginLeft: 16,
  },

  seccion: { marginTop: 28 },

  tituloSeccion: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  textoSeccion: { color: Color.text, fontWeight: "bold" },
  contador: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 7,
    marginLeft: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Color.primaryLight,
  },
  textoContador: { color: Color.primary, fontSize: 12, fontWeight: "700" },

  listaClases: { paddingHorizontal: 24, gap: SEPARACION_TARJETAS },
  listaSemanal: { gap: SEPARACION_TARJETAS },

  vacio: { color: Color.secondaryText, fontSize: 14 },
});
