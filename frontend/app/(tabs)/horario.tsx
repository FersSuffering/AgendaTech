/**
 * Vista de la pestaña "Horario" (en desarrollo).
 * Por ahora solo lista, como texto, las clases creadas para confirmar que
 * existen; el horario semanal, la edición y la eliminación llegan después.
 */
import { Text } from "@ui-kitten/components";
import { SafeAreaView, ScrollView, StyleSheet } from "react-native";
import { Color } from "@/constants/theme";
import { diasParaMostrar } from "@/models/clase";
import { formatearHora } from "@/utils/fechas";
import { useHorarioViewModel } from "@/viewModels/clases/useHorarioViewModel";

export default function HorarioView() {
  const { clases, cargando } = useHorarioViewModel();

  return (
    <SafeAreaView style={styles.contenedor}>
      <ScrollView contentContainerStyle={styles.contenido}>
        <Text category="h4" style={styles.titulo}>Horario</Text>

        {!cargando && clases.length === 0 && (
          <Text style={styles.vacio}>Aún no tienes clases. Usa el botón + para crear una.</Text>
        )}

        {clases.map((c) => (
          <Text key={c.idClase} style={styles.linea}>
            {c.asignatura} · {diasParaMostrar(c.dias)} · {formatearHora(c.horaInicio)} - {formatearHora(c.horaFin)}
            {c.aula ? ` · ${c.aula}` : ""} · {c.repeticion}
          </Text>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: Color.background },
  contenido: { paddingHorizontal: 24, paddingTop: 25, paddingBottom: 30 },
  titulo: { color: Color.text, fontWeight: "bold", marginBottom: 18 },
  vacio: { color: Color.secondaryText, fontSize: 14, textAlign: "center", marginTop: 40 },
  linea: { color: Color.text, fontSize: 14, marginBottom: 10 },
});
