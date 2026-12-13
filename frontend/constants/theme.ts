/**
 * Tema visual de la aplicación: paleta de colores propia y tema claro de
 * UI Kitten con la escala de color primario personalizada.
 */
import * as eva from "@eva-design/eva";

/** Paleta de colores usada en los estilos de vistas y componentes. */
export const Color = {
  primary: "#6035E8",
  secondary: "#4B75FF",
  primaryLight: "#EEE8FF",
  background: "#FAF9FE",
  white: "#FFFFFF",
  text: "#252431",
  secondaryText: "#858296",
  border: "#EAE7F2",
  inputBackground: "#F8F7FC",
  cardBorder: "#F1EFF7",
  cardShadow: "#5B43A0",
  danger: "#E5484D",
};

/** Tema claro de Eva Design con el color primario de AgendaTech. */
export const LightTheme = {
  ...eva.light,
  "color-primary-100": "#EEE8FF",
  "color-primary-200": "#DCCFFF",
  "color-primary-300": "#BBA5FF",
  "color-primary-400": "#9675FA",
  "color-primary-500": "#6035E8",
  "color-primary-600": "#512BCB",
  "color-primary-700": "#4222A8",
  "color-primary-800": "#351B86",
  "color-primary-900": "#281464",
};
