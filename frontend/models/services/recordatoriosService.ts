/**
 * Servicio de recordatorios (capa Model). Los identificadores son los del SERVIDOR.
 * La creación vive en `agendasService.crearRecordatorio` (cuelga de la agenda).
 */
import { solicitarConSesion } from "./apiConSesion";

/** Datos que el servidor acepta para un recordatorio. */
export interface DatosRecordatorioServidor {
  nombre: string;
  color: string;
  repeticion: string;
  fechaBase: string;
  horaVencimiento: string;
  prioridad: string;
  estado: string;
  archivado: boolean;
  vencido: boolean;
  nota: string | null;
}

/** Cambia todos los datos de un recordatorio (incluido su estado). */
export const editarRecordatorio = (
  idRecordatorio: number,
  datos: DatosRecordatorioServidor,
) =>
  solicitarConSesion(
    `/recordatorios/${idRecordatorio}`,
    "PUT",
    datos,
    "Error al editar el recordatorio.",
  );

/** Elimina un recordatorio. */
export const eliminarRecordatorio = (idRecordatorio: number) =>
  solicitarConSesion(
    `/recordatorios/${idRecordatorio}`,
    "DELETE",
    undefined,
    "Error al eliminar el recordatorio.",
  );
