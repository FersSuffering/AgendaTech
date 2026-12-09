/**
 * Motor de sincronización (capa Model).
 *
 * Mantiene la base local y el servidor al día en dos pasos:
 *  1. ENVIAR: vacía la cola de operaciones hechas sin conexión, en orden.
 *  2. TRAER: cuando la cola queda vacía, descarga las agendas del servidor, las
 *     alinea con la base local y después descarga, en una sola petición, toda
 *     la jerarquía de la agenda ACTIVA (el servidor es la fuente de verdad).
 *
 * Cada entidad (agenda, semestre...) tiene su propio manejador que sabe cómo
 * enviar sus operaciones y cómo deshacer una que el servidor rechazó. El motor
 * solo decide qué hacer según el tipo de error:
 * - Sin conexión / tiempo agotado: se detiene y deja todo en la cola.
 * - 5xx (el servidor falló): se detiene, deja todo en la cola y reintenta luego.
 * - 401 (sesión vencida): se detiene y avisa; la cola se conserva.
 * - Otro 4xx (p. ej. 409 nombre duplicado): el servidor rechazó el cambio; se
 *   descarta esa operación, se deshace su efecto local y se avisa al usuario.
 */
import { esAgendaActiva } from "@/models/agenda";
import {
  asignarIdServidor,
  descartarAgendaNoSincronizada,
  eliminarAgendaDefinitivamente,
  obtenerAgendaPorId,
  reconciliarConServidor,
  restaurarAgendaEliminada,
} from "@/models/repositories/agendasRepository";
import {
  contarOperacionesPendientes,
  eliminarOperacion,
  obtenerPrimeraOperacion,
  registrarFallo,
  type Accion,
  type Entidad,
  type OperacionPendiente,
} from "@/models/repositories/colaSincronizacionRepository";
import { reconciliarJerarquia } from "@/models/repositories/jerarquiaRepository";
import { normalizarNombre } from "@/utils/texto";
import {
  crearAgenda,
  editarAgenda,
  eliminarAgenda,
  listarAgendas,
  obtenerAgendaCompleta,
  seleccionarAgenda,
} from "./agendasService";
import { esErrorApi, esErrorDeRed, type ErrorApi } from "./errorApi";

/** Resultado de un ciclo de sincronización. */
export type EstadoSincronizacion =
  | "sincronizado"
  | "sinConexion"
  | "error"
  | "sesionExpirada";

/** Cambio que el servidor no aceptó y se descartó. */
export interface OperacionRechazada {
  entidad: Entidad;
  accion: Accion;
  /** Nombre del registro afectado, si se conoce. */
  nombre: string | null;
  mensaje: string;
}

/** Lo que devuelve un ciclo de sincronización. */
export interface ResultadoSincronizacion {
  estado: EstadoSincronizacion;
  /** Operaciones que siguen sin enviarse. */
  pendientes: number;
  /** Cambios que el servidor rechazó y se descartaron. */
  rechazadas: OperacionRechazada[];
}

/** Rechazo con los datos necesarios para decidir si se informa al usuario. */
interface Rechazo extends OperacionRechazada {
  estadoHttp: number;
}

/** Cómo se sincroniza una entidad. */
interface ManejadorEntidad {
  /**
   * Envía una operación al servidor y aplica su efecto local.
   * Si la operación ya no tiene sentido (el registro ya no existe), no hace nada.
   *
   * @throws {ErrorApi} Si el servidor rechaza la operación.
   * @throws {Error} Si no se pudo contactar al servidor.
   */
  enviar: (operacion: OperacionPendiente) => Promise<void>;

  /** Deshace el efecto local de una operación que el servidor rechazó. */
  deshacerRechazo: (
    operacion: OperacionPendiente,
    error: ErrorApi,
  ) => Promise<void>;

  /** Indica si el rechazo en realidad cumple lo pedido y no hay nada que informar. */
  rechazoCumplido: (operacion: OperacionPendiente, error: ErrorApi) => boolean;
}

/** Manejador de las agendas. */
const manejadorAgenda: ManejadorEntidad = {
  enviar: async (operacion) => {
    const agenda = await obtenerAgendaPorId(operacion.idLocal);

    if (!agenda) return;

    switch (operacion.accion) {
      case "crear": {
        // Ya tiene id del servidor: la creación se envió antes de cerrar la app.
        if (agenda.idServidor != null) return;

        const respuesta = await crearAgenda(operacion.nombre ?? agenda.nombre);
        const idServidor = respuesta?.agenda?.idAgenda;

        if (typeof idServidor !== "number") {
          throw new TypeError(
            "Respuesta inválida del servidor al crear la agenda.",
          );
        }

        const idSemestre = respuesta.semestre?.idSemestre;

        await asignarIdServidor(
          agenda.idAgenda,
          idServidor,
          typeof idSemestre === "number" ? idSemestre : null,
        );
        return;
      }

      case "editar":
        if (agenda.idServidor == null) return;
        await editarAgenda(agenda.idServidor, operacion.nombre ?? agenda.nombre);
        return;

      case "seleccionar":
        if (agenda.idServidor == null) return;
        await seleccionarAgenda(agenda.idServidor);
        return;

      case "eliminar":
        if (agenda.idServidor == null) return;
        await eliminarAgenda(agenda.idServidor);
        await eliminarAgendaDefinitivamente(agenda.idAgenda);
        return;
    }
  },

  deshacerRechazo: async (operacion, error) => {
    switch (operacion.accion) {
      case "crear":
        // La agenda no existe en el servidor: se quita junto con lo que dependía de ella.
        await descartarAgendaNoSincronizada(operacion.idLocal);
        break;

      case "eliminar":
        if (error.estado === 404) {
          // Ya no existe en el servidor: la eliminación queda cumplida.
          await eliminarAgendaDefinitivamente(operacion.idLocal);
        } else {
          await restaurarAgendaEliminada(operacion.idLocal);
        }
        break;

      default:
        // Editar / seleccionar: la descarga posterior del servidor corrige el estado.
        break;
    }
  },

  // Una eliminación que dio 404 se cumplió: no hay nada que informar.
  rechazoCumplido: (operacion, error) =>
    operacion.accion === "eliminar" && error.estado === 404,
};

