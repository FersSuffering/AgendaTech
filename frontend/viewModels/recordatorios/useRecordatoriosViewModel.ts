import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import type { Recordatorio, Repeticion, Prioridad } from "@/models/jerarquia";
import {
  crearRecordatorioLocal,
  editarDiaSemanaRecordatorioLocal,
  editarRecordatorioLocal,
  editarSerieRecordatorioLocal,
  listarRecordatoriosLocales,
  obtenerRecordatorioPorId,
  separarEdicionRecordatorioLocal,
  type FilaRecordatorio,
  type NuevoRecordatorio,
} from "@/models/repositories/recordatoriosRepository";
import { diaDeFecha, nombreDiaPlural } from "@/models/clase";
import { esRepetido } from "@/models/recurrencia";
import { esFechaValida, fechaATexto, textoAFecha } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";
import { OPCION_DIA, OPCION_TODAS, preguntaEditar, useDialogoOpciones } from "@/viewModels/comun/useDialogoOpciones";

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
 * @param fechaInstancia - Al editar una repetición, fecha de la instancia que se tocó.
 */
export function useRecordatoriosViewModel(idRecordatorio?: number, fechaInstancia?: string) {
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
  const [original, setOriginal] = useState<FilaRecordatorio | null>(null);
  const { preguntar, dialogo } = useDialogoOpciones();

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
        setOriginal(r);
        // Una instancia de una repetición muestra su propia fecha (no la de la serie).
        const esOtraInstancia =
          r.repeticion !== "Nula" && !!fechaInstancia &&
          fechaInstancia !== r.fechaBase && !!textoAFecha(fechaInstancia);
        setNombre(r.nombre);
        setNota(r.nota ?? "");
        setFechaBase(
          esOtraInstancia ? fechaInstancia! : textoAFecha(r.fechaBase) ? r.fechaBase : fechaATexto(new Date()),
        );
        setHoraVencimiento(textoAHora(r.horaVencimiento));
        setRepeticion(r.repeticion);
        setColor(r.color);
        setPrioridad(r.prioridad);
        setEstadoMarcado(esOtraInstancia ? false : r.estado === "Hecho");
        setArchivado(esOtraInstancia ? false : !!r.archivado);
      } catch (error: any) {
        Alert.alert("Error", error?.message || "No fue posible cargar el recordatorio.");
      }
    })();
    return () => { activo = false; };
  }, [idRecordatorio, fechaInstancia]);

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

    // Una repetición pregunta si se edita una sola instancia o todas.
    let alcance: "una" | "dia" | "todas" = "una";
    if (idRecordatorio !== undefined && original && esRepetido(original)) {
      // Una repetición diaria permite editar solo un día de la semana (p. ej. todos los sábados).
      const dia = original.repeticion === "Diaria"
        ? nombreDiaPlural(diaDeFecha(fechaInstancia ?? original.fechaBase) ?? "")
        : undefined;
      const clave = await preguntar(preguntaEditar("recordatorio", nombreLimpio, dia));
      if (clave === null) return false;
      alcance = clave === OPCION_TODAS ? "todas" : clave === OPCION_DIA ? "dia" : "una";
    }

    try {
      setGuardando(true);
      if (idRecordatorio !== undefined) {
        const instancia = fechaInstancia ?? original?.fechaBase ?? fechaBase;
        if (original && esRepetido(original) && alcance === "todas") {
          // Si no se movió la fecha de la instancia, la serie conserva su fecha base.
          const fechaSerie = fechaBase === instancia ? original.fechaBase : fechaBase;
          await editarSerieRecordatorioLocal(idUsuario, idRecordatorio, { ...datos, fechaBase: fechaSerie });
        } else if (original && esRepetido(original) && alcance === "dia") {
          await editarDiaSemanaRecordatorioLocal(idUsuario, idRecordatorio, instancia, datos);
        } else if (original && original.repeticion !== "Nula") {
          await separarEdicionRecordatorioLocal(idUsuario, idRecordatorio, instancia, { ...datos, repeticion: "Nula" });
        } else {
          await editarRecordatorioLocal(idUsuario, idRecordatorio, datos);
        }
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
    estadoMarcado, setEstadoMarcado, archivado, guardando, guardar, cargar, editando, dialogo,
  };
}
