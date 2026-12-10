/**
 * ViewModel de la pestaña "Agenda".
 *
 * Lista los recordatorios de la agenda activa leyendo SQLite (Offline First).
 * Se recarga al enfocar la pestaña (p. ej. al volver de crear un recordatorio)
 * y cada vez que termina un ciclo de sincronización.
 */
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import type { FiltroAgenda } from "@/components/agendas/filtroEstados";
import type { Estado, Recordatorio } from "@/models/jerarquia";
import {
  cambiarArchivadoRecordatorioLocal,
  cambiarEstadoRecordatorioLocal,
  eliminarRecordatorioLocal,
  listarRecordatoriosLocales,
} from "@/models/repositories/recordatoriosRepository";
import { fechaATexto } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

/** Recordatorios de un mismo día. */
export interface GrupoRecordatorios {
  fecha: string;
  recordatorios: Recordatorio[];
}

export function useAgendaTabViewModel() {
  const { usuario } = useAuth();
  const { version, sincronizar } = useSync();
  const router = useRouter();
  const idUsuario = usuario?.idUsuario;

  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro] = useState<FiltroAgenda>("Todos");

  const cargar = useCallback(async () => {
    if (idUsuario === undefined) return;
    try {
      setRecordatorios(await listarRecordatoriosLocales(idUsuario));
    } catch (error: any) {
      Alert.alert("Error", error?.message || "No fue posible cargar los recordatorios.");
    } finally {
      setCargando(false);
    }
  }, [idUsuario]);

  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));
  useEffect(() => { cargar(); }, [version, cargar]);

  const hoy = fechaATexto(new Date());

  /**
   * Recordatorios que cumplen el filtro. "Todos" no filtra nada; "Archivados"
   * muestra los archivados; "Pendientes" y "Hechos" solo los no archivados.
   */
  const filtrados = useMemo(() => {
    switch (filtro) {
      case "Todos": return recordatorios;
      case "Archivado": return recordatorios.filter((r) => !!r.archivado);
      default: return recordatorios.filter((r) => !r.archivado && r.estado === filtro);
    }
  }, [recordatorios, filtro]);

  /** Recordatorios agrupados por fecha (ya vienen ordenados por fecha y hora). */
  const grupos = useMemo<GrupoRecordatorios[]>(() => {
    const porFecha = new Map<string, Recordatorio[]>();
    for (const r of filtrados) {
      const lista = porFecha.get(r.fechaBase);
      if (lista) lista.push(r);
      else porFecha.set(r.fechaBase, [r]);
    }
    return [...porFecha].map(([fecha, lista]) => ({ fecha, recordatorios: lista }));
  }, [filtrados]);

  /** Cambia el estado (checkbox: Hecho / Pendiente). */
  const cambiarEstado = async (idRecordatorio: number, estado: Estado) => {
    if (idUsuario === undefined) return;
    try {
      await cambiarEstadoRecordatorioLocal(idUsuario, idRecordatorio, estado);
      await cargar();
      sincronizar();
    } catch (error: any) {
      Alert.alert("Error", error?.message || "No fue posible actualizar el recordatorio.");
    }
  };

  /** Archiva o desarchiva (swipe a la derecha); no cambia el estado Hecho / Pendiente. */
  const cambiarArchivado = async (idRecordatorio: number, archivado: boolean) => {
    if (idUsuario === undefined) return;
    try {
      await cambiarArchivadoRecordatorioLocal(idUsuario, idRecordatorio, archivado);
      await cargar();
      sincronizar();
    } catch (error: any) {
      Alert.alert("Error", error?.message || "No fue posible actualizar el recordatorio.");
    }
  };

  /** Elimina el recordatorio (swipe a la izquierda). */
  const eliminar = async (idRecordatorio: number) => {
    if (idUsuario === undefined) return;
    try {
      await eliminarRecordatorioLocal(idUsuario, idRecordatorio);
      await cargar();
      sincronizar();
    } catch (error: any) {
      Alert.alert("Error", error?.message || "No fue posible eliminar el recordatorio.");
    }
  };

  /** Abre el formulario de edición. */
  const editar = (idRecordatorio: number) =>
    router.push({ pathname: "/recordatorios/crear", params: { id: String(idRecordatorio) } });

  return {
    cambiarEstado, cambiarArchivado, eliminar, editar, grupos, filtro, setFiltro,
    total: recordatorios.length, visibles: filtrados.length, cargando, hoy, recargar: cargar,
  };
}
