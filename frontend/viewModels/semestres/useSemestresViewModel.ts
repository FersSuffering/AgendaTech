/**
 * ViewModel de la pantalla "Semestres".
 *
 * Administra los semestres de la AGENDA ACTIVA: lista, modal de crear/editar y
 * las acciones de seleccionar y eliminar.
 *
 * Offline First: todo se lee y se escribe en SQLite mediante
 * `semestresRepository`; después de cada cambio se solicita una sincronización
 * en segundo plano y, cuando termina, la lista se recarga sola.
 */
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import type { Agenda } from "@/models/agenda";
import {
  esSemestreActivo,
  validarDatosSemestre,
  type SemestreLocal,
} from "@/models/semestre";
import { obtenerAgendaActivaLocal } from "@/models/repositories/agendasRepository";
import {
  crearSemestreLocal,
  editarSemestreLocal,
  eliminarSemestreLocal,
  garantizarUnSemestreActivo,
  listarSemestresLocales,
  seleccionarSemestreLocal,
} from "@/models/repositories/semestresRepository";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";
import { fechaATexto, sumarMeses } from "@/utils/fechas";

/** Fechas que se proponen al crear un semestre: hoy y seis meses después. */
const fechasPorDefecto = () => {
  const hoy = new Date();

  return {
    inicio: fechaATexto(hoy),
    fin: fechaATexto(sumarMeses(hoy, 6)),
  };
};

