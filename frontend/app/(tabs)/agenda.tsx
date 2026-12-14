/**
 * Vista de la pestaña "Agenda": lista los recordatorios, tareas y exámenes de la
 * agenda activa agrupados por fecha. La lógica vive en `useAgendaTabViewModel`.
 */
import { Text } from "@ui-kitten/components";
import { SafeAreaView, ScrollView, StyleSheet, View } from "react-native";
import FiltroEstados from "@/components/agendas/filtroEstados";
import TarjetaElemento from "@/components/agendas/tarjetaElemento";
import { Color } from "@/constants/theme";
import { claveElemento } from "@/models/elementoAgenda";
import { formatearFecha } from "@/utils/fechas";
import { useAgendaTabViewModel } from "@/viewModels/agendas/useAgendaTabViewModel";

export default function AgendaView() {
  const {
    grupos, total, visibles, filtro, setFiltro, cargando, hoy, cambiarEstado, cambiarArchivado, eliminar, editar, dialogo,
  } = useAgendaTabViewModel();

  return (
    <SafeAreaView style={styles.contenedor}>
      <ScrollView contentContainerStyle={styles.contenido}>
        <Text category="h4" style={styles.titulo}>Agenda</Text>

        <FiltroEstados seleccionado={filtro} onSeleccionar={setFiltro} />

        {!cargando && total === 0 && (
          <Text style={styles.vacio}>
            Aún no tienes elementos en tu agenda. Usa el botón + para crear uno.
          </Text>
        )}

        {!cargando && total > 0 && visibles === 0 && (
          <Text style={styles.vacio}>No hay elementos con este estado.</Text>
        )}

        {grupos.map((grupo) => (
          <View key={grupo.fecha} style={styles.grupo}>
            <Text style={styles.fecha}>
              {grupo.fecha === hoy ? "Hoy · " : ""}{formatearFecha(grupo.fecha)}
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
  contenido: { paddingHorizontal: 24, paddingTop: 25, paddingBottom: 30 },
  titulo: { color: Color.text, fontWeight: "bold", marginBottom: 18 },
  vacio: { color: Color.secondaryText, fontSize: 14, textAlign: "center", marginTop: 40 },
  grupo: { marginBottom: 18 },
  fecha: { color: Color.secondaryText, fontSize: 13, fontWeight: "700", marginBottom: 8 },
});
