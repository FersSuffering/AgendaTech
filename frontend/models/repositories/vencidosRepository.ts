/**
 * Marca como vencidos los recordatorios, tareas y exámenes que siguen en
 * 'Pendiente' después de su fecha y hora de vencimiento (y quita la marca a los
 * que dejaron de estarlo, p. ej. porque otro dispositivo los marcó como hechos).
 *
 * Lo registra el dispositivo con SU reloj: nada cambia hasta que llega la fecha
 * y hora de vencimiento. Cada cambio se encola como una edición para que el
 * servidor guarde el mismo valor; una creación pendiente no necesita otra
 * operación porque leerá el valor nuevo al enviarse.
 */
import { ejecutarEnSerie, obtenerBaseDatos } from "@/models/database/baseDatos";
import {
  buscarCreacionPendiente,
  encolarOperacion,
} from "@/models/repositories/colaSincronizacionRepository";
import { ahoraLocal } from "@/utils/fechas";

/** Cómo llegar desde cada tabla hasta el usuario dueño. */
const ENTIDADES = [
  {
    entidad: "recordatorio", tabla: "recordatorio", id: "idRecordatorio", fecha: "fechaBase",
    union: "INNER JOIN agenda a ON a.idAgenda = x.idAgenda",
  },
  {
    entidad: "tarea", tabla: "tarea", id: "idTarea", fecha: "fechaVencimiento",
    union: `INNER JOIN asignatura s ON s.idAsignatura = x.idAsignatura
            INNER JOIN semestre m ON m.idSemestre = s.idSemestre
            INNER JOIN agenda a ON a.idAgenda = m.idAgenda`,
  },
  {
    entidad: "examen", tabla: "examen", id: "idExamen", fecha: "fechaVencimiento",
    union: `INNER JOIN asignatura s ON s.idAsignatura = x.idAsignatura
            INNER JOIN semestre m ON m.idSemestre = s.idSemestre
            INNER JOIN agenda a ON a.idAgenda = m.idAgenda`,
  },
] as const;

/**
 * Recalcula `vencido` de todos los elementos del usuario.
 *
 * @param idUsuario - Usuario dueño de los elementos.
 * @param ahora - Fecha y hora local `YYYY-MM-DD HH:MM:SS` (por defecto, la actual).
 * @returns Cuántos elementos cambiaron (si es mayor que 0 conviene sincronizar).
 */
export const refrescarVencidos = (
  idUsuario: number,
  ahora: string = ahoraLocal(),
): Promise<number> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    let cambiados = 0;

    await db.withTransactionAsync(async () => {
      for (const e of ENTIDADES) {
        const nuevo = `(CASE WHEN x.estado = 'Pendiente'
                          AND x.${e.fecha} || ' ' || x.horaVencimiento <= ?
                        THEN 1 ELSE 0 END)`;

        const filas = await db.getAllAsync<{ id: number; nombre: string; idServidor: number | null; nuevo: number }>(
          `SELECT x.${e.id} AS id, x.nombre, x.idServidor, ${nuevo} AS nuevo
           FROM ${e.tabla} x ${e.union}
           WHERE a.idUsuario = ? AND x.eliminada = 0 AND x.vencido <> ${nuevo}`,
          [ahora, idUsuario, ahora],
        );

        for (const f of filas) {
          await db.runAsync(
            `UPDATE ${e.tabla} SET vencido = ? WHERE ${e.id} = ?`,
            [f.nuevo, f.id],
          );

          const creacion = await buscarCreacionPendiente(db, e.entidad, f.id);
          if (!creacion) {
            await encolarOperacion(db, {
              idUsuario, entidad: e.entidad, accion: "editar", idLocal: f.id, nombre: f.nombre,
            });
          }
          cambiados++;
        }
      }
    });

    return cambiados;
  });