export function useSemestresViewModel() {
  const router = useRouter();
  const { usuario } = useAuth();
  const { sincronizar, version } = useSync();

  const idUsuario: number | undefined = usuario?.idUsuario;

  const [agenda, setAgenda] = useState<Agenda | null>(null);
  const [semestres, setSemestres] = useState<SemestreLocal[]>([]);
  const [guardando, setGuardando] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [semestreEditando, setSemestreEditando] =
    useState<SemestreLocal | null>(null);
  const [nombre, setNombre] = useState("");
  const [fechaInicio, setFechaInicio] = useState(fechasPorDefecto().inicio);
  const [fechaFin, setFechaFin] = useState(fechasPorDefecto().fin);

  /**
   * Carga la agenda activa y sus semestres guardados en el dispositivo.
   * Garantiza que exista exactamente un semestre activo: si no es así,
   * corrige el estado, lo encola para el servidor y vuelve a leer.
   */
  const cargarSemestres = useCallback(async () => {
    if (idUsuario === undefined) return;

    try {
      const activa = await obtenerAgendaActivaLocal(idUsuario);

      setAgenda(activa);

      if (!activa) {
        setSemestres([]);
        return;
      }

      let resultado = await listarSemestresLocales(activa.idAgenda);

      if (await garantizarUnSemestreActivo(idUsuario, activa.idAgenda)) {
        resultado = await listarSemestresLocales(activa.idAgenda);
        sincronizar();
      }

      setSemestres(resultado);
    } catch (error: any) {
      console.error("Error obteniendo semestres:", error);

      Alert.alert(
        "Error",
        error.message || "No fue posible obtener los semestres.",
      );
    }
  }, [idUsuario, sincronizar]);

  // Al entrar a la pantalla muestra los datos locales y pide sincronizar.
  useFocusEffect(
    useCallback(() => {
      cargarSemestres();
      sincronizar();
    }, [cargarSemestres, sincronizar]),
  );

  // Cuando termina una sincronización, recarga con los datos nuevos.
  useEffect(() => {
    if (version > 0) {
      cargarSemestres();
    }
  }, [version, cargarSemestres]);

  /** Semestres ordenados con el activo primero. */
  const semestresOrdenados = [...semestres].sort(
    (a, b) => Number(esSemestreActivo(b)) - Number(esSemestreActivo(a)),
  );

  /** Regresa a la pantalla anterior. */
  const regresar = () => router.back();

  /** Cierra el modal y deja el formulario en sus valores iniciales. */
  const limpiarModal = () => {
    const fechas = fechasPorDefecto();

    setModalVisible(false);
    setSemestreEditando(null);
    setNombre("");
    setFechaInicio(fechas.inicio);
    setFechaFin(fechas.fin);
  };

  /** Cierra el modal, salvo que se esté guardando. */
  const cerrarModal = () => {
    if (guardando) return;
    limpiarModal();
  };

  /** Abre el modal en modo "crear semestre". */
  const abrirCrear = () => {
    const fechas = fechasPorDefecto();

    setSemestreEditando(null);
    setNombre("");
    setFechaInicio(fechas.inicio);
    setFechaFin(fechas.fin);
    setModalVisible(true);
  };

  /**
   * Abre el modal en modo "editar semestre".
   *
   * @param semestre - Semestre que se va a editar.
   */
  const abrirEditar = (semestre: SemestreLocal) => {
    setSemestreEditando(semestre);
    setNombre(semestre.nombre);
    setFechaInicio(semestre.fechaInicio);
    setFechaFin(semestre.fechaFin);
    setModalVisible(true);
  };

  /**
   * Crea o edita un semestre según el modo del modal.
   * Valida los datos y guarda el cambio en el dispositivo; el envío al
   * servidor ocurre en segundo plano.
   */
  const guardarSemestre = async () => {
    const datos = { nombre: nombre.trim(), fechaInicio, fechaFin };
    const mensajeError = validarDatosSemestre(datos);

    if (mensajeError) {
      Alert.alert("Aviso", mensajeError);
      return;
    }

    if (idUsuario === undefined || !agenda) return;

    try {
      setGuardando(true);

      const estabaEditando = Boolean(semestreEditando);

      if (semestreEditando) {
        await editarSemestreLocal(
          idUsuario,
          semestreEditando.idSemestre,
          datos,
        );
      } else {
        await crearSemestreLocal(idUsuario, agenda.idAgenda, datos);
      }

      limpiarModal();

      await cargarSemestres();

      sincronizar();

      Alert.alert(
        "Correcto",
        estabaEditando
          ? "Semestre actualizado correctamente."
          : "Semestre creado correctamente.",
      );
    } catch (error: any) {
      console.error("Error guardando semestre:", error);

      Alert.alert(
        "Error",
        error.message || "No fue posible guardar el semestre.",
      );
    } finally {
      setGuardando(false);
    }
  };

  /**
   * Pide confirmación y marca un semestre como el activo.
   * No hace nada si el semestre ya es el activo.
   *
   * @param semestre - Semestre que se quiere seleccionar.
   */
  const manejarSeleccion = (semestre: SemestreLocal) => {
    if (esSemestreActivo(semestre)) return;

    Alert.alert(
      "Seleccionar semestre",
      `¿Deseas seleccionar "${semestre.nombre}" como tu semestre activo?`,
      [
        {
          text: "Cancelar",
          style: "cancel",
        },
        {
          text: "Seleccionar",
          onPress: async () => {
            if (idUsuario === undefined) return;

            try {
              await seleccionarSemestreLocal(idUsuario, semestre.idSemestre);
              await cargarSemestres();
              sincronizar();

              Alert.alert(
                "Correcto",
                `"${semestre.nombre}" ahora es tu semestre activo.`,
              );
            } catch (error: any) {
              console.error("Error seleccionando semestre:", error);

              Alert.alert(
                "Error",
                error.message || "No fue posible seleccionar el semestre.",
              );
            }
          },
        },
      ],
    );
  };

  /**
   * Pide confirmación y elimina un semestre con todo lo que contiene.
   * Siempre debe quedar al menos un semestre. Si se elimina el activo, el
   * más reciente de los que quedan pasa a ser el activo.
   *
   * @param semestre - Semestre que se quiere eliminar.
   */
  const manejarEliminacion = (semestre: SemestreLocal) => {
    if (semestres.length <= 1) {
      Alert.alert(
        "No es posible eliminar",
        "Debes conservar al menos un semestre.",
      );
      return;
    }

    const activo = esSemestreActivo(semestre);

    Alert.alert(
      "Eliminar semestre",
      activo
        ? `¿Deseas eliminar "${semestre.nombre}"? Se borrarán sus asignaturas, clases, tareas y exámenes, y otro semestre pasará a ser el activo.`
        : `¿Estás seguro de eliminar "${semestre.nombre}"? Se borrarán sus asignaturas, clases, tareas y exámenes. Esta acción no se puede deshacer.`,
      [
        {
          text: "Cancelar",
          style: "cancel",
        },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            if (idUsuario === undefined) return;

            try {
              await eliminarSemestreLocal(idUsuario, semestre.idSemestre);
              await cargarSemestres();
              sincronizar();

              Alert.alert("Correcto", "Semestre eliminado correctamente.");
            } catch (error: any) {
              console.error("Error eliminando semestre:", error);

              Alert.alert(
                "Error",
                error.message || "No fue posible eliminar el semestre.",
              );
            }
          },
        },
      ],
    );
  };

  return {
    agenda,
    semestresOrdenados,
    guardando,
    modalVisible,
    semestreEditando,
    nombre,
    setNombre,
    fechaInicio,
    setFechaInicio,
    fechaFin,
    setFechaFin,
    regresar,
    cerrarModal,
    abrirCrear,
    abrirEditar,
    guardarSemestre,
    manejarSeleccion,
    manejarEliminacion,
  };
}
