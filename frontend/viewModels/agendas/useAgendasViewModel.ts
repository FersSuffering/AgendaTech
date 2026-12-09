/**
 * ViewModel de la pantalla "Mis Agendas".
 *
 * Administra la lista de agendas, el modal de crear/editar y las acciones de
 * seleccionar y eliminar.
 *
 * Offline First: todo se lee y se escribe en SQLite mediante
 * `agendasRepository`, así que la pantalla responde al instante y funciona sin
 * conexión. Después de cada cambio se solicita una sincronización en segundo
 * plano; cuando termina, la lista se recarga sola.
 */
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert } from "react-native";
import {
  esAgendaActiva,
  ordenarAgendasActivaPrimero,
  type Agenda,
} from "@/models/agenda";
import {
  crearAgendaLocal,
  editarAgendaLocal,
  eliminarAgendaLocal,
  garantizarUnaAgendaActiva,
  listarAgendasLocales,
  seleccionarAgendaLocal,
} from "@/models/repositories/agendasRepository";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

export function useAgendasViewModel() {
  const router = useRouter();
  const { usuario } = useAuth();
  const { sincronizar, version } = useSync();

  const idUsuario: number | undefined = usuario?.idUsuario;

  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [guardando, setGuardando] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [agendaEditando, setAgendaEditando] = useState<Agenda | null>(null);
  const [nombre, setNombre] = useState("");

  /**
   * Carga las agendas guardadas en el dispositivo.
   * Garantiza que exista exactamente una agenda activa: si no es así,
   * selecciona la primera activa (o la primera de la lista), lo encola para
   * el servidor y vuelve a leer.
   */
  const cargarAgendas = useCallback(async () => {
    if (idUsuario === undefined) return;

    try {
      let resultado = await listarAgendasLocales(idUsuario);

      if (await garantizarUnaAgendaActiva(idUsuario)) {
        resultado = await listarAgendasLocales(idUsuario);
        sincronizar();
      }

      setAgendas(resultado);
    } catch (error: any) {
      console.error("Error obteniendo agendas:", error);

      Alert.alert(
        "Error",
        error.message || "No fue posible obtener las agendas.",
      );
    }
  }, [idUsuario, sincronizar]);

  // Al entrar a la pantalla (o regresar a ella) muestra los datos locales al
  // instante y pide una sincronización en segundo plano.
  useFocusEffect(
    useCallback(() => {
      cargarAgendas();
      sincronizar();
    }, [cargarAgendas, sincronizar]),
  );

  // Cuando termina una sincronización, recarga la lista con los datos nuevos.
  useEffect(() => {
    if (version > 0) {
      cargarAgendas();
    }
  }, [version, cargarAgendas]);

  /** Agendas ordenadas con la activa primero. */
  const agendasOrdenadas = ordenarAgendasActivaPrimero(agendas);

  /** Regresa a la pantalla anterior. */
  const regresar = () => router.back();

  /** Cierra el modal y limpia sus datos. */
  const limpiarModal = () => {
    setModalVisible(false);
    setAgendaEditando(null);
    setNombre("");
  };

  /** Cierra el modal, salvo que se esté guardando. */
  const cerrarModal = () => {
    if (guardando) return;
    limpiarModal();
  };

  /** Abre el modal en modo "crear agenda". */
  const abrirCrear = () => {
    setAgendaEditando(null);
    setNombre("");
    setModalVisible(true);
  };

  /**
   * Abre el modal en modo "editar agenda".
   *
   * @param agenda - Agenda que se va a editar.
   */
  const abrirEditar = (agenda: Agenda) => {
    setAgendaEditando(agenda);
    setNombre(agenda.nombre);
    setModalVisible(true);
  };

  /**
   * Crea o edita una agenda según el modo del modal.
   * Valida el nombre y guarda el cambio en el dispositivo. Al crear, si no
   * existe ninguna activa, selecciona la nueva. El envío al servidor ocurre en
   * segundo plano.
   */
  const guardarAgenda = async () => {
    const nombreLimpio = nombre.trim();

    if (!nombreLimpio) {
      Alert.alert("Aviso", "Ingresa el nombre de la agenda.");
      return;
    }

    if (nombreLimpio.length > 100) {
      Alert.alert("Aviso", "El nombre no puede superar los 100 caracteres.");
      return;
    }

    if (idUsuario === undefined) return;

    try {
      setGuardando(true);

      const estabaEditando = Boolean(agendaEditando);

      if (agendaEditando) {
        await editarAgendaLocal(
          idUsuario,
          agendaEditando.idAgenda,
          nombreLimpio,
        );
      } else {
        await crearAgendaLocal(idUsuario, nombreLimpio);
        await garantizarUnaAgendaActiva(idUsuario);
      }

      limpiarModal();

      await cargarAgendas();

      sincronizar();

      Alert.alert(
        "Correcto",
        estabaEditando
          ? "Agenda actualizada correctamente."
          : "Agenda creada correctamente.",
      );
    } catch (error: any) {
      console.error("Error guardando agenda:", error);

      Alert.alert(
        "Error",
        error.message || "No fue posible guardar la agenda.",
      );
    } finally {
      setGuardando(false);
    }
  };

  /**
   * Pide confirmación y marca una agenda como la activa.
   * No hace nada si la agenda ya es la activa.
   *
   * @param agenda - Agenda que se quiere seleccionar.
   */
  const manejarSeleccion = (agenda: Agenda) => {
    if (esAgendaActiva(agenda)) return;

    Alert.alert(
      "Seleccionar agenda",
      `¿Deseas seleccionar "${agenda.nombre}" como tu agenda activa?`,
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
              await seleccionarAgendaLocal(idUsuario, agenda.idAgenda);
              await cargarAgendas();
              sincronizar();

              Alert.alert(
                "Correcto",
                `"${agenda.nombre}" ahora es tu agenda activa.`,
              );
            } catch (error: any) {
              console.error("Error seleccionando agenda:", error);

              Alert.alert(
                "Error",
                error.message || "No fue posible seleccionar la agenda.",
              );
            }
          },
        },
      ],
    );
  };

  /**
   * Pide confirmación y elimina una agenda.
   * Siempre debe quedar al menos una agenda. Si se elimina la activa,
   * otra agenda pasa a ser la activa.
   *
   * @param agenda - Agenda que se quiere eliminar.
   */
  const manejarEliminacion = (agenda: Agenda) => {
    if (agendas.length <= 1) {
      Alert.alert(
        "No es posible eliminar",
        "Debes conservar al menos una agenda activa.",
      );
      return;
    }

    const activa = esAgendaActiva(agenda);

    const agendaReemplazo = agendas.find(
      (item) => item.idAgenda !== agenda.idAgenda,
    );

    if (!agendaReemplazo) return;

    Alert.alert(
      "Eliminar agenda",
      activa
        ? `¿Deseas eliminar "${agenda.nombre}"? "${agendaReemplazo.nombre}" será tu nueva agenda activa.`
        : `¿Estás seguro de eliminar "${agenda.nombre}"? Esta acción no se puede deshacer.`,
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
              if (activa) {
                await seleccionarAgendaLocal(
                  idUsuario,
                  agendaReemplazo.idAgenda,
                );
              }

              await eliminarAgendaLocal(idUsuario, agenda.idAgenda);
              await cargarAgendas();
              sincronizar();

              Alert.alert(
                "Correcto",
                activa
                  ? `Agenda eliminada. "${agendaReemplazo.nombre}" ahora es tu agenda activa.`
                  : "Agenda eliminada correctamente.",
              );
            } catch (error: any) {
              console.error("Error eliminando agenda:", error);

              Alert.alert(
                "Error",
                error.message || "No fue posible eliminar la agenda.",
              );
            }
          },
        },
      ],
    );
  };

  return {
    agendasOrdenadas,
    guardando,
    modalVisible,
    agendaEditando,
    nombre,
    setNombre,
    regresar,
    cerrarModal,
    abrirCrear,
    abrirEditar,
    guardarAgenda,
    manejarSeleccion,
    manejarEliminacion,
  };
}
