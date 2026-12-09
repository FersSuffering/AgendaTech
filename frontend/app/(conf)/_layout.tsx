/**
 * Layout de las pantallas de configuración (grupo `(conf)`).
 * Solo se muestran con sesión iniciada; si no hay sesión, redirige al login.
 */
import { Redirect, Stack } from "expo-router";
import { useProteccionSesion } from "@/viewModels/auth/useProteccionSesion";

export default function ConfLayout() {
  const proteccion = useProteccionSesion();

  if (proteccion === "esperar") return null;

  if (proteccion === "iniciarSesion") return <Redirect href="/login" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
