-- =====================================================================
-- AgendaTech - esquema MySQL 8.4
-- Solo caracteres ASCII: sin enie ni acentos en nombres, valores ni
-- comentarios (por ejemplo los dias son 'Miercoles' y 'Sabado'). La app
-- muestra los textos con acento mediante un mapeo.
--
-- Jerarquia (todo se borra en cascada hacia abajo):
--   usuario -> agenda -> semestre -> asignatura -> clase / tarea / examen
--                     -> recordatorio
--
-- Horario y calendario NO tienen tabla propia:
--   * Horario de un semestre = las clases de sus asignaturas.
--   * Calendario de una agenda = clases + tareas + examenes + recordatorios
--     de esa agenda, calculados en la app con consultas.
--
-- Reglas que garantiza la BD: unicidad de nombres, un solo semestre y una
-- sola agenda activos, obligatorios, valores por defecto, enums, dias sin
-- repetir, hora fin mayor que hora inicio y borrados en cascada.
-- Reglas que garantiza la APP: siempre al menos un semestre, siempre uno
-- activo, horaFin por defecto una hora despues de horaInicio.
-- =====================================================================

-- No se crea ni se selecciona la base: docker compose ya la crea con el nombre
-- de DB_NAME y ejecuta este script dentro de ella (solo la primera vez, con el
-- volumen vacio). Para recrearla: docker compose down -v

-- TABLA USUARIO
create table if not exists usuario (
    idUsuario int auto_increment primary key,
    correo varchar(100) not null unique,
    contrasena varchar(255) not null,
    nombre varchar(100) not null,
    tipo enum('Administrador', 'Usuario') not null default 'Usuario'
);

-- TABLA RECUPERACION (codigos de recuperacion de contrasena)
create table if not exists recuperacion (
    idRecuperacion int auto_increment primary key,
    idUsuario int not null,
    codigoHash varchar(255) not null,
    expiracion datetime not null,
    usado boolean not null default false,

    foreign key (idUsuario) references usuario(idUsuario)
        on delete cascade
);

-- TABLA BLOQUEO DE RECUPERACION
-- Limita por correo (exista o no el usuario, para no revelar correos):
--   * intentos: 3 codigos incorrectos -> bloqueo de 30 minutos
--   * solicitudes: 3 solicitudes de codigo -> bloqueo de 30 minutos
create table if not exists bloqueoRecuperacion (
    correo varchar(100) primary key,
    intentos int not null default 0,
    ultimoIntento datetime null,
    bloqueadoHasta datetime null,
    solicitudes int not null default 0,
    ultimaSolicitud datetime null,
    bloqueoSolicitudHasta datetime null
);

-- TABLA BLOQUEO DE LOGIN
-- Limita por correo (exista o no el usuario, para no revelar correos):
-- 3 inicios de sesion fallidos -> bloqueo de 60 minutos. El contador caduca
-- si pasan 60 minutos sin fallar otra vez y se borra al iniciar sesion bien.
create table if not exists bloqueoLogin (
    correo varchar(100) primary key,
    intentos int not null default 0,
    ultimoIntento datetime null,
    bloqueadoHasta datetime null
);

-- TABLA AGENDA
-- agendaActivaUnica vale 1 solo si la agenda esta activa y NULL si no.
-- El indice unico (idUsuario, agendaActivaUnica) impide dos agendas
-- activas del mismo usuario (los NULL no cuentan como repetidos).
create table if not exists agenda (
    idAgenda int auto_increment primary key,
    idUsuario int not null,
    nombre varchar(100) not null,
    estatus bool not null default 0,
    agendaActivaUnica tinyint generated always as (case when estatus = 1 then 1 else null end) virtual,

    foreign key (idUsuario) references usuario(idUsuario)
        on delete cascade on update cascade,

    unique (idUsuario, nombre),
    unique key ux_agenda_activa (idUsuario, agendaActivaUnica)
);

-- TABLA SEMESTRE
-- fechaInicio: dia de creacion por defecto. fechaFin: 6 meses despues.
-- Ambas se pueden modificar despues. Un solo semestre activo por agenda.
create table if not exists semestre (
    idSemestre int auto_increment primary key,
    idAgenda int not null,
    nombre varchar(20) not null,
    estatus bool not null default 0,
    fechaInicio date not null default (current_date),
    fechaFin date not null default (date_add(current_date, interval 6 month)),
    semestreActivoUnico tinyint generated always as (case when estatus = 1 then 1 else null end) virtual,

    foreign key (idAgenda) references agenda(idAgenda)
        on delete cascade on update cascade,

    unique (idAgenda, nombre),
    unique key ux_semestre_activo (idAgenda, semestreActivoUnico),

    check (fechaFin > fechaInicio)
);

-- TABLA ASIGNATURA
-- Pertenece a un semestre. Nombre unico dentro del semestre.
create table if not exists asignatura (
    idAsignatura int auto_increment primary key,
    idSemestre int not null,
    nombre varchar(100) not null,
    color varchar(20) not null,
    profesor varchar(100) null,
    aula varchar(50) null,
    notas text null,

    foreign key (idSemestre) references semestre(idSemestre)
        on delete cascade on update cascade,

    unique (idSemestre, nombre)
);

-- TABLA CLASE (conforma el horario del semestre)
-- dias: uno o varios, sin repetir (SET lo garantiza).
-- FECHA BASE: la repeticion se cuenta desde ese dia
-- (cada semana, mes, seis meses o ano). Las clases terminan en
-- semestre.fechaFin. horaFin por defecto es 08:00 (una hora despues del
-- inicio por defecto); si la app manda otra horaInicio debe mandar horaFin.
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
    -- excepciones = fechas (YYYY-MM-DD, separadas por coma) de la repeticion
    -- que ya no se muestran (se elimino o se separo una sola instancia).
    excepciones text null,

    foreign key (idAsignatura) references asignatura(idAsignatura)
        on delete cascade on update cascade,

    index ix_clase_asignatura (idAsignatura),

    check (horaFin > horaInicio),
    check (dias <> '')
);

-- TABLA TAREA (siempre ligada a una asignatura)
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
);

-- TABLA EXAMEN (siempre ligado a una asignatura)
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
);

-- TABLA RECORDATORIO (independiente de asignaturas; cuelga de la agenda)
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
    -- excepciones = fechas (YYYY-MM-DD, separadas por coma) de la repeticion
    -- que ya no se muestran (se elimino o se separo una sola instancia).
    excepciones text null,

    foreign key (idAgenda) references agenda(idAgenda)
        on delete cascade on update cascade,

    index ix_recordatorio_agenda_fecha (idAgenda, fechaBase)
);