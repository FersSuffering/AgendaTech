/**
 * Servicio de notificaciones LOCALES (`expo-notifications`).
 *
 * Programa en el sistema operativo los avisos que calcula `planificarAvisos`
 * a partir de SQLite. No usa servidor: funciona sin conexión y con la app
 * cerrada, y no necesita cuenta de pago de Apple.
 *
 * Estrategia: cada vez que algo cambia se recalcula la lista completa, se cancela
 * lo programado y se programa de nuevo. Es simple y evita avisos huérfanos. Para
 * no repetir trabajo, se recuerda una "firma" de lo último programado y se omite
 * el cambio si la lista es idéntica. Las peticiones se agrupan (800 ms) y se
 * ejecutan de una en una.
 *
 * En web no existen avisos programados: todo queda como no-op.
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import {
  planificarAvisos,
  type AvisoPlanificado,
  type EntradaPlanificacion,
} from "@/models/notificaciones";
import { listarClasesLocales } from "@/models/repositories/clasesRepository";
import { listarExamenesLocales } from "@/models/repositories/examenesRepository";
import { obtenerPreferenciasNotificaciones } from "@/models/repositories/preferenciasNotificacionesRepository";
import { listarRecordatoriosLocales } from "@/models/repositories/recordatoriosRepository";
import { listarTareasLocales } from "@/models/repositories/tareasRepository";

/** Estado del permiso de notificaciones del sistema. */
export type EstadoPermiso = "concedido" | "denegado" | "pendiente" | "noDisponible";

/** Canal de Android donde caen los avisos (iOS lo ignora). */
const canalAndroid = "avisos";

/** Espera (ms) para agrupar varias peticiones de reprogramación seguidas. */
const esperaAgrupacionMs = 800;

const disponible = Platform.OS === "ios" || Platform.OS === "android";

/** Cola de reprogramaciones: se ejecutan de una en una. */
let colaReprogramacion: Promise<void> = Promise.resolve();

/** Temporizador de la agrupación. */
let temporizador: ReturnType<typeof setTimeout> | null = null;

/** Lo último que se programó con éxito, para no repetirlo. */
let ultimaFirma: string | null = null;

/** Cuántos avisos quedaron programados con `ultimaFirma` (para detectar que el sistema los perdió). */
let ultimaCantidad = 0;

/** Se resuelve cuando el canal de Android ya existe (sin canal, Android descarta los avisos). */
let canalListo: Promise<void> = Promise.resolve();

/**
 * Configura cómo se muestran los avisos (también con la app abierta) y crea el
 * canal de Android. Debe llamarse una vez al arrancar la app (layout raíz).
 */
export const configurarNotificaciones = (): void => {
  if (!disponible) return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === "android") {
    canalListo = Notifications.setNotificationChannelAsync(canalAndroid, {
      name: "Avisos de la agenda",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      vibrationPattern: [0, 250, 250, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: false,
    })
      .then(() => undefined)
      .catch((error) => console.warn("No se pudo crear el canal de avisos:", error));
  }
};

/**
 * Consulta el permiso de notificaciones sin pedirlo.
 *
 * @returns `concedido`, `denegado` (el usuario lo negó), `pendiente` (aún no se
 * le ha preguntado) o `noDisponible` (web).
 */
export const obtenerEstadoPermiso = async (): Promise<EstadoPermiso> => {
  if (!disponible) return "noDisponible";

  const permiso = await Notifications.getPermissionsAsync();

  if (permiso.granted) return "concedido";
  return permiso.canAskAgain ? "pendiente" : "denegado";
};

/**
 * Pide el permiso al usuario (el sistema muestra su cuadro de diálogo).
 *
 * @returns `true` si quedó concedido.
 */
export const pedirPermiso = async (): Promise<boolean> => {
  if (!disponible) return false;

  const permiso = await Notifications.requestPermissionsAsync();

  return permiso.granted;
};

/**
 * Lee de SQLite todo lo que puede generar avisos.
 *
 * @param idUsuario - Usuario con sesión.
 */
