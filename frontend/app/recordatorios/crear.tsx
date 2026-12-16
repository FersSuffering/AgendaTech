import { useState } from "react";
import AvisoHost from "@/components/avisoHost";
import { Button, CheckBox, Input, Text } from "@ui-kitten/components";
import DateTimePicker, { type DateTimePickerChangeEvent } from "@react-native-community/datetimepicker";
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { abrirSelectorHoraAndroid } from "@/utils/selectorHora";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  BackIcon, CheckIcon, ChevronDownIcon, ClockIcon, FlagIcon, PlusIcon, RepeatIcon, SaveIcon,
} from "@/components/icons";
import Campo from "@/components/campo";
import CampoFecha from "@/components/campoFecha";
import SelectorColor from "@/components/selectorColor";
import { Color } from "@/constants/theme";
import type { Prioridad, Repeticion } from "@/models/jerarquia";
import { useScrollAlEnfocar } from "@/viewModels/comun/useScrollAlEnfocar";
import { useRecordatoriosViewModel } from "@/viewModels/recordatorios/useRecordatoriosViewModel";

const REPETICIONES: Repeticion[] = ["Nula", "Diaria", "Semanal", "Mensual", "Semestral", "Anual"];
const PRIORIDADES: Prioridad[] = ["Nula", "Baja", "Media", "Alta"];
/** Color del icono de bandera según la prioridad. */
const COLOR_PRIORIDAD: Record<Prioridad, string> = {
  Nula: Color.primary,
  Baja: "#39A9DB",
  Media: "#F2994A",
  Alta: "#EB5757",
};

export default function CrearRecordatorioView() {
  const router = useRouter();
  const { id, fecha } = useLocalSearchParams<{ id?: string; fecha?: string }>();
  const idEdicion = id !== undefined && Number.isInteger(Number(id)) ? Number(id) : undefined;
  const {
    nombre, setNombre, nota, setNota, fechaBase, setFechaBase,
    horaVencimiento, setHoraVencimiento, repeticion, setRepeticion,
    color, setColor, prioridad, setPrioridad, estadoMarcado,
    setEstadoMarcado, archivado, guardando, guardar, editando, dialogo,
  } = useRecordatoriosViewModel(idEdicion, fecha);

  const [menu, setMenu] = useState<"repeticion" | "prioridad" | null>(null);
  const [mostrarHora, setMostrarHora] = useState(false);

  const { scrollRef, propsScroll, campo, enfoque } = useScrollAlEnfocar();

  const cerrar = () => setMenu(null);
  const seleccionarHora = (_evento: DateTimePickerChangeEvent, hora: Date) => {
    setHoraVencimiento(hora);
  };

  const guardarYSalir = async () => {
    if (await guardar()) router.back();
  };

  const formatoHora = horaVencimiento.toLocaleTimeString("es-MX", {
    hour: "2-digit", minute: "2-digit",
  });

  return (
    <SafeAreaView style={styles.contenedor}>
      <View style={styles.encabezado}>
        <Pressable onPress={() => router.back()} style={styles.botonRegresar} accessibilityRole="button">
          <BackIcon style={{ width: 25, height: 25 }} fill={Color.text} />
        </Pressable>
        <Text category="h4" style={styles.titulo}>{editando ? "Editar Recordatorio" : "Crear Recordatorio"}</Text>
        <View style={styles.botonRegresar} />
      </View>

      <KeyboardAvoidingView style={styles.avoidante} behavior="padding">
      <ScrollView ref={scrollRef} {...propsScroll} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <Text style={styles.etiqueta}>Nombre</Text>
        <View style={styles.filaNombre}>
          <CheckBox
            checked={estadoMarcado}
            onChange={setEstadoMarcado}
            disabled={archivado}
            status="primary"
            accessibilityLabel={estadoMarcado ? "Hecho" : "Pendiente"}
          />
          <Input
            size="large"
            status="basic"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Nombre del recordatorio"
            placeholderTextColor={Color.secondaryText}
            maxLength={150}
            autoCapitalize="sentences"
            {...enfoque("nombre")}
            style={[styles.input, styles.inputNombre]}
            textStyle={styles.textoInput}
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

        <CampoFecha label="Fecha" valor={fechaBase} onCambiar={setFechaBase} />

        <Text style={styles.etiqueta}>Hora de Vencimiento</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => (Platform.OS === "ios" ? setMostrarHora(true) : abrirSelectorHoraAndroid(horaVencimiento, setHoraVencimiento))}>
          <ClockIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{formatoHora}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>
        {mostrarHora && Platform.OS === "ios" && (
          <View style={styles.selectorHora}>
            <DateTimePicker
              value={horaVencimiento}
              mode="time"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onValueChange={seleccionarHora}
              onDismiss={() => setMostrarHora(false)}
              is24Hour={false}
              themeVariant="light"
              textColor="#000000"
            />
            {Platform.OS === "ios" && (
              <Button size="small" appearance="ghost" onPress={() => setMostrarHora(false)}>Aceptar</Button>
            )}
          </View>
        )}

        <Text style={styles.etiqueta}>Repetición</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setMenu("repeticion")}>
          <RepeatIcon fill={Color.primary} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{repeticion}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>

        <SelectorColor label="Color" valor={color} onCambiar={setColor} />

        <Text style={styles.etiqueta}>Prioridad</Text>
        <Pressable style={styles.selectorPersonalizado} onPress={() => setMenu("prioridad")}>
          <FlagIcon fill={COLOR_PRIORIDAD[prioridad]} style={styles.iconoSelector} />
          <Text style={styles.valorSelector}>{prioridad}</Text>
          <ChevronDownIcon fill={Color.secondaryText} style={styles.iconoFlecha} />
        </Pressable>
      </ScrollView>

      <View style={styles.pie}>
        <Button
          size="giant"
          onPress={guardarYSalir}
          disabled={guardando}
          accessoryLeft={editando ? SaveIcon : PlusIcon}
          style={styles.botonGuardar}
        >
          {guardando ? "Guardando..." : editando ? "Guardar Cambios" : "Crear Recordatorio"}
        </Button>
      </View>
      </KeyboardAvoidingView>

      <Modal visible={menu !== null} transparent animationType="fade" onRequestClose={cerrar}>
        <Pressable style={styles.fondoModal} onPress={cerrar}>
          <Pressable style={styles.contenidoModal} onPress={(e) => e.stopPropagation()}>
            <Text category="h6" style={styles.tituloModal}>
              {menu === "repeticion" ? "Repetición" : "Prioridad"}
            </Text>
            {menu === "repeticion" && REPETICIONES.map((opcion) => (
              <Pressable key={opcion} style={styles.opcion} onPress={() => { setRepeticion(opcion); cerrar(); }}>
                <Text style={styles.textoOpcion}>{opcion}</Text>
                {repeticion === opcion && <CheckIcon fill={Color.primary} style={styles.checkIcono} />}
              </Pressable>
            ))}
            {menu === "prioridad" && PRIORIDADES.map((opcion) => (
              <Pressable key={opcion} style={styles.opcion} onPress={() => { setPrioridad(opcion); cerrar(); }}>
                <FlagIcon fill={COLOR_PRIORIDAD[opcion]} style={styles.iconoOpcion} />
                <Text style={[styles.textoOpcion, styles.textoOpcionIcono]}>{opcion}</Text>
                {prioridad === opcion && <CheckIcon fill={Color.primary} style={styles.checkIcono} />}
              </Pressable>
            ))}
            <Button appearance="ghost" onPress={cerrar} style={styles.cerrarModal}>Cancelar</Button>
          </Pressable>
        </Pressable>
      </Modal>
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
