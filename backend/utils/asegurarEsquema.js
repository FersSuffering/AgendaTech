/**
 * Al arrancar, deja la base de datos con todo lo que el codigo usa, aunque haya
 * sido creada con una version anterior de BD_AgendaTech.sql (el script solo se
 * ejecuta con el volumen vacio):
 *   1. Crea las tablas que falten (clase, tarea, examen, recordatorio).
 *   2. Agrega a las tablas existentes las columnas que falten.
 * Asi no hace falta recrear la base ni correr scripts de migracion. Es
 * idempotente: si la tabla o la columna ya existe no hace nada. Las
 * definiciones deben coincidir con BD_AgendaTech.sql.
 *
 * Sin esto, guardar una tarea, un examen o una clase falla con error 500 si
 * la tabla (o alguna de sus columnas) no existe en la base.
 */

/**
 * Tablas que dependen de otras (llaves foraneas). Van en orden de creacion.
 * `requiere` = tablas padre que deben existir antes.
 */
const TABLAS = [
  {
    tabla: "clase",
    requiere: ["asignatura"],
    sql: `
      create table if not exists clase (
        idClase int auto_increment primary key,
        idAsignatura int not null,
        dias set('Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado', 'Domingo')
          not null default 'Lunes',
        horaInicio time not null default '07:00:00',
        horaFin time not null default '08:00:00',
        repeticion enum('Nula', 'Diaria', 'Semanal', 'Mensual', 'Semestral', 'Anual')
          not null default 'Semanal',
        fechaBase date not null default (current_date),
        aula varchar(50) null,
        nota text null,
        excepciones text null,
        foreign key (idAsignatura) references asignatura(idAsignatura)
          on delete cascade on update cascade,
        index ix_clase_asignatura (idAsignatura),
        check (horaFin > horaInicio),
        check (dias <> '')
      )`,
  },
  {
    tabla: "tarea",
    requiere: ["asignatura"],
    sql: `
      create table if not exists tarea (
        idTarea int auto_increment primary key,
        idAsignatura int not null,
        nombre varchar(150) not null,
        fechaVencimiento date not null default (current_date),
        horaVencimiento time not null default '23:59:00',
        prioridad enum('Alta', 'Media', 'Baja', 'Nula') not null default 'Nula',
        estado enum('Pendiente', 'Hecho') not null default 'Pendiente',
        archivado boolean not null default false,
        vencido boolean not null default false,
        nota text null,
        foreign key (idAsignatura) references asignatura(idAsignatura)
          on delete cascade on update cascade,
        index ix_tarea_asignatura_fecha (idAsignatura, fechaVencimiento)
      )`,
  },
  {
    tabla: "examen",
    requiere: ["asignatura"],
    sql: `
      create table if not exists examen (
        idExamen int auto_increment primary key,
        idAsignatura int not null,
        nombre varchar(150) not null,
        tipo enum('Escrito', 'Oral', 'Practico') not null default 'Escrito',
        fechaVencimiento date not null default (current_date),
        horaVencimiento time not null default '23:59:00',
        prioridad enum('Alta', 'Media', 'Baja', 'Nula') not null default 'Nula',
        estado enum('Pendiente', 'Hecho') not null default 'Pendiente',
        archivado boolean not null default false,
        vencido boolean not null default false,
        nota text null,
        foreign key (idAsignatura) references asignatura(idAsignatura)
          on delete cascade on update cascade,
        index ix_examen_asignatura_fecha (idAsignatura, fechaVencimiento)
      )`,
  },
  {
    tabla: "recordatorio",
    requiere: ["agenda"],
    sql: `
      create table if not exists recordatorio (
        idRecordatorio int auto_increment primary key,
        idAgenda int not null,
        nombre varchar(150) not null,
        color varchar(20) not null,
        repeticion enum('Nula', 'Diaria', 'Semanal', 'Mensual', 'Semestral', 'Anual')
          not null default 'Nula',
        fechaBase date not null default (current_date),
        horaVencimiento time not null default '23:59:00',
        prioridad enum('Alta', 'Media', 'Baja', 'Nula') not null default 'Nula',
        estado enum('Pendiente', 'Hecho') not null default 'Pendiente',
        archivado boolean not null default false,
        vencido boolean not null default false,
        nota text null,
        excepciones text null,
        foreign key (idAgenda) references agenda(idAgenda)
          on delete cascade on update cascade,
        index ix_recordatorio_agenda_fecha (idAgenda, fechaBase)
      )`,
  },
];

