/**
 * ViewModel de la pestaña "Horario".
 * Carga las clases de la agenda activa (SQLite, Offline First) y arma la semana
 * visible. Se recarga al enfocar la pestaña y después de cada ciclo de
 * sincronización. La semana cambia con `moverSemana` (el gesto lo maneja la vista).
 */
import { avisar } from "@/viewModels/comun/avisos";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { armarSemana, inicioDeSemana } from "@/models/horarioSemanal";
import { listarClasesLocales, type ClaseListada } from "@/models/repositories/clasesRepository";
import { sumarDias } from "@/utils/fechas";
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
      avisar("Error", error?.message || "No fue posible cargar las clases.");
    } finally {
      setCargando(false);
    }
  }, [idUsuario]);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));
  useEffect(() => { cargar(); }, [version, cargar]);

  const [lunes, setLunes] = useState(() => inicioDeSemana(new Date()));
  const semana = useMemo(() => armarSemana(clases, lunes), [clases, lunes]);

  /** Mueve la semana visible: `1` la siguiente, `-1` la anterior. */
  const moverSemana = useCallback(
    (direccion: 1 | -1) => setLunes((actual) => sumarDias(actual, 7 * direccion)),
    [],
  );
  const irAHoy = useCallback(() => setLunes(inicioDeSemana(new Date())), []);
  const esSemanaActual = lunes.getTime() === inicioDeSemana(new Date()).getTime();

  return { clases, cargando, semana, moverSemana, irAHoy, esSemanaActual };
}
