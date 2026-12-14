/**
 * Motor de sincronización (capa Model).
 *
 * Mantiene la base local y el servidor al día en dos pasos:
 *  1. ENVIAR: vacía la cola de operaciones hechas sin conexión, en orden.
 *  2. TRAER: cuando la cola queda vacía, descarga las agendas del servidor, las
 *     alinea con la base local y después descarga, en una sola petición, toda
 *     la jerarquía de la agenda ACTIVA (el servidor es la fuente de verdad).
 *
 * Cada entidad (agenda, semestre, asignatura...) tiene su propio manejador que sabe cómo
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
import {
  asignarIdServidorAsignatura,
  descartarAsignaturaNoSincronizada,
  eliminarAsignaturaDefinitivamente,
  obtenerAsignaturaPorId,
  restaurarAsignaturaEliminada,
} from "@/models/repositories/asignaturasRepository";
import {
  asignarIdServidorSemestre,
  descartarSemestreNoSincronizado,
  eliminarSemestreDefinitivamente,
  obtenerSemestrePorId,
  restaurarSemestreEliminado,
} from "@/models/repositories/semestresRepository";
import {
  asignarIdServidorRecordatorio,
  eliminarRecordatorioDefinitivamente,
  eliminarRecordatorioLocalTrasRechazo,
  restaurarRecordatorioEliminado,
  obtenerAgendaServidorDeRecordatorio,
  obtenerRecordatorioPorId,
} from "@/models/repositories/recordatoriosRepository";
import {
  eliminarTareaDefinitivamente,
  asignarIdServidorTarea,
  obtenerAsignaturaServidorDeTarea,
  obtenerTareaPorId,
  restaurarTareaEliminada,
} from "@/models/repositories/tareasRepository";
import {
  asignarIdServidorExamen,
  eliminarExamenDefinitivamente,
  obtenerAsignaturaServidorDeExamen,
  obtenerExamenPorId,
  restaurarExamenEliminado,
} from "@/models/repositories/examenesRepository";
import {
  asignarIdServidorClase,
  eliminarClaseDefinitivamente,
  obtenerAsignaturaServidorDeClase,
  obtenerClasePorId,
  restaurarClaseEliminada,
} from "@/models/repositories/clasesRepository";
import { reconciliarJerarquia } from "@/models/repositories/jerarquiaRepository";
import type { AgendaCompleta } from "@/models/jerarquia";
import { normalizarNombre } from "@/utils/texto";
import {
  crearAgenda,
  crearRecordatorio,
  editarAgenda,
  eliminarAgenda,
  listarAgendas,
  obtenerAgendaCompleta,
  seleccionarAgenda,
} from "./agendasService";
import {
  crearAsignatura,
  editarAsignatura,
  eliminarAsignatura,
} from "./asignaturasService";
import { esErrorApi, esErrorDeRed, ErrorApi } from "./errorApi";
import { editarRecordatorio, eliminarRecordatorio } from "./recordatoriosService";
import { crearTarea, editarTarea, eliminarTarea } from "./tareasService";
import { crearClase, editarClase, eliminarClase } from "./clasesService";
import { crearExamen, editarExamen, eliminarExamen } from "./examenesService";
import {
  crearSemestre,
  editarSemestre,
  eliminarSemestre,
  seleccionarSemestre,
} from "./semestresService";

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

/** Datos de un recordatorio local en la forma que acepta el servidor. */
const datosParaServidor = (r: {
  nombre: string; color: string; repeticion: string; fechaBase: string;
  horaVencimiento: string; prioridad: string; estado: string; archivado: boolean | number;
  vencido: boolean | number; nota: string | null;
  excepciones?: string | null;
}) => ({
  nombre: r.nombre,
  color: r.color,
  repeticion: r.repeticion,
  fechaBase: r.fechaBase,
  horaVencimiento: r.horaVencimiento,
  prioridad: r.prioridad,
  estado: r.estado,
  archivado: !!r.archivado,
  vencido: !!r.vencido,
  nota: r.nota,
  excepciones: r.excepciones ?? null,
});

