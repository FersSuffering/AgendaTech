/**
 * ViewModel global de sincronización (Offline First).
 *
 * Decide CUÁNDO sincronizar y expone el resultado a las vistas. El trabajo de
 * enviar y descargar datos lo hace `sincronizacionService` (Model).
 *
 * Se sincroniza cuando:
 * - el usuario inicia sesión o la app se abre con sesión,
 * - la app vuelve a primer plano,
 * - el dispositivo recupera la conexión,
 * - alguna pantalla lo solicita tras un cambio local,
 * - han pasado 30 segundos y quedó algo sin sincronizar (reintento).
 */
import { avisar } from "@/viewModels/comun/avisos";
import * as Network from "expo-network";
import { useRouter } from "expo-router";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import { contarOperacionesPendientes } from "@/models/repositories/colaSincronizacionRepository";
import {
  sincronizarDatos,
  type EstadoSincronizacion,
  type OperacionRechazada,
} from "@/models/services/sincronizacionService";
import { solicitarReprogramacion } from "@/models/services/notificacionesService";
import { useAuth } from "@/viewModels/auth/authContext";
import { irSinHistorial } from "@/viewModels/auth/navegacionSesion";

/** Cada cuánto se reintenta (ms) mientras haya algo sin sincronizar. */
const intervaloReintentoMs = 30000;

/** Valor que el contexto de sincronización comparte con las vistas. */
interface SyncContextType {
  /** Resultado del último ciclo de sincronización. */
  estado: EstadoSincronizacion;
  /** Cantidad de cambios locales aún sin enviar al servidor. */
  pendientes: number;
  /** Aumenta cada vez que termina un ciclo: las pantallas lo usan para recargar. */
  version: number;
  /** Solicita una sincronización. Nunca lanza errores. */
  sincronizar: () => Promise<void>;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

/**
 * Muestra un aviso con los cambios que el servidor no aceptó.
 *
 * @param rechazadas - Cambios descartados por el servidor.
 */
const avisarCambiosRechazados = (rechazadas: OperacionRechazada[]) => {
  const detalle = rechazadas
    .map((rechazo) =>
      rechazo.nombre
        ? `• "${rechazo.nombre}": ${rechazo.mensaje}`
        : `• ${rechazo.mensaje}`,
    )
    .join("\n");

  avisar(
    "Cambios no sincronizados",
    `Algunos cambios hechos sin conexión no pudieron guardarse en el servidor y se descartaron:\n${detalle}`,
  );
};

/**
 * Proveedor del contexto de sincronización.
 * Debe colocarse dentro de `AuthProvider`.
 *
 * @param props.children - Componentes que tendrán acceso al contexto.
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { usuario, cerrarSesion } = useAuth();

  const idUsuario: number | undefined = usuario?.idUsuario;

  const [estado, setEstado] = useState<EstadoSincronizacion>("sincronizado");
  const [pendientes, setPendientes] = useState(0);
  const [version, setVersion] = useState(0);

  // Valores actuales para usarlos dentro de `sincronizar` sin recrearla.
  const idUsuarioRef = useRef<number | undefined>(idUsuario);
  const cerrarSesionRef = useRef(cerrarSesion);
  const enCursoRef = useRef(false);
  const repetirRef = useRef(false);
  const avisoSesionMostradoRef = useRef(false);
  const avisoErrorMostradoRef = useRef(false);

  useEffect(() => {
    idUsuarioRef.current = idUsuario;
    cerrarSesionRef.current = cerrarSesion;
  });

  /**
   * Avisa que la sesión expiró y, al aceptar, cierra la sesión y lleva al login.
   * Los cambios pendientes se conservan y se envían al volver a iniciar sesión.
   */
  const avisarSesionExpirada = useCallback(() => {
    if (avisoSesionMostradoRef.current) return;

    avisoSesionMostradoRef.current = true;

    avisar(
      "Sesión expirada",
      "Inicia sesión de nuevo para sincronizar. Tus cambios se conservan en este dispositivo.",
      [
        {
          text: "Iniciar sesión",
          onPress: async () => {
            await cerrarSesionRef.current();
            irSinHistorial(router, "/login");
          },
        },
      ],
      { cancelable: false },
    );
  }, [router]);

