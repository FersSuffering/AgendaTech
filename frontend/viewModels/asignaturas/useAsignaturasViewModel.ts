/**
 * ViewModel de la pantalla "Asignaturas".
 *
 * Administra las asignaturas del SEMESTRE ACTIVO de la agenda activa: lista,
 * modal de crear/editar y la acción de eliminar.
 *
 * Offline First: todo se lee y se escribe en SQLite mediante
 * `asignaturasRepository`; después de cada cambio se solicita una
 * sincronización en segundo plano y, cuando termina, la lista se recarga sola.
 */
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import type { FormularioAsignatura } from "@/components/asignaturas/modalAsignatura";
import {
  colorAsignaturaPorDefecto,
  validarDatosAsignatura,
  type AsignaturaLocal,
} from "@/models/asignatura";
import type { SemestreLocal } from "@/models/semestre";
import { obtenerAgendaActivaLocal } from "@/models/repositories/agendasRepository";
import {
  crearAsignaturaLocal,
  editarAsignaturaLocal,
  eliminarAsignaturaLocal,
  listarAsignaturasLocales,
} from "@/models/repositories/asignaturasRepository";
import {
  garantizarUnSemestreActivo,
  obtenerSemestreActivoLocal,
} from "@/models/repositories/semestresRepository";
import { useAuth } from "@/viewModels/auth/authContext";
import { useSync } from "@/viewModels/sync/syncContext";

/** Formulario vacío para crear una asignatura. */
const formularioVacio = (): FormularioAsignatura => ({
  nombre: "",
  color: colorAsignaturaPorDefecto,
  profesor: "",
  aula: "",
  notas: "",
});

