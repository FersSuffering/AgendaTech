/**
 * Modelo de dominio: vencimiento.
 *
 * Un tarea, examen o recordatorio está VENCIDO cuando sigue en estado
 * 'Pendiente' y ya llegó (o pasó) su fecha y hora de vencimiento. Antes de ese
 * momento no pasa nada, sin importar la hora del día: 10:00 del día 10 no vence
 * lo que vence a las 10:00 del 11.
 */
import { ahoraLocal } from "@/utils/fechas";
import type { Estado } from "@/models/jerarquia";

/**
 * Indica si un elemento está vencido.
 *
 * @param estado - Estado del elemento.
 * @param fecha - `YYYY-MM-DD` de vencimiento.
 * @param hora - `HH:MM` o `HH:MM:SS` de vencimiento.
 * @param ahora - Fecha y hora local `YYYY-MM-DD HH:MM:SS` (por defecto, la actual).
 * @returns `1` si está vencido y `0` si no (el formato que guarda SQLite).
 */
export const calcularVencido = (
  estado: Estado,
  fecha: string,
  hora: string,
  ahora: string = ahoraLocal(),
): 0 | 1 => {
  if (estado !== "Pendiente") return 0;

  const horaCompleta = hora.length === 5 ? `${hora}:00` : hora;
  return `${fecha} ${horaCompleta}` <= ahora ? 1 : 0;
};
