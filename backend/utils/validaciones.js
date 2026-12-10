/**
 * Validaciones reutilizables por los controladores.
 * Son funciones puras: no dependen de Express ni de la base de datos.
 */

/**
 * Indica si un identificador de ruta es un entero positivo.
 *
 * @param {unknown} valor - Valor recibido en la ruta.
 * @returns {boolean}
 */
const esIdValido = (valor) =>
  Number.isInteger(Number(valor)) && Number(valor) > 0;

/**
 * Indica si un texto es una fecha real con formato YYYY-MM-DD.
 *
 * @param {unknown} valor - Valor a revisar.
 * @returns {boolean}
 */
const esFechaValida = (valor) => {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
};

/**
 * Indica si un color tiene formato #RRGGBB.
 *
 * @param {unknown} valor - Valor a revisar.
 * @returns {boolean}
 */
const esColorValido = (valor) =>
  typeof valor === "string" && /^#[0-9A-Fa-f]{6}$/.test(valor);

/**
 * Limpia un texto opcional: sin espacios sobrantes y `null` si queda vacío.
 *
 * @param {unknown} valor - Valor recibido (puede faltar o ser `null`).
 * @param {number} maximo - Longitud máxima permitida.
 * @returns {{valido: boolean, valor: string|null}} `valido` es `false` si no es
 * texto o supera el máximo.
 */
const textoOpcional = (valor, maximo) => {
  if (valor === undefined || valor === null) {
    return { valido: true, valor: null };
  }

  if (typeof valor !== "string") {
    return { valido: false, valor: null };
  }

  const limpio = valor.trim();

  if (limpio.length > maximo) {
    return { valido: false, valor: null };
  }

  return { valido: true, valor: limpio === "" ? null : limpio };
};

module.exports = { esIdValido, esFechaValida, esColorValido, textoOpcional };
