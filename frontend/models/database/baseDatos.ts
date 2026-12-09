/**
 * Conexión a la base de datos local (SQLite con `expo-sqlite`).
 *
 * Abre la base una sola vez, aplica las migraciones pendientes y ofrece una
 * función para ejecutar las escrituras de una en una (en serie).
 */
import * as SQLite from "expo-sqlite";
import { migraciones, versionEsquemaActual } from "./esquemaLocal";

/** Nombre del archivo de la base de datos en el dispositivo. */
const nombreBaseDatos = "agendatech.db";

/** Conexión compartida (se crea la primera vez que se necesita). */
let promesaBaseDatos: Promise<SQLite.SQLiteDatabase> | null = null;

/** Cadena de tareas de escritura; cada una espera a que termine la anterior. */
let cadenaEscrituras: Promise<unknown> = Promise.resolve();

/**
 * Aplica las migraciones que falten, según `PRAGMA user_version`.
 *
 * @param baseDatos - Conexión abierta.
 */
const aplicarMigraciones = async (baseDatos: SQLite.SQLiteDatabase) => {
  const fila = await baseDatos.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );

  let version = fila?.user_version ?? 0;

  while (version < versionEsquemaActual) {
    const siguiente = version + 1;

    await baseDatos.withTransactionAsync(async () => {
      await baseDatos.execAsync(migraciones[siguiente]);
      await baseDatos.execAsync(`PRAGMA user_version = ${siguiente}`);
    });

    version = siguiente;
  }
};

/**
 * Abre la base de datos y la deja lista para usar.
 *
 * @returns Conexión con el esquema actualizado.
 */
const abrirBaseDatos = async () => {
  const baseDatos = await SQLite.openDatabaseAsync(nombreBaseDatos);

  await baseDatos.execAsync("PRAGMA journal_mode = WAL;");
  // Necesario para que los borrados en cascada (agenda -> semestre -> ...)
  // funcionen: SQLite no aplica las llaves foráneas si no se activa por conexión.
  await baseDatos.execAsync("PRAGMA foreign_keys = ON;");
  await aplicarMigraciones(baseDatos);

  return baseDatos;
};

/**
 * Devuelve la conexión compartida a la base de datos, abriéndola y migrándola
 * la primera vez. Si la apertura falla, el siguiente intento vuelve a abrirla.
 *
 * @returns Conexión lista para usar.
 */
export const obtenerBaseDatos = (): Promise<SQLite.SQLiteDatabase> => {
  if (!promesaBaseDatos) {
    promesaBaseDatos = abrirBaseDatos().catch((error) => {
      promesaBaseDatos = null;
      throw error;
    });
  }

  return promesaBaseDatos;
};

/**
 * Ejecuta una tarea de escritura cuando terminen las anteriores.
 * Evita que dos transacciones se mezclen sobre la misma conexión.
 *
 * @param tarea - Función asíncrona que escribe en la base de datos.
 * @returns El resultado de la tarea.
 */
export const ejecutarEnSerie = <T>(tarea: () => Promise<T>): Promise<T> => {
  const resultado = cadenaEscrituras.then(tarea, tarea);
  cadenaEscrituras = resultado.catch(() => undefined);
  return resultado;
};

/** Tipo de la conexión, para los repositorios. */
export type BaseDatos = SQLite.SQLiteDatabase;
