/**
 * ViewModel de la pantalla "Notificaciones" (Ajustes).
 *
 * Maneja el interruptor general, la antelación de los avisos de clases y de
 * tareas, exámenes y recordatorios (con la hora del aviso cuando es de 1 o 2
 * días antes), y el permiso del sistema. Cada cambio se
 * guarda en SQLite y reprograma los avisos del dispositivo.
 */
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking } from "react-native";
import {
  esAntelacionEnDias,
  etiquetaAntelacion,
  opcionesMinutosClase,
  opcionesMinutosElementos,
  preferenciasPorDefecto,
  type PreferenciasNotificaciones,
} from "@/models/notificaciones";
import {
  guardarPreferenciasNotificaciones,
  obtenerPreferenciasNotificaciones,
} from "@/models/repositories/preferenciasNotificacionesRepository";
import {
  obtenerEstadoPermiso,
  pedirPermiso,
  reprogramarNotificaciones,
  type EstadoPermiso,
} from "@/models/services/notificacionesService";
import { useAuth } from "@/viewModels/auth/authContext";
import { avisar } from "@/viewModels/comun/avisos";

export function useNotificacionesViewModel() {
  const router = useRouter();
  const { usuario } = useAuth();
  const idUsuario: number | undefined = usuario?.idUsuario;

  const [preferencias, setPreferencias] =
    useState<PreferenciasNotificaciones>(preferenciasPorDefecto);
  const [permiso, setPermiso] = useState<EstadoPermiso>("pendiente");
  const [cargando, setCargando] = useState(true);

  /** Lee las preferencias guardadas y el permiso actual del sistema. */
  const cargar = useCallback(async () => {
    if (idUsuario === undefined) return;

    try {
      setPreferencias(await obtenerPreferenciasNotificaciones(idUsuario));
      setPermiso(await obtenerEstadoPermiso());
    } catch (error) {
      console.warn("No se pudieron leer las preferencias de notificaciones:", error);
    } finally {
      setCargando(false);
    }
  }, [idUsuario]);

  // Al abrir la pantalla y al volver de los ajustes del sistema (el permiso pudo cambiar).
  useEffect(() => {
    cargar();

    const suscripcion = AppState.addEventListener("change", (estado) => {
      if (estado === "active") cargar();
    });

    return () => suscripcion.remove();
  }, [cargar]);

  /**
   * Guarda las preferencias nuevas y reprograma los avisos.
   *
   * @param nuevas - Preferencias completas a guardar.
   */
  const guardar = async (nuevas: PreferenciasNotificaciones) => {
    if (idUsuario === undefined) return;

    setPreferencias(nuevas);

    try {
      await guardarPreferenciasNotificaciones(idUsuario, nuevas);
      await reprogramarNotificaciones(idUsuario);
    } catch (error) {
      console.warn("No se pudieron guardar las preferencias de notificaciones:", error);
      avisar("No se pudo guardar", "Intenta de nuevo.");
    }
  };

  /**
   * Activa o desactiva los avisos. Al activar pide el permiso del sistema; si
   * no se concede, los avisos quedan apagados y se explica cómo permitirlos.
   *
   * @param activar - `true` para activar.
   */
  const alternarActivadas = async (activar: boolean) => {
    if (activar) {
      if (permiso === "noDisponible") {
        avisar(
          "No disponible",
          "Las notificaciones solo funcionan en la app para iPhone o Android.",
        );
        return;
      }

      let concedido = permiso === "concedido";
      if (!concedido && permiso !== "denegado") concedido = await pedirPermiso();

      setPermiso(await obtenerEstadoPermiso());

      if (!concedido) {
        avisar(
          "Notificaciones sin permiso",
          "Para recibir avisos, permite las notificaciones de AgendaTech en los ajustes del sistema.",
          [
            { text: "Ahora no", style: "cancel" },
            { text: "Abrir ajustes", onPress: () => Linking.openSettings() },
          ],
        );
        return;
      }
    }

    await guardar({ ...preferencias, activadas: activar });
  };

  /** Cambia cuánto antes de empezar avisa una clase (índice de `opcionesClase`). */
  const elegirAntelacionClase = (indice: number) => {
    const minutos = opcionesMinutosClase[indice];
    if (minutos !== undefined) guardar({ ...preferencias, minutosClase: minutos });
  };

  /** Cambia cuánto antes del vencimiento avisa una tarea, examen o recordatorio. */
  const elegirAntelacionElementos = (indice: number) => {
    const minutos = opcionesMinutosElementos[indice];
    if (minutos !== undefined) guardar({ ...preferencias, minutosElementos: minutos });
  };

  /** Cambia la hora del aviso cuando la antelación es de días (`hora` es la hora elegida). */
  const elegirHoraAviso = (hora: Date) => {
    guardar({
      ...preferencias,
      horaAvisoDias: hora.getHours() * 60 + hora.getMinutes(),
    });
  };

  /** Vuelve a la pantalla anterior. */
  const regresar = () => router.back();

  return {
    /** El interruptor está encendido solo si hay preferencia Y permiso del sistema. */
    activadas: preferencias.activadas && permiso === "concedido",
    permiso,
    cargando,
    opcionesClase: opcionesMinutosClase.map(etiquetaAntelacion),
    opcionesElementos: opcionesMinutosElementos.map(etiquetaAntelacion),
    indiceClase: opcionesMinutosClase.indexOf(preferencias.minutosClase),
    indiceElementos: opcionesMinutosElementos.indexOf(preferencias.minutosElementos),
    /** `true` si se avisa 1 o 2 días antes: entonces se elige la hora del aviso. */
    pedirHoraAviso: esAntelacionEnDias(preferencias.minutosElementos),
    /** Hora del aviso como fecha del día de hoy (para el selector de hora). */
    horaAviso: new Date(
      2000, 0, 1,
      Math.floor(preferencias.horaAvisoDias / 60),
      preferencias.horaAvisoDias % 60,
    ),
    elegirHoraAviso,
    alternarActivadas,
    elegirAntelacionClase,
    elegirAntelacionElementos,
    regresar,
  };
}
