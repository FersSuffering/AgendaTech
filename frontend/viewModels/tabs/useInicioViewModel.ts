/**
 * ViewModel de la pestaña de inicio (tablero).
 *
 * Expone el nombre del usuario y los datos del tablero, leídos de SQLite
 * (Offline First): progreso del día, clases de hoy y progreso semanal por
 * asignatura. Se recarga al enfocar la pestaña, después de cada ciclo de
 * sincronización y, mientras está a la vista, cada medio minuto (para que la
 * barra de la clase en curso avance y los cambios de día se noten). La
 * protección por sesión (cargando / sin sesión) la hace el layout de las pestañas.
 */
import { avisar } from "@/viewModels/comun/avisos";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ElementoAgenda } from "@/models/elementoAgenda";
import { inicioDeSemana } from "@/models/horarioSemanal";
import {
  calcularClasesDeHoy,
  calcularProgresoDia,
  calcularProgresoSemanal,
  indiceDeEnfoque,
  mensajeProgresoDia,
} from "@/models/inicio";
import { listarClasesLocales, type ClaseListada } from "@/models/repositories/clasesRepository";
import { listarElementosAgendaLocales } from "@/models/repositories/elementosAgendaRepository";
import { fechaATexto } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

export function useInicioViewModel() {
  const { usuario } = useAuth();
  const { version } = useSync();
  const router = useRouter();
  const idUsuario = usuario?.idUsuario;

  /** Nombre del usuario autenticado (undefined si no hay sesión). */
  const nombreCompleto = usuario?.nombre;

  const [clases, setClases] = useState<ClaseListada[]>([]);
  const [elementos, setElementos] = useState<ElementoAgenda[]>([]);
  const [ahora, setAhora] = useState(() => new Date());
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    if (idUsuario === undefined) return;
    try {
      const [clasesLocales, elementosLocales] = await Promise.all([
        listarClasesLocales(idUsuario),
        listarElementosAgendaLocales(idUsuario),
      ]);
      setClases(clasesLocales);
      setElementos(elementosLocales);
      setAhora(new Date());
    } catch (error: any) {
      avisar("Error", error?.message || "No fue posible cargar el tablero.");
    } finally {
      setCargando(false);
    }
  }, [idUsuario]);

  useFocusEffect(useCallback(() => {
    cargar();
    const temporizador = setInterval(cargar, 30_000);
    return () => clearInterval(temporizador);
  }, [cargar]));
  useEffect(() => { cargar(); }, [version, cargar]);

  const hoy = fechaATexto(ahora);

  const progresoDia = useMemo(() => {
    const progreso = calcularProgresoDia(elementos, hoy);
    return { ...progreso, mensaje: mensajeProgresoDia(progreso) };
  }, [elementos, hoy]);

  const clasesHoy = useMemo(() => calcularClasesDeHoy(clases, ahora), [clases, ahora]);
  const indiceClaseActual = useMemo(() => indiceDeEnfoque(clasesHoy), [clasesHoy]);

  const progresoSemanal = useMemo(
    () => calcularProgresoSemanal(elementos, inicioDeSemana(ahora)),
    [elementos, ahora],
  );

  /** Lleva a la pestaña Agenda. */
  const verAgenda = () => router.navigate("/agenda");

  return {
    nombreCompleto, cargando, progresoDia, clasesHoy, indiceClaseActual, progresoSemanal, verAgenda,
  };
}
