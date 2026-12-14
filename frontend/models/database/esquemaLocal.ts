/**
 * Esquema de la base de datos local (SQLite).
 *
 * Refleja en el dispositivo las tablas del servidor que la app usa
 * (agenda, semestre, asignatura, clase, tarea, examen, recordatorio) más las
 * tablas propias de la arquitectura Offline First:
 *
 * - `sesion`: copia del perfil del usuario para reabrir la app sin conexión.
 *   Nunca guarda la contraseña ni su hash.
 * - `agenda`, `semestre`, `asignatura`, `clase`, `tarea`, `examen` y
 *   `recordatorio`: espejo local de las tablas del servidor. Cada una tiene un
 *   identificador LOCAL (estable para la interfaz) e `idServidor`, el
 *   identificador de MySQL, que queda en `NULL` hasta que el registro creado
 *   sin conexión se sincroniza. `eliminada` oculta un registro mientras el
 *   servidor confirma su eliminación.
 * - `colaSincronizacion`: operaciones hechas sin conexión pendientes de enviar,
 *   en el orden en que ocurrieron. Cada una indica entidad, acción e id local.
 *
 * Horario y calendario NO tienen tabla (igual que en el servidor):
 * - Horario de un semestre = las clases de las asignaturas de ese semestre.
 * - Calendario de una agenda = clases, tareas, exámenes y recordatorios de esa
 *   agenda, calculados con consultas y expandiendo sus repeticiones en código.
 *
 * Las relaciones usan los identificadores LOCALES y borran en cascada, igual
 * que el servidor (requiere `PRAGMA foreign_keys = ON`, ver `baseDatos.ts`).
 *
 * Reglas que esta base NO impone y deben cuidar los repositorios:
 * - Un solo semestre (o agenda) activo y siempre al menos uno: al sincronizar
 *   con el servidor hay estados intermedios con dos activos, y un índice único
 *   haría fallar la reconciliación.
 * - Nombres únicos sin distinguir acentos (MySQL los trata como iguales,
 *   SQLite solo ignora mayúsculas): conviene normalizar el nombre antes de
 *   guardarlo.
 * - `horaFin` por defecto una hora después de `horaInicio`.
 *
 * Formatos: fechas `YYYY-MM-DD`, horas `HH:MM:SS`, días de clase en texto
 * ASCII separado por comas, en orden de semana y sin repetir
 * (`Lunes,Miercoles`; igual que el `SET` del servidor).
 */

/** Versión actual del esquema; se guarda en `PRAGMA user_version`. */
export const versionEsquemaActual = 10;

/** Días de la semana válidos para una clase (versión 2 del esquema; no editar). */
const diasSemanaV2 = [
  "Lunes",
  "Martes",
  "Miercoles",
  "Jueves",
  "Viernes",
  "Sabado",
  "Domingo",
];

/** Quita todos los nombres de día válidos: debe quedar solo comas. */
const sinNombresDeDiaV2 = diasSemanaV2.reduce(
  (expresion, dia) => `replace(${expresion}, '${dia}', '')`,
  "dias",
);

/** Cada día aparece como máximo una vez. */
const sinDiasRepetidosV2 = diasSemanaV2
  .map(
    (dia) =>
      `(length(dias) - length(replace(dias, '${dia}', ''))) <= ${dia.length}`,
  )
  .join(" AND ");

const patronFecha = "[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]";
const patronHora = "[0-2][0-9]:[0-5][0-9]:[0-5][0-9]";
const valoresRepeticion = "'Nula', 'Diaria', 'Semanal', 'Mensual', 'Semestral', 'Anual'";
const valoresPrioridad = "'Alta', 'Media', 'Baja', 'Nula'";
const valoresEstadoV1 = "'Pendiente', 'Hecho', 'Archivado'";
const valoresEstado = "'Pendiente', 'Hecho'";

/**
 * Sentencias de cada versión del esquema. La clave es la versión a la que se
 * llega al ejecutarlas. Para cambiar el esquema en el futuro, se agrega una
 * versión nueva (nunca se edita una ya publicada).
 */
