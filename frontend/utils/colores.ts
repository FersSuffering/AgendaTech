/**
 * Utilidades para colores `#RRGGBB` (funciones puras).
 */

/**
 * Agrega transparencia a un color `#RRGGBB`.
 *
 * @param color - Color `#RRGGBB`. Si no tiene ese formato se devuelve igual.
 * @param opacidad - De 0 (transparente) a 1 (opaco).
 * @returns Color `#RRGGBBAA`.
 */
export const conOpacidad = (color: string, opacidad: number): string => {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;

  const alfa = Math.round(Math.min(1, Math.max(0, opacidad)) * 255);
  return `${color}${alfa.toString(16).padStart(2, "0")}`;
};

/**
 * Color (oscuro o blanco) que se lee bien sobre un fondo `#RRGGBB`.
 *
 * @param fondo - Color de fondo.
 * @param oscuro - Color a usar si el fondo es claro.
 */
export const colorSobre = (fondo: string, oscuro: string, claro = "#FFFFFF"): string => {
  const m = /^#([0-9a-f]{6})$/i.exec(fondo);
  if (!m) return claro;

  const n = parseInt(m[1], 16);
  const luz = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return luz > 170 ? oscuro : claro;
};
