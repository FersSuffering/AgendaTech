/**
 * ViewModel de la pestaña "Agenda".
 *
 * Lista los recordatorios, tareas y exámenes de la agenda activa leyendo SQLite
 * (Offline First) como elementos uniformes. Se recarga al enfocar la pestaña
 * (p. ej. al volver de crear un elemento) y cada vez que termina un ciclo de
 * sincronización.
 */
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "react-native";
import type { FiltroAgenda } from "@/components/agendas/filtroEstados";
import type { ElementoAgenda } from "@/models/elementoAgenda";
import type { Estado } from "@/models/jerarquia";
import {
  cambiarArchivadoExamenLocal,
  cambiarEstadoExamenLocal,
  eliminarExamenLocal,
  listarExamenesLocales,
} from "@/models/repositories/examenesRepository";
import {
  cambiarArchivadoRecordatorioLocal,
  cambiarEstadoRecordatorioLocal,
  eliminarRecordatorioLocal,
  listarRecordatoriosLocales,
} from "@/models/repositories/recordatoriosRepository";
import { refrescarVencidos } from "@/models/repositories/vencidosRepository";
import {
  cambiarArchivadoTareaLocal,
  cambiarEstadoTareaLocal,
  eliminarTareaLocal,
  listarTareasLocales,
} from "@/models/repositories/tareasRepository";
import { fechaATexto } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

/** Elementos de un mismo día. */
export interface GrupoElementos {
  fecha: string;
  elementos: ElementoAgenda[];
}