const cargarEntrada = async (idUsuario: number): Promise<EntradaPlanificacion> => {
  const [clases, tareas, examenes, recordatorios] = await Promise.all([
    listarClasesLocales(idUsuario),
    listarTareasLocales(idUsuario),
    listarExamenesLocales(idUsuario),
    listarRecordatoriosLocales(idUsuario),
  ]);

  return { clases, tareas, examenes, recordatorios };
};

/** Huella de una lista de avisos: si no cambia, no hace falta reprogramar. */
const firmaDe = (avisos: readonly AvisoPlanificado[]): string =>
  avisos
    .map((a) => `${a.identificador}|${a.fecha.getTime()}|${a.titulo}|${a.cuerpo}`)
    .join("\n");

/**
 * Cancela todos los avisos programados por la app y olvida la firma.
 * Se usa al cerrar sesión: los avisos de un usuario no deben sonar para otro.
 */
export const cancelarNotificaciones = async (): Promise<void> => {
  if (!disponible) return;

  if (temporizador) {
    clearTimeout(temporizador);
    temporizador = null;
  }

  // Se encadena para no cancelar a la mitad de una reprogramación en curso.
  colaReprogramacion = colaReprogramacion.then(async () => {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      ultimaFirma = null;
      ultimaCantidad = 0;
    } catch (error) {
      console.warn("No se pudieron cancelar los avisos:", error);
    }
  });

  await colaReprogramacion;
};

/**
 * Recalcula y programa los avisos del usuario ahora mismo.
 * Si las preferencias están apagadas o falta el permiso, solo cancela lo programado.
 *
 * @param idUsuario - Usuario con sesión.
 */
const reprogramar = async (idUsuario: number): Promise<void> => {
  const preferencias = await obtenerPreferenciasNotificaciones(idUsuario);
  const permiso = await obtenerEstadoPermiso();

  const avisos =
    preferencias.activadas && permiso === "concedido"
      ? planificarAvisos(await cargarEntrada(idUsuario), preferencias)
      : [];

  // El canal debe existir ANTES de programar, o Android descarta los avisos.
  await canalListo;

  // Se omite solo si la lista es igual Y el sistema sigue teniendo todos los avisos
  // (puede haberlos perdido: reinicio del teléfono, "limpiar" la app, etc.).
  const firma = firmaDe(avisos);
  const programados = (await Notifications.getAllScheduledNotificationsAsync()).length;
  if (firma === ultimaFirma && programados === ultimaCantidad) return;

  await Notifications.cancelAllScheduledNotificationsAsync();

  for (const aviso of avisos) {
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: aviso.identificador,
        content: {
          title: aviso.titulo,
          body: aviso.cuerpo,
          sound: "default",
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: aviso.fecha,
          channelId: canalAndroid,
        },
      });
    } catch (error) {
      // Un aviso que falle no debe impedir los demás.
      console.warn(`No se pudo programar "${aviso.identificador}":`, error);
    }
  }

  ultimaFirma = firma;
  ultimaCantidad = (await Notifications.getAllScheduledNotificationsAsync()).length;
};

/**
 * Reprograma los avisos del usuario cuando termine lo que esté en curso.
 * Nunca lanza errores: un fallo de avisos no debe romper la app.
 *
 * @param idUsuario - Usuario con sesión.
 */
export const reprogramarNotificaciones = (idUsuario: number): Promise<void> => {
  if (!disponible) return Promise.resolve();

  colaReprogramacion = colaReprogramacion.then(() =>
    reprogramar(idUsuario).catch((error) => {
      console.warn("No se pudieron reprogramar los avisos:", error);
    }),
  );

  return colaReprogramacion;
};

/**
 * Pide reprogramar los avisos, agrupando varias peticiones seguidas en una
 * (cada cambio local y cada sincronización la llaman).
 *
 * @param idUsuario - Usuario con sesión.
 */
export const solicitarReprogramacion = (idUsuario: number): void => {
  if (!disponible) return;

  if (temporizador) clearTimeout(temporizador);

  temporizador = setTimeout(() => {
    temporizador = null;
    void reprogramarNotificaciones(idUsuario);
  }, esperaAgrupacionMs);
};
