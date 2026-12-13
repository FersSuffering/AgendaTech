/**
 * ViewModel de la pestaña "Horario".
 * Por ahora solo lista las clases de la agenda activa (SQLite, Offline First)
 * para confirmar que existen. Se recarga al enfocar la pestaña y después de cada
 * ciclo de sincronización.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import { listarClasesLocales, type ClaseListada } from "@/models/repositories/clasesRepository";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

export function useHorarioViewModel() {
  const { usuario } = useAuth();
  const { version } = useSync();
  const idUsuario = usuario?.idUsuario;

  const [clases, setClases] = useState<ClaseListada[]>([]);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    if (idUsuario === undefined) return;
    try {
      setClases(await listarClasesLocales(idUsuario));
    } catch (error: any) {
      Alert.alert("Error", error?.message || "No fue posible cargar las clases.");
    } finally {
      setCargando(false);
    }
  }, [idUsuario]);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));
  useEffect(() => { cargar(); }, [version, cargar]);

  return { clases, cargando };
}
