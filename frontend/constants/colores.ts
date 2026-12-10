/**
 * Paleta de colores que el usuario puede elegir (asignaturas, recordatorios).
 * Cada color tiene un nombre para mostrarlo en el selector.
 */
export const paletaColores = [
  { nombre: "Violeta", valor: "#6035E8" },
  { nombre: "Azul", valor: "#4B75FF" },
  { nombre: "Celeste", valor: "#39A9DB" },
  { nombre: "Verde", valor: "#35B779" },
  { nombre: "Amarillo", valor: "#F2C94C" },
  { nombre: "Naranja", valor: "#F2994A" },
  { nombre: "Rosa", valor: "#EB6FA5" },
  { nombre: "Rojo", valor: "#EB5757" },
] as const;

/** Color que se propone por defecto. */
export const colorPorDefecto = paletaColores[0].valor;
