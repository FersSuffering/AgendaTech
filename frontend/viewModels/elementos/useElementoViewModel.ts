/**
 * ViewModel del formulario de tarea y de examen (crear / editar).
 * Ambos comparten campos: nombre, nota, fecha, hora, prioridad, estado y
 * asignatura; el examen además tiene un tipo (Escrito, Oral o Práctico).
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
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
  // Asignatura que ya tenía el elemento editado (puede ser de otro semestre).
  const [asignaturaPropia, setAsignaturaPropia] = useState<AsignaturaElegible | null>(null);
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
          if (!editando) setIdAsignatura((actual) => actual ?? lista[0]?.idAsignatura ?? null);
        } catch (error: any) {
          Alert.alert("Error", error?.message || "No fue posible cargar las asignaturas.");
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
        if (idUsuario !== undefined) {
          const propia = await obtenerAsignaturaElegible(idUsuario, e.idAsignatura);
          if (activo) setAsignaturaPropia(propia);
        }
        setNombre(e.nombre);
        setNota(e.nota ?? "");
        setFechaVencimiento(textoAFecha(e.fechaVencimiento) ? e.fechaVencimiento : fechaATexto(new Date()));
        setHoraVencimiento(textoAHora(e.horaVencimiento));
        setPrioridad(e.prioridad);
        setEstadoMarcado(e.estado === "Hecho");
        setArchivado(!!e.archivado);
        if ("tipo" in e) setTipoExamen(e.tipo);
      } catch (error: any) {
        Alert.alert("Error", error?.message || "No fue posible cargar el elemento.");
      }
    })();
    return () => { activo = false; };
  }, [idElemento, tipoElemento, idUsuario]);

  const guardar = async () => {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      Alert.alert("Aviso", `El nombre ${tipoElemento === "Tarea" ? "de la tarea" : "del examen"} es obligatorio.`);
      return false;
    }
    if (nombreLimpio.length > 150) {
      Alert.alert("Aviso", "El nombre no puede superar los 150 caracteres.");
      return false;
    }
    if (idAsignatura === null) {
      Alert.alert("Aviso", `Primero crea una asignatura para poder asignarle ${tipoElemento === "Tarea" ? "una tarea" : "un examen"}.`);
      return false;
    }
    if (!esFechaValida(fechaVencimiento)) {
      Alert.alert("Aviso", "La fecha no es válida.");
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
      Alert.alert(
        "Correcto",
        editando
          ? `${tipoElemento === "Tarea" ? "La tarea" : "El examen"} se actualizó correctamente.`
          : `${tipoElemento === "Tarea" ? "La tarea" : "El examen"} se guardó correctamente.`,
      );
      return true;
    } catch (error: any) {
      Alert.alert("Error", error.message || "No fue posible guardar.");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  // Asignaturas del semestre activo, más la que ya tenía el elemento al editarlo.
  const opciones =
    asignaturaPropia && !asignaturas.some((a) => a.idAsignatura === asignaturaPropia.idAsignatura)
      ? [asignaturaPropia, ...asignaturas]
      : asignaturas;

  return {
    editando, asignaturas: opciones, idAsignatura, setIdAsignatura, nombre, setNombre, nota, setNota,
    fechaVencimiento, setFechaVencimiento, horaVencimiento, setHoraVencimiento,
    prioridad, setPrioridad, tipoExamen, setTipoExamen,
    estadoMarcado, setEstadoMarcado, archivado, guardando, guardar,
  };
}
