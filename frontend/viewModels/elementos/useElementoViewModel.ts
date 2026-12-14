/**
 * ViewModel del formulario de tarea y de examen (crear / editar).
 * Ambos comparten campos: nombre, nota, fecha, hora, prioridad, estado y
 * asignatura; el examen además tiene un tipo (Escrito, Oral o Práctico).
 */
import { avisar } from "@/viewModels/comun/avisos";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import type { Prioridad, TipoExamen } from "@/models/jerarquia";
import {
  crearExamenLocal,
  editarExamenLocal,
  obtenerExamenPorId,
} from "@/models/repositories/examenesRepository";
import {
  crearTareaLocal,
  editarTareaLocal,
  listarAsignaturasElegibles,
  obtenerAsignaturaElegible,
  obtenerTareaPorId,
  type AsignaturaElegible,
  type NuevaTarea,
} from "@/models/repositories/tareasRepository";
import { esFechaValida, fechaATexto, textoAFecha } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

const horaSQL = (fecha: Date) =>
  `${String(fecha.getHours()).padStart(2, "0")}:${String(fecha.getMinutes()).padStart(2, "0")}:00`;

/** "09:30:00" -> Date de hoy con esa hora. */
const textoAHora = (texto: string): Date => {
  const [h, m] = texto.split(":").map(Number);
  const fecha = new Date();
  fecha.setHours(h || 0, m || 0, 0, 0);
  return fecha;
};

/**
 * @param tipoElemento - "Tarea" o "Examen".
 * @param idElemento - Identificador LOCAL a editar; si se omite, se crea uno nuevo.
 */
