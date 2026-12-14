/**
 * Carga de los elementos de la agenda activa (recordatorios, tareas y exámenes)
 * como una lista uniforme. La usan la pestaña Agenda y el tablero de Inicio.
 */
import { armarElementosAgenda, type ElementoAgenda } from "@/models/elementoAgenda";
import { listarExamenesLocales } from "@/models/repositories/examenesRepository";
import { listarRecordatoriosLocales, obtenerLimiteRepeticion } from "@/models/repositories/recordatoriosRepository";
import { listarTareasLocales } from "@/models/repositories/tareasRepository";
import { fechaATexto, sumarMeses } from "@/utils/fechas";

/** Elementos de la agenda activa, ordenados por fecha y hora. */
export const listarElementosAgendaLocales = async (idUsuario: number): Promise<ElementoAgenda[]> => {
  const [recordatorios, tareas, examenes, limite] = await Promise.all([
    listarRecordatoriosLocales(idUsuario),
    listarTareasLocales(idUsuario),
    listarExamenesLocales(idUsuario),
    obtenerLimiteRepeticion(idUsuario),
  ]);
  // Las repeticiones se muestran hasta el fin del semestre activo.
  const hasta = limite ?? fechaATexto(sumarMeses(new Date(), 6));

  return armarElementosAgenda(recordatorios, tareas, examenes, hasta);
};
