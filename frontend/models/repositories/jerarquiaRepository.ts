/**
 * Repositorio de la jerarquía de una agenda (capa Model, acceso a SQLite).
 *
 * Por ahora solo sirve para la DESCARGA: alinea semestres, asignaturas,
 * clases, tareas, exámenes y recordatorios locales con lo que devolvió el
 * servidor para la agenda activa. Las escrituras locales de cada entidad (y su
 * cola de sincronización) se agregan entidad por entidad en etapas posteriores.
 *
 * Reglas de la descarga:
 * - Solo se aplica si NO hay operaciones pendientes (se comprueba dentro de la
 *   misma transacción), para no pisar cambios que aún no se enviaron.
 * - El servidor es la fuente de verdad: se actualizan los registros que ya
 *   existen (conservando su identificador local), se agregan los nuevos y se
 *   eliminan los que el servidor ya no tiene (con sus dependientes, en cascada).
 * - Todo ocurre en una sola transacción: o se aplica completo o no se aplica.
 */
import {
  ejecutarEnSerie,
  obtenerBaseDatos,
  type BaseDatos,
} from "@/models/database/baseDatos";
import type {
  AgendaCompleta,
  Asignatura,
  Clase,
  Examen,
  Recordatorio,
  Semestre,
  Tarea,
} from "@/models/jerarquia";
import { contarOperacionesPendientesEn } from "@/models/repositories/colaSincronizacionRepository";

/** Describe cómo se guarda localmente una tabla que viene del servidor. */
interface EsquemaTabla<T> {
  tabla: string;
  /** Columna con el identificador (la llave primaria local y el nombre del campo remoto). */
  columnaId: string;
  /** Columna que apunta al registro padre (en la tabla local y en el campo remoto). */
  columnaPadre: string;
  /** Columnas de datos, en el mismo orden que devuelve `valores`. */
  columnas: readonly string[];
  /** Si la tabla exige nombre único dentro del padre (índice parcial). */
  nombreUnico: boolean;
  /**
   * Columnas que, si el servidor no las envía (versión anterior del servidor),
   * conservan su valor local en lugar de reiniciarse, con su valor inicial.
   */
  conservarSiFalta?: Readonly<Record<string, number>>;
  /** Valores de las columnas de datos de un registro remoto. */
  valores: (fila: T) => unknown[];
}

/** Convierte 0/1/true/false del servidor en 0 o 1. */
const aEntero = (valor: unknown): number => (valor ? 1 : 0);

const esquemaSemestre: EsquemaTabla<Semestre> = {
  tabla: "semestre",
  columnaId: "idSemestre",
  columnaPadre: "idAgenda",
  columnas: ["nombre", "estatus", "fechaInicio", "fechaFin"],
  nombreUnico: true,
  valores: (f) => [f.nombre, aEntero(f.estatus), f.fechaInicio, f.fechaFin],
};

const esquemaAsignatura: EsquemaTabla<Asignatura> = {
  tabla: "asignatura",
  columnaId: "idAsignatura",
  columnaPadre: "idSemestre",
  columnas: ["nombre", "color", "profesor", "aula", "notas"],
  nombreUnico: true,
  valores: (f) => [f.nombre, f.color, f.profesor, f.aula, f.notas],
};

const esquemaClase: EsquemaTabla<Clase> = {
  tabla: "clase",
  columnaId: "idClase",
  columnaPadre: "idAsignatura",
  columnas: [
    "dias",
    "horaInicio",
    "horaFin",
    "repeticion",
    "fechaBase",
    "aula",
    "nota",
    "excepciones",
  ],
  nombreUnico: false,
  valores: (f) => [
    f.dias,
    f.horaInicio,
    f.horaFin,
    f.repeticion,
    f.fechaBase,
    f.aula,
    f.nota,
    f.excepciones ?? null,
  ],
};

const esquemaTarea: EsquemaTabla<Tarea> = {
  tabla: "tarea",
  columnaId: "idTarea",
  columnaPadre: "idAsignatura",
  columnas: [
    "nombre",
    "fechaVencimiento",
    "horaVencimiento",
    "prioridad",
    "estado",
    "archivado",
    "vencido",
    "nota",
  ],
  nombreUnico: false,
  conservarSiFalta: { archivado: 0, vencido: 0 },
  valores: (f) => [
    f.nombre,
    f.fechaVencimiento,
    f.horaVencimiento,
    f.prioridad,
    f.estado,
    f.archivado === undefined ? undefined : aEntero(f.archivado),
    f.vencido === undefined ? undefined : aEntero(f.vencido),
    f.nota,
  ],
};