export function useAsignaturasViewModel() {
  const router = useRouter();
  // `?crear=1`: se llega desde el selector de asignatura de un formulario y el modal de crear se abre solo.
  const { crear } = useLocalSearchParams<{ crear?: string }>();
  const crearPendienteRef = useRef(crear === "1");
  const { usuario } = useAuth();
  const { sincronizar, version } = useSync();

  const idUsuario: number | undefined = usuario?.idUsuario;

  const [semestre, setSemestre] = useState<SemestreLocal | null>(null);
  const [asignaturas, setAsignaturas] = useState<AsignaturaLocal[]>([]);
  const [guardando, setGuardando] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [asignaturaEditando, setAsignaturaEditando] =
    useState<AsignaturaLocal | null>(null);
  const [formulario, setFormulario] = useState<FormularioAsignatura>(
    formularioVacio(),
  );

  /**
   * Carga el semestre activo de la agenda activa y sus asignaturas, guardados
   * en el dispositivo. Si el semestre activo no es único, se corrige primero.
   */
  const cargarAsignaturas = useCallback(async () => {
    if (idUsuario === undefined) return;

    try {
      const agenda = await obtenerAgendaActivaLocal(idUsuario);

      if (!agenda) {
        setSemestre(null);
        setAsignaturas([]);
        return;
      }

      if (await garantizarUnSemestreActivo(idUsuario, agenda.idAgenda)) {
        sincronizar();
      }

      const activo = await obtenerSemestreActivoLocal(agenda.idAgenda);

      setSemestre(activo);

      setAsignaturas(
        activo ? await listarAsignaturasLocales(activo.idSemestre) : [],
      );
    } catch (error: any) {
      console.error("Error obteniendo asignaturas:", error);

      Alert.alert(
        "Error",
        error.message || "No fue posible obtener las asignaturas.",
      );
    }
  }, [idUsuario, sincronizar]);

  // Al entrar a la pantalla muestra los datos locales y pide sincronizar.
  useFocusEffect(
    useCallback(() => {
      cargarAsignaturas();
      sincronizar();
    }, [cargarAsignaturas, sincronizar]),
  );

  // Cuando termina una sincronización, recarga con los datos nuevos.
  useEffect(() => {
    if (version > 0) {
      cargarAsignaturas();
    }
  }, [version, cargarAsignaturas]);

  /** Regresa a la pantalla anterior. */
  const regresar = () => router.back();

  /** Cierra el modal y limpia el formulario. */
  const limpiarModal = () => {
    setModalVisible(false);
    setAsignaturaEditando(null);
    setFormulario(formularioVacio());
  };

  /** Cierra el modal, salvo que se esté guardando. */
  const cerrarModal = () => {
    if (guardando) return;
    limpiarModal();
  };

  /** Abre el modal en modo "crear asignatura". */
  const abrirCrear = () => {
    setAsignaturaEditando(null);
    setFormulario(formularioVacio());
    setModalVisible(true);
  };

  // Al llegar con `?crear=1`, abre el modal de crear una vez que se conoce el semestre activo.
  useEffect(() => {
    if (crearPendienteRef.current && semestre) {
      crearPendienteRef.current = false;
      abrirCrear();
    }
  }, [semestre]);

  /**
   * Abre el modal en modo "editar asignatura".
   *
   * @param asignatura - Asignatura que se va a editar.
   */
  const abrirEditar = (asignatura: AsignaturaLocal) => {
    setAsignaturaEditando(asignatura);
    setFormulario({
      nombre: asignatura.nombre,
      color: asignatura.color,
      profesor: asignatura.profesor ?? "",
      aula: asignatura.aula ?? "",
      notas: asignatura.notas ?? "",
    });
    setModalVisible(true);
  };

  /**
   * Cambia un campo del formulario.
   *
   * @param campo - Campo a cambiar.
   * @param valor - Nuevo valor.
   */
  const cambiarCampo = (campo: keyof FormularioAsignatura, valor: string) =>
    setFormulario((actual) => ({ ...actual, [campo]: valor }));

  /**
   * Crea o edita una asignatura según el modo del modal.
   * Valida los datos y guarda el cambio en el dispositivo; el envío al
   * servidor ocurre en segundo plano.
   */
  const guardarAsignatura = async () => {
    const mensajeError = validarDatosAsignatura(formulario);

    if (mensajeError) {
      Alert.alert("Aviso", mensajeError);
      return;
    }

    if (idUsuario === undefined || !semestre) return;

    try {
      setGuardando(true);

      const estabaEditando = Boolean(asignaturaEditando);

      if (asignaturaEditando) {
        await editarAsignaturaLocal(
          idUsuario,
          asignaturaEditando.idAsignatura,
          formulario,
        );
      } else {
        await crearAsignaturaLocal(idUsuario, semestre.idSemestre, formulario);
      }

      limpiarModal();

      await cargarAsignaturas();

      sincronizar();

      Alert.alert(
        "Correcto",
        estabaEditando
          ? "Asignatura actualizada correctamente."
          : "Asignatura creada correctamente.",
      );
    } catch (error: any) {
      console.error("Error guardando asignatura:", error);

      Alert.alert(
        "Error",
        error.message || "No fue posible guardar la asignatura.",
      );
    } finally {
      setGuardando(false);
    }
  };

  /**
   * Pide confirmación y elimina una asignatura con sus clases, tareas y exámenes.
   *
   * @param asignatura - Asignatura que se quiere eliminar.
   */
  const manejarEliminacion = (asignatura: AsignaturaLocal) => {
    Alert.alert(
      "Eliminar asignatura",
      `¿Estás seguro de eliminar "${asignatura.nombre}"? Se borrarán sus clases, tareas y exámenes. Esta acción no se puede deshacer.`,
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
              await eliminarAsignaturaLocal(idUsuario, asignatura.idAsignatura);
              await cargarAsignaturas();
              sincronizar();

              Alert.alert("Correcto", "Asignatura eliminada correctamente.");
            } catch (error: any) {
              console.error("Error eliminando asignatura:", error);

              Alert.alert(
                "Error",
                error.message || "No fue posible eliminar la asignatura.",
              );
            }
          },
        },
      ],
    );
  };

  return {
    semestre,
    asignaturas,
    guardando,
    modalVisible,
    asignaturaEditando,
    formulario,
    cambiarCampo,
    regresar,
    cerrarModal,
    abrirCrear,
    abrirEditar,
    guardarAsignatura,
    manejarEliminacion,
  };
}
