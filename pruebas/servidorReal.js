/**
 * Levanta el BACKEND REAL (server.js, rutas, middleware y controladores) dentro
 * del proceso de pruebas, con una base SQLite en memoria creada a partir de
 * database/BD_AgendaTech.sql en lugar de MySQL.
 *
 * Sirve para comprobar de punta a punta que lo que la app manda por HTTP
 * realmente queda guardado en las tablas del esquema (si una columna del
 * controlador no existe en BD_AgendaTech.sql, la consulta falla igual que en MySQL).
 *
 * Requiere las dependencias del backend (express, jsonwebtoken...): se buscan en
 * backend/node_modules o en NODE_PATH. Si no están, `iniciar` devuelve null.
 */
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { DatabaseSync } = require("node:sqlite");

/** Convierte el DDL de MySQL del proyecto a SQLite (solo lo que usa este esquema). */
const ddlASqlite = (sql) => {
  let s = sql.replace(/--[^\n]*/g, "");
  s = s.replace(/\bint auto_increment primary key\b/gi, "integer primary key autoincrement");
  s = s.replace(/\b(enum|set)\s*\([^)]*\)/gi, "text");
  s = s.replace(/\bbool(ean)?\b/gi, "integer");
  s = s.replace(/\bunique key\s+\w+\s*\(/gi, "unique (");
  s = s.replace(/,\s*index\s+\w+\s*\([^)]*\)/gi, "");
  s = s.replace(/\bindex\s+\w+\s*\([^)]*\)\s*,?/gi, "");
  s = s.replace(/default \(date_add\(current_date, interval (\d+) month\)\)/gi, "default (date('now', '+$1 months'))");
  s = s.replace(/default \(current_date\)/gi, "default (date('now'))");
  s = s.replace(/,(\s*)\)\s*;/g, "$1);");
  return s;
};

const iniciar = async ({ rutaBackend, rutaSql, puerto = 0 }) => {
  let express;
  try {
    const requerir = Module.createRequire(path.join(rutaBackend, "server.js"));
    express = requerir("express"); requerir("jsonwebtoken");
  } catch { return null; }
  const requerirBackend = Module.createRequire(path.join(rutaBackend, "server.js"));
  const jwt = requerirBackend("jsonwebtoken");

  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(ddlASqlite(fs.readFileSync(rutaSql, "utf8")));

  const traducir = (e) => {
    if (/UNIQUE constraint failed/.test(e.message)) { e.code = "ER_DUP_ENTRY"; e.errno = 1062; }
    else if (/no such column|has no column/.test(e.message)) { e.code = "ER_BAD_FIELD_ERROR"; e.errno = 1054; }
    return e;
  };
  const ejecutar = async (sql, params = []) => {
    try {
      const p = params.map((x) => (x === true ? 1 : x === false ? 0 : x));
      sql = sql.replace(/\s+FOR UPDATE\b/gi, "");        // bloqueos de MySQL: no existen en SQLite
      const st = db.prepare(sql);
      if (/^\s*(select|with|pragma)/i.test(sql)) return [st.all(...p).map((f) => ({ ...f })), []];
      const r = st.run(...p);
      return [{ insertId: Number(r.lastInsertRowid), affectedRows: Number(r.changes) }, []];
    } catch (e) { throw traducir(e); }
  };
  const conexion = () => ({
    execute: ejecutar, query: ejecutar, release() {},
    async beginTransaction() { db.exec("BEGIN"); },
    async commit() { db.exec("COMMIT"); },
    async rollback() { try { db.exec("ROLLBACK"); } catch { /* sin transacción */ } },
  });
  const pool = { execute: ejecutar, query: ejecutar, getConnection: async () => conexion() };

  const rutaPool = requerirBackend.resolve("./config/database");
  require.cache[rutaPool] = { id: rutaPool, filename: rutaPool, loaded: true, exports: pool };
  process.env.JWT_SECRET = process.env.JWT_SECRET || "secreto-de-pruebas";

  // server.js hace app.listen(PORT): se pide un puerto libre y se lee del servidor creado.
  const http = require("node:http");
  const original = http.Server.prototype.listen;
  let servidor;
  const escuchando = new Promise((resolver) => {
    http.Server.prototype.listen = function (...args) {
      servidor = this;
      const cb = args.find((a) => typeof a === "function");
      return original.call(this, puerto, "127.0.0.1", () => { cb && cb(); resolver(); });
    };
  });
  // server.js registra cada petición con console.log: se descartan solo esas líneas.
  const log = console.log;
  console.log = (...a) => {
    if (typeof a[0] === "string" && /^(\n?={5,}|Método|Ruta|Hora|Respuesta enviada|Mensaje|Servidor AgendaTech|Rutas de )/.test(a[0])) return;
    log(...a);
  };
  const logError = console.error;
  console.error = (...a) => { if (typeof a[0] === "string" && /^Error /.test(a[0])) return; logError(...a); };
  requerirBackend("./server.js");
  await escuchando;
  http.Server.prototype.listen = original;

  return {
    db,
    url: `http://127.0.0.1:${servidor.address().port}`,
    token: (idUsuario) => jwt.sign({ idUsuario, correo: `u${idUsuario}@prueba.mx` }, process.env.JWT_SECRET, { algorithm: "HS256" }),
    /** Crea un usuario con el id indicado (las agendas dependen de él). */
    crearUsuario: (idUsuario) =>
      db.prepare("INSERT INTO usuario (idUsuario, correo, contrasena, nombre) VALUES (?, ?, 'x', 'Prueba')")
        .run(idUsuario, `u${idUsuario}@prueba.mx`),
    detener: () => new Promise((r) => servidor.close(() => r())),
  };
};

module.exports = { iniciar, ddlASqlite };
