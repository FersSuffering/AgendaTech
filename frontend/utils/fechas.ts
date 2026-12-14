/**
 * Utilidades para fechas con formato `YYYY-MM-DD`.
 * Son funciones puras: no dependen de React ni de la interfaz.
 */

/** Expresión regular del formato `YYYY-MM-DD`. */
const regexFecha = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Indica si un texto es una fecha real con formato `YYYY-MM-DD`.
 * Rechaza fechas que no existen (p. ej. `2026-02-30`).
 *
 * @param valor - Texto a revisar.
 * @returns `true` si es una fecha válida.
 */
export const esFechaValida = (valor: string): boolean => {
  if (!regexFecha.test(valor)) return false;

  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
};

/**
 * Convierte una fecha a texto `YYYY-MM-DD` usando la hora LOCAL del dispositivo
 * (no UTC), para que "hoy" sea el día que ve el usuario.
 *
 * @param fecha - Fecha a convertir.
 * @returns Texto `YYYY-MM-DD`.
 */
export const fechaATexto = (fecha: Date): string => {
  const anio = String(fecha.getFullYear()).padStart(4, "0");
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
};

/**
 * Convierte un texto `YYYY-MM-DD` en una fecha a medianoche LOCAL.
 *
 * @param texto - Texto con formato `YYYY-MM-DD`.
 * @returns La fecha, o `null` si el texto no es una fecha válida.
 */
export const textoAFecha = (texto: string): Date | null => {
  if (!esFechaValida(texto)) return null;

  const [anio, mes, dia] = texto.split("-").map(Number);

  return new Date(anio, mes - 1, dia);
};

/**
 * Suma meses a una fecha sin desbordar al mes siguiente
 * (31 de agosto + 6 meses = 28 de febrero, no 3 de marzo).
 *
 * @param fecha - Fecha de partida (no se modifica).
 * @param meses - Meses a sumar.
 * @returns Una fecha nueva.
 */
export const sumarMeses = (fecha: Date, meses: number): Date => {
  const resultado = new Date(fecha.getFullYear(), fecha.getMonth() + meses, 1);
  const ultimoDia = new Date(
    resultado.getFullYear(),
    resultado.getMonth() + 1,
    0,
  ).getDate();

  resultado.setDate(Math.min(fecha.getDate(), ultimoDia));

  return resultado;
};

/** Suma (o resta, si es negativo) días a una fecha; devuelve una fecha nueva. */
export const sumarDias = (fecha: Date, dias: number): Date =>
  new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + dias);

const NOMBRES_DIA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

/**
 * Etiqueta de un día para los listados: `Hoy, Domingo, 13/12/2026`,
 * `Mañana, Lunes, 14/12/2026` y, para los demás, `Martes, 15/12/2026`.
 *
 * @param texto - Fecha `YYYY-MM-DD`.
 * @param hoy - Fecha de hoy `YYYY-MM-DD`.
 */
export const etiquetaDia = (texto: string, hoy: string): string => {
  const fecha = textoAFecha(texto);
  if (!fecha) return texto;

  const dia = `${NOMBRES_DIA[fecha.getDay()]}, ${formatearFecha(texto)}`;
  if (texto === hoy) return `Hoy, ${dia}`;

  const base = textoAFecha(hoy);
  if (base && texto === fechaATexto(sumarDias(base, 1))) return `Mañana, ${dia}`;

  return dia;
};

/**
 * Convierte un texto `YYYY-MM-DD` en `DD/MM/AAAA` para mostrarlo.
 *
 * @param texto - Fecha en formato `YYYY-MM-DD`.
 * @returns La fecha para mostrar, o el mismo texto si no es una fecha válida.
 */
export const formatearFecha = (texto: string): string => {
  const fecha = textoAFecha(texto);

  if (!fecha) return texto;

  const dia = String(fecha.getDate()).padStart(2, "0");
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");

  return `${dia}/${mes}/${fecha.getFullYear()}`;
};

/**
 * Convierte una hora `HH:MM:SS` al formato de 12 horas (`01:05 PM`).
 *
 * @param hora - Texto con formato `HH:MM` o `HH:MM:SS`.
 */
export const formatearHora = (hora: string): string => {
  const [h, m] = hora.split(":").map(Number);
  const sufijo = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${sufijo}`;
};

/**
 * Fecha y hora LOCAL del dispositivo como `YYYY-MM-DD HH:MM:SS`.
 * Con este formato, comparar textos equivale a comparar instantes.
 */
export const ahoraLocal = (fecha: Date = new Date()): string => {
  const hora = [fecha.getHours(), fecha.getMinutes(), fecha.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

  return `${fechaATexto(fecha)} ${hora}`;
};
