/**
 * ViewModel del formulario "Crear / Editar clase".
 * Una clase pertenece a una asignatura (de ahí toma su color), ocurre en uno o
 * varios días de la semana entre una hora de inicio y una de fin, y se repite.
 */
import { avisar } from "@/viewModels/comun/avisos";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DIAS_SEMANA, esClaseBase, esClaseRepetida, validarDatosClase, type DatosClase,
} from "@/models/clase";
import type { Repeticion } from "@/models/jerarquia";
import {
  crearClaseLocal,
  editarClaseLocal,
  editarSerieClaseLocal,
  eliminarClaseLocal,
  eliminarSerieClaseLocal,
  excluirInstanciaClaseLocal,
  obtenerClasePorId,
  separarInstanciaClaseLocal,
  type FilaClase,
} from "@/models/repositories/clasesRepository";
import {
  listarAsignaturasElegibles,
  obtenerAsignaturaElegible,
  type AsignaturaElegible,
} from "@/models/repositories/tareasRepository";
import { fechaATexto, esFechaValida, textoAFecha } from "@/utils/fechas";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";
import {
  OPCION_TODAS, preguntaEditar, preguntaEliminar, useDialogoOpciones,
} from "@/viewModels/comun/useDialogoOpciones";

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

/** Una hora después de `inicio` (sin pasar de las 23:59). */
const unaHoraDespues = (inicio: Date): Date => {
  const fin = new Date(inicio);
  fin.setHours(Math.min(inicio.getHours() + 1, 23), inicio.getHours() >= 23 ? 59 : inicio.getMinutes(), 0, 0);
  return fin;
};

/** Día de la semana de hoy (la semana empieza en lunes). */
const diaDeHoy = () => DIAS_SEMANA[(new Date().getDay() + 6) % 7].valor;

/**
 * @param idClase - Identificador LOCAL a editar; si se omite, se crea una clase nueva.
 * @param fechaInstancia - Al editar una repetición, fecha de la instancia que se tocó.
 */