export function useAgendaTabViewModel() {
  const { usuario } = useAuth();
  const { version, sincronizar } = useSync();
  const router = useRouter();
  const idUsuario = usuario?.idUsuario;
  // Referencia estable: `cargar` no debe cambiar si cambia la función de sincronizar.
  const sincronizarRef = useRef(sincronizar);
  sincronizarRef.current = sincronizar;

  const [elementos, setElementos] = useState<ElementoAgenda[]>([]);
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro] = useState<FiltroAgenda>("Pendiente");

  const cargar = useCallback(async () => {
    if (idUsuario === undefined) return;
    try {
      // Primero se registra lo que ya venció; si algo cambió, se sincroniza.
      if (await refrescarVencidos(idUsuario) > 0) sincronizarRef.current();

      const [recordatorios, tareas, examenes] = await Promise.all([
        listarRecordatoriosLocales(idUsuario),
        listarTareasLocales(idUsuario),
        listarExamenesLocales(idUsuario),
      ]);

      const todos: ElementoAgenda[] = [
        ...recordatorios.map((r): ElementoAgenda => ({
          tipo: "Recordatorio", id: r.idRecordatorio, nombre: r.nombre, nota: r.nota,
          fecha: r.fechaBase, hora: r.horaVencimiento, prioridad: r.prioridad,
          estado: r.estado, archivado: !!r.archivado, vencido: !!r.vencido, color: r.color, repeticion: r.repeticion,
        })),
        ...tareas.map((t): ElementoAgenda => ({
          tipo: "Tarea", id: t.idTarea, nombre: t.nombre, nota: t.nota,
          fecha: t.fechaVencimiento, hora: t.horaVencimiento, prioridad: t.prioridad,
          estado: t.estado, archivado: !!t.archivado, vencido: !!t.vencido, color: t.color, asignatura: t.asignatura,
        })),
        ...examenes.map((e): ElementoAgenda => ({
          tipo: "Examen", id: e.idExamen, nombre: e.nombre, nota: e.nota,
          fecha: e.fechaVencimiento, hora: e.horaVencimiento, prioridad: e.prioridad,
          estado: e.estado, archivado: !!e.archivado, vencido: !!e.vencido, color: e.color, asignatura: e.asignatura,
        })),
      ];

      // Por fecha y hora; a igualdad, recordatorios, tareas y exámenes en ese orden.
      const orden = { Recordatorio: 0, Tarea: 1, Examen: 2 } as const;
      todos.sort((a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        a.hora.localeCompare(b.hora) ||
        orden[a.tipo] - orden[b.tipo] ||
        a.id - b.id,
      );

      setElementos(todos);
    } catch (error: any) {
      Alert.alert("Error", error?.message || "No fue posible cargar la agenda.");
    } finally {
      setCargando(false);
    }
  }, [idUsuario]);

  // Al enfocar la pestaña se recarga y, mientras está a la vista, se revisa cada
  // medio minuto si algo llegó a su hora de vencimiento.
  useFocusEffect(useCallback(() => {
    cargar();
    const temporizador = setInterval(cargar, 30_000);
    return () => clearInterval(temporizador);
  }, [cargar]));
  useEffect(() => { cargar(); }, [version, cargar]);

  const hoy = fechaATexto(new Date());

  /**
   * Elementos que cumplen el filtro. "Todos" no filtra nada; "Archivados"
   * muestra los archivados; "Pendientes", "Hechos" y "Vencidos" solo los no
   * archivados. Un elemento vencido sigue siendo Pendiente, así que aparece
   * en "Pendientes" y en "Todos" además de en "Vencidos".
   */
  const filtrados = useMemo(() => {
    switch (filtro) {
      case "Todos": return elementos;
      case "Archivado": return elementos.filter((e) => e.archivado);
      case "Vencido": return elementos.filter((e) => !e.archivado && e.vencido);
      default: return elementos.filter((e) => !e.archivado && e.estado === filtro);
    }
  }, [elementos, filtro]);

  /** Elementos agrupados por fecha (ya vienen ordenados por fecha y hora). */
  const grupos = useMemo<GrupoElementos[]>(() => {
    const porFecha = new Map<string, ElementoAgenda[]>();
    for (const e of filtrados) {
      const lista = porFecha.get(e.fecha);
      if (lista) lista.push(e);
      else porFecha.set(e.fecha, [e]);
    }
    return [...porFecha].map(([fecha, lista]) => ({ fecha, elementos: lista }));
  }, [filtrados]);

  /** Ejecuta una escritura local, recarga la lista y sincroniza. */
  const ejecutar = async (accion: () => Promise<void>, mensajeError: string) => {
    if (idUsuario === undefined) return;
    try {
      await accion();
      await cargar();
      sincronizar();
    } catch (error: any) {
      Alert.alert("Error", error?.message || mensajeError);
    }
  };

  /** Cambia el estado (checkbox: Hecho / Pendiente). */
  const cambiarEstado = (e: ElementoAgenda, estado: Estado) =>
    ejecutar(async () => {
      const u = idUsuario!;
      if (e.tipo === "Recordatorio") await cambiarEstadoRecordatorioLocal(u, e.id, estado);
      else if (e.tipo === "Tarea") await cambiarEstadoTareaLocal(u, e.id, estado);
      else await cambiarEstadoExamenLocal(u, e.id, estado);
    }, "No fue posible actualizar el elemento.");

  /** Archiva o desarchiva (swipe a la derecha); no cambia el estado Hecho / Pendiente. */
  const cambiarArchivado = (e: ElementoAgenda, archivado: boolean) =>
    ejecutar(async () => {
      const u = idUsuario!;
      if (e.tipo === "Recordatorio") await cambiarArchivadoRecordatorioLocal(u, e.id, archivado);
      else if (e.tipo === "Tarea") await cambiarArchivadoTareaLocal(u, e.id, archivado);
      else await cambiarArchivadoExamenLocal(u, e.id, archivado);
    }, "No fue posible actualizar el elemento.");

  /** Elimina el elemento (swipe a la izquierda). */
  const eliminar = (e: ElementoAgenda) =>
    ejecutar(async () => {
      const u = idUsuario!;
      if (e.tipo === "Recordatorio") await eliminarRecordatorioLocal(u, e.id);
      else if (e.tipo === "Tarea") await eliminarTareaLocal(u, e.id);
      else await eliminarExamenLocal(u, e.id);
    }, "No fue posible eliminar el elemento.");

  /** Abre el formulario de edición que corresponde al tipo. */
  const editar = (e: ElementoAgenda) => {
    const ruta =
      e.tipo === "Recordatorio" ? "/recordatorios/crear"
      : e.tipo === "Tarea" ? "/tareas/crear"
      : "/examenes/crear";
    router.push({ pathname: ruta, params: { id: String(e.id) } });
  };

  return {
    cambiarEstado, cambiarArchivado, eliminar, editar, grupos, filtro, setFiltro,
    total: elementos.length, visibles: filtrados.length, cargando, hoy, recargar: cargar,
  };
}
