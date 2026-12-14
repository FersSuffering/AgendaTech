/**
 * Avisos de la aplicación (aceptación, error, falta de datos, confirmaciones...).
 *
 * `avisar` tiene la misma forma que `Alert.alert` de React Native, pero el aviso
 * se dibuja dentro de la app (tarjeta blanca, como los diálogos de editar y
 * eliminar) en vez de usar la alerta del sistema. Puede llamarse desde
 * cualquier parte (ViewModels, contextos, funciones sueltas).
 *
 * Los avisos se encolan: se muestra uno a la vez. Los dibuja `AvisoHost`
 * (`components/avisoHost.tsx`): uno en el layout raíz y otro dentro de cada
 * pantalla o modal nativo, porque en iOS un modal solo puede mostrarse encima
 * del modal que está más arriba. Solo el host montado más recientemente dibuja.
 */

export interface BotonAviso {
  text?: string;
  /** `cancel` (gris), `destructive` (rojo) o `default`. */
  style?: "default" | "cancel" | "destructive";
  onPress?: () => void | Promise<void>;
}

export interface Aviso {
  id: number;
  titulo: string;
  mensaje?: string;
  botones: BotonAviso[];
}

interface Estado {
  cola: Aviso[];
  /** Host que debe dibujar (el montado más recientemente). */
  hostActivo: number | null;
}

/** Tiempo (ms) que se espera tras cerrar un modal antes de abrir otro (iOS no admite ambos a la vez). */
export const ESPERA_ENTRE_MODALES = 400;

let siguienteId = 1;
let estado: Estado = { cola: [], hostActivo: null };
let hosts: number[] = [];
let libreDesde = 0;
const oyentes = new Set<() => void>();

const publicar = (cambios: Partial<Estado>) => {
  estado = { ...estado, ...cambios };
  oyentes.forEach((oyente) => oyente());
};

/** Anota que acaba de abrirse o cerrarse un modal: los avisos esperan a que termine su animación. */
export const marcarCambioDeModal = () => {
  libreDesde = Date.now() + ESPERA_ENTRE_MODALES;
};

/** Milisegundos que faltan para poder mostrar un aviso. */
export const esperaRestante = () => Math.max(0, libreDesde - Date.now());

export const suscribirAvisos = (oyente: () => void) => {
  oyentes.add(oyente);
  return () => { oyentes.delete(oyente); };
};
export const obtenerEstadoAvisos = () => estado;

/** Un host se monta: pasa a ser el activo. */
export const registrarHost = (): number => {
  const id = siguienteId++;
  hosts = [...hosts, id];
  marcarCambioDeModal();
  publicar({ hostActivo: id });
  return id;
};

/** Un host se desmonta: el anterior vuelve a ser el activo. */
export const quitarHost = (id: number) => {
  hosts = hosts.filter((h) => h !== id);
  marcarCambioDeModal();
  publicar({ hostActivo: hosts.length ? hosts[hosts.length - 1] : null });
};

/**
 * Muestra un aviso. Igual que `Alert.alert(titulo, mensaje, botones)`: sin
 * botones se muestra uno "Aceptar". El cuarto parámetro (opciones) se ignora.
 */
export const avisar = (
  titulo: string,
  mensaje?: string,
  botones?: BotonAviso[],
  _opciones?: unknown,
) => {
  const aviso: Aviso = {
    id: siguienteId++,
    titulo,
    mensaje: mensaje || undefined,
    botones: botones && botones.length > 0 ? botones : [{ text: "Aceptar" }],
  };
  publicar({ cola: [...estado.cola, aviso] });
};

/** Quita el aviso que se está mostrando (al elegir un botón). */
export const cerrarAviso = (id: number) => {
  marcarCambioDeModal();
  publicar({ cola: estado.cola.filter((a) => a.id !== id) });
};