export const migraciones: Record<number, string> = {
  1: `
    CREATE TABLE IF NOT EXISTS sesion (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      idUsuario INTEGER NOT NULL,
      correo TEXT NOT NULL,
      nombre TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'Usuario'
        CHECK (tipo IN ('Administrador', 'Usuario'))
    );

    CREATE TABLE IF NOT EXISTS agenda (
      idAgenda INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idUsuario INTEGER NOT NULL,
      nombre TEXT NOT NULL COLLATE NOCASE,
      estatus INTEGER NOT NULL DEFAULT 0 CHECK (estatus IN (0, 1)),
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS ux_agenda_usuario_nombre
      ON agenda (idUsuario, nombre)
      WHERE eliminada = 0;

    CREATE TABLE IF NOT EXISTS colaSincronizacion (
      idOperacion INTEGER PRIMARY KEY AUTOINCREMENT,
      idUsuario INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN (
        'crearAgenda', 'editarAgenda', 'seleccionarAgenda', 'eliminarAgenda'
      )),
      idAgenda INTEGER NOT NULL,
      nombre TEXT,
      intentos INTEGER NOT NULL DEFAULT 0,
      ultimoError TEXT,
      creadaEn TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS ix_cola_usuario
      ON colaSincronizacion (idUsuario, idOperacion);
  `,

  /*
   * Versión 2: semestres, asignaturas, clases, tareas, exámenes y
   * recordatorios. La tabla `agenda` no cambia. Los nombres de columna de
   * fecha coinciden con los del servidor (`fechaBase` en clase y recordatorio).
   */
  2: `
    CREATE TABLE IF NOT EXISTS semestre (
      idSemestre INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAgenda INTEGER NOT NULL
        REFERENCES agenda (idAgenda) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL COLLATE NOCASE,
      estatus INTEGER NOT NULL DEFAULT 0 CHECK (estatus IN (0, 1)),
      fechaInicio TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaInicio GLOB '${patronFecha}'),
      fechaFin TEXT NOT NULL DEFAULT (date('now', 'localtime', '+6 months'))
        CHECK (fechaFin GLOB '${patronFecha}'),
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1)),
      CHECK (fechaFin > fechaInicio)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS ux_semestre_agenda_nombre
      ON semestre (idAgenda, nombre)
      WHERE eliminada = 0;

    CREATE INDEX IF NOT EXISTS ix_semestre_agenda
      ON semestre (idAgenda);

    CREATE TABLE IF NOT EXISTS asignatura (
      idAsignatura INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idSemestre INTEGER NOT NULL
        REFERENCES semestre (idSemestre) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL COLLATE NOCASE,
      color TEXT NOT NULL,
      profesor TEXT,
      aula TEXT,
      notas TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS ux_asignatura_semestre_nombre
      ON asignatura (idSemestre, nombre)
      WHERE eliminada = 0;

    CREATE INDEX IF NOT EXISTS ix_asignatura_semestre
      ON asignatura (idSemestre);

    CREATE TABLE IF NOT EXISTS clase (
      idClase INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAsignatura INTEGER NOT NULL
        REFERENCES asignatura (idAsignatura) ON DELETE CASCADE ON UPDATE CASCADE,
      dias TEXT NOT NULL DEFAULT 'Lunes',
      horaInicio TEXT NOT NULL DEFAULT '07:00:00'
        CHECK (horaInicio GLOB '${patronHora}'),
      horaFin TEXT NOT NULL DEFAULT '08:00:00'
        CHECK (horaFin GLOB '${patronHora}'),
      repeticion TEXT NOT NULL DEFAULT 'Semanal'
        CHECK (repeticion IN (${valoresRepeticion})),
      fechaBase TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaBase GLOB '${patronFecha}'),
      aula TEXT,
      nota TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1)),
      CHECK (horaFin > horaInicio),
      CHECK (dias <> ''),
      CHECK (replace(${sinNombresDeDiaV2}, ',', '') = ''),
      CHECK (${sinDiasRepetidosV2}),
      CHECK (dias NOT GLOB ',*' AND dias NOT GLOB '*,' AND dias NOT GLOB '*,,*'),
      CHECK (dias NOT GLOB '*[a-z][A-Z]*')
    );

    CREATE INDEX IF NOT EXISTS ix_clase_asignatura
      ON clase (idAsignatura);

    CREATE TABLE IF NOT EXISTS tarea (
      idTarea INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAsignatura INTEGER NOT NULL
        REFERENCES asignatura (idAsignatura) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL,
      fechaVencimiento TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaVencimiento GLOB '${patronFecha}'),
      horaVencimiento TEXT NOT NULL DEFAULT '23:59:00'
        CHECK (horaVencimiento GLOB '${patronHora}'),
      prioridad TEXT NOT NULL DEFAULT 'Nula'
        CHECK (prioridad IN (${valoresPrioridad})),
      estado TEXT NOT NULL DEFAULT 'Pendiente'
        CHECK (estado IN (${valoresEstadoV1})),
      nota TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    CREATE INDEX IF NOT EXISTS ix_tarea_asignatura_fecha
      ON tarea (idAsignatura, fechaVencimiento);

    CREATE TABLE IF NOT EXISTS examen (
      idExamen INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAsignatura INTEGER NOT NULL
        REFERENCES asignatura (idAsignatura) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'Escrito'
        CHECK (tipo IN ('Escrito', 'Oral', 'Practico')),
      fechaVencimiento TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaVencimiento GLOB '${patronFecha}'),
      horaVencimiento TEXT NOT NULL DEFAULT '23:59:00'
        CHECK (horaVencimiento GLOB '${patronHora}'),
      prioridad TEXT NOT NULL DEFAULT 'Nula'
        CHECK (prioridad IN (${valoresPrioridad})),
      estado TEXT NOT NULL DEFAULT 'Pendiente'
        CHECK (estado IN (${valoresEstadoV1})),
      nota TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    CREATE INDEX IF NOT EXISTS ix_examen_asignatura_fecha
      ON examen (idAsignatura, fechaVencimiento);

    CREATE TABLE IF NOT EXISTS recordatorio (
      idRecordatorio INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAgenda INTEGER NOT NULL
        REFERENCES agenda (idAgenda) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL,
      color TEXT NOT NULL,
      repeticion TEXT NOT NULL DEFAULT 'Nula'
        CHECK (repeticion IN (${valoresRepeticion})),
      fechaBase TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaBase GLOB '${patronFecha}'),
      horaVencimiento TEXT NOT NULL DEFAULT '23:59:00'
        CHECK (horaVencimiento GLOB '${patronHora}'),
      prioridad TEXT NOT NULL DEFAULT 'Nula'
        CHECK (prioridad IN (${valoresPrioridad})),
      estado TEXT NOT NULL DEFAULT 'Pendiente'
        CHECK (estado IN (${valoresEstadoV1})),
      nota TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    CREATE INDEX IF NOT EXISTS ix_recordatorio_agenda_fecha
      ON recordatorio (idAgenda, fechaBase);
  `,

  /*
   * Versión 3: la cola de sincronización deja de ser solo de agendas. Cada
   * operación indica la `entidad` (agenda, semestre, ...), la `accion` (crear,
   * editar, seleccionar o eliminar) y el identificador LOCAL (`idLocal`) del
   * registro. Las operaciones que ya estaban en la cola se conservan.
   */
  3: `
    CREATE TABLE colaSincronizacionNueva (
      idOperacion INTEGER PRIMARY KEY AUTOINCREMENT,
      idUsuario INTEGER NOT NULL,
      entidad TEXT NOT NULL CHECK (entidad IN (
        'agenda', 'semestre', 'asignatura', 'clase', 'tarea', 'examen',
        'recordatorio'
      )),
      accion TEXT NOT NULL CHECK (accion IN (
        'crear', 'editar', 'seleccionar', 'eliminar'
      )),
      idLocal INTEGER NOT NULL,
      nombre TEXT,
      intentos INTEGER NOT NULL DEFAULT 0,
      ultimoError TEXT,
      creadaEn TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    INSERT INTO colaSincronizacionNueva
      (idOperacion, idUsuario, entidad, accion, idLocal, nombre, intentos,
       ultimoError, creadaEn)
    SELECT idOperacion, idUsuario, 'agenda',
           CASE tipo
             WHEN 'crearAgenda' THEN 'crear'
             WHEN 'editarAgenda' THEN 'editar'
             WHEN 'seleccionarAgenda' THEN 'seleccionar'
             ELSE 'eliminar'
           END,
           idAgenda, nombre, intentos, ultimoError, creadaEn
    FROM colaSincronizacion;

    DROP TABLE colaSincronizacion;

    ALTER TABLE colaSincronizacionNueva RENAME TO colaSincronizacion;

    CREATE INDEX IF NOT EXISTS ix_cola_usuario
      ON colaSincronizacion (idUsuario, idOperacion);
  `,

  /*
   * Versión 4: "Archivado" deja de ser un valor de `estado` y pasa a ser una
   * columna aparte (`archivado`, 0 o 1) en tareas, exámenes y recordatorios.
   * `estado` queda solo en 'Pendiente' o 'Hecho'. Lo que estaba en estado
   * 'Archivado' queda archivado y 'Pendiente'. SQLite no permite cambiar un
   * CHECK, por eso se reconstruye cada tabla.
   */
  4: `
    CREATE TABLE tareaNueva (
      idTarea INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAsignatura INTEGER NOT NULL
        REFERENCES asignatura (idAsignatura) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL,
      fechaVencimiento TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaVencimiento GLOB '${patronFecha}'),
      horaVencimiento TEXT NOT NULL DEFAULT '23:59:00'
        CHECK (horaVencimiento GLOB '${patronHora}'),
      prioridad TEXT NOT NULL DEFAULT 'Nula'
        CHECK (prioridad IN (${valoresPrioridad})),
      estado TEXT NOT NULL DEFAULT 'Pendiente'
        CHECK (estado IN (${valoresEstado})),
      archivado INTEGER NOT NULL DEFAULT 0 CHECK (archivado IN (0, 1)),
      nota TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    INSERT INTO tareaNueva
      (idTarea, idServidor, idAsignatura, nombre, fechaVencimiento,
       horaVencimiento, prioridad, estado, archivado, nota, eliminada)
    SELECT idTarea, idServidor, idAsignatura, nombre, fechaVencimiento,
           horaVencimiento, prioridad,
           CASE estado WHEN 'Hecho' THEN 'Hecho' ELSE 'Pendiente' END,
           CASE estado WHEN 'Archivado' THEN 1 ELSE 0 END,
           nota, eliminada
    FROM tarea;

    DROP TABLE tarea;
    ALTER TABLE tareaNueva RENAME TO tarea;
    CREATE INDEX IF NOT EXISTS ix_tarea_asignatura_fecha
      ON tarea (idAsignatura, fechaVencimiento);

    CREATE TABLE examenNuevo (
      idExamen INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAsignatura INTEGER NOT NULL
        REFERENCES asignatura (idAsignatura) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'Escrito'
        CHECK (tipo IN ('Escrito', 'Oral', 'Practico')),
      fechaVencimiento TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaVencimiento GLOB '${patronFecha}'),
      horaVencimiento TEXT NOT NULL DEFAULT '23:59:00'
        CHECK (horaVencimiento GLOB '${patronHora}'),
      prioridad TEXT NOT NULL DEFAULT 'Nula'
        CHECK (prioridad IN (${valoresPrioridad})),
      estado TEXT NOT NULL DEFAULT 'Pendiente'
        CHECK (estado IN (${valoresEstado})),
      archivado INTEGER NOT NULL DEFAULT 0 CHECK (archivado IN (0, 1)),
      nota TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    INSERT INTO examenNuevo
      (idExamen, idServidor, idAsignatura, nombre, tipo, fechaVencimiento,
       horaVencimiento, prioridad, estado, archivado, nota, eliminada)
    SELECT idExamen, idServidor, idAsignatura, nombre, tipo, fechaVencimiento,
           horaVencimiento, prioridad,
           CASE estado WHEN 'Hecho' THEN 'Hecho' ELSE 'Pendiente' END,
           CASE estado WHEN 'Archivado' THEN 1 ELSE 0 END,
           nota, eliminada
    FROM examen;

    DROP TABLE examen;
    ALTER TABLE examenNuevo RENAME TO examen;
    CREATE INDEX IF NOT EXISTS ix_examen_asignatura_fecha
      ON examen (idAsignatura, fechaVencimiento);

    CREATE TABLE recordatorioNuevo (
      idRecordatorio INTEGER PRIMARY KEY AUTOINCREMENT,
      idServidor INTEGER UNIQUE,
      idAgenda INTEGER NOT NULL
        REFERENCES agenda (idAgenda) ON DELETE CASCADE ON UPDATE CASCADE,
      nombre TEXT NOT NULL,
      color TEXT NOT NULL,
      repeticion TEXT NOT NULL DEFAULT 'Nula'
        CHECK (repeticion IN (${valoresRepeticion})),
      fechaBase TEXT NOT NULL DEFAULT (date('now', 'localtime'))
        CHECK (fechaBase GLOB '${patronFecha}'),
      horaVencimiento TEXT NOT NULL DEFAULT '23:59:00'
        CHECK (horaVencimiento GLOB '${patronHora}'),
      prioridad TEXT NOT NULL DEFAULT 'Nula'
        CHECK (prioridad IN (${valoresPrioridad})),
      estado TEXT NOT NULL DEFAULT 'Pendiente'
        CHECK (estado IN (${valoresEstado})),
      archivado INTEGER NOT NULL DEFAULT 0 CHECK (archivado IN (0, 1)),
      nota TEXT,
      eliminada INTEGER NOT NULL DEFAULT 0 CHECK (eliminada IN (0, 1))
    );

    INSERT INTO recordatorioNuevo
      (idRecordatorio, idServidor, idAgenda, nombre, color, repeticion,
       fechaBase, horaVencimiento, prioridad, estado, archivado, nota, eliminada)
    SELECT idRecordatorio, idServidor, idAgenda, nombre, color, repeticion,
           fechaBase, horaVencimiento, prioridad,
           CASE estado WHEN 'Hecho' THEN 'Hecho' ELSE 'Pendiente' END,
           CASE estado WHEN 'Archivado' THEN 1 ELSE 0 END,
           nota, eliminada
    FROM recordatorio;

    DROP TABLE recordatorio;
    ALTER TABLE recordatorioNuevo RENAME TO recordatorio;
    CREATE INDEX IF NOT EXISTS ix_recordatorio_agenda_fecha
      ON recordatorio (idAgenda, fechaBase);
  `,

  /*
   * Versión 5: columna `vencido` (0 o 1) en tareas, exámenes y recordatorios.
   * Un elemento está vencido si sigue en estado 'Pendiente' después de su fecha
   * y hora de vencimiento. La app lo recalcula al abrir la agenda (ver
   * vencidosRepository), así que todo empieza en 0.
   */
  5: `
    ALTER TABLE tarea
      ADD COLUMN vencido INTEGER NOT NULL DEFAULT 0 CHECK (vencido IN (0, 1));
    ALTER TABLE examen
      ADD COLUMN vencido INTEGER NOT NULL DEFAULT 0 CHECK (vencido IN (0, 1));
    ALTER TABLE recordatorio
      ADD COLUMN vencido INTEGER NOT NULL DEFAULT 0 CHECK (vencido IN (0, 1));
  `,

  /*
   * Versión 6: repetición de recordatorios. `serie` identifica a los
   * recordatorios de una misma repetición; `excepciones` guarda las fechas
   * (YYYY-MM-DD separadas por coma) de esa repetición que ya no se muestran.
   */
  6: `
    ALTER TABLE recordatorio ADD COLUMN serie TEXT;
    ALTER TABLE recordatorio ADD COLUMN excepciones TEXT;
  `,

  /*
   * Versión 7: repetición de clases, igual que en recordatorios: `excepciones`
   * guarda las fechas (YYYY-MM-DD separadas por coma) que ya no se muestran.
   */
  7: `
    ALTER TABLE clase ADD COLUMN excepciones TEXT;
  `,

  /*
   * Versión 8: `serie` de recordatorios ya no se usa (cada instancia separada
   * es un recordatorio independiente).
   */
  8: `
    ALTER TABLE recordatorio DROP COLUMN serie;
  `,

  /*
   * Versión 9: preferencias de notificaciones locales, una fila por usuario.
   * Solo existen en el dispositivo (no se sincronizan con el servidor): cada
   * teléfono decide si avisa y con cuánta antelación. Empiezan apagadas.
   */
  9: `
    CREATE TABLE preferenciaNotificaciones (
      idUsuario INTEGER PRIMARY KEY,
      activadas INTEGER NOT NULL DEFAULT 0 CHECK (activadas IN (0, 1)),
      minutosClase INTEGER NOT NULL DEFAULT 15 CHECK (minutosClase >= 0),
      minutosElementos INTEGER NOT NULL DEFAULT 1440 CHECK (minutosElementos >= 0)
    );
  `,

  /*
   * Versión 10: se quita "a la hora exacta" (0 min) de las antelaciones y se
   * agrega `horaAvisoDias`: hora del aviso (minutos desde medianoche) cuando se
   * avisa 1 o 2 días antes. Los valores que ya no existen pasan al por defecto.
   */
  10: `
    ALTER TABLE preferenciaNotificaciones
      ADD COLUMN horaAvisoDias INTEGER NOT NULL DEFAULT 540
      CHECK (horaAvisoDias >= 0 AND horaAvisoDias < 1440);
    UPDATE preferenciaNotificaciones SET minutosClase = 15
      WHERE minutosClase NOT IN (5, 10, 15, 30, 60);
    UPDATE preferenciaNotificaciones SET minutosElementos = 1440
      WHERE minutosElementos NOT IN (60, 180, 1440, 2880);
  `,
};
