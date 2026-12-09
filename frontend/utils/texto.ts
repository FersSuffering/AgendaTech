/**
 * Utilidades para comparar textos.
 * Son funciones puras: no dependen de React ni de la interfaz.
 */

/**
 * Normaliza un nombre para compararlo con otro: sin acentos, sin diferencias
 * de mayúsculas y sin espacios al inicio ni al final.
 *
 * MySQL (`utf8mb4_unicode_ci`) considera iguales "Matemáticas" y "matematicas";
 * comparar con esta función evita que el servidor rechace después un nombre
 * que la app aceptó sin conexión.
 *
 * @param nombre - Nombre a normalizar.
 * @returns El nombre normalizado, solo para comparar (no para mostrar).
 */
export const normalizarNombre = (nombre: string): string =>
  nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/**
 * Indica si dos nombres son el mismo según `normalizarNombre`.
 *
 * @param a - Primer nombre.
 * @param b - Segundo nombre.
 * @returns `true` si se consideran iguales.
 */
export const nombresIguales = (a: string, b: string): boolean =>
  normalizarNombre(a) === normalizarNombre(b);
