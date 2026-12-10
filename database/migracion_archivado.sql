-- Migración: "Archivado" deja de ser un valor de `estado` y pasa a ser una
-- columna aparte (`archivado`). Ejecutar una sola vez sobre una base existente.
-- Los registros que estaban en estado 'Archivado' quedan como archivado = true
-- y estado = 'Pendiente' (su estado real anterior no se conservaba).

alter table tarea add column archivado boolean not null default false after estado;
update tarea set archivado = true, estado = 'Pendiente' where estado = 'Archivado';
alter table tarea modify estado enum('Pendiente', 'Hecho') not null default 'Pendiente';

alter table examen add column archivado boolean not null default false after estado;
update examen set archivado = true, estado = 'Pendiente' where estado = 'Archivado';
alter table examen modify estado enum('Pendiente', 'Hecho') not null default 'Pendiente';

alter table recordatorio add column archivado boolean not null default false after estado;
update recordatorio set archivado = true, estado = 'Pendiente' where estado = 'Archivado';
alter table recordatorio modify estado enum('Pendiente', 'Hecho') not null default 'Pendiente';
