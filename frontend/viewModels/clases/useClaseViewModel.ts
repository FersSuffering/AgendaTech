/**
 * ViewModel del formulario "Crear / Editar clase".
 * Una clase pertenece a una asignatura (de ahí toma su color), ocurre en uno o
 * varios días de la semana entre una hora de inicio y una de fin, y se repite.
 */
import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { DIAS_SEMANA, validarDatosClase, type DatosClase } from "@/models/clase";
import type { Repeticion } from "@/models/jerarquia";
import {
  crearClaseLocal,
  editarClaseLocal,
  eliminarClaseLocal,
  obtenerClasePorId,
} from "@/models/repositories/clasesRepository";
import {
  listarAsignaturasElegibles,
  type AsignaturaElegible,
} from "@/models/repositories/tareasRepository";
import { fechaATexto, esFechaValida, textoAFecha } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

const horaSQL = (fecha: Date) =>
  `${String(fecha.getHours()).padStart(2, "0")}:${String(fecha.getMinutes()).padStart(2, "0")}:00`;

const hora = (h: number, m = 0) => {
  const fecha = new Date();
  fecha.setHours(h, m, 0, 0);
  return fecha;
};

/** "09:30:00" -> Date de hoy con esa hora. */
const textoAHora = (texto: string): Date => {
  const [h, m] = texto.split(":").map(Number);
  return hora(h || 0, m || 0);
};

/** Día de la semana de hoy (la semana empieza en lunes). */
const diaDeHoy = () => DIAS_SEMANA[(new Date().getDay() + 6) % 7].valor;

/** @param idClase - Identificador LOCAL a editar; si se omite, se crea una clase nueva. */
export function useClaseViewModel(idClase?: number) {
  const editando = idClase !== undefined;
  const { usuario } = useAuth();
  const { sincronizar } = useSync();
  const idUsuario = usuario?.idUsuario;

  const [asignaturas, setAsignaturas] = useState<AsignaturaElegible[]>([]);
  const [idAsignatura, setIdAsignatura] = useState<number | null>(null);
  const [dias, setDias] = useState<string[]>(() => [diaDeHoy()]);
  const [horaInicio, setHoraInicioEstado] = useState(() => hora(7));
  const [horaFin, setHoraFin] = useState(() => hora(8));
  const [repeticion, setRepeticion] = useState<Repeticion>("Semanal");
  const [fechaBase, setFechaBase] = useState(() => fechaATexto(new Date()));
  const [aula, setAula] = useState("");
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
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
  }, [idUsuario, editando]);

  // Al editar, rellena el formulario con los datos guardados.
  useEffect(() => {
    if (idClase === undefined) return;
    let activo = true;
    (async () => {
      try {
        const c = await obtenerClasePorId(idClase);
        if (!activo || !c || c.eliminada) return;
        setIdAsignatura(c.idAsignatura);
        setDias(c.dias.split(","));
        setHoraInicioEstado(textoAHora(c.horaInicio));
        setHoraFin(textoAHora(c.horaFin));
        setRepeticion(c.repeticion);
        setFechaBase(textoAFecha(c.fechaBase) ? c.fechaBase : fechaATexto(new Date()));
        setAula(c.aula ?? "");
        setNota(c.nota ?? "");
      } catch (error: any) {
        Alert.alert("Error", error?.message || "No fue posible cargar la clase.");
      }
    })();
    return () => { activo = false; };
  }, [idClase]);

  /** Cambia la hora de inicio; si la de fin deja de ser posterior, se mueve una hora después. */
  const setHoraInicio = (nueva: Date) => {
    setHoraInicioEstado(nueva);
    if (horaSQL(horaFin) <= horaSQL(nueva)) {
      const fin = new Date(nueva);
      fin.setHours(Math.min(nueva.getHours() + 1, 23), nueva.getHours() >= 23 ? 59 : nueva.getMinutes(), 0, 0);
      setHoraFin(fin);
    }
  };

  /** Marca o desmarca un día. */
  const alternarDia = (dia: string) =>
    setDias((actuales) =>
      actuales.includes(dia) ? actuales.filter((d) => d !== dia) : [...actuales, dia],
    );

  const guardar = async () => {
    if (idUsuario === undefined) return false;
    if (idAsignatura === null) {
      Alert.alert("Aviso", "Primero crea una asignatura para poder asignarle una clase.");
      return false;
    }
    if (!esFechaValida(fechaBase)) {
      Alert.alert("Aviso", "La fecha no es válida.");
      return false;
    }

    const datos: DatosClase = {
      idAsignatura,
      dias,
      horaInicio: horaSQL(horaInicio),
      horaFin: horaSQL(horaFin),
      repeticion,
      fechaBase,
      aula: aula.trim() || null,
      nota: nota.trim() || null,
    };

    const error = validarDatosClase(datos);
    if (error) {
      Alert.alert("Aviso", error);
      return false;
    }

    try {
      setGuardando(true);
      if (idClase !== undefined) await editarClaseLocal(idUsuario, idClase, datos);
      else await crearClaseLocal(idUsuario, datos);
      sincronizar();
      Alert.alert("Correcto", editando ? "La clase se actualizó correctamente." : "La clase se guardó correctamente.");
      return true;
    } catch (error: any) {
      Alert.alert("Error", error.message || "No fue posible guardar la clase.");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  /** Elimina la clase (pide confirmación). Devuelve `true` si se eliminó. */
  const eliminar = (): Promise<boolean> =>
    new Promise((resolver) => {
      if (idClase === undefined || idUsuario === undefined) return resolver(false);
      Alert.alert(
        "Eliminar clase",
        "¿Seguro que quieres eliminar esta clase? Esta acción no se puede deshacer.",
        [
          { text: "Cancelar", style: "cancel", onPress: () => resolver(false) },
          {
            text: "Eliminar",
            style: "destructive",
            onPress: async () => {
              try {
                setGuardando(true);
                await eliminarClaseLocal(idUsuario, idClase);
                sincronizar();
                resolver(true);
              } catch (error: any) {
                Alert.alert("Error", error?.message || "No fue posible eliminar la clase.");
                resolver(false);
              } finally {
                setGuardando(false);
              }
            },
          },
        ],
        { cancelable: true, onDismiss: () => resolver(false) },
      );
    });

  return {
    editando, eliminar, asignaturas, idAsignatura, setIdAsignatura, dias, alternarDia,
    horaInicio, setHoraInicio, horaFin, setHoraFin, repeticion, setRepeticion,
    fechaBase, setFechaBase, aula, setAula, nota, setNota, guardando, guardar,
  };
}