const esquemaExamen: EsquemaTabla<Examen> = {
  tabla: "examen",
  columnaId: "idExamen",
  columnaPadre: "idAsignatura",
  columnas: [
    "nombre",
    "tipo",
    "fechaVencimiento",
    "horaVencimiento",
    "prioridad",
    "estado",
    "archivado",
    "vencido",
    "nota",
  ],
  nombreUnico: false,
  conservarSiFalta: { archivado: 0, vencido: 0 },
  valores: (f) => [
    f.nombre,
    f.tipo,
    f.fechaVencimiento,
    f.horaVencimiento,
    f.prioridad,
    f.estado,
    f.archivado === undefined ? undefined : aEntero(f.archivado),
    f.vencido === undefined ? undefined : aEntero(f.vencido),
    f.nota,
  ],
};

const esquemaRecordatorio: EsquemaTabla<Recordatorio> = {
  tabla: "recordatorio",
  columnaId: "idRecordatorio",
  columnaPadre: "idAgenda",
  columnas: [
    "nombre",
    "color",
    "repeticion",
    "fechaBase",
    "horaVencimiento",
    "prioridad",
    "estado",
    "archivado",
    "vencido",
    "nota",
    "excepciones",
  ],
  nombreUnico: false,
  conservarSiFalta: { archivado: 0, vencido: 0 },
  valores: (f) => [
    f.nombre,
    f.color,
    f.repeticion,
    f.fechaBase,
    f.horaVencimiento,
    f.prioridad,
    f.estado,
    f.archivado === undefined ? undefined : aEntero(f.archivado),
    f.vencido === undefined ? undefined : aEntero(f.vencido),
    f.nota,
    f.excepciones ?? null,
  ],
};

/** Fila local mínima que necesita la reconciliación. */
interface FilaLocal {
  id: number;
  idServidor: number | null;
  nombre?: string;
}

/**
 * Alinea una tabla local con los registros que el servidor devolvió para ella.
 *
 * @param baseDatos - Conexión (dentro de una transacción).
 * @param esquema - Cómo se guarda la tabla.
 * @param remotos - Registros del servidor (con identificadores del servidor).
 * @param padres - Identificador del padre en el servidor → identificador local.
 * @returns Identificador del registro en el servidor → identificador local.
 */
