import Campo from "@/components/campo";
import CampoFecha from "@/components/campoFecha";
import ModalFormulario from "@/components/modalFormulario";
import { maxNombreSemestre } from "@/models/semestre";

interface ModalSemestreProps {
  visible: boolean;
  /** `true` si se edita un semestre existente; `false` si se crea uno nuevo. */
  editando: boolean;
  nombre: string;
  fechaInicio: string;
  fechaFin: string;
  guardando: boolean;
  onCambiarNombre: (nombre: string) => void;
  onCambiarFechaInicio: (fecha: string) => void;
  onCambiarFechaFin: (fecha: string) => void;
  onCerrar: () => void;
  onGuardar: () => void;
}

/**
 * Modal para crear o editar un semestre.
 * Muestra nombre, fecha de inicio y fecha de fin, y los botones "Cancelar" y
 * "Crear"/"Guardar".
 */
export default function ModalSemestre({
  visible,
  editando,
  nombre,
  fechaInicio,
  fechaFin,
  guardando,
  onCambiarNombre,
  onCambiarFechaInicio,
  onCambiarFechaFin,
  onCerrar,
  onGuardar,
}: ModalSemestreProps) {
  return (
    <ModalFormulario
      visible={visible}
      titulo={editando ? "Editar Semestre" : "Nuevo Semestre"}
      textoGuardar={editando ? "Guardar" : "Crear"}
      guardando={guardando}
      onCerrar={onCerrar}
      onGuardar={onGuardar}
    >
      <Campo
        label="Nombre del Semestre"
        placeholder="Ej. Semestre 2"
        value={nombre}
        onChangeText={onCambiarNombre}
        maxLength={maxNombreSemestre}
      />

      <CampoFecha
        label="Fecha de Inicio"
        valor={fechaInicio}
        onCambiar={onCambiarFechaInicio}
      />

      <CampoFecha
        label="Fecha de Fin"
        valor={fechaFin}
        onCambiar={onCambiarFechaFin}
      />
    </ModalFormulario>
  );
}
