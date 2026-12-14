/**
 * Repositorio local de las preferencias de notificaciones. Solo viven en el
 * dispositivo (no se encolan para sincronización): cada teléfono decide si avisa.
 */
import { ejecutarEnSerie, obtenerBaseDatos } from "@/models/database/baseDatos";
import {
  normalizarPreferencias,
  preferenciasPorDefecto,
  type PreferenciasNotificaciones,
} from "@/models/notificaciones";

/** Fila tal como la guarda SQLite (los booleanos son 0 o 1). */
interface FilaPreferencias {
  activadas: number;
  minutosClase: number;
  minutosElementos: number;
  horaAvisoDias: number;
}

/**
 * Lee las preferencias del usuario; si nunca las guardó, devuelve las de por defecto.
 *
 * @param idUsuario - Usuario dueño de las preferencias.
 */
export const obtenerPreferenciasNotificaciones = async (
  idUsuario: number,
): Promise<PreferenciasNotificaciones> => {
  const db = await obtenerBaseDatos();
  const fila = await db.getFirstAsync<FilaPreferencias>(
    `SELECT activadas, minutosClase, minutosElementos, horaAvisoDias
     FROM preferenciaNotificaciones WHERE idUsuario = ?`,
    [idUsuario],
  );

  if (!fila) return { ...preferenciasPorDefecto };

  return normalizarPreferencias({
    activadas: fila.activadas === 1,
    minutosClase: fila.minutosClase,
    minutosElementos: fila.minutosElementos,
    horaAvisoDias: fila.horaAvisoDias,
  });
};

/**
 * Guarda las preferencias del usuario (las crea o reemplaza).
 *
 * @param idUsuario - Usuario dueño de las preferencias.
 * @param preferencias - Valores a guardar.
 */
export const guardarPreferenciasNotificaciones = (
  idUsuario: number,
  preferencias: PreferenciasNotificaciones,
): Promise<void> =>
  ejecutarEnSerie(async () => {
    const db = await obtenerBaseDatos();
    await db.runAsync(
      `INSERT INTO preferenciaNotificaciones (idUsuario, activadas, minutosClase, minutosElementos, horaAvisoDias)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(idUsuario) DO UPDATE SET
         activadas = excluded.activadas,
         minutosClase = excluded.minutosClase,
         minutosElementos = excluded.minutosElementos,
         horaAvisoDias = excluded.horaAvisoDias`,
      [
        idUsuario,
        preferencias.activadas ? 1 : 0,
        Math.max(0, Math.round(preferencias.minutosClase)),
        Math.max(0, Math.round(preferencias.minutosElementos)),
        Math.min(1439, Math.max(0, Math.round(preferencias.horaAvisoDias))),
      ],
    );
  });
