import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import type { Recordatorio, Repeticion, Prioridad } from "@/models/jerarquia";
import {
  crearRecordatorioLocal,
  editarRecordatorioLocal,
  listarRecordatoriosLocales,
  obtenerRecordatorioPorId,
  type NuevoRecordatorio,
} from "@/models/repositories/recordatoriosRepository";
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
 * @param idRecordatorio - Identificador LOCAL del recordatorio a editar;
 * si se omite, el formulario sirve para crear uno nuevo.
 */
export function useRecordatoriosViewModel(idRecordatorio?: number) {
  const editando = idRecordatorio !== undefined;
  const { usuario } = useAuth();
  const { sincronizar, version } = useSync();
  const idUsuario = usuario?.idUsuario;

  const [recordatorios, setRecordatorios] = useState<Recordatorio[]>([]);
  const [nombre, setNombre] = useState("");
  const [nota, setNota] = useState("");
  const [fechaBase, setFechaBase] = useState(() => fechaATexto(new Date()));
  const [horaVencimiento, setHoraVencimiento] = useState(() => {
    const ahora = new Date();
    ahora.setHours(23, 59, 0, 0);
    return ahora;
  });
  const [repeticion, setRepeticion] = useState<Repeticion>("Nula");
  const [color, setColor] = useState("#6035E8");
  const [prioridad, setPrioridad] = useState<Prioridad>("Nula");
  const [estadoMarcado, setEstadoMarcado] = useState(false);
  // Solo lectura aquí: archivar / desarchivar se hace deslizando en la Agenda.
  const [archivado, setArchivado] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    if (idUsuario === undefined) return;
    try {
      setRecordatorios(await listarRecordatoriosLocales(idUsuario));
    } catch (error: any) {
      Alert.alert("Error", error.message || "No fue posible cargar los recordatorios.");
    }
  }, [idUsuario]);

  useEffect(() => { cargar(); }, [cargar, version]);

  // Al editar, rellena el formulario con los datos guardados (solo una vez).
  useEffect(() => {
    if (idRecordatorio === undefined) return;
    let activo = true;
    (async () => {
      try {
        const r = await obtenerRecordatorioPorId(idRecordatorio);
        if (!activo || !r) return;
        setNombre(r.nombre);
        setNota(r.nota ?? "");
        setFechaBase(textoAFecha(r.fechaBase) ? r.fechaBase : fechaATexto(new Date()));
        setHoraVencimiento(textoAHora(r.horaVencimiento));
        setRepeticion(r.repeticion);
        setColor(r.color);
        setPrioridad(r.prioridad);
        setEstadoMarcado(r.estado === "Hecho");
        setArchivado(!!r.archivado);
      } catch (error: any) {
        Alert.alert("Error", error?.message || "No fue posible cargar el recordatorio.");
      }
    })();
    return () => { activo = false; };
  }, [idRecordatorio]);

  const guardar = async () => {
    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) {
      Alert.alert("Aviso", "El nombre del recordatorio es obligatorio.");
      return false;
    }
    if (nombreLimpio.length > 150) {
      Alert.alert("Aviso", "El nombre no puede superar los 150 caracteres.");
      return false;
    }
    if (!esFechaValida(fechaBase)) {
      Alert.alert("Aviso", "La fecha no es válida.");
      return false;
    }
    if (idUsuario === undefined) return false;

    const datos: NuevoRecordatorio = {
      nombre: nombreLimpio,
      nota: nota.trim() || null,
      color,
      fechaBase,
      horaVencimiento: horaSQL(horaVencimiento),
      repeticion,
      prioridad,
      estado: estadoMarcado ? "Hecho" : "Pendiente",
    };

    try {
      setGuardando(true);
      if (idRecordatorio !== undefined) {
        await editarRecordatorioLocal(idUsuario, idRecordatorio, datos);
      } else {
        await crearRecordatorioLocal(idUsuario, datos);
      }
      await cargar();
      sincronizar();
      Alert.alert("Correcto", editando ? "El recordatorio se actualizó correctamente." : "El recordatorio se guardó correctamente.");
      return true;
    } catch (error: any) {
      Alert.alert("Error", error.message || "No fue posible guardar el recordatorio.");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  return {
    recordatorios, nombre, setNombre, nota, setNota,
    fechaBase, setFechaBase, horaVencimiento, setHoraVencimiento,
    repeticion, setRepeticion, color, setColor, prioridad, setPrioridad,
    estadoMarcado, setEstadoMarcado, archivado, guardando, guardar, cargar, editando,
  };
}