/** Manejadores disponibles. Las demás entidades se agregan en etapas posteriores. */
const manejadores: Partial<Record<Entidad, ManejadorEntidad>> = {
  agenda: manejadorAgenda,
};

/**
 * Ejecuta un ciclo completo de sincronización para un usuario.
 * Nunca lanza errores: siempre devuelve un resultado.
 *
 * @param idUsuario - Usuario cuya información se sincroniza.
 * @returns Estado final, operaciones pendientes y cambios rechazados.
 */
export const sincronizarDatos = async (
  idUsuario: number,
): Promise<ResultadoSincronizacion> => {
  const rechazos: Rechazo[] = [];

  /** Arma el resultado con el conteo actual de pendientes. */
  const terminar = async (
    estado: EstadoSincronizacion,
    rechazosAInformar: Rechazo[] = rechazos,
  ): Promise<ResultadoSincronizacion> => ({
    estado,
    pendientes: await contarOperacionesPendientes(idUsuario),
    rechazadas: rechazosAInformar.map(
      ({ entidad, accion, nombre, mensaje }) => ({
        entidad,
        accion,
        nombre,
        mensaje,
      }),
    ),
  });

  try {
    // ---- 1. ENVIAR la cola, en orden ----
    while (true) {
      const operacion = await obtenerPrimeraOperacion(idUsuario);

      if (!operacion) break;

      const manejador = manejadores[operacion.entidad];

      // Entidad sin manejador (no debería ocurrir): se descarta para no bloquear la cola.
      if (!manejador) {
        console.warn(
          `Operación de "${operacion.entidad}" sin manejador de sincronización; se descarta.`,
        );
        await eliminarOperacion(operacion.idOperacion);
        continue;
      }

      try {
        await manejador.enviar(operacion);
        await eliminarOperacion(operacion.idOperacion);
      } catch (error) {
        if (esErrorApi(error)) {
          if (error.estado === 401) return await terminar("sesionExpirada");

          if (error.estado >= 500) {
            await registrarFallo(operacion.idOperacion, error.message);
            return await terminar("error");
          }

          // 4xx: el servidor rechazó el cambio.
          await manejador.deshacerRechazo(operacion, error);
          await eliminarOperacion(operacion.idOperacion);

          if (!manejador.rechazoCumplido(operacion, error)) {
            rechazos.push({
              entidad: operacion.entidad,
              accion: operacion.accion,
              nombre: operacion.nombre,
              mensaje: error.message,
              estadoHttp: error.estado,
            });
          }

          continue;
        }

        if (esErrorDeRed(error)) return await terminar("sinConexion");

        throw error;
      }
    }

    // ---- 2. TRAER las agendas del servidor y la jerarquía de la activa ----
    try {
      const agendasServidor = await listarAgendas();

      const aplicada = await reconciliarConServidor(idUsuario, agendasServidor);

      if (aplicada) {
        const activa = agendasServidor.find(esAgendaActiva);

        if (activa) {
          const completa = await obtenerAgendaCompleta(activa.idAgenda);

          await reconciliarJerarquia(idUsuario, activa.idAgenda, completa);
        }
      }

      // Un 409 al crear cuya agenda sí está en el servidor significa que la
      // creación ya se había hecho (se perdió la respuesta): no se informa.
      const nombresServidor = new Set(
        agendasServidor.map((agenda) => normalizarNombre(agenda.nombre)),
      );

      const aInformar = rechazos.filter(
        (rechazo) =>
          !(
            rechazo.entidad === "agenda" &&
            rechazo.accion === "crear" &&
            rechazo.estadoHttp === 409 &&
            rechazo.nombre !== null &&
            nombresServidor.has(normalizarNombre(rechazo.nombre))
          ),
      );

      return await terminar("sincronizado", aInformar);
    } catch (error) {
      if (esErrorApi(error)) {
        return await terminar(
          error.estado === 401 ? "sesionExpirada" : "error",
        );
      }

      if (esErrorDeRed(error)) return await terminar("sinConexion");

      throw error;
    }
  } catch (error) {
    console.error("Error inesperado al sincronizar:", error);

    try {
      return await terminar("error");
    } catch {
      return { estado: "error", pendientes: 0, rechazadas: [] };
    }
  }
};