const sincronizarTabla = async <T extends object>(
  baseDatos: BaseDatos,
  esquema: EsquemaTabla<T>,
  remotos: T[],
  padres: Map<number, number>,
): Promise<Map<number, number>> => {
  const { tabla, columnaId, columnaPadre, columnas, nombreUnico } = esquema;
  const campo = (fila: T, nombre: string) =>
    (fila as Record<string, unknown>)[nombre];

  const idsRemotos = new Set<number>(
    remotos.map((fila) => campo(fila, columnaId) as number),
  );

  // 1. Quitar lo que el servidor ya no tiene (y filas locales sin id remoto).
  const idsPadresLocales = [...padres.values()];

  if (idsPadresLocales.length > 0) {
    const marcas = idsPadresLocales.map(() => "?").join(", ");

    const locales = await baseDatos.getAllAsync<FilaLocal>(
      `SELECT ${columnaId} AS id, idServidor FROM ${tabla}
       WHERE ${columnaPadre} IN (${marcas})`,
      idsPadresLocales,
    );

    for (const local of locales) {
      if (local.idServidor === null || !idsRemotos.has(local.idServidor)) {
        await baseDatos.runAsync(
          `DELETE FROM ${tabla} WHERE ${columnaId} = ?`,
          [local.id],
        );
      }
    }
  }

  // 2. Buscar el registro local de cada remoto (por idServidor).
  const existentes = new Map<number, FilaLocal>();

  for (const remoto of remotos) {
    const idRemoto = campo(remoto, columnaId) as number;

    const local = await baseDatos.getFirstAsync<FilaLocal>(
      `SELECT ${columnaId} AS id, idServidor,
              ${nombreUnico ? "nombre" : "NULL"} AS nombre
       FROM ${tabla} WHERE idServidor = ?`,
      [idRemoto],
    );

    if (local) existentes.set(idRemoto, local);
  }

  // 3. Liberar los nombres que van a cambiar (evita choques si se intercambian).
  if (nombreUnico) {
    for (const remoto of remotos) {
      const local = existentes.get(campo(remoto, columnaId) as number);

      if (!local || local.nombre === campo(remoto, "nombre")) continue;

      await baseDatos.runAsync(
        `UPDATE ${tabla} SET nombre = '__tmp__' || ${columnaId}
         WHERE ${columnaId} = ?`,
        [local.id],
      );
    }
  }

  // 4. Actualizar los existentes e insertar los nuevos.
  const resultado = new Map<number, number>();

  const conservar = esquema.conservarSiFalta ?? {};
  const asignaciones = columnas
    .map((columna) =>
      columna in conservar
        ? `${columna} = COALESCE(?, ${columna})`
        : `${columna} = ?`,
    )
    .join(", ");
  const nombresColumnas = columnas.join(", ");
  const marcasColumnas = columnas
    .map((columna) =>
      columna in conservar ? `COALESCE(?, ${conservar[columna]})` : "?",
    )
    .join(", ");

  for (const remoto of remotos) {
    const idRemoto = campo(remoto, columnaId) as number;
    const idPadreLocal = padres.get(campo(remoto, columnaPadre) as number);

    // Dato inconsistente (padre desconocido): se omite.
    if (idPadreLocal === undefined) continue;

    const valores = esquema
      .valores(remoto)
      .map((valor) => (valor === undefined ? null : valor));

    const idLocal = existentes.get(idRemoto)?.id;

    if (idLocal !== undefined) {
      await baseDatos.runAsync(
        `UPDATE ${tabla}
         SET ${columnaPadre} = ?, ${asignaciones}, eliminada = 0
         WHERE ${columnaId} = ?`,
        [idPadreLocal, ...valores, idLocal] as (string | number | null)[],
      );

      resultado.set(idRemoto, idLocal);
    } else {
      const insercion = await baseDatos.runAsync(
        `INSERT INTO ${tabla} (idServidor, ${columnaPadre}, ${nombresColumnas})
         VALUES (?, ?, ${marcasColumnas})`,
        [idRemoto, idPadreLocal, ...valores] as (string | number | null)[],
      );

      resultado.set(idRemoto, insercion.lastInsertRowId);
    }
  }

  return resultado;
};

/**
 * Alinea la jerarquía local de una agenda con la que devolvió el servidor.
 *
 * @param idUsuario - Dueño de la agenda.
 * @param idAgendaServidor - Identificador de la agenda EN EL SERVIDOR.
 * @param datos - Respuesta de `GET /api/agendas/:idAgenda/completa`.
 * @returns `true` si se aplicó; `false` si había cambios pendientes por enviar
 * o la agenda no existe en el dispositivo (no se hace nada).
 */
export const reconciliarJerarquia = (
  idUsuario: number,
  idAgendaServidor: number,
  datos: AgendaCompleta,
): Promise<boolean> =>
  ejecutarEnSerie(async () => {
    const baseDatos = await obtenerBaseDatos();
    let aplicada = false;

    await baseDatos.withTransactionAsync(async () => {
      if ((await contarOperacionesPendientesEn(baseDatos, idUsuario)) > 0) {
        return;
      }

      const agenda = await baseDatos.getFirstAsync<{ idAgenda: number }>(
        `SELECT idAgenda FROM agenda
         WHERE idServidor = ? AND idUsuario = ? AND eliminada = 0`,
        [idAgendaServidor, idUsuario],
      );

      if (!agenda) return;

      aplicada = true;

      const agendas = new Map<number, number>([
        [idAgendaServidor, agenda.idAgenda],
      ]);

      const semestres = await sincronizarTabla(
        baseDatos,
        esquemaSemestre,
        datos.semestres,
        agendas,
      );

      const asignaturas = await sincronizarTabla(
        baseDatos,
        esquemaAsignatura,
        datos.asignaturas,
        semestres,
      );

      await sincronizarTabla(baseDatos, esquemaClase, datos.clases, asignaturas);
      await sincronizarTabla(baseDatos, esquemaTarea, datos.tareas, asignaturas);
      await sincronizarTabla(
        baseDatos,
        esquemaExamen,
        datos.examenes,
        asignaturas,
      );
      await sincronizarTabla(
        baseDatos,
        esquemaRecordatorio,
        datos.recordatorios,
        agendas,
      );
    });

    return aplicada;
  });