/** Columnas que una tabla creada con una version anterior puede no tener. */
const COLUMNAS = [
  // clase
  { tabla: "clase", columna: "dias", definicion: "set('Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado', 'Domingo') not null default 'Lunes'" },
  { tabla: "clase", columna: "horaInicio", definicion: "time not null default '07:00:00'" },
  { tabla: "clase", columna: "horaFin", definicion: "time not null default '08:00:00'" },
  { tabla: "clase", columna: "repeticion", definicion: "enum('Nula', 'Diaria', 'Semanal', 'Mensual', 'Semestral', 'Anual') not null default 'Semanal'" },
  { tabla: "clase", columna: "fechaBase", definicion: "date not null default (current_date)" },
  { tabla: "clase", columna: "aula", definicion: "varchar(50) null" },
  { tabla: "clase", columna: "nota", definicion: "text null" },
  { tabla: "clase", columna: "excepciones", definicion: "text null" },
  // tarea
  { tabla: "tarea", columna: "fechaVencimiento", definicion: "date not null default (current_date)" },
  { tabla: "tarea", columna: "horaVencimiento", definicion: "time not null default '23:59:00'" },
  { tabla: "tarea", columna: "prioridad", definicion: "enum('Alta', 'Media', 'Baja', 'Nula') not null default 'Nula'" },
  { tabla: "tarea", columna: "estado", definicion: "enum('Pendiente', 'Hecho') not null default 'Pendiente'" },
  { tabla: "tarea", columna: "archivado", definicion: "boolean not null default false" },
  { tabla: "tarea", columna: "vencido", definicion: "boolean not null default false" },
  { tabla: "tarea", columna: "nota", definicion: "text null" },
  // examen
  { tabla: "examen", columna: "tipo", definicion: "enum('Escrito', 'Oral', 'Practico') not null default 'Escrito'" },
  { tabla: "examen", columna: "fechaVencimiento", definicion: "date not null default (current_date)" },
  { tabla: "examen", columna: "horaVencimiento", definicion: "time not null default '23:59:00'" },
  { tabla: "examen", columna: "prioridad", definicion: "enum('Alta', 'Media', 'Baja', 'Nula') not null default 'Nula'" },
  { tabla: "examen", columna: "estado", definicion: "enum('Pendiente', 'Hecho') not null default 'Pendiente'" },
  { tabla: "examen", columna: "archivado", definicion: "boolean not null default false" },
  { tabla: "examen", columna: "vencido", definicion: "boolean not null default false" },
  { tabla: "examen", columna: "nota", definicion: "text null" },
  // recordatorio
  { tabla: "recordatorio", columna: "archivado", definicion: "boolean not null default false" },
  { tabla: "recordatorio", columna: "vencido", definicion: "boolean not null default false" },
  { tabla: "recordatorio", columna: "excepciones", definicion: "text null" },
];

const existeTabla = async (pool, tabla) => {
  const [filas] = await pool.query(
    `SELECT 1 FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tabla],
  );
  return filas.length > 0;
};

const existeColumna = async (pool, tabla, columna) => {
  const [filas] = await pool.query(
    `SELECT 1 FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna],
  );
  return filas.length > 0;
};

/**
 * @param {{ query: Function }} pool - Pool de mysql2/promise.
 * @returns {Promise<string[]>} Tablas y columnas que se agregaron (para registrarlas).
 */
const asegurarEsquema = async (pool) => {
  const agregadas = [];

  // 1. Tablas que faltan. Un fallo en una no impide revisar las demas.
  for (const { tabla, requiere, sql } of TABLAS) {
    try {
      if (await existeTabla(pool, tabla)) continue;

      let faltaPadre = null;
      for (const padre of requiere) {
        if (!(await existeTabla(pool, padre))) faltaPadre = padre;
      }
      if (faltaPadre) {
        console.error(`No se creo la tabla "${tabla}": falta la tabla "${faltaPadre}".`);
        continue;
      }

      await pool.query(sql);
      agregadas.push(`tabla ${tabla}`);
    } catch (error) {
      console.error(`No se pudo crear la tabla "${tabla}":`, error);
    }
  }

  // 2. Columnas que faltan en tablas ya existentes.
  for (const { tabla, columna, definicion } of COLUMNAS) {
    try {
      if (!(await existeTabla(pool, tabla))) continue;
      if (await existeColumna(pool, tabla, columna)) continue;

      await pool.query(`ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${definicion}`);
      agregadas.push(`${tabla}.${columna}`);
    } catch (error) {
      console.error(`No se pudo agregar la columna ${tabla}.${columna}:`, error);
    }
  }

  return agregadas;
};

module.exports = asegurarEsquema;
