/**
 * Hook para preguntar al usuario con un diálogo de opciones y esperar su
 * respuesta como una promesa. Quien lo usa debe pintar `dialogo` en su vista.
 *
 *   const { preguntar, dialogo } = useDialogoOpciones();
 *   const alcance = await preguntar({ titulo, opciones });  // clave elegida o null
 */
import React, { useCallback, useRef, useState } from "react";
import DialogoOpciones, { type OpcionDialogo } from "@/components/dialogoOpciones";

export interface PreguntaDialogo {
  titulo: string;
  mensaje?: string;
  opciones: OpcionDialogo[];
}

export const OPCION_UNA = "una";
export const OPCION_DIA = "dia";
export const OPCION_TODAS = "todas";

/**
 * Opciones para eliminar (en rojo). En un elemento repetido: solo esa instancia,
 * (si `dia` se indica, p. ej. "los martes") todas las de ese día, o todas.
 */
export const preguntaEliminar = (
  nombreElemento: string,
  nombre: string,
  repetido: boolean,
  dia?: string,
): PreguntaDialogo =>
  repetido
    ? {
        titulo: `Eliminar ${nombreElemento}`,
        mensaje: `"${nombre}" se repite. ¿Qué quieres eliminar?`,
        opciones: [
          { clave: OPCION_UNA, texto: "Eliminar solo esta instancia", peligro: true },
          ...(dia ? [{ clave: OPCION_DIA, texto: `Eliminar todos ${dia}`, peligro: true }] : []),
          { clave: OPCION_TODAS, texto: "Eliminar todas las instancias", peligro: true },
        ],
      }
    : {
        titulo: `Eliminar ${nombreElemento}`,
        mensaje: `¿Eliminar "${nombre}"? Esta acción no se puede deshacer.`,
        opciones: [{ clave: OPCION_UNA, texto: "Eliminar", peligro: true }],
      };

/**
 * Opciones para editar un elemento repetido: solo esa instancia, (si `dia` se
 * indica, p. ej. "los martes") todas las de ese día, o todas.
 */
export const preguntaEditar = (nombreElemento: string, nombre: string, dia?: string): PreguntaDialogo => ({
  titulo: `Editar ${nombreElemento}`,
  mensaje: `"${nombre}" se repite. ¿Qué quieres editar?`,
  opciones: [
    { clave: OPCION_UNA, texto: "Editar solo esta instancia" },
    ...(dia ? [{ clave: OPCION_DIA, texto: `Editar todos ${dia}` }] : []),
    { clave: OPCION_TODAS, texto: "Editar todas las instancias" },
  ],
});

export function useDialogoOpciones() {
  const [pregunta, setPregunta] = useState<PreguntaDialogo | null>(null);
  const resolverRef = useRef<((clave: string | null) => void) | null>(null);

  const cerrar = useCallback((clave: string | null) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setPregunta(null);
    resolver?.(clave);
  }, []);

  const preguntar = useCallback(
    (nueva: PreguntaDialogo) =>
      new Promise<string | null>((resolver) => {
        resolverRef.current?.(null);
        resolverRef.current = resolver;
        setPregunta(nueva);
      }),
    [],
  );

  const dialogo = (
    <DialogoOpciones
      visible={pregunta !== null}
      titulo={pregunta?.titulo ?? ""}
      mensaje={pregunta?.mensaje}
      opciones={pregunta?.opciones ?? []}
      onElegir={cerrar}
      onCancelar={() => cerrar(null)}
    />
  );

  return { preguntar, dialogo };
}
