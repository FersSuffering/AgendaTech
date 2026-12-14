import { Text } from "@ui-kitten/components";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Color } from "@/constants/theme";
import {
  cerrarAviso, esperaRestante, obtenerEstadoAvisos, quitarHost, registrarHost, suscribirAvisos,
  type BotonAviso,
} from "@/viewModels/comun/avisos";

/**
 * Dibuja los avisos de la app (ver `avisos.ts`) con una tarjeta blanca, igual
 * que los diálogos de editar y eliminar. Se coloca una vez en el layout raíz y
 * otra dentro de cada pantalla o modal nativo que pueda mostrar avisos; solo el
 * montado más recientemente dibuja, así no se duplican.
 */
export default function AvisoHost() {
  const [idHost, setIdHost] = useState<number | null>(null);
  useEffect(() => {
    const id = registrarHost();
    setIdHost(id);
    return () => quitarHost(id);
  }, []);

  const { cola, hostActivo } = useSyncExternalStore(suscribirAvisos, obtenerEstadoAvisos);
  const aviso = cola[0];
  const activo = idHost !== null && hostActivo === idHost;

  // Espera a que termine la animación de otro modal antes de mostrarse.
  const [listo, setListo] = useState(false);
  const idAviso = aviso?.id;
  useEffect(() => {
    if (!activo || idAviso === undefined) { setListo(false); return; }
    const espera = esperaRestante();
    if (espera === 0) { setListo(true); return; }
    setListo(false);
    const temporizador = setTimeout(() => setListo(true), espera);
    return () => clearTimeout(temporizador);
  }, [activo, idAviso]);

  if (!activo || !aviso) return null;

  const botones = aviso.botones;
  const cancelar = botones.find((b) => b.style === "cancel");

  const elegir = (boton: BotonAviso) => {
    cerrarAviso(aviso.id);
    // Se ejecuta cuando el aviso ya se cerró (por ejemplo, para navegar).
    if (boton.onPress) setTimeout(() => { void boton.onPress?.(); }, 250);
  };

  // En Android, "atrás" equivale a Cancelar; si solo hay un botón, a ese botón.
  const alRetroceder = () => {
    const boton = cancelar ?? (botones.length === 1 ? botones[0] : undefined);
    if (boton) elegir(boton);
  };

  return (
    <Modal visible={listo} transparent animationType="fade" onRequestClose={alRetroceder}>
      <View style={styles.fondo}>
        <View style={styles.contenido} accessibilityRole="alert">
          <Text category="h6" style={styles.titulo}>{aviso.titulo}</Text>
          {!!aviso.mensaje && <Text style={styles.mensaje}>{aviso.mensaje}</Text>}

          <View style={styles.lista}>
            {botones.map((boton, i) => (
              <Pressable
                key={`${boton.text}-${i}`}
                accessibilityRole="button"
                style={[styles.opcion, i === botones.length - 1 && styles.ultima]}
                onPress={() => elegir(boton)}
              >
                <Text
                  style={[
                    styles.textoOpcion,
                    boton.style === "destructive" && styles.textoPeligro,
                    boton.style === "cancel" && styles.textoCancelar,
                  ]}
                >
                  {boton.text ?? "Aceptar"}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "center", padding: 25 },
  contenido: { backgroundColor: Color.white, borderRadius: 22, padding: 20, elevation: 8 },
  titulo: { color: Color.text, fontWeight: "bold", marginBottom: 8 },
  mensaje: { color: Color.secondaryText, fontSize: 14, marginBottom: 8 },
  lista: { marginTop: 6 },
  opcion: {
    minHeight: 48, justifyContent: "center", alignItems: "center",
    borderBottomWidth: 1, borderBottomColor: Color.border,
  },
  ultima: { borderBottomWidth: 0 },
  textoOpcion: { color: Color.primary, fontSize: 15, fontWeight: "600", textAlign: "center" },
  textoPeligro: { color: Color.danger },
  textoCancelar: { color: Color.secondaryText },
});
