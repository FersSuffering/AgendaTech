/**
 * Mantiene a la vista el campo de texto que se está escribiendo dentro de un
 * `ScrollView` con teclado.
 *
 * `KeyboardAvoidingView` solo sube el contenido (el botón del pie, por ejemplo);
 * no desplaza el `ScrollView` hasta el campo enfocado. Este hook lo hace: al
 * enfocar un campo, al cambiar el área visible (el teclado se abre o se cierra)
 * y al crecer el contenido (un campo multilínea que suma renglones), desplaza
 * lo mínimo necesario para que el campo se vea completo.
 *
 * Uso:
 * ```tsx
 * const { scrollRef, propsScroll, campo, enfoque } = useScrollAlEnfocar();
 * <ScrollView ref={scrollRef} {...propsScroll}>
 *   <View {...campo("nota")}>
 *     <Campo {...enfoque("nota")} />
 *   </View>
 * </ScrollView>
 * ```
 * El `View` que envuelve al campo debe ser hijo directo del contenido del `ScrollView`.
 */
import { useCallback, useEffect, useRef } from "react";
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
} from "react-native";

/** Espacio (px) que se deja entre el campo y el borde del área visible. */
const MARGEN = 12;

/** Tiempos (ms) en que se revisa tras enfocar: el teclado tarda en terminar de abrirse. */
const REVISIONES = [120, 400];

export function useScrollAlEnfocar() {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const desplazamiento = useRef(0);
  const altoVisible = useRef(0);
  const campos = useRef<Record<string, { y: number; alto: number }>>({});
  const enfocado = useRef<string | null>(null);
  const temporizadores = useRef<ReturnType<typeof setTimeout>[]>([]);

  const limpiarTemporizadores = () => {
    temporizadores.current.forEach(clearTimeout);
    temporizadores.current = [];
  };
  useEffect(() => limpiarTemporizadores, []);

  /** Desplaza lo mínimo para que el campo enfocado quede completo en pantalla. */
  const asegurarVisible = useCallback((animado: boolean) => {
    const nombre = enfocado.current;
    const medida = nombre ? campos.current[nombre] : undefined;
    const visible = altoVisible.current;
    if (!medida || visible === 0) return;

    const arriba = medida.y - MARGEN;
    const abajo = medida.y + medida.alto + MARGEN;
    const actual = desplazamiento.current;

    let destino: number | null = null;
    if (abajo > actual + visible) destino = abajo - visible;
    else if (arriba < actual) destino = arriba;
    if (destino === null) return;

    scrollRef.current?.scrollTo({ y: Math.max(0, destino), animated: animado });
  }, []);

  const propsScroll = {
    scrollEventThrottle: 16,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      desplazamiento.current = e.nativeEvent.contentOffset.y;
    },
    // El área visible cambia cuando el teclado abre o cierra.
    onLayout: (e: LayoutChangeEvent) => {
      altoVisible.current = e.nativeEvent.layout.height;
      asegurarVisible(false);
    },
    // Un campo multilínea crece al escribir: el renglón nuevo debe quedar a la vista.
    onContentSizeChange: () => asegurarVisible(false),
  };

  /** Props del `View` que envuelve al campo: mide su posición dentro del contenido. */
  const campo = (nombre: string) => ({
    onLayout: (e: LayoutChangeEvent) => {
      const { y, height } = e.nativeEvent.layout;
      campos.current[nombre] = { y, alto: height };
    },
  });

  /** Props del campo de texto (`Input` o `Campo`): avisan cuándo se enfoca o se suelta. */
  const enfoque = (nombre: string) => ({
    onFocus: () => {
      enfocado.current = nombre;
      limpiarTemporizadores();
      temporizadores.current = REVISIONES.map((ms) => setTimeout(() => asegurarVisible(true), ms));
    },
    onBlur: () => {
      if (enfocado.current === nombre) enfocado.current = null;
    },
  });

  return { scrollRef, propsScroll, campo, enfoque };
}
