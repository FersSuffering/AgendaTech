/**
 * Vista de la pestaña "Agenda": lista los recordatorios, tareas y exámenes de la
 * agenda activa agrupados por fecha. La lógica vive en `useAgendaTabViewModel`.
 */
import { Text } from "@ui-kitten/components";
import { useRef } from "react";
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import FiltroEstados from "@/components/agendas/filtroEstados";
import TarjetaElemento from "@/components/agendas/tarjetaElemento";
import { Color } from "@/constants/theme";
import { claveElemento } from "@/models/elementoAgenda";
import { etiquetaDia } from "@/utils/fechas";
import { useAgendaTabViewModel } from "@/viewModels/agendas/useAgendaTabViewModel";

export default function AgendaView() {
  const {
    grupos, total, visibles, filtro, setFiltro, cargando, hoy, cambiarEstado, cambiarArchivado, eliminar, editar, dialogo,
  } = useAgendaTabViewModel();

  // Posición vertical de cada fecha de la lista, para poder ir a hoy.
  const lista = useRef<ScrollViewInstance>(null);
  const posiciones = useRef<Record<string, number>>({});

  /** Desplaza la lista a hoy; si hoy no tiene elementos, a la siguiente fecha (o a la última). */
  const irAHoy = () => {
    const fecha = grupos.find((g) => g.fecha >= hoy)?.fecha ?? grupos[grupos.length - 1]?.fecha;
    const y = fecha === undefined ? undefined : posiciones.current[fecha];
    if (y !== undefined) lista.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  };

  return (
    <SafeAreaView style={styles.contenedor} edges={["top"]}>
      {/* Encabezado fijo: título, "Ir a hoy" y filtro (como el de Horario). */}
      <View style={styles.encabezado}>
        <View style={styles.filaTitulo}>
          <Text category="h4" style={styles.titulo}>Agenda</Text>

          {grupos.length > 0 && (
            <Pressable onPress={irAHoy} accessibilityRole="button">
              <Text style={styles.irAHoy}>Ir a hoy</Text>
            </Pressable>
          )}
        </View>
        <FiltroEstados seleccionado={filtro} onSeleccionar={setFiltro} />
      </View>

      <ScrollView ref={lista} contentContainerStyle={styles.contenido}>
        {!cargando && total === 0 && (
          <Text style={styles.vacio}>
            Aún no tienes elementos en tu agenda. Usa el botón + para crear uno.
          </Text>
        )}

        {!cargando && total > 0 && visibles === 0 && (
          <Text style={styles.vacio}>No hay elementos con este estado.</Text>
        )}

        {grupos.map((grupo) => (
          <View
            key={grupo.fecha}
            style={styles.grupo}
            onLayout={(e) => { posiciones.current[grupo.fecha] = e.nativeEvent.layout.y; }}
          >
            <Text style={styles.fecha}>
              {etiquetaDia(grupo.fecha, hoy)}
            </Text>
            {grupo.elementos.map((e) => (
              <TarjetaElemento
                key={claveElemento(e)}
                elemento={e}
                onEditar={editar}
                onCambiarEstado={cambiarEstado}
                onCambiarArchivado={cambiarArchivado}
                onEliminar={eliminar}
              />
            ))}
          </View>
        ))}
      </ScrollView>
      {dialogo}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: Color.background },
  encabezado: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12 },
  filaTitulo: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  irAHoy: { color: Color.primary, fontSize: 13, fontWeight: "600" },
  contenido: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 30 },
  titulo: { color: Color.text, fontWeight: "bold" },
  vacio: { color: Color.secondaryText, fontSize: 14, textAlign: "center", marginTop: 40 },
  grupo: { marginBottom: 18 },
  fecha: { color: Color.secondaryText, fontSize: 13, fontWeight: "700", marginBottom: 8 },
});
