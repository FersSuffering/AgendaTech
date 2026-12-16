import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";

/**
 * Abre el reloj nativo de Android (diálogo del sistema) y avisa la hora elegida.
 *
 * En Android se usa la API imperativa del selector en lugar del componente: con
 * el componente, al aceptar se cambia el valor, el diálogo se vuelve a abrir
 * solo y parpadea sin cerrarse. Con esta función el diálogo se abre una vez y se
 * cierra al aceptar o cancelar. Solo se llama en Android; en iPhone se sigue
 * usando el componente con el reloj desplegado.
 *
 * @param valor - Hora con la que se abre el selector.
 * @param alElegir - Se ejecuta solo si el usuario acepta la hora.
 */
export const abrirSelectorHoraAndroid = (valor: Date, alElegir: (hora: Date) => void): void => {
  DateTimePickerAndroid.open({
    value: valor,
    mode: "time",
    is24Hour: false,
    onValueChange: (_evento, hora) => alElegir(hora),
  });
};
