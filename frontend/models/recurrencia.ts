/**
 * Repetición de recordatorios (lógica pura, sin estado ni efectos).
 *
 * Un recordatorio con repetición distinta de "Nula" es una SERIE: un solo
 * registro (`fechaBase` + `repeticion`) que se muestra en cada fecha que le
 * toca hasta un límite (el fin del semestre activo).
 *   - Diaria:    cada día desde `fechaBase`.
 *   - Semanal:   cada 7 días (el mismo día de la semana que `fechaBase`).
 *   - Mensual:   cada mes, el mismo día del mes (si no existe, el último).
 *   - Semestral: cada 6 meses.  - Anual: cada 12 meses.
 * La fecha base es la primera instancia y es el propio registro de la serie
 * (su estado y archivado son los de esa instancia). Las demás instancias nacen
 * Pendientes y sin archivar; al marcarlas, archivarlas o editar una sola se
 * "separan" como un recordatorio propio de la misma serie y su fecha se agrega a
 * `excepciones` para que no se muestre dos veces. Eliminar una sola instancia
 * también agrega su fecha a `excepciones`.
 */
import type { Repeticion } from "@/models/jerarquia";
import { fechaATexto, sumarDias, sumarMeses, textoAFecha } from "@/utils/fechas";

/** Tope de instancias por serie (protege la lista de una repetición muy larga). */
export const maxInstancias = 1000;

const MESES_POR_PASO: Partial<Record<Repeticion, number>> = {
  Mensual: 1,
  Semestral: 6,
  Anual: 12,
};

/**
 * Las excepciones son un texto separado por comas con dos tipos de elementos:
 *   - una fecha `YYYY-MM-DD`: esa instancia ya no se muestra;
 *   - `dia:N` (N = 1 lunes ... 7 domingo): ese día de la semana ya no se muestra
 *     en la repetición (se eliminó o se separó "todos los martes", por ejemplo).
 */
const PREFIJO_DIA = "dia:";

const elementosExcepciones = (texto: string | null | undefined): string[] =>
  texto ? texto.split(",").map((f) => f.trim()).filter(Boolean) : [];

/** `"2026-12-01,dia:3"` -> solo las fechas (`["2026-12-01"]`). */
export const leerExcepciones = (texto: string | null | undefined): string[] =>
  elementosExcepciones(texto).filter((f) => !f.startsWith(PREFIJO_DIA));

/** `"2026-12-01,dia:3"` -> solo los días de la semana excluidos (`[3]`). */
export const leerDiasExcluidos = (texto: string | null | undefined): number[] =>
  elementosExcepciones(texto)
    .filter((f) => f.startsWith(PREFIJO_DIA))
    .map((f) => Number(f.slice(PREFIJO_DIA.length)));

/** Agrega una fecha a las excepciones (sin repetir y ordenadas). */
export const agregarExcepcion = (texto: string | null | undefined, fecha: string): string =>
  [...new Set([...elementosExcepciones(texto), fecha])].sort().join(",");

/** Número del día de la semana de una fecha `YYYY-MM-DD` (1 lunes ... 7 domingo); 0 si no es válida. */
export const numeroDiaSemana = (fecha: string): number => {
  const f = textoAFecha(fecha);
  return f ? ((f.getDay() + 6) % 7) + 1 : 0;
};

/** Deja de mostrar un día de la semana (1 lunes ... 7 domingo) en la repetición. */
export const agregarDiaExcluido = (texto: string | null | undefined, dia: number): string =>
  agregarExcepcion(texto, `${PREFIJO_DIA}${dia}`);

/** Primera fecha `YYYY-MM-DD` desde `desde` (inclusive) que cae en ese día de la semana (1 lunes ... 7 domingo). */
export const primeraFechaDelDia = (desde: string, dia: number): string => {
  const base = textoAFecha(desde);
  if (!base) return desde;
  const faltan = (dia - numeroDiaSemana(desde) + 7) % 7;
  return fechaATexto(sumarDias(base, faltan));
};

/**
 * Fechas (`YYYY-MM-DD`) en las que se muestra una serie, desde `fechaBase` hasta
 * `hasta` (inclusive), sin las excepciones.
 */
export const fechasDeSerie = (
  serie: { repeticion: Repeticion; fechaBase: string; excepciones?: string | null },
  hasta: string,
): string[] => {
  const base = textoAFecha(serie.fechaBase);
  if (!base) return [];

  const excluidas = new Set(leerExcepciones(serie.excepciones));
  const diasExcluidos = new Set(leerDiasExcluidos(serie.excepciones));
  const fechas: string[] = [];
  const agregar = (fecha: Date) => {
    const texto = fechaATexto(fecha);
    if (!excluidas.has(texto) && !diasExcluidos.has(numeroDiaSemana(texto))) fechas.push(texto);
  };

  // La primera instancia (la fecha base) siempre cuenta, aunque pase del límite.
  agregar(base);
  if (serie.repeticion === "Nula") return fechas;

  const pasoMeses = MESES_POR_PASO[serie.repeticion];
  for (let k = 1; fechas.length + excluidas.size < maxInstancias; k++) {
    const fecha = pasoMeses
      ? sumarMeses(base, k * pasoMeses)
      : sumarDias(base, k * (serie.repeticion === "Diaria" ? 1 : 7));
    if (fechaATexto(fecha) > hasta) break;
    agregar(fecha);
  }

  return fechas;
};

/**
 * ¿Este recordatorio se repite? Una instancia separada (editada o marcada por
 * separado) es un recordatorio independiente: ya no pertenece a la repetición.
 */
export const esRepetido = (r: { repeticion: Repeticion }): boolean => r.repeticion !== "Nula";