export function useElementoViewModel(tipoElemento: "Tarea" | "Examen", idElemento?: number) {
  const editando = idElemento !== undefined;
  const { usuario } = useAuth();
  const { sincronizar } = useSync();
  const idUsuario = usuario?.idUsuario;

  const [asignaturas, setAsignaturas] = useState<AsignaturaElegible[]>([]);
  const [idAsignatura, setIdAsignatura] = useState<number | null>(null);
  const [nombre, setNombre] = useState("");
  const [nota, setNota] = useState("");
  const [fechaVencimiento, setFechaVencimiento] = useState(() => fechaATexto(new Date()));
  const [horaVencimiento, setHoraVencimiento] = useState(() => {
    const ahora = new Date();
    ahora.setHours(23, 59, 0, 0);
    return ahora;
  });
  const [prioridad, setPrioridad] = useState<Prioridad>("Nula");
  const [tipoExamen, setTipoExamen] = useState<TipoExamen>("Escrito");
  const [estadoMarcado, setEstadoMarcado] = useState(false);
  // Solo lectura aquí: archivar / desarchivar se hace deslizando en la Agenda.
  const [archivado, setArchivado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  // Al editar: la asignatura que ya tenía, aunque sea de otro semestre (solo para mostrarla).
  const [idAsignaturaOriginal, setIdAsignaturaOriginal] = useState<number | null>(null);
  const [asignaturaOriginal, setAsignaturaOriginal] = useState<AsignaturaElegible | null>(null);
  const [asignaturasCargadas, setAsignaturasCargadas] = useState(false);

  // Asignaturas disponibles; al crear se propone la primera. Se recargan al volver
  // a la pantalla (p. ej. tras crear una asignatura desde el selector).
  useFocusEffect(
    useCallback(() => {
      if (idUsuario === undefined) return;
      let activo = true;
      (async () => {
        try {
          const lista = await listarAsignaturasElegibles(idUsuario);
          if (!activo) return;
          setAsignaturas(lista);
          setAsignaturasCargadas(true);
          if (!editando) setIdAsignatura((actual) => actual ?? lista[0]?.idAsignatura ?? null);
        } catch (error: any) {
          avisar("Error", error?.message || "No fue posible cargar las asignaturas.");
        }
      })();
      return () => { activo = false; };
    }, [idUsuario, editando]),
  );

  // Al editar, rellena el formulario con los datos guardados (solo una vez).
  useEffect(() => {
    if (idElemento === undefined) return;
    let activo = true;
    (async () => {
      try {
        const e = tipoElemento === "Tarea"
          ? await obtenerTareaPorId(idElemento)
          : await obtenerExamenPorId(idElemento);
        if (!activo || !e) return;
        setIdAsignatura(e.idAsignatura);
        setIdAsignaturaOriginal(e.idAsignatura);
        setNombre(e.nombre);
        setNota(e.nota ?? "");
        setFechaVencimiento(textoAFecha(e.fechaVencimiento) ? e.fechaVencimiento : fechaATexto(new Date()));
        setHoraVencimiento(textoAHora(e.horaVencimiento));
        setPrioridad(e.prioridad);
        setEstadoMarcado(e.estado === "Hecho");
        setArchivado(!!e.archivado);
        if ("tipo" in e) setTipoExamen(e.tipo);
      } catch (error: any) {
        avisar("Error", error?.message || "No fue posible cargar el elemento.");
      }
    })();
    return () => { activo = false; };
  }, [idElemento, tipoElemento]);

  // Busca la asignatura original (puede ser de otro semestre y por eso no estar en la lista).
  useEffect(() => {
    if (idAsignaturaOriginal === null || idUsuario === undefined) return;
    let activo = true;
    obtenerAsignaturaElegible(idUsuario, idAsignaturaOriginal)
      .then((a) => { if (activo) setAsignaturaOriginal(a); })
      .catch(() => { /* solo afecta cómo se muestra el selector */ });
    return () => { activo = false; };
  }, [idAsignaturaOriginal, idUsuario]);

  /**
   * Asignatura elegida y si es de otro semestre. La lista solo trae las del semestre
   * activo; la original de un elemento editado se muestra aparte, con su semestre.
   */
  const enLista = asignaturas.find((a) => a.idAsignatura === idAsignatura);
  const asignaturaSeleccionada =
    enLista ?? (asignaturaOriginal?.idAsignatura === idAsignatura ? asignaturaOriginal : null);
  const asignaturaDeOtroSemestre = !enLista && asignaturasCargadas && asignaturaSeleccionada !== null;

  const guardar = async () => {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      avisar("Aviso", `El nombre ${tipoElemento === "Tarea" ? "de la tarea" : "del examen"} es obligatorio.`);
      return false;
    }
    if (nombreLimpio.length > 150) {
      avisar("Aviso", "El nombre no puede superar los 150 caracteres.");
      return false;
    }
    if (idAsignatura === null) {
      avisar("Aviso", `Primero crea una asignatura para poder asignarle ${tipoElemento === "Tarea" ? "una tarea" : "un examen"}.`);
      return false;
    }
    if (!esFechaValida(fechaVencimiento)) {
      avisar("Aviso", "La fecha no es válida.");
      return false;
    }
    if (idUsuario === undefined) return false;

    const datos: NuevaTarea = {
      idAsignatura,
      nombre: nombreLimpio,
      nota: nota.trim() || null,
      fechaVencimiento,
      horaVencimiento: horaSQL(horaVencimiento),
      prioridad,
      estado: estadoMarcado ? "Hecho" : "Pendiente",
    };

    try {
      setGuardando(true);
      if (tipoElemento === "Examen") {
        const conTipo = { ...datos, tipo: tipoExamen };
        if (idElemento !== undefined) await editarExamenLocal(idUsuario, idElemento, conTipo);
        else await crearExamenLocal(idUsuario, conTipo);
      } else if (idElemento !== undefined) {
        await editarTareaLocal(idUsuario, idElemento, datos);
      } else {
        await crearTareaLocal(idUsuario, datos);
      }
      sincronizar();
      avisar(
        "Correcto",
        editando
          ? `${tipoElemento === "Tarea" ? "La tarea" : "El examen"} se actualizó correctamente.`
          : `${tipoElemento === "Tarea" ? "La tarea" : "El examen"} se guardó correctamente.`,
      );
      return true;
    } catch (error: any) {
      avisar("Error", error.message || "No fue posible guardar.");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  return {
    editando, asignaturas, asignaturaSeleccionada, asignaturaDeOtroSemestre, idAsignatura, setIdAsignatura, nombre, setNombre, nota, setNota,
    fechaVencimiento, setFechaVencimiento, horaVencimiento, setHoraVencimiento,
    prioridad, setPrioridad, tipoExamen, setTipoExamen,
    estadoMarcado, setEstadoMarcado, archivado, guardando, guardar,
  };
}
