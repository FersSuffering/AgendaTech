/**
 * Configuración de fechas en español para el `Datepicker` de UI Kitten.
 * Las semanas empiezan en lunes y el formato visible es DD/MM/AAAA.
 */
import { NativeDateService } from "@ui-kitten/components";

/** Nombres de días y meses en español. */
const i18n = {
  dayNames: {
    short: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"],
    long: [
      "Domingo",
      "Lunes",
      "Martes",
      "Miércoles",
      "Jueves",
      "Viernes",
      "Sábado",
    ],
  },
  monthNames: {
    short: [
      "Ene",
      "Feb",
      "Mar",
      "Abr",
      "May",
      "Jun",
      "Jul",
      "Ago",
      "Sep",
      "Oct",
      "Nov",
      "Dic",
    ],
    long: [
      "Enero",
      "Febrero",
      "Marzo",
      "Abril",
      "Mayo",
      "Junio",
      "Julio",
      "Agosto",
      "Septiembre",
      "Octubre",
      "Noviembre",
      "Diciembre",
    ],
  },
};

/** Servicio de fechas en español, compartido por todos los selectores. */
export const servicioFechas = new NativeDateService("es", {
  i18n,
  startDayOfWeek: 1,
  format: "DD/MM/YYYY",
});
