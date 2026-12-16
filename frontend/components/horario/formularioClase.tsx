import { useState } from "react";
import AvisoHost from "@/components/avisoHost";
import { Button, Text } from "@ui-kitten/components";
import DateTimePicker, { type DateTimePickerChangeEvent } from "@react-native-community/datetimepicker";
import {
  KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { abrirSelectorHoraAndroid } from "@/utils/selectorHora";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  BackIcon, CheckIcon, ChevronDownIcon, ClockIcon, DeleteIcon, PlusIcon, RepeatIcon, SaveIcon,
} from "@/components/icons";
import Campo from "@/components/campo";
import CampoFecha from "@/components/campoFecha";
import { Color } from "@/constants/theme";
import { DIAS_SEMANA } from "@/models/clase";
import type { Repeticion } from "@/models/jerarquia";
import { formatearHora } from "@/utils/fechas";
import { useClaseViewModel } from "@/viewModels/clases/useClaseViewModel";
import { useScrollAlEnfocar } from "@/viewModels/comun/useScrollAlEnfocar";

const REPETICIONES: Repeticion[] = ["Nula", "Diaria", "Semanal", "Mensual", "Semestral", "Anual"];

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
    editando, eliminar, dialogo, asignaturas, asignaturaSeleccionada, asignaturaDeOtroSemestre, idAsignatura, setIdAsignatura, dias, alternarDia,
    horaInicio, setHoraInicio, horaFin, setHoraFin, repeticion, setRepeticion,
    fechaBase, setFechaBase, aula, setAula, nota, setNota, guardando, guardar,
  } = useClaseViewModel(idEdicion, fecha);

  const asignatura = asignaturaSeleccionada;
  // Una asignatura de otro semestre (clase ya creada así) se muestra con el nombre del semestre.
  const textoAsignatura = asignatura
    ? `${asignatura.nombre}${asignaturaDeOtroSemestre ? ` · ${asignatura.semestre}` : ""}`
    : "Sin asignatura";

  const [menu, setMenu] = useState<"asignatura" | "repeticion" | null>(null);
  const [selectorHora, setSelectorHora] = useState<"inicio" | "fin" | null>(null);

  const { scrollRef, propsScroll, campo, enfoque } = useScrollAlEnfocar();

  const cerrar = () => setMenu(null);
  const seleccionarHora = (_evento: DateTimePickerChangeEvent, hora: Date) => {
    if (selectorHora === "inicio") setHoraInicio(hora);
    else setHoraFin(hora);
  };

  /**
   * Selector de hora: se dibuja justo debajo del campo que se está editando
   * (Inicio o Fin). En Android es un diálogo nativo, así que no ocupa espacio.
   */
  const selectorDeHora = (cual: "inicio" | "fin") => {
    if (Platform.OS !== "ios" || selectorHora !== cual) return null;

    const selector = (
      <DateTimePicker
        value={cual === "inicio" ? horaInicio : horaFin}
        mode="time"
        display={Platform.OS === "ios" ? "spinner" : "default"}
        onValueChange={seleccionarHora}
        onDismiss={() => setSelectorHora(null)}
        is24Hour={false}
        themeVariant="light"
        textColor="#000000"
      />
    );
    if (Platform.OS !== "ios") return selector;

    return (
      <View style={styles.selectorHora}>
        {selector}
        <Button size="small" appearance="ghost" onPress={() => setSelectorHora(null)}>Aceptar</Button>
      </View>
    );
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
        <Text category="h4" style={styles.titulo}>{editando ? "Editar Clase" : "Crear Clase"}</Text>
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

      <KeyboardAvoidingView style={styles.avoidante} behavior="padding">
      <ScrollView ref={scrollRef} {...propsScroll} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <Text style={styles.etiqueta}>Asignatura</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setMenu("asignatura")}>
          <View style={[styles.puntoColor, { backgroundColor: asignatura?.color ?? Color.border }]} />
          <Text style={styles.valorSelector}>{textoAsignatura}</Text>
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

        <Text style={styles.etiqueta}>Hora de Inicio</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => (Platform.OS === "ios" ? setSelectorHora("inicio") : abrirSelectorHoraAndroid(horaInicio, setHoraInicio))}>
          <ClockIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{formatearHora(aSQL(horaInicio))}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>
        {selectorDeHora("inicio")}

        <Text style={styles.etiqueta}>Hora de Fin</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => (Platform.OS === "ios" ? setSelectorHora("fin") : abrirSelectorHoraAndroid(horaFin, setHoraFin))}>
          <ClockIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{formatearHora(aSQL(horaFin))}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>
        {selectorDeHora("fin")}

        <CampoFecha label="Fecha de Inicio" valor={fechaBase} onCambiar={setFechaBase} />

        <Text style={styles.etiqueta}>Repetición</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setMenu("repeticion")}>
          <RepeatIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{repeticion}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>

        <View {...campo("aula")}>
          <Campo
            label="Aula"
            value={aula}
            onChangeText={setAula}
            placeholder="Aula o salón (opcional)"
            maxLength={50}
            style={styles.input}
            {...enfoque("aula")}
          />
        </View>

        <View {...campo("nota")}>
          <Campo
            label="Nota"
            value={nota}
            onChangeText={setNota}
            placeholder="Agrega una descripción o nota (opcional)"
            multiline
            textStyle={styles.textoMultilinea}
            style={[styles.input, styles.campoNota]}
            {...enfoque("nota")}
          />
        </View>
      </ScrollView>

      <View style={styles.pie}>
        <Button
          size="giant"
          onPress={guardarYSalir}
          disabled={guardando}
          accessoryLeft={editando ? SaveIcon : PlusIcon}
          style={styles.botonGuardar}
        >
          {guardando ? "Guardando..." : editando ? "Guardar Cambios" : "Crear Clase"}
        </Button>
      </View>
      </KeyboardAvoidingView>

      {/* Selector dibujado dentro de la pantalla (no con Modal nativo): en iPhone, un Modal nativo deja de abrir tras navegar a otra pantalla y volver. */}
      {menu !== null && (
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
                onPress={() => { cerrar(); router.push({ pathname: "/asignaturas", params: { crear: "1" } }); }}
              >
                <PlusIcon fill={Color.primary} style={styles.iconoOpcion} />
                <Text style={[styles.textoOpcion, styles.textoOpcionIcono, styles.textoCrear]}>Crear Asignatura</Text>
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
                  {opcion.nombre}
                </Text>
                {idAsignatura === opcion.idAsignatura && <CheckIcon fill={Color.primary} style={styles.checkIcono} />}
              </Pressable>
            ))}
            {menu === "repeticion" && REPETICIONES.map((opcion) => (
              <Pressable key={opcion} style={styles.opcion} onPress={() => { setRepeticion(opcion); cerrar(); }}>
                <Text style={styles.textoOpcion}>{opcion}</Text>
                {repeticion === opcion && <CheckIcon fill={Color.primary} style={styles.checkIcono} />}
              </Pressable>
            ))}
            <Button appearance="ghost" onPress={cerrar} style={styles.cerrarModal}>Cancelar</Button>
          </Pressable>
        </Pressable>
      )}
      {dialogo}
      <AvisoHost />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: Color.white },
  avoidante: { flex: 1 },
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
  fondoModal: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 10, elevation: 10, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "center", padding: 25 },
  contenidoModal: { backgroundColor: Color.white, borderRadius: 22, padding: 20, elevation: 8 },
  tituloModal: { color: Color.text, fontWeight: "bold", marginBottom: 14 },
  opcion: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: Color.border },
  textoOpcion: { color: Color.text, fontSize: 15 },
  checkIcono: { width: 20, height: 20 },
  cerrarModal: { marginTop: 10 },
});
