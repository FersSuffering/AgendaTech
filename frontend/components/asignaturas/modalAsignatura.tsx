import Campo from "@/components/campo";
import ModalFormulario from "@/components/modalFormulario";
import SelectorColor from "@/components/selectorColor";
import {
  coloresAsignatura,
  maxAula,
  maxNombreAsignatura,
  maxNotas,
  maxProfesor,
} from "@/models/asignatura";
import { StyleSheet } from "react-native";

/** Valores de los campos del formulario de asignatura. */
export interface FormularioAsignatura {
  nombre: string;
  color: string;
  profesor: string;
  aula: string;
  notas: string;
}

interface ModalAsignaturaProps {
  visible: boolean;
  /** `true` si se edita una asignatura existente; `false` si se crea una nueva. */
  editando: boolean;
  formulario: FormularioAsignatura;
  guardando: boolean;
  /** Cambia un campo del formulario. */
  onCambiarCampo: (campo: keyof FormularioAsignatura, valor: string) => void;
  onCerrar: () => void;
  onGuardar: () => void;
}

/**
 * Modal para crear o editar una asignatura.
 * Muestra nombre, color, profesor, aula y notas, y los botones "Cancelar" y
 * "Crear"/"Guardar".
 */
export default function ModalAsignatura({
  visible,
  editando,
  formulario,
  guardando,
  onCambiarCampo,
  onCerrar,
  onGuardar,
}: ModalAsignaturaProps) {
  return (
    <ModalFormulario
      visible={visible}
      titulo={editando ? "Editar Asignatura" : "Nueva Asignatura"}
      textoGuardar={editando ? "Guardar" : "Crear"}
      guardando={guardando}
      onCerrar={onCerrar}
      onGuardar={onGuardar}
    >
      <Campo
        label="Nombre de la Asignatura"
        placeholder="Ej. Cálculo Diferencial"
        value={formulario.nombre}
        onChangeText={(valor) => onCambiarCampo("nombre", valor)}
        maxLength={maxNombreAsignatura}
      />

      <SelectorColor
        label="Color"
        valor={formulario.color}
        colores={coloresAsignatura}
        onCambiar={(color) => onCambiarCampo("color", color)}
      />

      <Campo
        label="Profesor (opcional)"
        placeholder="Ej. Ana López"
        value={formulario.profesor}
        onChangeText={(valor) => onCambiarCampo("profesor", valor)}
        maxLength={maxProfesor}
      />

      <Campo
        label="Aula (opcional)"
        placeholder="Ej. Edificio B, 204"
        value={formulario.aula}
        onChangeText={(valor) => onCambiarCampo("aula", valor)}
        maxLength={maxAula}
      />

      <Campo
        label="Notas (opcional)"
        placeholder="Escribe una nota"
        value={formulario.notas}
        onChangeText={(valor) => onCambiarCampo("notas", valor)}
        maxLength={maxNotas}
        multiline
        textStyle={styles.textoNotas}
      />
    </ModalFormulario>
  );
}

const styles = StyleSheet.create({
  textoNotas: {
    minHeight: 70,
    textAlignVertical: "top",
  },
});