/** Manejador de los semestres. Lee el estado local al enviar (gana lo último editado). */
const manejadorSemestre: ManejadorEntidad = {
  enviar: async (operacion) => {
    const semestre = await obtenerSemestrePorId(operacion.idLocal);

    if (!semestre) return;

    const datos = {
      nombre: operacion.nombre ?? semestre.nombre,
      fechaInicio: semestre.fechaInicio,
      fechaFin: semestre.fechaFin,
    };

    switch (operacion.accion) {
      case "crear": {
        // Ya tiene id del servidor: la creación se envió antes de cerrar la app.
        if (semestre.idServidor != null) return;

        const agenda = await obtenerAgendaPorId(semestre.idAgenda);

        if (!agenda) return;

        // La creación de la agenda va antes en la cola; si falta su id es un
        // estado inconsistente: se rechaza para no bloquear la cola.
        if (agenda.idServidor == null) {
          throw new ErrorApi("La agenda del semestre aún no se sincroniza.", 400);
        }

        const respuesta = await crearSemestre(agenda.idServidor, datos);
        const idServidor = respuesta?.semestre?.idSemestre;

        if (typeof idServidor !== "number") {
          throw new TypeError(
            "Respuesta inválida del servidor al crear el semestre.",
          );
        }

        await asignarIdServidorSemestre(semestre.idSemestre, idServidor);
        return;
      }

      case "editar":
        if (semestre.idServidor == null) return;
        await editarSemestre(semestre.idServidor, datos);
        return;

      case "seleccionar":
        if (semestre.idServidor == null) return;
        await seleccionarSemestre(semestre.idServidor);
        return;

      case "eliminar":
        if (semestre.idServidor == null) return;
        await eliminarSemestre(semestre.idServidor);
        await eliminarSemestreDefinitivamente(semestre.idSemestre);
        return;
    }
  },

  deshacerRechazo: async (operacion, error) => {
    switch (operacion.accion) {
      case "crear":
        // El semestre no existe en el servidor: se quita con lo que dependía de él.
        await descartarSemestreNoSincronizado(operacion.idLocal);
        break;

      case "eliminar":
        if (error.estado === 404) {
          // Ya no existe en el servidor: la eliminación queda cumplida.
          await eliminarSemestreDefinitivamente(operacion.idLocal);
        } else {
          await restaurarSemestreEliminado(operacion.idLocal);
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

/** Manejador de las asignaturas. Lee el estado local al enviar. */
const manejadorAsignatura: ManejadorEntidad = {
  enviar: async (operacion) => {
    const asignatura = await obtenerAsignaturaPorId(operacion.idLocal);

    if (!asignatura) return;

    const datos = {
      nombre: operacion.nombre ?? asignatura.nombre,
      color: asignatura.color,
      profesor: asignatura.profesor,
      aula: asignatura.aula,
      notas: asignatura.notas,
    };

    switch (operacion.accion) {
      case "crear": {
        if (asignatura.idServidor != null) return;

        const semestre = await obtenerSemestrePorId(asignatura.idSemestre);

        if (!semestre) return;

        // La creación del semestre va antes en la cola; si falta su id es un
        // estado inconsistente: se rechaza para no bloquear la cola.
        if (semestre.idServidor == null) {
          throw new ErrorApi(
            "El semestre de la asignatura aún no se sincroniza.",
            400,
          );
        }

        const respuesta = await crearAsignatura(semestre.idServidor, datos);
        const idServidor = respuesta?.asignatura?.idAsignatura;

        if (typeof idServidor !== "number") {
          throw new TypeError(
            "Respuesta inválida del servidor al crear la asignatura.",
          );
        }

        await asignarIdServidorAsignatura(asignatura.idAsignatura, idServidor);
        return;
      }

      case "editar":
        if (asignatura.idServidor == null) return;
        await editarAsignatura(asignatura.idServidor, datos);
        return;

      case "eliminar":
        if (asignatura.idServidor == null) return;
        await eliminarAsignatura(asignatura.idServidor);
        await eliminarAsignaturaDefinitivamente(asignatura.idAsignatura);
        return;

      case "seleccionar":
        // Las asignaturas no se seleccionan.
        return;
    }
  },

  deshacerRechazo: async (operacion, error) => {
    switch (operacion.accion) {
      case "crear":
        await descartarAsignaturaNoSincronizada(operacion.idLocal);
        break;

      case "eliminar":
        if (error.estado === 404) {
          await eliminarAsignaturaDefinitivamente(operacion.idLocal);
        } else {
          await restaurarAsignaturaEliminada(operacion.idLocal);
        }
        break;

      default:
        // Editar: la descarga posterior del servidor corrige el estado.
        break;
    }
  },

  rechazoCumplido: (operacion, error) =>
    operacion.accion === "eliminar" && error.estado === 404,
};

/**
 * El servidor no tiene la ruta de la operación (versión anterior en ejecución).
 * La operación se difiere SIN bloquear las demás de la cola.
 */
class RutaNoDisponible extends Error {
  /** Qué respondió el servidor (para el aviso en consola). */
  detalle?: string;

  constructor(detalle?: string) {
    super("El servidor aún no tiene habilitada esta función.");
    this.detalle = detalle;
    Object.setPrototypeOf(this, RutaNoDisponible.prototype);
    this.name = "RutaNoDisponible";
  }
}

const esRutaNoDisponible = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  (error as { name?: unknown }).name === "RutaNoDisponible";

/**
 * Ejecuta una llamada de recordatorios. "Ruta no encontrada." (404 del
 * enrutador, no "Recordatorio no encontrado.") significa que el servidor en
 * ejecución es una versión anterior sin esas rutas: el cambio es válido, así
 * que NO se descarta; queda en la cola y se reintenta.
 */
const conRutaDisponible = async <T,>(llamada: () => Promise<T>): Promise<T> => {
  try {
    return await llamada();
  } catch (error) {
    if (
      esErrorApi(error) &&
      error.estado === 404 &&
      error.message === "Ruta no encontrada."
    ) {
      throw new RutaNoDisponible();
    }
    throw error;
  }
};

/**
 * Comprueba que el servidor aplicó lo que se le envió. Un servidor anterior
 * (sin reconstruir) responde 200 pero ignora `idAsignatura` y `excepciones`; si
 * no se detecta, la siguiente descarga deshace el cambio sin avisar. Aquí la
 * operación se difiere: el cambio local se conserva y la app avisa.
 */
const exigirEco = (cumple: boolean, respuesta?: unknown): void => {
  if (!cumple) {
    throw new RutaNoDisponible(`el servidor respondió sin aplicar el cambio: ${JSON.stringify(respuesta)}`);
  }
};
const eco = (respuesta: unknown, entidad: string): Record<string, unknown> | null => {
  const r = respuesta as Record<string, unknown> | null | undefined;
  const dentro = r && typeof r === "object" ? r[entidad] : null;
  return dentro && typeof dentro === "object" ? (dentro as Record<string, unknown>) : null;
};

/** Manejador de los recordatorios. Lee el estado local al enviar. */
const manejadorRecordatorio: ManejadorEntidad = {
  enviar: async (operacion) => {
    const recordatorio = await obtenerRecordatorioPorId(operacion.idLocal);
    if (!recordatorio) return;

    switch (operacion.accion) {
      case "crear": {
        if (recordatorio.eliminada) return;
        if (recordatorio.idServidor != null) return;

        const idAgendaServidor = await obtenerAgendaServidorDeRecordatorio(operacion.idLocal);
        if (idAgendaServidor == null) {
          throw new Error("La agenda del recordatorio todavía no está sincronizada.");
        }

        const respuesta = await conRutaDisponible(() =>
          crearRecordatorio(idAgendaServidor, datosParaServidor(recordatorio)),
        );
        const idServidor = respuesta?.recordatorio?.idRecordatorio;
        if (typeof idServidor !== "number") {
          throw new TypeError("Respuesta inválida del servidor al crear el recordatorio.");
        }
        await asignarIdServidorRecordatorio(operacion.idLocal, idServidor);
        return;
      }

      case "editar": {
        if (recordatorio.eliminada || recordatorio.idServidor == null) return;
        const idServidor = recordatorio.idServidor;
        await conRutaDisponible(() =>
          editarRecordatorio(idServidor, datosParaServidor(recordatorio)),
        );
        return;
      }

      case "eliminar": {
        if (recordatorio.idServidor == null) return;
        const idServidor = recordatorio.idServidor;
        await conRutaDisponible(() => eliminarRecordatorio(idServidor));
        await eliminarRecordatorioDefinitivamente(recordatorio.idRecordatorio);
        return;
      }

      case "seleccionar":
        return;
    }
  },

  deshacerRechazo: async (operacion, error) => {
    switch (operacion.accion) {
      case "crear":
        await eliminarRecordatorioLocalTrasRechazo(operacion.idLocal);
        break;

      case "eliminar":
        if (error.estado === 404) {
          await eliminarRecordatorioDefinitivamente(operacion.idLocal);
        } else {
          await restaurarRecordatorioEliminado(operacion.idLocal);
        }
        break;

      default:
        // Editar: la descarga posterior del servidor corrige el estado.
        break;
    }
  },

  // Una eliminación que dio 404 se cumplió: no hay nada que informar.
  rechazoCumplido: (operacion, error) =>
    operacion.accion === "eliminar" && error.estado === 404,
};

/** Datos de una tarea o un examen locales en la forma que acepta el servidor. */
const datosElementoParaServidor = (t: {
  nombre: string; fechaVencimiento: string; horaVencimiento: string;
  prioridad: string; estado: string; archivado: boolean | number;
  vencido: boolean | number; nota: string | null;
}) => ({
  nombre: t.nombre,
  fechaVencimiento: t.fechaVencimiento,
  horaVencimiento: t.horaVencimiento,
  prioridad: t.prioridad,
  estado: t.estado,
  archivado: !!t.archivado,
  vencido: !!t.vencido,
  nota: t.nota,
});

/** Manejador de las tareas. Lee el estado local al enviar. */
const manejadorTarea: ManejadorEntidad = {
  enviar: async (operacion) => {
    const tarea = await obtenerTareaPorId(operacion.idLocal);
    if (!tarea) return;

    switch (operacion.accion) {
      case "crear": {
        if (tarea.eliminada) return;
        if (tarea.idServidor != null) return;

        const idAsignaturaServidor = await obtenerAsignaturaServidorDeTarea(operacion.idLocal);
        if (idAsignaturaServidor == null) {
          throw new Error("La asignatura de la tarea todavía no está sincronizada.");
        }

        const respuesta = await conRutaDisponible(() =>
          crearTarea(idAsignaturaServidor, datosElementoParaServidor(tarea)),
        );
        const idServidor = respuesta?.tarea?.idTarea;
        if (typeof idServidor !== "number") {
          throw new TypeError("Respuesta inválida del servidor al crear la tarea.");
        }
        await asignarIdServidorTarea(operacion.idLocal, idServidor);
        return;
      }

      case "editar": {
        if (tarea.eliminada || tarea.idServidor == null) return;
        const idServidor = tarea.idServidor;
        const idAsignatura = await obtenerAsignaturaServidorDeTarea(operacion.idLocal);
        const respuesta = await conRutaDisponible(() =>
          editarTarea(idServidor, {
            ...datosElementoParaServidor(tarea),
            ...(idAsignatura != null ? { idAsignatura } : {}),
          }),
        );
        if (idAsignatura != null) exigirEco(eco(respuesta, "tarea")?.idAsignatura === idAsignatura, respuesta);
        return;
      }

      case "eliminar": {
        if (tarea.idServidor == null) return;
        const idServidor = tarea.idServidor;
        await conRutaDisponible(() => eliminarTarea(idServidor));
        await eliminarTareaDefinitivamente(tarea.idTarea);
        return;
      }

      case "seleccionar":
        return;
    }
  },

  deshacerRechazo: async (operacion, error) => {
    switch (operacion.accion) {
      case "crear":
        await eliminarTareaDefinitivamente(operacion.idLocal);
        break;

      case "eliminar":
        if (error.estado === 404) {
          await eliminarTareaDefinitivamente(operacion.idLocal);
        } else {
          await restaurarTareaEliminada(operacion.idLocal);
        }
        break;

      default:
        // Editar: la descarga posterior del servidor corrige el estado.
        break;
    }
  },

  // Una eliminación que dio 404 se cumplió: no hay nada que informar.
  rechazoCumplido: (operacion, error) =>
    operacion.accion === "eliminar" && error.estado === 404,
};

/** Manejador de los exámenes. Lee el estado local al enviar. */
const manejadorExamen: ManejadorEntidad = {
  enviar: async (operacion) => {
    const examen = await obtenerExamenPorId(operacion.idLocal);
    if (!examen) return;

    switch (operacion.accion) {
      case "crear": {
        if (examen.eliminada) return;
        if (examen.idServidor != null) return;

        const idAsignaturaServidor = await obtenerAsignaturaServidorDeExamen(operacion.idLocal);
        if (idAsignaturaServidor == null) {
          throw new Error("La asignatura del examen todavía no está sincronizada.");
        }

        const respuesta = await conRutaDisponible(() =>
          crearExamen(idAsignaturaServidor, { ...datosElementoParaServidor(examen), tipo: examen.tipo }),
        );
        const idServidor = respuesta?.examen?.idExamen;
        if (typeof idServidor !== "number") {
          throw new TypeError("Respuesta inválida del servidor al crear el examen.");
        }
        await asignarIdServidorExamen(operacion.idLocal, idServidor);
        return;
      }

      case "editar": {
        if (examen.eliminada || examen.idServidor == null) return;
        const idServidor = examen.idServidor;
        const idAsignatura = await obtenerAsignaturaServidorDeExamen(operacion.idLocal);
        const respuesta = await conRutaDisponible(() =>
          editarExamen(idServidor, {
            ...datosElementoParaServidor(examen),
            tipo: examen.tipo,
            ...(idAsignatura != null ? { idAsignatura } : {}),
          }),
        );
        if (idAsignatura != null) exigirEco(eco(respuesta, "examen")?.idAsignatura === idAsignatura, respuesta);
        return;
      }

      case "eliminar": {
        if (examen.idServidor == null) return;
        const idServidor = examen.idServidor;
        await conRutaDisponible(() => eliminarExamen(idServidor));
        await eliminarExamenDefinitivamente(examen.idExamen);
        return;
      }

      case "seleccionar":
        return;
    }
  },

  deshacerRechazo: async (operacion, error) => {
    switch (operacion.accion) {
      case "crear":
        await eliminarExamenDefinitivamente(operacion.idLocal);
        break;

      case "eliminar":
        if (error.estado === 404) {
          await eliminarExamenDefinitivamente(operacion.idLocal);
        } else {
          await restaurarExamenEliminado(operacion.idLocal);
        }
        break;

      default:
        // Editar: la descarga posterior del servidor corrige el estado.
        break;
    }
  },

  rechazoCumplido: (operacion, error) =>
    operacion.accion === "eliminar" && error.estado === 404,
};

/** Manejador de las clases (crear, editar y eliminar). */
const manejadorClase: ManejadorEntidad = {
  enviar: async (operacion) => {
    const clase = await obtenerClasePorId(operacion.idLocal);
    if (!clase) return;

    const datos = () => ({
      dias: clase.dias,
      horaInicio: clase.horaInicio,
      horaFin: clase.horaFin,
      repeticion: clase.repeticion,
      fechaBase: clase.fechaBase,
      aula: clase.aula,
      nota: clase.nota,
      excepciones: clase.excepciones ?? null,
    });

    switch (operacion.accion) {
      case "crear": {
        if (clase.eliminada || clase.idServidor != null) return;

        const idAsignaturaServidor = await obtenerAsignaturaServidorDeClase(operacion.idLocal);
        if (idAsignaturaServidor == null) {
          throw new Error("La asignatura de la clase todavía no está sincronizada.");
        }

        const respuesta = await conRutaDisponible(() => crearClase(idAsignaturaServidor, datos()));
        const idServidor = respuesta?.clase?.idClase;
        if (typeof idServidor !== "number") {
          throw new TypeError("Respuesta inválida del servidor al crear la clase.");
        }
        await asignarIdServidorClase(operacion.idLocal, idServidor);
        return;
      }

      case "editar": {
        if (clase.eliminada || clase.idServidor == null) return;
        const idServidor = clase.idServidor;
        const idAsignatura = await obtenerAsignaturaServidorDeClase(operacion.idLocal);
        const respuesta = await conRutaDisponible(() =>
          editarClase(idServidor, {
            ...datos(),
            ...(idAsignatura != null ? { idAsignatura } : {}),
          }),
        );
        {
          const e = eco(respuesta, "clase");
          const esperadas = datos().excepciones || null;
          exigirEco(
            e !== null && (e.excepciones || null) === esperadas &&
              (idAsignatura == null || e.idAsignatura === idAsignatura),
            respuesta,
          );
        }
        return;
      }

      case "eliminar": {
        if (clase.idServidor == null) return;
        const idServidor = clase.idServidor;
        await conRutaDisponible(() => eliminarClase(idServidor));
        await eliminarClaseDefinitivamente(clase.idClase);
        return;
      }

      case "seleccionar":
        return;
    }
  },

  deshacerRechazo: async (operacion, error) => {
    switch (operacion.accion) {
      case "crear":
        // Si el servidor rechaza la creación, la clase local se descarta.
        await eliminarClaseDefinitivamente(operacion.idLocal);
        break;

      case "eliminar":
        if (error.estado === 404) {
          await eliminarClaseDefinitivamente(operacion.idLocal);
        } else {
          await restaurarClaseEliminada(operacion.idLocal);
        }
        break;

      default:
        // Editar: la descarga posterior del servidor corrige el estado.
        break;
    }
  },

  rechazoCumplido: (operacion, error) =>
    operacion.accion === "eliminar" && error.estado === 404,
};

/** Manejadores disponibles. */
const manejadores: Partial<Record<Entidad, ManejadorEntidad>> = {
  agenda: manejadorAgenda,
  semestre: manejadorSemestre,
  asignatura: manejadorAsignatura,
  recordatorio: manejadorRecordatorio,
  tarea: manejadorTarea,
  examen: manejadorExamen,
  clase: manejadorClase,
};

/**
 * Indica si un rechazo 409 al CREAR corresponde a un registro que el servidor
 * ya tiene con ese nombre (p. ej. se perdió la respuesta de la creación): en
 * ese caso la descarga lo trae y no hay nada que informar.
 *
 * @param rechazo - Rechazo a evaluar.
 * @param nombresAgendas - Nombres de agendas del servidor (normalizados).
 * @param completa - Jerarquía descargada, si hubo.
 */
const yaExisteEnServidor = (
  rechazo: Rechazo,
  nombresAgendas: Set<string>,
  completa: AgendaCompleta | null,
): boolean => {
  if (
    rechazo.accion !== "crear" ||
    rechazo.estadoHttp !== 409 ||
    rechazo.nombre === null
  ) {
    return false;
  }

  const nombre = normalizarNombre(rechazo.nombre);

  switch (rechazo.entidad) {
    case "agenda":
      return nombresAgendas.has(nombre);

    case "semestre":
      return (
        completa?.semestres.some((s) => normalizarNombre(s.nombre) === nombre) ??
        false
      );

    case "asignatura":
      return (
        completa?.asignaturas.some(
          (a) => normalizarNombre(a.nombre) === nombre,
        ) ?? false
      );

    default:
      return false;
  }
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

  // Operaciones que el servidor aún no puede atender: se conservan en la cola
  // y el ciclo sigue con las demás (no deben bloquear agendas, semestres...).
  const diferidas: number[] = [];

  try {
    // ---- 1. ENVIAR la cola, en orden ----
    while (true) {
      const operacion = await obtenerPrimeraOperacion(idUsuario, diferidas);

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
        if (esRutaNoDisponible(error)) {
          console.warn(
            `Sync: el servidor no pudo aplicar ${operacion.accion} ${operacion.entidad} (#${operacion.idLocal})` +
              ((error as RutaNoDisponible).detalle
                ? ` (${(error as RutaNoDisponible).detalle}). Es una versión anterior del backend: docker compose build --no-cache backend && docker compose up -d`
                : ". El backend no tiene esa ruta: docker compose build --no-cache backend && docker compose up -d"),
          );
          await registrarFallo(operacion.idOperacion, (error as Error).message);
          diferidas.push(operacion.idOperacion);
          continue;
        }

        if (esErrorApi(error)) {
          if (error.estado === 401) return await terminar("sesionExpirada");

          if (error.estado >= 500) {
            console.warn(
              `Sync: el servidor falló al ${operacion.accion} ${operacion.entidad} (#${operacion.idLocal}): ${error.message}`,
            );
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

    // Quedaron operaciones sin enviar: se reintentan en el siguiente ciclo.
    if (diferidas.length > 0) return await terminar("error");

    // ---- 2. TRAER las agendas del servidor y la jerarquía de la activa ----
    try {
      const agendasServidor = await listarAgendas();

      const aplicada = await reconciliarConServidor(idUsuario, agendasServidor);
      let completa: AgendaCompleta | null = null;

      if (aplicada) {
        const activa = agendasServidor.find(esAgendaActiva);

        if (activa) {
          completa = await obtenerAgendaCompleta(activa.idAgenda);

          await reconciliarJerarquia(idUsuario, activa.idAgenda, completa);
        }
      }

      // Un 409 al crear cuyo registro sí está en el servidor significa que la
      // creación ya se había hecho (se perdió la respuesta): no se informa.
      const nombresServidor = new Set(
        agendasServidor.map((agenda) => normalizarNombre(agenda.nombre)),
      );

      const aInformar = rechazos.filter(
        (rechazo) => !yaExisteEnServidor(rechazo, nombresServidor, completa),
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