  /**
   * Ejecuta un ciclo de sincronización (enviar cambios y descargar datos).
   * Si ya hay uno en curso, pide que se repita al terminar para no perder los
   * cambios hechos mientras tanto.
   */
  const sincronizar = useCallback(async () => {
    // Cada cambio local, al volver a primer plano y cada ciclo pasan por aquí:
    // se recalculan los avisos del dispositivo (agrupados y sin repetir trabajo).
    if (idUsuarioRef.current !== undefined) {
      solicitarReprogramacion(idUsuarioRef.current);
    }

    if (enCursoRef.current) {
      repetirRef.current = true;
      return;
    }

    enCursoRef.current = true;

    try {
      do {
        repetirRef.current = false;

        const id = idUsuarioRef.current;

        if (id === undefined) break;

        const red = await Network.getNetworkStateAsync();

        if (red.isConnected === false) {
          setEstado("sinConexion");
          setPendientes(await contarOperacionesPendientes(id));
          break;
        }

        const resultado = await sincronizarDatos(id);

        setEstado(resultado.estado);
        setPendientes(resultado.pendientes);
        setVersion((actual) => actual + 1);

        // La descarga pudo traer clases, tareas o exámenes nuevos o cambiados.
        solicitarReprogramacion(id);

        if (resultado.rechazadas.length > 0) {
          avisarCambiosRechazados(resultado.rechazadas);
        }

        // El servidor no pudo guardar cambios: se conservan en el dispositivo,
        // pero se avisa una vez (antes se quedaban sin enviar sin decir nada).
        if (resultado.estado === "sincronizado") {
          avisoErrorMostradoRef.current = false;
        } else if (
          resultado.estado === "error" &&
          resultado.pendientes > 0 &&
          !avisoErrorMostradoRef.current
        ) {
          avisoErrorMostradoRef.current = true;
          avisar(
            "Cambios sin guardar en el servidor",
            `${resultado.pendientes} cambio(s) siguen sin guardarse en el servidor. Se conservan en este dispositivo y se reintentará automáticamente. Si persiste, revisa que el servidor esté actualizado.`,
          );
        }

        if (resultado.estado === "sesionExpirada") {
          avisarSesionExpirada();
          break;
        }

        if (resultado.estado !== "sincronizado") break;
      } while (repetirRef.current);
    } catch (error) {
      console.error("Error al sincronizar:", error);
      setEstado("error");
    } finally {
      enCursoRef.current = false;
    }
  }, [avisarSesionExpirada]);

  // Sincroniza al iniciar sesión (o al abrir la app con sesión).
  useEffect(() => {
    if (idUsuario !== undefined) {
      avisoSesionMostradoRef.current = false;
      sincronizar();
    }
  }, [idUsuario, sincronizar]);

  // Sincroniza al recuperar la conexión o volver a primer plano.
  useEffect(() => {
    const suscripcionRed = Network.addNetworkStateListener((red) => {
      if (red.isConnected) sincronizar();
    });

    const suscripcionApp = AppState.addEventListener("change", (estadoApp) => {
      if (estadoApp === "active") sincronizar();
    });

    return () => {
      suscripcionRed.remove();
      suscripcionApp.remove();
    };
  }, [sincronizar]);

  // Reintenta periódicamente mientras haya algo sin sincronizar.
  useEffect(() => {
    if (estado === "sincronizado" || estado === "sesionExpirada") return;

    const temporizador = setInterval(sincronizar, intervaloReintentoMs);

    return () => clearInterval(temporizador);
  }, [estado, sincronizar]);

  return (
    <SyncContext.Provider value={{ estado, pendientes, version, sincronizar }}>
      {children}
    </SyncContext.Provider>
  );
}

/**
 * Hook para consumir el contexto de sincronización.
 *
 * @returns Estado de la sincronización y la acción `sincronizar`.
 * @throws {Error} Si se usa fuera de `SyncProvider`.
 */
export function useSync() {
  const context = useContext(SyncContext);

  if (context === undefined) {
    throw new Error("useSync debe utilizarse dentro de SyncProvider");
  }

  return context;
}
