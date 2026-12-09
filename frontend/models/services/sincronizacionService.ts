/**
 * Motor de sincronización (capa Model).
 *
 * Mantiene la base local y el servidor al día en dos pasos:
 *  1. ENVIAR: vacía la cola de operaciones hechas sin conexión, en orden.
 *  2. TRAER: cuando la cola queda vacía, descarga las agendas del servidor y
 *     alinea con ellas la base local (el servidor es la fuente de verdad).
 *
 * Cómo reacciona a cada tipo de error al enviar una operación:
 * - Sin conexión / tiempo agotado: se detiene y deja todo en la cola.
 * - 5xx (el servidor falló): se detiene, deja todo en la cola y reintenta luego.
 * - 401 (sesión vencida): se detiene y avisa; la cola se conserva.
 * - Otro 4xx (p. ej. 409 nombre duplicado): el servidor rechazó el cambio; se
 *   descarta esa operación, se deshace su efecto local y se avisa al usuario.
 */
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
  type OperacionPendiente,
  type TipoOperacion,
} from "@/models/repositories/colaSincronizacionRepository";
import {
  crearAgenda,
  editarAgenda,
  eliminarAgenda,
  listarAgendas,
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
  tipo: TipoOperacion;
  /** Nombre de la agenda afectada, si se conoce. */
  nombreAgenda: string | null;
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

/**
 * Envía una operación al servidor y aplica su efecto local.
 * Si la operación ya no tiene sentido (la agenda ya no existe), no hace nada.
 *
 * @param operacion - Operación pendiente de la cola.
 * @throws {ErrorApi} Si el servidor rechaza la operación.
 * @throws {Error} Si no se pudo contactar al servidor.
 */
const enviarOperacion = async (operacion: OperacionPendiente) => {
  const agenda = await obtenerAgendaPorId(operacion.idAgenda);

  if (!agenda) return;

  switch (operacion.tipo) {
    case "crearAgenda": {
      // Ya tiene id del servidor: la creación se envió antes de cerrar la app.
      if (agenda.idServidor != null) return;

      const respuesta = await crearAgenda(operacion.nombre ?? agenda.nombre);
      const idServidor = respuesta?.agenda?.idAgenda;

      if (typeof idServidor !== "number") {
        throw new Error("Respuesta inválida del servidor al crear la agenda.");
      }

      await asignarIdServidor(agenda.idAgenda, idServidor);
      return;
    }

    case "editarAgenda":
      if (agenda.idServidor == null) return;
      await editarAgenda(agenda.idServidor, operacion.nombre ?? agenda.nombre);
      return;

    case "seleccionarAgenda":
      if (agenda.idServidor == null) return;
      await seleccionarAgenda(agenda.idServidor);
      return;

    case "eliminarAgenda":
      if (agenda.idServidor == null) return;
      await eliminarAgenda(agenda.idServidor);
      await eliminarAgendaDefinitivamente(agenda.idAgenda);
      return;
  }
};

/**
 * Deshace el efecto local de una operación que el servidor rechazó.
 *
 * @param operacion - Operación rechazada.
 * @param error - Error devuelto por el servidor.
 */
const deshacerOperacionRechazada = async (
  operacion: OperacionPendiente,
  error: ErrorApi,
) => {
  switch (operacion.tipo) {
    case "crearAgenda":
      // La agenda no existe en el servidor: se quita junto con lo que dependía de ella.
      await descartarAgendaNoSincronizada(operacion.idAgenda);
      break;

    case "eliminarAgenda":
      if (error.estado === 404) {
        // Ya no existe en el servidor: la eliminación queda cumplida.
        await eliminarAgendaDefinitivamente(operacion.idAgenda);
      } else {
        await restaurarAgendaEliminada(operacion.idAgenda);
      }
      break;

    default:
      // Editar / seleccionar: la descarga posterior del servidor corrige el estado.
      break;
  }
};

/**
 * Ejecuta un ciclo completo de sincronización para un usuario.
 * Nunca lanza errores: siempre devuelve un resultado.
 *
 * @param idUsuario - Usuario cuya información se sincroniza.
 * @returns Estado final, operaciones pendientes y cambios rechazados.
 */
export const sincronizarAgendas = async (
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
    rechazadas: rechazosAInformar.map(({ tipo, nombreAgenda, mensaje }) => ({
      tipo,
      nombreAgenda,
      mensaje,
    })),
  });

  try {
    // ---- 1. ENVIAR la cola, en orden ----
    while (true) {
      const operacion = await obtenerPrimeraOperacion(idUsuario);

      if (!operacion) break;

      try {
        await enviarOperacion(operacion);
        await eliminarOperacion(operacion.idOperacion);
      } catch (error) {
        if (esErrorApi(error)) {
          if (error.estado === 401) return await terminar("sesionExpirada");

          if (error.estado >= 500) {
            await registrarFallo(operacion.idOperacion, error.message);
            return await terminar("error");
          }

          // 4xx: el servidor rechazó el cambio.
          await deshacerOperacionRechazada(operacion, error);
          await eliminarOperacion(operacion.idOperacion);

          // Una eliminación que dio 404 se cumplió: no hay nada que informar.
          if (!(operacion.tipo === "eliminarAgenda" && error.estado === 404)) {
            rechazos.push({
              tipo: operacion.tipo,
              nombreAgenda: operacion.nombre,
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

    // ---- 2. TRAER las agendas del servidor ----
    try {
      const agendasServidor = await listarAgendas();

      await reconciliarConServidor(idUsuario, agendasServidor);

      // Un 409 al crear cuya agenda sí está en el servidor significa que la
      // creación ya se había hecho (se perdió la respuesta): no se informa.
      const nombresServidor = new Set(
        agendasServidor.map((agenda) => agenda.nombre.toLowerCase()),
      );

      const aInformar = rechazos.filter(
        (rechazo) =>
          !(
            rechazo.tipo === "crearAgenda" &&
            rechazo.estadoHttp === 409 &&
            rechazo.nombreAgenda !== null &&
            nombresServidor.has(rechazo.nombreAgenda.toLowerCase())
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
