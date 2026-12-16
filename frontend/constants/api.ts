/**
 * Configuración de la API.
 *
 * La dirección del servidor se toma de la variable `EXPO_PUBLIC_API_URL`
 * (archivo `frontend/.env`, ver `.env.example`). Si no existe, se usa el valor
 * de respaldo de abajo.
 * - Desarrollo (Expo Go): IP de tu PC en la red Wi-Fi, sin puerto (nginx usa el 80).
 * - Simulación de Producción: URL del servidor, idealmente con HTTPS.
 *
 * Tras cambiar el archivo `.env`, reinicia Expo con `npx expo start -c`.
 */

/** URL base del servidor, sin diagonal final. */
export const URL_BASE_API: string = (
  process.env.EXPO_PUBLIC_API_URL ?? "https://observant-country-garage.ngrok-free.dev"
).replace(/\/+$/, "");