export function useClaseViewModel(idClase?: number, fechaInstancia?: string) {
  const editando = idClase !== undefined;
  const { usuario } = useAuth();
  const { sincronizar } = useSync();
  const idUsuario = usuario?.idUsuario;

  const [asignaturas, setAsignaturas] = useState<AsignaturaElegible[]>([]);
  const [idAsignatura, setIdAsignatura] = useState<number | null>(null);
  const [dias, setDias] = useState<string[]>(() => [diaDeHoy()]);
  const [horaInicio, setHoraInicioEstado] = useState(() => hora(7));
  const [horaFin, setHoraFinEstado] = useState(() => hora(8));
  // Mientras no se edite la hora de fin a mano, sigue a la de inicio (una hora después).
  const finEditado = useRef(false);
  const [repeticion, setRepeticion] = useState<Repeticion>("Semanal");
  const [fechaBase, setFechaBase] = useState(() => fechaATexto(new Date()));
  const [aula, setAula] = useState("");
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [original, setOriginal] = useState<FilaClase | null>(null);
  // Al editar: la asignatura que ya tenía, aunque sea de otro semestre (solo para mostrarla).
  const [idAsignaturaOriginal, setIdAsignaturaOriginal] = useState<number | null>(null);
  const [asignaturaOriginal, setAsignaturaOriginal] = useState<AsignaturaElegible | null>(null);
  const [asignaturasCargadas, setAsignaturasCargadas] = useState(false);
  const { preguntar, dialogo } = useDialogoOpciones();

  // Las asignaturas se recargan al volver a la pantalla (p. ej. tras crear una asignatura).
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

  // Al editar, rellena el formulario con los datos guardados.
  useEffect(() => {
    if (idClase === undefined) return;
    let activo = true;
    (async () => {
      try {
        const c = await obtenerClasePorId(idClase);
        if (!activo || !c || c.eliminada) return;
        setOriginal(c);
        setIdAsignatura(c.idAsignatura);
        setIdAsignaturaOriginal(c.idAsignatura);
        setDias(c.dias.split(","));
        setHoraInicioEstado(textoAHora(c.horaInicio));
        setHoraFinEstado(textoAHora(c.horaFin));
        // La clase ya tiene su hora de fin: cambiar el inicio no la mueve (salvo que quede inválida).
        finEditado.current = true;
        setRepeticion(c.repeticion);
        // Una instancia de una repetición muestra su propia fecha (no la fecha base de la clase).
        const fechaMostrada =
          esClaseBase(c) && fechaInstancia && textoAFecha(fechaInstancia) ? fechaInstancia : c.fechaBase;
        setFechaBase(textoAFecha(fechaMostrada) ? fechaMostrada : fechaATexto(new Date()));
        setAula(c.aula ?? "");
        setNota(c.nota ?? "");
      } catch (error: any) {
        avisar("Error", error?.message || "No fue posible cargar la clase.");
      }
    })();
    return () => { activo = false; };
  }, [idClase, fechaInstancia]);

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

  /**
   * Cambia la hora de inicio y propone la de fin una hora después. Si la hora de
   * fin ya se editó a mano, solo se mueve cuando deja de ser posterior al inicio.
   */
  const setHoraInicio = (nueva: Date) => {
    setHoraInicioEstado(nueva);
    if (!finEditado.current || horaSQL(horaFin) <= horaSQL(nueva)) {
      setHoraFinEstado(unaHoraDespues(nueva));
    }
  };

  /** Cambia la hora de fin (edición manual: deja de seguir a la de inicio). */
  const setHoraFin = (nueva: Date) => {
    finEditado.current = true;
    setHoraFinEstado(nueva);
  };

  /** Marca o desmarca un día. */
  const alternarDia = (dia: string) =>
    setDias((actuales) =>
      actuales.includes(dia) ? actuales.filter((d) => d !== dia) : [...actuales, dia],
    );

  const guardar = async () => {
    if (idUsuario === undefined) return false;
    if (idAsignatura === null) {
      avisar("Aviso", "Primero crea una asignatura para poder asignarle una clase.");
      return false;
    }
    if (!esFechaValida(fechaBase)) {
      avisar("Aviso", "La fecha no es válida.");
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
      avisar("Aviso", error);
      return false;
    }

    // Una clase repetida pregunta si se edita una sola instancia o todas.
    const repetida = idClase !== undefined && !!original && esClaseRepetida(original);
    let alcance: "una" | "todas" = "todas";
    if (repetida) {
      const nombreAsignatura = asignaturas.find((a) => a.idAsignatura === idAsignatura)?.nombre ?? "La clase";
      const clave = await preguntar(preguntaEditar("clase", nombreAsignatura));
      if (clave === null) return false;
      alcance = clave === OPCION_TODAS ? "todas" : "una";
    }

    try {
      setGuardando(true);
      if (idClase !== undefined) {
        if (repetida && original && alcance === "una" && esClaseBase(original)) {
          await separarInstanciaClaseLocal(idUsuario, idClase, fechaInstancia ?? original.fechaBase, datos);
        } else if (repetida && original && alcance === "todas") {
          // Si no se movió la fecha de la instancia, la repetición conserva su fecha base.
          const fechaSerie =
            esClaseBase(original) && fechaBase === (fechaInstancia ?? original.fechaBase)
              ? original.fechaBase
              : fechaBase;
          await editarSerieClaseLocal(idUsuario, idClase, { ...datos, fechaBase: fechaSerie });
        } else {
          await editarClaseLocal(idUsuario, idClase, datos);
        }
      } else await crearClaseLocal(idUsuario, datos);
      sincronizar();
      avisar("Correcto", editando ? "La clase se actualizó correctamente." : "La clase se guardó correctamente.");
      return true;
    } catch (error: any) {
      avisar("Error", error.message || "No fue posible guardar la clase.");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  /**
   * Elimina la clase tras preguntar: cancelar, o en una clase repetida eliminar
   * una sola instancia o todas. Devuelve `true` si se eliminó algo.
   */
  const eliminar = async (): Promise<boolean> => {
    if (idClase === undefined || idUsuario === undefined) return false;

    const repetida = !!original && esClaseRepetida(original);
    const nombreAsignatura = asignaturas.find((a) => a.idAsignatura === idAsignatura)?.nombre ?? "La clase";
    const clave = await preguntar(preguntaEliminar("clase", nombreAsignatura, repetida));
    if (clave === null) return false;

    try {
      setGuardando(true);
      if (repetida && clave !== OPCION_TODAS) {
        // Una sola instancia: si es la base de la repetición, su fecha deja de mostrarse;
        // si es una instancia suelta, se elimina esa clase.
        if (original && esClaseBase(original)) {
          await excluirInstanciaClaseLocal(idUsuario, idClase, fechaInstancia ?? original.fechaBase);
        } else {
          await eliminarClaseLocal(idUsuario, idClase);
        }
      } else if (repetida) {
        await eliminarSerieClaseLocal(idUsuario, idClase);
      } else {
        await eliminarClaseLocal(idUsuario, idClase);
      }
      sincronizar();
      return true;
    } catch (error: any) {
      avisar("Error", error?.message || "No fue posible eliminar la clase.");
      return false;
    } finally {
      setGuardando(false);
    }
  };

  return {
    editando, eliminar, dialogo, asignaturas, asignaturaSeleccionada, asignaturaDeOtroSemestre, idAsignatura, setIdAsignatura, dias, alternarDia,
    horaInicio, setHoraInicio, horaFin, setHoraFin, repeticion, setRepeticion,
    fechaBase, setFechaBase, aula, setAula, nota, setNota, guardando, guardar,
  };
}
