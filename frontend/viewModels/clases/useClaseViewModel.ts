/**
 * ViewModel del formulario "Crear clase".
 * Una clase pertenece a una asignatura (de ahí toma su color), ocurre en uno o
 * varios días de la semana entre una hora de inicio y una de fin, y se repite.
 */
import { useEffect, useState } from "react";
import { Alert } from "react-native";
import { DIAS_SEMANA, validarDatosClase, type DatosClase } from "@/models/clase";
import type { Repeticion } from "@/models/jerarquia";
import { crearClaseLocal } from "@/models/repositories/clasesRepository";
import {
  listarAsignaturasElegibles,
  type AsignaturaElegible,
} from "@/models/repositories/tareasRepository";
import { fechaATexto, esFechaValida } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

const horaSQL = (fecha: Date) =>
  `${String(fecha.getHours()).padStart(2, "0")}:${String(fecha.getMinutes()).padStart(2, "0")}:00`;

const hora = (h: number, m = 0) => {
  const fecha = new Date();
  fecha.setHours(h, m, 0, 0);
  return fecha;
};

/** Día de la semana de hoy (la semana empieza en lunes). */
const diaDeHoy = () => DIAS_SEMANA[(new Date().getDay() + 6) % 7].valor;

export function useClaseViewModel() {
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
        setIdAsignatura((actual) => actual ?? lista[0]?.idAsignatura ?? null);
      } catch (error: any) {
        Alert.alert("Error", error?.message || "No fue posible cargar las asignaturas.");
      }
    })();
    return () => { activo = false; };
  }, [idUsuario]);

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
      await crearClaseLocal(idUsuario, datos);
      sincronizar();
      Alert.alert("Correcto", "La clase se guardó correctamente.");
      return true;
    } catch (error: any) {
      Alert.alert("Error", error.message || "No fue posible guardar la clase.");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  return {
    asignaturas, idAsignatura, setIdAsignatura, dias, alternarDia,
    horaInicio, setHoraInicio, horaFin, setHoraFin, repeticion, setRepeticion,
    fechaBase, setFechaBase, aula, setAula, nota, setNota, guardando, guardar,
  };
}
