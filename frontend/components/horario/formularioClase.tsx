import { useState } from "react";
import { Button, Icon, Text } from "@ui-kitten/components";
import DateTimePicker, { type DateTimePickerChangeEvent } from "@react-native-community/datetimepicker";
import {
  Modal, Platform, Pressable, ScrollView, StyleSheet, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { BackIcon, DeleteIcon, PlusIcon } from "@/components/icons";
import { ChevronDownIcon, ClockIcon, RepeatIcon } from "@/components/iconosFormulario";
import Campo from "@/components/campo";
import CampoFecha from "@/components/campoFecha";
import { Color } from "@/constants/theme";
import { DIAS_SEMANA } from "@/models/clase";
import type { Repeticion } from "@/models/jerarquia";
import { formatearHora } from "@/utils/fechas";
import { useClaseViewModel } from "@/viewModels/clases/useClaseViewModel";

const REPETICIONES: Repeticion[] = ["Nula", "Diaria", "Semanal", "Mensual", "Semestral", "Anual"];

const Icono = (nombre: string) => (props: any) => <Icon {...props} name={nombre} />;

const aSQL = (fecha: Date) =>
  `${String(fecha.getHours()).padStart(2, "0")}:${String(fecha.getMinutes()).padStart(2, "0")}:00`;

/**
 * Formulario "Crear / Editar clase" (con `?id=` se edita; misma plantilla que los de recordatorio y tarea).
 * La clase no tiene color propio: se muestra el de su asignatura.
 */
export default function FormularioClase() {
  const router = useRouter();
  const { id, fecha } = useLocalSearchParams<{ id?: string; fecha?: string }>();
  const idEdicion = id !== undefined && Number.isInteger(Number(id)) ? Number(id) : undefined;
  const {
    editando, eliminar, dialogo, asignaturas, idAsignatura, setIdAsignatura, dias, alternarDia,
    horaInicio, setHoraInicio, horaFin, setHoraFin, repeticion, setRepeticion,
    fechaBase, setFechaBase, aula, setAula, nota, setNota, guardando, guardar,
  } = useClaseViewModel(idEdicion, fecha);

  const asignatura = asignaturas.find((a) => a.idAsignatura === idAsignatura);

  const [menu, setMenu] = useState<"asignatura" | "repeticion" | null>(null);
  const [selectorHora, setSelectorHora] = useState<"inicio" | "fin" | null>(null);

  const cerrar = () => setMenu(null);

  /**
   * Este formulario es un modal nativo: una pantalla abierta encima de él no puede
   * mostrar sus propios modales (el botón "Crear Asignatura" no respondía). Por eso
   * se cierra primero el formulario y luego se abre Asignaturas.
   */
  const irACrearAsignatura = () => {
    cerrar();
    router.back();
    setTimeout(() => router.push("/asignaturas"), 400);
  };
  const seleccionarHora = (_evento: DateTimePickerChangeEvent, hora: Date) => {
    if (selectorHora === "inicio") setHoraInicio(hora);
    else setHoraFin(hora);
  };

  const guardarYSalir = async () => {
    if (await guardar()) router.back();
  };

  const eliminarYSalir = async () => {
    if (await eliminar()) router.back();
  };

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.encabezado}>
        <Pressable onPress={() => router.back()} style={styles.botonRegresar} accessibilityRole="button">
          <BackIcon style={{ width: 25, height: 25 }} fill={Color.text} />
        </Pressable>
        <Text category="h4" style={styles.titulo}>{editando ? "Editar clase" : "Crear clase"}</Text>
        {editando ? (
          <Pressable
            onPress={eliminarYSalir}
            disabled={guardando}
            style={[styles.botonRegresar, styles.botonEliminar]}
            accessibilityRole="button"
            accessibilityLabel="Eliminar clase"
          >
            <DeleteIcon style={{ width: 25, height: 25 }} fill={Color.danger} />
          </Pressable>
        ) : (
          <View style={styles.botonRegresar} />
        )}
      </View>

      <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <Text style={styles.etiqueta}>Asignatura</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setMenu("asignatura")}>
          <View style={[styles.puntoColor, { backgroundColor: asignatura?.color ?? Color.border }]} />
          <Text style={styles.valorSelector}>{asignatura?.nombre ?? "Sin asignatura"}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>

        <Text style={styles.etiqueta}>Días</Text>
        <View style={styles.filaDias}>
          {DIAS_SEMANA.map((dia) => {
            const activo = dias.includes(dia.valor);
            return (
              <Pressable
                key={dia.valor}
                accessibilityRole="button"
                accessibilityLabel={dia.completo}
                accessibilityState={{ selected: activo }}
                onPress={() => alternarDia(dia.valor)}
                style={[styles.chipDia, activo && styles.chipDiaActivo]}
              >
                <Text style={[styles.textoDia, activo && styles.textoDiaActivo]}>{dia.completo.charAt(0)}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.etiqueta}>Hora de inicio</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setSelectorHora("inicio")}>
          <ClockIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{formatearHora(aSQL(horaInicio))}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>

        <Text style={styles.etiqueta}>Hora de fin</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setSelectorHora("fin")}>
          <ClockIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{formatearHora(aSQL(horaFin))}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>
        {selectorHora !== null && (
          <View style={styles.selectorHora}>
            <DateTimePicker
              value={selectorHora === "inicio" ? horaInicio : horaFin}
              mode="time"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onValueChange={seleccionarHora}
              onDismiss={() => setSelectorHora(null)}
              is24Hour={false}
              themeVariant="light"
              textColor="#000000"
            />
            {Platform.OS === "ios" && (
              <Button size="small" appearance="ghost" onPress={() => setSelectorHora(null)}>Aceptar</Button>
            )}
          </View>
        )}

        <CampoFecha label="Fecha de inicio" valor={fechaBase} onCambiar={setFechaBase} />

        <Text style={styles.etiqueta}>Repetición</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setMenu("repeticion")}>
          <RepeatIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{repeticion}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>

        <Campo
          label="Aula"
          value={aula}
          onChangeText={setAula}
          placeholder="Aula o salón (opcional)"
          maxLength={50}
          style={styles.input}
        />

        <Campo
          label="Nota"
          value={nota}
          onChangeText={setNota}
          placeholder="Agrega una descripción o nota (opcional)"
          multiline
          textStyle={styles.textoMultilinea}
          style={[styles.input, styles.campoNota]}
        />
      </ScrollView>

      <View style={styles.pie}>
        <Button
          size="giant"
          onPress={guardarYSalir}
          disabled={guardando}
          accessoryLeft={Icono(editando ? "save-outline" : "plus-outline")}
          style={styles.botonGuardar}
        >
          {guardando ? "Guardando..." : editando ? "Guardar cambios" : "Crear clase"}
        </Button>
      </View>

      <Modal visible={menu !== null} transparent animationType="fade" onRequestClose={cerrar}>
        <Pressable style={styles.fondoModal} onPress={cerrar}>
          <Pressable style={styles.contenidoModal} onPress={(e) => e.stopPropagation()}>
            <Text category="h6" style={styles.tituloModal}>
              {menu === "asignatura" ? "Asignatura" : "Repetición"}
            </Text>
            {menu === "asignatura" && asignaturas.length === 0 && (
              <Text style={styles.sinAsignaturas}>
                Aún no tienes asignaturas. Crea una para poder agregar clases.
              </Text>
            )}
            {menu === "asignatura" && (
              <Pressable
                style={styles.opcion}
                accessibilityRole="button"
                onPress={irACrearAsignatura}
              >
                <PlusIcon fill={Color.primary} style={styles.iconoOpcion} />
                <Text style={[styles.textoOpcion, styles.textoOpcionIcono, styles.textoCrear]}>Crear asignatura</Text>
              </Pressable>
            )}
            {menu === "asignatura" && asignaturas.map((opcion) => (
              <Pressable
                key={opcion.idAsignatura}
                style={styles.opcion}
                onPress={() => { setIdAsignatura(opcion.idAsignatura); cerrar(); }}
              >
                <View style={[styles.puntoColor, { backgroundColor: opcion.color }]} />
                <Text style={[styles.textoOpcion, styles.textoOpcionIcono]}>
                  {opcion.nombre} · {opcion.semestre}
                </Text>
                {idAsignatura === opcion.idAsignatura && <Icon name="checkmark" fill={Color.primary} style={styles.checkIcono} />}
              </Pressable>
            ))}
            {menu === "repeticion" && REPETICIONES.map((opcion) => (
              <Pressable key={opcion} style={styles.opcion} onPress={() => { setRepeticion(opcion); cerrar(); }}>
                <Text style={styles.textoOpcion}>{opcion}</Text>
                {repeticion === opcion && <Icon name="checkmark" fill={Color.primary} style={styles.checkIcono} />}
              </Pressable>
            ))}
            <Button appearance="ghost" onPress={cerrar} style={styles.cerrarModal}>Cancelar</Button>
          </Pressable>
        </Pressable>
      </Modal>
      {dialogo}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: Color.white },
  encabezado: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 12, paddingBottom: 20 },
  botonRegresar: { width: 40, height: 40, justifyContent: "center" },
  botonEliminar: { alignItems: "flex-end" },
  titulo: { flex: 1, textAlign: "center", color: Color.text, fontWeight: "bold" },
  contenido: { paddingHorizontal: 22, paddingBottom: 30 },
  filaNombre: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 23 },
  inputNombre: { flex: 1, marginBottom: 0 },
  textoInput: { fontSize: 14, color: Color.text },
  iconoOpcion: { width: 20, height: 20, marginRight: 12 },
  textoOpcionIcono: { flex: 1 },
  etiqueta: { fontSize: 14, fontWeight: "700", color: Color.text, marginBottom: 10 },
  input: { backgroundColor: Color.inputBackground, borderRadius: 15, borderColor: Color.border },
  campoNota: { minHeight: 112 },
  textoMultilinea: { minHeight: 92, textAlignVertical: "top" },
  selectorPersonalizado: { minHeight: 56, backgroundColor: Color.inputBackground, borderWidth: 1, borderColor: Color.border, borderRadius: 15, flexDirection: "row", alignItems: "center", paddingHorizontal: 15, marginBottom: 20 },
  iconoSelector: { width: 22, height: 22, marginRight: 13 },
  iconoFlecha: { width: 20, height: 20 },
  valorSelector: { flex: 1, color: Color.text, fontSize: 15 },
  textoCrear: { color: Color.primary, fontWeight: "600" },
  puntoColor: { width: 18, height: 18, borderRadius: 9, marginRight: 13 },
  sinAsignaturas: { color: Color.secondaryText, fontSize: 14, marginBottom: 8 },
  // Los 7 días en una sola fila, repartidos por todo el ancho.
  filaDias: { flexDirection: "row", gap: 6, marginBottom: 20 },
  chipDia: { flex: 1, alignItems: "center", paddingVertical: 12, borderRadius: 14, backgroundColor: Color.primaryLight },
  chipDiaActivo: { backgroundColor: Color.primary },
  textoDia: { color: Color.primary, fontSize: 14, fontWeight: "500" },
  textoDiaActivo: { color: Color.white, fontWeight: "bold" },
  selectorHora: { backgroundColor: Color.inputBackground, borderRadius: 15, padding: 10, marginBottom: 18, alignItems: "center" },
  pie: { paddingHorizontal: 22, paddingVertical: 14, borderTopWidth: 1, borderTopColor: Color.border },
  botonGuardar: { borderRadius: 18, backgroundColor: Color.primary, borderColor: Color.primary },
  fondoModal: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "center", padding: 25 },
  contenidoModal: { backgroundColor: Color.white, borderRadius: 22, padding: 20, elevation: 8 },
  tituloModal: { color: Color.text, fontWeight: "bold", marginBottom: 14 },
  opcion: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: Color.border },
  textoOpcion: { color: Color.text, fontSize: 15 },
  checkIcono: { width: 20, height: 20 },
  cerrarModal: { marginTop: 10 },
});
