/**
 * Pruebas de la capa Model Offline First.
 * Usa SQLite real (node:sqlite) y un servidor simulado con las reglas del backend.
 */
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const BUILD = process.argv[2];

// ---------- Mock de expo-sqlite sobre node:sqlite ----------
class BaseMock {
  constructor() { this.d = new DatabaseSync(":memory:"); this.enTransaccion = false; }
  async execAsync(sql) { this.d.exec(sql); }
  async runAsync(sql, p = []) {
    const r = this.d.prepare(sql).run(...p);
    return { lastInsertRowId: Number(r.lastInsertRowid), changes: r.changes };
  }
  async getAllAsync(sql, p = []) { return this.d.prepare(sql).all(...p).map((f) => ({ ...f })); }
  async getFirstAsync(sql, p = []) { const f = this.d.prepare(sql).get(...p); return f ? { ...f } : null; }
  async withTransactionAsync(fn) {
    this.d.exec("BEGIN");
    try { await fn(); this.d.exec("COMMIT"); } catch (e) { this.d.exec("ROLLBACK"); throw e; }
  }
}
const sqliteMock = { openDatabaseAsync: async () => new BaseMock() };

// ---------- Mock de expo-secure-store ----------
const almacen = new Map();
const secureMock = {
  setItemAsync: async (k, v) => void almacen.set(k, v),
  getItemAsync: async (k) => almacen.get(k) ?? null,
  deleteItemAsync: async (k) => void almacen.delete(k),
};

// ---------- Alias de módulos ----------
const cargaOriginal = Module._load;
Module._load = function (request, ...resto) {
  if (request === "expo-sqlite") return sqliteMock;
  if (request === "expo-secure-store") return secureMock;
  if (request.startsWith("@/")) request = path.join(BUILD, request.slice(2));
  return cargaOriginal.call(this, request, ...resto);
};

// ---------- Servidor simulado (reglas del backend real) ----------
const norm = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase(); // MySQL: sin acentos ni mayúsculas
const { URL_BASE_API } = require(path.join(BUILD, "constants/api.js"));

const servidor = {
  agendas: [], siguienteId: 1,
  semestres: [], asignaturas: [], clases: [], tareas: [], examenes: [], recordatorios: [], sigIdJerarquia: 1,
  modo: "ok",            // ok | offline | 500 | 401 | html413
  perderRespuestaUnaVez: false,
  peticiones: [],
  reiniciar() {
    this.agendas = []; this.siguienteId = 1; this.modo = "ok"; this.perderRespuestaUnaVez = false; this.peticiones = [];
    this.semestres = []; this.asignaturas = []; this.clases = []; this.tareas = []; this.examenes = []; this.recordatorios = []; this.sigIdJerarquia = 1;
  },
  // Toda agenda nace con su "Semestre 1" activo (como el backend real).
  sembrar(idUsuario, nombre, estatus = 0) {
    const a = { idAgenda: this.siguienteId++, idUsuario, nombre, estatus }; this.agendas.push(a);
    this.semestres.push({ idSemestre: this.sigIdJerarquia++, idAgenda: a.idAgenda, nombre: "Semestre 1", estatus: 1, fechaInicio: "2026-01-01", fechaFin: "2026-07-01" });
    return a;
  },
  semestreDe(idAgenda) { return this.semestres.find((x) => x.idAgenda === idAgenda); },
  sembrarAsignatura(idSemestre, nombre, extra = {}) {
    const x = { idAsignatura: this.sigIdJerarquia++, idSemestre, nombre, color: "#6035E8", profesor: null, aula: null, notas: null, ...extra }; this.asignaturas.push(x); return x;
  },
  sembrarClase(idAsignatura, extra = {}) {
    const x = { idClase: this.sigIdJerarquia++, idAsignatura, dias: "Lunes,Miercoles", horaInicio: "07:00:00", horaFin: "08:00:00", repeticion: "Semanal", fechaBase: "2026-01-05", aula: null, nota: null, ...extra }; this.clases.push(x); return x;
  },
  sembrarTarea(idAsignatura, nombre, extra = {}) {
    const x = { idTarea: this.sigIdJerarquia++, idAsignatura, nombre, fechaVencimiento: "2026-02-01", horaVencimiento: "23:59:00", prioridad: "Nula", estado: "Pendiente", nota: null, ...extra }; this.tareas.push(x); return x;
  },
  sembrarExamen(idAsignatura, nombre, extra = {}) {
    const x = { idExamen: this.sigIdJerarquia++, idAsignatura, nombre, tipo: "Escrito", fechaVencimiento: "2026-03-01", horaVencimiento: "10:00:00", prioridad: "Alta", estado: "Pendiente", nota: null, ...extra }; this.examenes.push(x); return x;
  },
  sembrarRecordatorio(idAgenda, nombre, extra = {}) {
    const x = { idRecordatorio: this.sigIdJerarquia++, idAgenda, nombre, color: "#4B75FF", repeticion: "Nula", fechaBase: "2026-02-10", horaVencimiento: "09:00:00", prioridad: "Nula", estado: "Pendiente", nota: null, ...extra }; this.recordatorios.push(x); return x;
  },
  completa(idAgenda) {
    const sem = this.semestres.filter((x) => x.idAgenda === idAgenda); const ids = new Set(sem.map((x) => x.idSemestre));
    const asig = this.asignaturas.filter((x) => ids.has(x.idSemestre)); const ia = new Set(asig.map((x) => x.idAsignatura));
    const copia = (l) => l.map((x) => ({ ...x }));
    return {
      agenda: { ...this.agendas.find((x) => x.idAgenda === idAgenda) }, semestres: copia(sem), asignaturas: copia(asig),
      clases: copia(this.clases.filter((x) => ia.has(x.idAsignatura))), tareas: copia(this.tareas.filter((x) => ia.has(x.idAsignatura))),
      examenes: copia(this.examenes.filter((x) => ia.has(x.idAsignatura))), recordatorios: copia(this.recordatorios.filter((x) => x.idAgenda === idAgenda)),
    };
  },
  borrarAgenda(idAgenda) {
    const ids = new Set(this.semestres.filter((x) => x.idAgenda === idAgenda).map((x) => x.idSemestre));
    const ia = new Set(this.asignaturas.filter((x) => ids.has(x.idSemestre)).map((x) => x.idAsignatura));
    this.agendas = this.agendas.filter((x) => x.idAgenda !== idAgenda);
    this.semestres = this.semestres.filter((x) => x.idAgenda !== idAgenda);
    this.asignaturas = this.asignaturas.filter((x) => !ids.has(x.idSemestre));
    for (const k of ["clases", "tareas", "examenes"]) this[k] = this[k].filter((x) => !ia.has(x.idAsignatura));
    this.recordatorios = this.recordatorios.filter((x) => x.idAgenda !== idAgenda);
  },
};
// ---- Reglas del backend para semestres y asignaturas ----
servidor.borrarSemestre = function (idSemestre) {
  const ia = new Set(this.asignaturas.filter((x) => x.idSemestre === idSemestre).map((x) => x.idAsignatura));
  this.semestres = this.semestres.filter((x) => x.idSemestre !== idSemestre);
  this.borrarAsignaturas(ia);
};
servidor.borrarAsignaturas = function (ia) {
  this.asignaturas = this.asignaturas.filter((x) => !ia.has(x.idAsignatura));
  for (const k of ["clases", "tareas", "examenes"]) this[k] = this[k].filter((x) => !ia.has(x.idAsignatura));
};
const semestreDelUsuario = (id, idUsuario) => {
  const sm = servidor.semestres.find((x) => x.idSemestre === id);
  return sm && servidor.agendas.some((a) => a.idAgenda === sm.idAgenda && a.idUsuario === idUsuario) ? sm : null;
};
const asignaturaDelUsuario = (id, idUsuario) => {
  const x = servidor.asignaturas.find((y) => y.idAsignatura === id);
  return x && semestreDelUsuario(x.idSemestre, idUsuario) ? x : null;
};
const validarSemestreSim = (cuerpo) => {
  const nombre = (cuerpo.nombre || "").trim();
  if (!nombre) return "El nombre del semestre es obligatorio.";
  if (nombre.length > 20) return "El nombre no puede superar los 20 caracteres.";
  if (!(cuerpo.fechaFin > cuerpo.fechaInicio)) return "La fecha de fin debe ser posterior a la de inicio.";
  return null;
};
const duplicaSemestre = (idAgenda, nombre, idExcluido = -1) =>
  servidor.semestres.some((x) => x.idAgenda === idAgenda && x.idSemestre !== idExcluido && norm(x.nombre) === norm(nombre));
const duplicaAsignatura = (idSemestre, nombre, idExcluida = -1) =>
  servidor.asignaturas.some((x) => x.idSemestre === idSemestre && x.idAsignatura !== idExcluida && norm(x.nombre) === norm(nombre));
const validarAsignaturaSim = (cuerpo) => {
  if (!(cuerpo.nombre || "").trim()) return "El nombre de la asignatura es obligatorio.";
  if (!/^#[0-9A-Fa-f]{6}$/.test(cuerpo.color || "")) return "El color debe tener formato #RRGGBB.";
  return null;
};

function crearSemestreSimulado(idAgenda, cuerpo, idUsuario) {
  const ag = servidor.agendas.find((a) => a.idAgenda === idAgenda && a.idUsuario === idUsuario);
  if (!ag) return resp(404, { mensaje: "Agenda no encontrada." });
  const error = validarSemestreSim(cuerpo);
  if (error) return resp(400, { mensaje: error });
  if (duplicaSemestre(idAgenda, cuerpo.nombre)) return resp(409, { mensaje: "Ya existe un semestre con ese nombre en esta agenda." });
  const sm = { idSemestre: servidor.sigIdJerarquia++, idAgenda, nombre: cuerpo.nombre.trim(), estatus: 0, fechaInicio: cuerpo.fechaInicio, fechaFin: cuerpo.fechaFin };
  servidor.semestres.push(sm);
  return resp(201, { mensaje: "Semestre creado correctamente.", semestre: { ...sm } });
}

function responderJerarquia(metodo, ruta, cuerpo, idUsuario) {
  let m = /^\/semestres\/(\d+)(\/seleccionar|\/asignaturas)?$/.exec(ruta);

  if (m) {
    const id = Number(m[1]);
    const sm = semestreDelUsuario(id, idUsuario);
    if (!sm) return resp(404, { mensaje: "Semestre no encontrado." });

    if (metodo === "POST" && m[2] === "/asignaturas") {
      const error = validarAsignaturaSim(cuerpo);
      if (error) return resp(400, { mensaje: error });
      if (duplicaAsignatura(id, cuerpo.nombre)) return resp(409, { mensaje: "Ya existe una asignatura con ese nombre en este semestre." });
      const x = { idAsignatura: servidor.sigIdJerarquia++, idSemestre: id, nombre: cuerpo.nombre.trim(), color: cuerpo.color, profesor: cuerpo.profesor ?? null, aula: cuerpo.aula ?? null, notas: cuerpo.notas ?? null };
      servidor.asignaturas.push(x);
      return resp(201, { mensaje: "Asignatura creada correctamente.", asignatura: { ...x } });
    }
    if (metodo === "PUT" && m[2] === "/seleccionar") {
      servidor.semestres.filter((x) => x.idAgenda === sm.idAgenda).forEach((x) => (x.estatus = 0));
      sm.estatus = 1;
      return resp(200, { mensaje: "Semestre seleccionado correctamente.", semestre: { ...sm } });
    }
    if (metodo === "PUT" && !m[2]) {
      const error = validarSemestreSim(cuerpo);
      if (error) return resp(400, { mensaje: error });
      if (duplicaSemestre(sm.idAgenda, cuerpo.nombre, id)) return resp(409, { mensaje: "Ya existe un semestre con ese nombre en esta agenda." });
      Object.assign(sm, { nombre: cuerpo.nombre.trim(), fechaInicio: cuerpo.fechaInicio, fechaFin: cuerpo.fechaFin });
      return resp(200, { mensaje: "Semestre actualizado correctamente.", semestre: { ...sm } });
    }
    if (metodo === "DELETE" && !m[2]) {
      const hermanos = servidor.semestres.filter((x) => x.idAgenda === sm.idAgenda);
      if (hermanos.length <= 1) return resp(400, { mensaje: "No puedes eliminar tu único semestre." });
      const eraActivo = Number(sm.estatus) === 1;
      servidor.borrarSemestre(id);
      if (eraActivo) servidor.semestres.filter((x) => x.idAgenda === sm.idAgenda).sort((a, b) => b.idSemestre - a.idSemestre)[0].estatus = 1;
      return resp(200, { mensaje: "Semestre eliminado correctamente." });
    }
  }

  m = /^\/asignaturas\/(\d+)$/.exec(ruta);
  if (m) {
    const id = Number(m[1]);
    const x = asignaturaDelUsuario(id, idUsuario);
    if (!x) return resp(404, { mensaje: "Asignatura no encontrada." });
    if (metodo === "PUT") {
      const error = validarAsignaturaSim(cuerpo);
      if (error) return resp(400, { mensaje: error });
      if (duplicaAsignatura(x.idSemestre, cuerpo.nombre, id)) return resp(409, { mensaje: "Ya existe una asignatura con ese nombre en este semestre." });
      Object.assign(x, { nombre: cuerpo.nombre.trim(), color: cuerpo.color, profesor: cuerpo.profesor ?? null, aula: cuerpo.aula ?? null, notas: cuerpo.notas ?? null });
      return resp(200, { mensaje: "Asignatura actualizada correctamente.", asignatura: { ...x } });
    }
    if (metodo === "DELETE") {
      servidor.borrarAsignaturas(new Set([id]));
      return resp(200, { mensaje: "Asignatura eliminada correctamente." });
    }
  }

  return resp(404, { mensaje: "Ruta no encontrada." });
}

const resp = (estado, cuerpo) => ({ ok: estado >= 200 && estado < 300, status: estado, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) });
const respHtml = (estado) => ({ ok: estado >= 200 && estado < 300, status: estado, text: async () => "<html><body>Error</body></html>" });

const fetchNativo = global.fetch;
global.fetch = async (url, opciones = {}) => {
  if (servidor.modo === "offline") throw new TypeError("Network request failed");
  const metodo = opciones.method || "GET";
  const rutaApi = url.replace(`${URL_BASE_API}/api`, "");
  const esAgendas = rutaApi === "/agendas" || rutaApi.startsWith("/agendas/");
  // Las rutas de agendas se registran relativas a /api/agendas; las demás, completas.
  const ruta = esAgendas ? rutaApi.slice("/agendas".length) : rutaApi;
  servidor.peticiones.push(`${metodo} ${ruta || "/"}`);
  if (servidor.modo === "500") return resp(500, { mensaje: "Error interno" });
  if (servidor.modo === "401") return resp(401, { mensaje: "Sesión inválida o expirada." });
  if (servidor.modo === "html413" && metodo !== "GET") return respHtml(413);
  const auth = opciones.headers?.Authorization;
  const mUsuario = /^Bearer token-u(\d+)$/.exec(auth || "");
  if (!mUsuario) return resp(401, { mensaje: "No autorizado." });
  const idUsuario = Number(mUsuario[1]);
  const cuerpo = opciones.body ? JSON.parse(opciones.body) : {};
  const propias = () => servidor.agendas.filter((a) => a.idUsuario === idUsuario);
  let r;
  const mSemestreNuevo = esAgendas && metodo === "POST" ? /^\/(\d+)\/semestres$/.exec(ruta) : null;

  if (!esAgendas) {
    r = responderJerarquia(metodo, ruta, cuerpo, idUsuario);
  } else if (mSemestreNuevo) {
    r = crearSemestreSimulado(Number(mSemestreNuevo[1]), cuerpo, idUsuario);
  } else if (metodo === "GET" && ruta === "") {
    r = resp(200, { agendas: propias().sort((a, b) => b.idAgenda - a.idAgenda).map((a) => ({ ...a })) });
  } else if (metodo === "POST" && ruta === "") {
    const nombre = (cuerpo.nombre || "").trim();
    if (!nombre) r = resp(400, { mensaje: "El nombre de la agenda es obligatorio." });
    // OJO: el backend real compara el nombre contra TODOS los usuarios.
    else if (servidor.agendas.some((a) => norm(a.nombre) === norm(nombre))) r = resp(409, { mensaje: "Ya existe una agenda con ese nombre." });
    else { const a = servidor.sembrar(idUsuario, nombre, 0); r = resp(201, { agenda: { ...a }, semestre: { ...servidor.semestreDe(a.idAgenda) } }); }
  } else {
    const m = /^\/(\d+)(\/seleccionar|\/completa)?$/.exec(ruta);
    const id = m && Number(m[1]);
    const agenda = m && propias().find((a) => a.idAgenda === id);
    if (!m || !agenda) r = resp(404, { mensaje: "Agenda no encontrada." });
    else if (metodo === "GET" && m[2] === "/completa") r = resp(200, servidor.completa(id));
    else if (metodo === "PUT" && m[2]) { propias().forEach((a) => (a.estatus = 0)); agenda.estatus = 1; r = resp(200, { agenda: { ...agenda } }); }
    else if (metodo === "PUT") {
      const nombre = (cuerpo.nombre || "").trim();
      if (servidor.agendas.some((a) => a.idAgenda !== id && a.idUsuario === idUsuario && norm(a.nombre) === norm(nombre))) r = resp(409, { mensaje: "Ya existe una agenda con ese nombre." });
      else { agenda.nombre = nombre; r = resp(200, { agenda: { ...agenda } }); }
    } else if (metodo === "DELETE") {
      if (propias().length <= 1) r = resp(400, { mensaje: "No puedes eliminar tu única agenda." });
      else {
        const eraActiva = agenda.estatus === 1;
        servidor.borrarAgenda(id);
        if (eraActiva) propias().sort((a, b) => b.idAgenda - a.idAgenda)[0].estatus = 1;   // el backend activa otra
        r = resp(200, { mensaje: "ok" });
      }
    }
  }
  if (servidor.perderRespuestaUnaVez && metodo === "POST") { servidor.perderRespuestaUnaVez = false; throw new TypeError("Network request failed"); }
  return r;
};

// ---------- Código bajo prueba ----------
const repo = require(path.join(BUILD, "models/repositories/agendasRepository.js"));
const cola = require(path.join(BUILD, "models/repositories/colaSincronizacionRepository.js"));
const sem = require(path.join(BUILD, "models/repositories/semestresRepository.js"));
const asig = require(path.join(BUILD, "models/repositories/asignaturasRepository.js"));
const recs = require(path.join(BUILD, "models/repositories/recordatoriosRepository.js"));
const sesion = require(path.join(BUILD, "models/repositories/sesionRepository.js"));
const { sincronizarDatos } = require(path.join(BUILD, "models/services/sincronizacionService.js"));
const { obtenerBaseDatos } = require(path.join(BUILD, "models/database/baseDatos.js"));
const { ErrorApi, esErrorApi, esErrorDeConexion, esErrorDeRed } = require(path.join(BUILD, "models/services/errorApi.js"));
const { solicitarJson } = require(path.join(BUILD, "models/services/http.js"));
const { migraciones } = require(path.join(BUILD, "models/database/esquemaLocal.js"));
const { DatabaseSync: BaseSqlite } = require("node:sqlite");

const U = 1;
const nombres = async () => (await repo.listarAgendasLocales(U)).map((a) => a.nombre);
const activas = async () => (await repo.listarAgendasLocales(U)).filter((a) => a.estatus).map((a) => a.nombre);
const nombresServidor = (u = U) => servidor.agendas.filter((a) => a.idUsuario === u).sort((a, b) => b.idAgenda - a.idAgenda).map((a) => a.nombre);
const sync = () => sincronizarDatos(U);

async function reiniciar() {
  servidor.reiniciar();
  const db = await obtenerBaseDatos();
  await db.execAsync("DELETE FROM agenda; DELETE FROM colaSincronizacion; DELETE FROM sesion; DELETE FROM sqlite_sequence;");   // las demás tablas caen en cascada
  almacen.clear();
  almacen.set("agendaToken", `token-u${U}`);
}

const pruebas = [];
const prueba = (nombre, fn) => pruebas.push({ nombre, fn });

prueba("migración: user_version = 6 y tablas creadas", async () => {
  const db = await obtenerBaseDatos();
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version, 6);
  const t = (await db.getAllAsync("SELECT name FROM sqlite_master WHERE type='table'")).map((x) => x.name);
  for (const n of ["agenda", "sesion", "colaSincronizacion", "semestre", "asignatura", "clase", "tarea", "examen", "recordatorio"]) assert.ok(t.includes(n), n);
});

prueba("primer login en línea: la agenda del servidor se descarga", async () => {
  servidor.sembrar(U, "Mi Agenda", 1);
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0);
  assert.deepEqual(await nombres(), ["Mi Agenda"]);
  assert.deepEqual(await activas(), ["Mi Agenda"]);
});

prueba("sin conexión: crear, editar, seleccionar → todo local y en cola; al volver la red se envía en orden", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  servidor.modo = "offline";
  const a = await repo.crearAgendaLocal(U, "Escuela");
  assert.equal(a.idServidor, null);
  await repo.crearAgendaLocal(U, "Trabajo");
  await repo.editarAgendaLocal(U, a.idAgenda, "Escuela 2026");      // se fusiona con la creación pendiente
  await repo.seleccionarAgendaLocal(U, a.idAgenda);
  assert.deepEqual(await nombres(), ["Trabajo", "Escuela 2026", "Mi Agenda"]);
  assert.deepEqual(await activas(), ["Escuela 2026"]);
  assert.equal(await cola.contarOperacionesPendientes(U), 3);       // crear, crear, seleccionar (editar fusionada)
  let r = await sync();
  assert.equal(r.estado, "sinConexion"); assert.equal(r.pendientes, 3);
  assert.deepEqual(await activas(), ["Escuela 2026"], "el trabajo local no se pierde");

  servidor.modo = "ok";
  const idLocalAntes = a.idAgenda;
  r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0); assert.equal(r.rechazadas.length, 0);
  assert.deepEqual(nombresServidor(), ["Trabajo", "Escuela 2026", "Mi Agenda"]);
  assert.equal(servidor.agendas.filter((x) => x.estatus).map((x) => x.nombre).join(), "Escuela 2026");
  const local = await repo.listarAgendasLocales(U);
  assert.deepEqual(local.map((x) => x.nombre), ["Trabajo", "Escuela 2026", "Mi Agenda"]);
  assert.ok(local.every((x) => x.idServidor !== null));
  assert.ok(local.some((x) => x.idAgenda === idLocalAntes), "el id local se conserva para la interfaz");
});

prueba("crear y eliminar sin conexión una agenda nunca sincronizada → no se envía nada", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  servidor.modo = "offline";
  const a = await repo.crearAgendaLocal(U, "Temporal");
  await repo.editarAgendaLocal(U, a.idAgenda, "Temporal 2");
  await repo.eliminarAgendaLocal(U, a.idAgenda);
  assert.equal(await cola.contarOperacionesPendientes(U), 0);
  servidor.modo = "ok"; servidor.peticiones = [];
  await sync();
  assert.ok(servidor.peticiones.length > 0 && servidor.peticiones.every((p) => p.startsWith("GET")), "solo la descarga, sin POST/PUT/DELETE");
  assert.deepEqual(await nombres(), ["Mi Agenda"]);
});

prueba("eliminar la agenda activa sin conexión (seleccionar reemplazo + eliminar) respeta el orden", async () => {
  const x = servidor.sembrar(U, "A", 1); servidor.sembrar(U, "B", 0); await sync();
  servidor.modo = "offline";
  const locales = await repo.listarAgendasLocales(U);
  const A = locales.find((l) => l.nombre === "A"), B = locales.find((l) => l.nombre === "B");
  await repo.seleccionarAgendaLocal(U, B.idAgenda);
  await repo.eliminarAgendaLocal(U, A.idAgenda);
  assert.deepEqual(await nombres(), ["B"]); assert.deepEqual(await activas(), ["B"]);
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado");
  assert.deepEqual(nombresServidor(), ["B"]);
  assert.deepEqual(servidor.agendas.filter((a) => a.estatus).map((a) => a.nombre), ["B"]);
  void x;
});

prueba("no se puede eliminar la única agenda (regla local)", async () => {
  servidor.sembrar(U, "Única", 1); await sync();
  const [a] = await repo.listarAgendasLocales(U);
  await assert.rejects(repo.eliminarAgendaLocal(U, a.idAgenda), /única agenda/);
});

prueba("nombre duplicado: se valida localmente sin conexión (sin distinguir mayúsculas)", async () => {
  servidor.sembrar(U, "Escuela", 1); await sync();
  await assert.rejects(repo.crearAgendaLocal(U, "escuela"), /Ya existe una agenda con ese nombre/);
  const b = await repo.crearAgendaLocal(U, "Otra");
  await assert.rejects(repo.editarAgendaLocal(U, b.idAgenda, "ESCUELA"), /Ya existe/);
  await repo.editarAgendaLocal(U, b.idAgenda, "Otra"); // mismo nombre propio: permitido
});

prueba("el servidor rechaza una creación (409 por nombre de OTRO usuario): se descarta, se informa y queda consistente", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); servidor.sembrar(2, "Gimnasio", 1); await sync();
  servidor.modo = "offline";
  const g = await repo.crearAgendaLocal(U, "Gimnasio");
  await repo.editarAgendaLocal(U, g.idAgenda, "Gimnasio"); // sin cambio efectivo
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0);
  assert.equal(r.rechazadas.length, 1); assert.equal(r.rechazadas[0].nombre, "Gimnasio");
  assert.deepEqual(await nombres(), ["Mi Agenda"]);
});

prueba("respuesta perdida al crear: el reintento (409) se cura solo y NO se avisa ni se duplica", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  servidor.modo = "ok";
  await repo.crearAgendaLocal(U, "Nueva");
  servidor.perderRespuestaUnaVez = true;                  // el servidor la crea pero el cliente no ve la respuesta
  let r = await sync();
  assert.equal(r.estado, "sinConexion"); assert.equal(r.pendientes, 1);
  assert.deepEqual(nombresServidor(), ["Nueva", "Mi Agenda"]);
  r = await sync();                                        // reintento → 409 → se reconcilia
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0, "no debe alertar");
  assert.deepEqual(await nombres(), ["Nueva", "Mi Agenda"]);
  assert.deepEqual(nombresServidor(), ["Nueva", "Mi Agenda"]);
});

prueba("401 (sesión vencida): se detiene, avisa y conserva la cola", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  await repo.crearAgendaLocal(U, "Pendiente");
  servidor.modo = "401";
  const r = await sync();
  assert.equal(r.estado, "sesionExpirada"); assert.equal(r.pendientes, 1);
  assert.deepEqual(await nombres(), ["Pendiente", "Mi Agenda"]);
  servidor.modo = "ok";                                    // vuelve a iniciar sesión
  const r2 = await sync();
  assert.equal(r2.estado, "sincronizado"); assert.deepEqual(nombresServidor(), ["Pendiente", "Mi Agenda"]);
});

prueba("500: conserva la cola, cuenta el intento y se recupera después", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  await repo.crearAgendaLocal(U, "X");
  servidor.modo = "500";
  const r = await sync();
  assert.equal(r.estado, "error"); assert.equal(r.pendientes, 1);
  const op = await cola.obtenerPrimeraOperacion(U);
  assert.equal(op.intentos, 1); assert.match(op.ultimoError, /Error interno/);
  servidor.modo = "ok";
  assert.equal((await sync()).estado, "sincronizado");
  assert.deepEqual(nombresServidor(), ["X", "Mi Agenda"]);
});

prueba("descarga: cambios de otro dispositivo (alta, renombre, baja, activa) se reflejan y los ids locales se conservan", async () => {
  const a = servidor.sembrar(U, "A", 1); const b = servidor.sembrar(U, "B", 0); await sync();
  const antes = await repo.listarAgendasLocales(U);
  const idLocalA = antes.find((x) => x.nombre === "A").idAgenda;
  a.nombre = "A renombrada"; a.estatus = 0; b.estatus = 1; servidor.sembrar(U, "C", 0);
  await sync();
  const despues = await repo.listarAgendasLocales(U);
  assert.deepEqual(despues.map((x) => x.nombre), ["C", "B", "A renombrada"]);
  assert.deepEqual(await activas(), ["B"]);
  assert.equal(despues.find((x) => x.nombre === "A renombrada").idAgenda, idLocalA);
  servidor.agendas = servidor.agendas.filter((x) => x.nombre !== "C");
  await sync();
  assert.deepEqual(await nombres(), ["B", "A renombrada"]);
});

prueba("descarga: intercambio de nombres entre dos agendas no choca con el índice único", async () => {
  const a = servidor.sembrar(U, "Uno", 1); const b = servidor.sembrar(U, "Dos", 0); await sync();
  a.nombre = "Dos"; b.nombre = "Uno";
  const r = await sync();
  assert.equal(r.estado, "sincronizado");
  assert.deepEqual((await repo.listarAgendasLocales(U)).map((x) => `${x.idServidor}:${x.nombre}`), [`${b.idAgenda}:Uno`, `${a.idAgenda}:Dos`]);
});

prueba("no se pisa el trabajo sin enviar: con operaciones pendientes no se reconcilia", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  servidor.sembrar(U, "Remota", 0);
  await repo.crearAgendaLocal(U, "Local");
  servidor.modo = "500";
  await sync();
  assert.deepEqual(await nombres(), ["Local", "Mi Agenda"], "'Remota' no aparece hasta que la cola se vacíe");
  servidor.modo = "ok"; await sync();
  assert.deepEqual(await nombres(), ["Local", "Remota", "Mi Agenda"]);
});

prueba("garantizarUnaAgendaActiva: corrige 0 o varias activas y lo sincroniza", async () => {
  servidor.sembrar(U, "A", 0); servidor.sembrar(U, "B", 0); await sync();
  assert.equal(await repo.garantizarUnaAgendaActiva(U), true);
  assert.equal((await activas()).length, 1);
  assert.equal(await repo.garantizarUnaAgendaActiva(U), false);
  await sync();
  assert.equal(servidor.agendas.filter((x) => x.estatus).length, 1);
  servidor.agendas.forEach((x) => (x.estatus = 1));          // varias activas en el servidor
  await sync();
  assert.equal(await repo.garantizarUnaAgendaActiva(U), true);
  await sync();
  assert.equal(servidor.agendas.filter((x) => x.estatus).length, 1);
});

prueba("eliminación con 404 en el servidor (ya borrada desde otro dispositivo): se cumple sin avisar", async () => {
  servidor.sembrar(U, "A", 1); const b = servidor.sembrar(U, "B", 0); await sync();
  const B = (await repo.listarAgendasLocales(U)).find((x) => x.nombre === "B");
  await repo.eliminarAgendaLocal(U, B.idAgenda);
  servidor.agendas = servidor.agendas.filter((x) => x.idAgenda !== b.idAgenda);
  const r = await sync();
  assert.equal(r.rechazadas.length, 0); assert.deepEqual(await nombres(), ["A"]);
});

prueba("aislamiento por usuario: la cola y las agendas de otro usuario no se mezclan", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  await repo.crearAgendaLocal(U, "De U1");
  assert.equal(await cola.contarOperacionesPendientes(2), 0);
  assert.deepEqual((await repo.listarAgendasLocales(2)), []);
  almacen.set("agendaToken", "token-u2");                  // el usuario 2 inicia sesión en el mismo dispositivo
  const r2 = await sincronizarDatos(2);
  assert.equal(r2.estado, "sincronizado");
  assert.equal(await cola.contarOperacionesPendientes(U), 1, "no toca la cola del usuario 1");
  assert.deepEqual(await nombres(), ["De U1", "Mi Agenda"], "ni las agendas del usuario 1");
});

prueba("sesión en caché: guardar, leer y borrar el perfil (sin contraseña)", async () => {
  const perfil = { idUsuario: 7, nombre: "Ana", correo: "ana@x.com", tipo: "Usuario" };
  await sesion.guardarPerfil(perfil);
  assert.deepEqual(await sesion.obtenerPerfilGuardado(), perfil);
  await sesion.guardarPerfil({ ...perfil, nombre: "Ana B" });
  assert.equal((await sesion.obtenerPerfilGuardado()).nombre, "Ana B");
  const db = await obtenerBaseDatos();
  const cols = (await db.getAllAsync("PRAGMA table_info(sesion)")).map((c) => c.name);
  assert.ok(!cols.some((c) => /contrase|password|hash/i.test(c)));
  await sesion.borrarPerfilGuardado();
  assert.equal(await sesion.obtenerPerfilGuardado(), null);
});

prueba("clasificación de errores (ErrorApi / red / 5xx)", async () => {
  const e = new ErrorApi("x", 409);
  assert.ok(e instanceof Error && e instanceof ErrorApi && esErrorApi(e) && e.estado === 409);
  assert.equal(esErrorDeConexion(new TypeError("Network request failed")), true);
  assert.equal(esErrorDeConexion(Object.assign(new Error("t"), { name: "AbortError" })), true);
  assert.equal(esErrorDeConexion(new ErrorApi("s", 503)), true);
  assert.equal(esErrorDeConexion(new ErrorApi("s", 401)), false);
  assert.equal(esErrorDeConexion(new Error("otro")), false);
});

prueba("authService.obtenerPerfil: conserva el token sin red/5xx y lo borra solo con 401/403/404", async () => {
  const auth = require(path.join(BUILD, "models/services/authService.js"));
  const original = global.fetch;
  const caso = async (fetchFalso) => { global.fetch = fetchFalso; almacen.set("agendaToken", "tok"); try { await auth.obtenerPerfil(); } catch (e) { return e; } finally { global.fetch = original; } };
  let e = await caso(async () => { throw new TypeError("Network request failed"); });
  assert.ok(!esErrorApi(e) && almacen.get("agendaToken") === "tok");
  e = await caso(async () => resp(500, { mensaje: "x" }));
  assert.ok(esErrorApi(e) && e.estado === 500 && almacen.get("agendaToken") === "tok");
  e = await caso(async () => resp(401, { mensaje: "vencida" }));
  assert.ok(esErrorApi(e) && e.estado === 401 && !almacen.has("agendaToken"));
  almacen.delete("agendaToken");
  global.fetch = original;
  e = await auth.obtenerPerfil().catch((x) => x);
  assert.ok(esErrorApi(e) && e.estado === 401 && e.message === "No existe una sesión activa.");
  const ok = await (async () => { global.fetch = async () => resp(200, { usuario: { idUsuario: 1 } }); almacen.set("agendaToken", "tok"); try { return await auth.obtenerPerfil(); } finally { global.fetch = original; } })();
  assert.deepEqual(ok, { idUsuario: 1 });
});


// ============================ Etapas A-D: pruebas nuevas ============================

const localesDe = async (tabla, extra = "") => (await (await obtenerBaseDatos()).getAllAsync(`SELECT * FROM ${tabla} ${extra}`));

prueba("esquema local: clase y recordatorio usan fechaBase (igual que el servidor)", async () => {
  const db = await obtenerBaseDatos();
  for (const t of ["clase", "recordatorio"]) {
    const cols = (await db.getAllAsync(`PRAGMA table_info(${t})`)).map((c) => c.name);
    assert.ok(cols.includes("fechaBase"), `${t} sin fechaBase`);
    assert.ok(!cols.includes("fechaVencimiento"), `${t} aún tiene fechaVencimiento`);
  }
  const colsT = (await db.getAllAsync("PRAGMA table_info(tarea)")).map((c) => c.name);
  assert.ok(colsT.includes("fechaVencimiento"), "tarea conserva fechaVencimiento");
});

prueba("crear una agenda local crea su 'Semestre 1' activo en la misma transacción; al sincronizar se enlaza sin duplicar", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  servidor.modo = "offline";
  const a = await repo.crearAgendaLocal(U, "Escuela");
  let sem = await localesDe("semestre", `WHERE idAgenda = ${a.idAgenda}`);
  assert.equal(sem.length, 1); assert.equal(sem[0].nombre, "Semestre 1"); assert.equal(sem[0].estatus, 1); assert.equal(sem[0].idServidor, null);
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado");
  const idServidorAgenda = (await repo.obtenerAgendaPorId(a.idAgenda)).idServidor;
  const semServidor = servidor.semestreDe(idServidorAgenda);
  sem = await localesDe("semestre", `WHERE idAgenda = ${a.idAgenda}`);
  assert.equal(sem.length, 1, "no se duplica");
  assert.equal(sem[0].idServidor, semServidor.idSemestre, "queda enlazado con el del servidor");
  assert.equal(servidor.semestres.filter((x) => x.idAgenda === idServidorAgenda).length, 1);
});

prueba("nombres únicos sin acentos ni mayúsculas (como MySQL): se rechazan localmente", async () => {
  servidor.sembrar(U, "Matemáticas", 1); await sync();
  await assert.rejects(repo.crearAgendaLocal(U, "matematicas"), /Ya existe una agenda con ese nombre/);
  await assert.rejects(repo.crearAgendaLocal(U, "MATEMÁTICAS  "), /Ya existe/);
  const b = await repo.crearAgendaLocal(U, "Fisica");
  await assert.rejects(repo.editarAgendaLocal(U, b.idAgenda, "Matematicás"), /Ya existe/);
  await repo.crearAgendaLocal(U, "Química");
  await assert.rejects(repo.crearAgendaLocal(U, "quimica"), /Ya existe/);
});

prueba("descarga: la jerarquía de la agenda ACTIVA se guarda completa con ids del servidor", async () => {
  const a = servidor.sembrar(U, "Escuela", 1); const otra = servidor.sembrar(U, "Otra", 0);
  const sem = servidor.semestreDe(a.idAgenda);
  const mate = servidor.sembrarAsignatura(sem.idSemestre, "Matemáticas", { profesor: "Ana", aula: "B2" });
  const fis = servidor.sembrarAsignatura(sem.idSemestre, "Física");
  servidor.sembrarClase(mate.idAsignatura, { dias: "Lunes,Jueves", aula: "A1" });
  servidor.sembrarTarea(fis.idAsignatura, "Informe", { prioridad: "Alta" });
  servidor.sembrarExamen(mate.idAsignatura, "Parcial 1", { tipo: "Practico" });
  servidor.sembrarRecordatorio(a.idAgenda, "Pagar inscripción", { repeticion: "Mensual" });
  // Datos de la agenda NO activa: no deben descargarse.
  servidor.sembrarAsignatura(servidor.semestreDe(otra.idAgenda).idSemestre, "Historia");
  servidor.peticiones = [];
  const r = await sync();
  assert.equal(r.estado, "sincronizado");
  assert.ok(servidor.peticiones.includes(`GET /${a.idAgenda}/completa`));
  assert.ok(!servidor.peticiones.includes(`GET /${otra.idAgenda}/completa`), "solo la activa");
  assert.deepEqual((await localesDe("asignatura", "ORDER BY nombre")).map((x) => x.nombre), ["Física", "Matemáticas"]);
  const m = (await localesDe("asignatura")).find((x) => x.nombre === "Matemáticas");
  assert.equal(m.idServidor, mate.idAsignatura); assert.equal(m.profesor, "Ana"); assert.equal(m.aula, "B2");
  const cl = await localesDe("clase"); assert.equal(cl.length, 1); assert.equal(cl[0].dias, "Lunes,Jueves"); assert.equal(cl[0].idAsignatura, m.idAsignatura); assert.equal(cl[0].fechaBase, "2026-01-05");
  const ta = await localesDe("tarea"); assert.equal(ta.length, 1); assert.equal(ta[0].prioridad, "Alta");
  const ex = await localesDe("examen"); assert.equal(ex.length, 1); assert.equal(ex[0].tipo, "Practico");
  const re = await localesDe("recordatorio"); assert.equal(re.length, 1); assert.equal(re[0].repeticion, "Mensual"); assert.equal(re[0].fechaBase, "2026-02-10");
  const se = await localesDe("semestre"); assert.equal(se.length, 1); assert.equal(se[0].fechaInicio, "2026-01-01");
});

prueba("descarga: cambios del servidor (alta, renombre, intercambio de nombres, baja) conservan los ids locales", async () => {
  const a = servidor.sembrar(U, "Escuela", 1); const sem = servidor.semestreDe(a.idAgenda);
  const x = servidor.sembrarAsignatura(sem.idSemestre, "Uno"); const y = servidor.sembrarAsignatura(sem.idSemestre, "Dos");
  const t = servidor.sembrarTarea(x.idAsignatura, "Tarea 1"); servidor.sembrarTarea(y.idAsignatura, "Tarea 2");
  await sync();
  const antes = await localesDe("asignatura"); const idLocalUno = antes.find((q) => q.nombre === "Uno").idAsignatura;
  x.nombre = "Dos"; y.nombre = "Uno";                         // intercambio: no debe chocar con el índice único
  servidor.sembrarClase(x.idAsignatura);                       // alta
  servidor.tareas = servidor.tareas.filter((q) => q !== t);    // baja
  const r = await sync();
  assert.equal(r.estado, "sincronizado");
  const despues = await localesDe("asignatura");
  assert.equal(despues.find((q) => q.idServidor === x.idAsignatura).nombre, "Dos");
  assert.equal(despues.find((q) => q.idServidor === x.idAsignatura).idAsignatura, idLocalUno, "id local estable");
  assert.equal((await localesDe("clase")).length, 1);
  assert.deepEqual((await localesDe("tarea")).map((q) => q.nombre), ["Tarea 2"]);
  servidor.asignaturas = servidor.asignaturas.filter((q) => q !== y);   // baja de asignatura: cae en cascada
  servidor.tareas = [];
  await sync();
  assert.deepEqual((await localesDe("asignatura")).map((q) => q.nombre), ["Dos"]);
  assert.equal((await localesDe("tarea")).length, 0);
});

prueba("cambiar la agenda activa descarga la jerarquía de la nueva", async () => {
  const a = servidor.sembrar(U, "A", 1); const b = servidor.sembrar(U, "B", 0);
  servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "DeA");
  servidor.sembrarAsignatura(servidor.semestreDe(b.idAgenda).idSemestre, "DeB");
  await sync();
  assert.deepEqual((await localesDe("asignatura")).map((q) => q.nombre), ["DeA"]);
  const B = (await repo.listarAgendasLocales(U)).find((q) => q.nombre === "B");
  await repo.seleccionarAgendaLocal(U, B.idAgenda);
  await sync();
  assert.deepEqual((await localesDe("asignatura", "ORDER BY nombre")).map((q) => q.nombre), ["DeA", "DeB"], "lo ya descargado se conserva y se suma lo de la nueva");
  assert.ok(servidor.peticiones.includes(`GET /${b.idAgenda}/completa`));
});

prueba("con operaciones pendientes no se descarga la jerarquía (no se pisa trabajo sin enviar)", async () => {
  const a = servidor.sembrar(U, "A", 1); await sync();
  servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Nueva remota");
  servidor.modo = "offline";
  await repo.crearAgendaLocal(U, "Local");
  servidor.modo = "500"; await sync();
  assert.equal((await localesDe("asignatura")).length, 0);
  servidor.modo = "ok"; await sync();
  assert.deepEqual((await localesDe("asignatura")).map((q) => q.nombre), ["Nueva remota"]);
});

prueba("reconciliarJerarquia: una operación encolada mientras se descarga hace que se omita (sin perder el cambio)", async () => {
  const a = servidor.sembrar(U, "A", 1); await sync();
  const completa = servidor.completa(a.idAgenda);
  await repo.crearAgendaLocal(U, "Mientras tanto");          // deja una operación en la cola
  const jer = require(path.join(BUILD, "models/repositories/jerarquiaRepository.js"));
  assert.equal(await jer.reconciliarJerarquia(U, a.idAgenda, completa), false);
  assert.equal(await repo.reconciliarConServidor(U, [{ ...servidor.agendas[0] }]), false);
  assert.deepEqual(await nombres(), ["Mientras tanto", "A"]);
});

prueba("descarga de un servidor sin el campo archivado: se conserva el archivado local; con el campo, manda el servidor", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const rec = servidor.sembrarRecordatorio(a.idAgenda, "Pagar");
  await sync();
  const db = await obtenerBaseDatos();
  await db.runAsync("UPDATE recordatorio SET archivado = 1");
  const jer = require(path.join(BUILD, "models/repositories/jerarquiaRepository.js"));
  const sinCampo = servidor.completa(a.idAgenda);              // el servidor de prueba no envía `archivado`
  assert.equal(await jer.reconciliarJerarquia(U, a.idAgenda, sinCampo), true);
  assert.equal((await recs.listarRecordatoriosLocales(U))[0].archivado, 1, "no se reinicia");
  const conCampo = servidor.completa(a.idAgenda);
  conCampo.recordatorios = conCampo.recordatorios.map((r) => ({ ...r, archivado: 0 }));
  assert.equal(await jer.reconciliarJerarquia(U, a.idAgenda, conCampo), true);
  assert.equal((await recs.listarRecordatoriosLocales(U))[0].archivado, 0, "el servidor manda");
});

prueba("archivar un recordatorio ya sincronizado: se envía archivado=true y la descarga posterior lo conserva", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const rec = servidor.sembrarRecordatorio(a.idAgenda, "Pagar", { estado: "Hecho", archivado: 0 });
  await sync();
  const [local] = await recs.listarRecordatoriosLocales(U);
  await recs.cambiarArchivadoRecordatorioLocal(U, local.idRecordatorio, true);
  const original = global.fetch; let cuerpoPut = null;
  global.fetch = async (url, op = {}) => {
    const m = /\/recordatorios\/(\d+)$/.exec(String(url));
    if (m && op.method === "PUT") {
      cuerpoPut = JSON.parse(op.body);
      Object.assign(servidor.recordatorios.find((x) => x.idRecordatorio === Number(m[1])), { estado: cuerpoPut.estado, archivado: cuerpoPut.archivado ? 1 : 0 });
      return resp(200, { mensaje: "Recordatorio actualizado correctamente." });
    }
    return original(url, op);
  };
  try {
    const r = await sync();
    assert.equal(r.estado, "sincronizado");
  } finally { global.fetch = original; }
  assert.equal(cuerpoPut.archivado, true); assert.equal(cuerpoPut.estado, "Hecho");
  const [despues] = await recs.listarRecordatoriosLocales(U);
  assert.equal(despues.archivado, 1); assert.equal(despues.estado, "Hecho");
});

prueba("tareas: crear sin conexión (color de su asignatura), archivar y eliminar; al sincronizar se envían POST, PUT y DELETE", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const asigS = servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Cálculo", { color: "#EB5757" });
  await sync();
  const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
  const [asigL] = await tareas.listarAsignaturasElegibles(U);
  assert.equal(asigL.nombre, "Cálculo");
  await assert.rejects(tareas.crearTareaLocal(U, { idAsignatura: 99999, nombre: "x", nota: null, fechaVencimiento: "2026-03-01", horaVencimiento: "09:00:00", prioridad: "Nula", estado: "Pendiente" }), /Asignatura no encontrada/);

  const id = await tareas.crearTareaLocal(U, { idAsignatura: asigL.idAsignatura, nombre: "Tarea 1", nota: null, fechaVencimiento: "2026-03-01", horaVencimiento: "09:00:00", prioridad: "Alta", estado: "Pendiente" });
  let [t] = await tareas.listarTareasLocales(U);
  assert.equal(t.color, "#EB5757"); assert.equal(t.asignatura, "Cálculo"); assert.equal(t.archivado, 0);

  const llamadas = []; const original = global.fetch;
  let idTareaServidor = null;
  // El servidor simulado guarda lo que recibe, como el real.
  global.fetch = async (url, op = {}) => {
    const u = String(url);
    if (/\/asignaturas\/\d+\/tareas$/.test(u) && op.method === "POST") {
      const cuerpo = JSON.parse(op.body); llamadas.push(["POST", u, cuerpo]);
      const t = servidor.sembrarTarea(asigS.idAsignatura, cuerpo.nombre, cuerpo); idTareaServidor = t.idTarea;
      return resp(201, { mensaje: "ok", tarea: { idTarea: t.idTarea } });
    }
    const m = /\/tareas\/(\d+)$/.exec(u);
    if (m && (op.method === "PUT" || op.method === "DELETE")) {
      const cuerpo = op.body && JSON.parse(op.body); llamadas.push([op.method, u, cuerpo]);
      if (op.method === "PUT") Object.assign(servidor.tareas.find((x) => x.idTarea === Number(m[1])), cuerpo);
      else servidor.tareas = servidor.tareas.filter((x) => x.idTarea !== Number(m[1]));
      return resp(200, { mensaje: "ok" });
    }
    return original(url, op);
  };
  try {
    // Crear + archivar antes de sincronizar: se fusiona en una sola creación con archivado=true.
    await tareas.cambiarArchivadoTareaLocal(U, id, true);
    assert.equal(await cola.contarOperacionesPendientes(U), 1);
    await sync();
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0][0], "POST"); assert.ok(llamadas[0][1].endsWith(`/asignaturas/${asigS.idAsignatura}/tareas`));
    assert.equal(llamadas[0][2].archivado, true); assert.equal(llamadas[0][2].estado, "Pendiente");
    assert.equal((await tareas.obtenerTareaPorId(id)).idServidor, idTareaServidor);

    // Desarchivar y marcar hecha ya sincronizada: PUT.
    await tareas.cambiarArchivadoTareaLocal(U, id, false);
    await tareas.cambiarEstadoTareaLocal(U, id, "Hecho");
    await sync();
    const put = llamadas.find((l) => l[0] === "PUT");
    assert.ok(put[1].endsWith(`/tareas/${idTareaServidor}`)); assert.equal(put[2].archivado, false); assert.equal(put[2].estado, "Hecho");

    await tareas.eliminarTareaLocal(U, id);
    assert.equal((await tareas.listarTareasLocales(U)).length, 0, "se oculta de inmediato");
    await sync();
    assert.ok(llamadas.some((l) => l[0] === "DELETE" && l[1].endsWith(`/tareas/${idTareaServidor}`)));
    assert.equal(await tareas.obtenerTareaPorId(id), null, "se borra al confirmar el servidor");
  } finally { global.fetch = original; }
});

prueba("tareas: una tarea creada en una asignatura aún no sincronizada espera (no se envía ni se pierde)", async () => {
  servidor.sembrar(U, "A", 1); await sync();
  const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
  servidor.modo = "offline";
  const sem = await (await obtenerBaseDatos()).getFirstAsync("SELECT idSemestre FROM semestre LIMIT 1");
  const asigL = await asig.crearAsignaturaLocal(U, sem.idSemestre, { nombre: "Nueva", color: "#6035E8" });
  const id = await tareas.crearTareaLocal(U, { idAsignatura: asigL.idAsignatura, nombre: "T", nota: null, fechaVencimiento: "2026-03-01", horaVencimiento: "09:00:00", prioridad: "Nula", estado: "Pendiente" });
  assert.equal(await cola.contarOperacionesPendientes(U), 2);
  assert.equal((await tareas.listarTareasLocales(U)).length, 1);
  assert.equal(await tareas.obtenerAsignaturaServidorDeTarea(id), null);
  servidor.modo = "online";
});

prueba("exámenes: se listan con color de su asignatura; archivar y editar envían PUT con tipo y archivado; eliminar envía DELETE", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const asigS = servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Física", { color: "#27AE60" });
  const exS = servidor.sembrarExamen(asigS.idAsignatura, "Parcial 1", { tipo: "Oral" });
  await sync();
  const ex = require(path.join(BUILD, "models/repositories/examenesRepository.js"));
  let [e] = await ex.listarExamenesLocales(U);
  assert.equal(e.color, "#27AE60"); assert.equal(e.tipo, "Oral"); assert.equal(e.asignatura, "Física");

  const llamadas = []; const original = global.fetch;
  global.fetch = async (url, op = {}) => {
    const u = String(url);
    const m = /\/examenes\/(\d+)$/.exec(u);
    if (m && (op.method === "PUT" || op.method === "DELETE")) {
      const cuerpo = op.body && JSON.parse(op.body); llamadas.push([op.method, u, cuerpo]);
      if (op.method === "PUT") Object.assign(servidor.examenes.find((x) => x.idExamen === Number(m[1])), cuerpo);
      else servidor.examenes = servidor.examenes.filter((x) => x.idExamen !== Number(m[1]));
      return resp(200, { mensaje: "ok" });
    }
    return original(url, op);
  };
  try {
    await ex.cambiarArchivadoExamenLocal(U, e.idExamen, true);
    await sync();
    assert.equal(llamadas[0][0], "PUT"); assert.ok(llamadas[0][1].endsWith(`/examenes/${exS.idExamen}`));
    assert.equal(llamadas[0][2].archivado, true); assert.equal(llamadas[0][2].tipo, "Oral");
    await ex.eliminarExamenLocal(U, e.idExamen);
    await sync();
    assert.equal(llamadas[1][0], "DELETE");
    assert.equal(await ex.obtenerExamenPorId(e.idExamen), null);
  } finally { global.fetch = original; }
});

prueba("exámenes: crear sin conexión (tipo y color de su asignatura) y sincronizar con POST; queda enlazado al servidor", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const asigS = servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Química", { color: "#2F80ED" });
  await sync();
  const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
  const ex = require(path.join(BUILD, "models/repositories/examenesRepository.js"));
  const [asigL] = await tareas.listarAsignaturasElegibles(U);
  await assert.rejects(ex.crearExamenLocal(U, { idAsignatura: 99999, nombre: "x", nota: null, fechaVencimiento: "2026-03-01", horaVencimiento: "09:00:00", prioridad: "Nula", estado: "Pendiente" }), /Asignatura no encontrada/);
  const id = await ex.crearExamenLocal(U, { idAsignatura: asigL.idAsignatura, nombre: "Final", tipo: "Practico", nota: null, fechaVencimiento: "2026-06-01", horaVencimiento: "08:00:00", prioridad: "Alta", estado: "Pendiente" });
  let [e] = await ex.listarExamenesLocales(U);
  assert.equal(e.color, "#2F80ED"); assert.equal(e.tipo, "Practico"); assert.equal(e.archivado, 0);

  const llamadas = []; const original = global.fetch;
  global.fetch = async (url, op = {}) => {
    if (/\/asignaturas\/\d+\/examenes$/.test(String(url)) && op.method === "POST") {
      const cuerpo = JSON.parse(op.body); llamadas.push([String(url), cuerpo]);
      const x = servidor.sembrarExamen(asigS.idAsignatura, cuerpo.nombre, cuerpo);
      return resp(201, { mensaje: "ok", examen: { idExamen: x.idExamen } });
    }
    return original(url, op);
  };
  try {
    await ex.cambiarArchivadoExamenLocal(U, id, true);          // se fusiona con la creación pendiente
    assert.equal(await cola.contarOperacionesPendientes(U), 1);
    const r = await sync();
    assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
    assert.equal(llamadas.length, 1);
    assert.ok(llamadas[0][0].endsWith(`/asignaturas/${asigS.idAsignatura}/examenes`));
    assert.equal(llamadas[0][1].tipo, "Practico"); assert.equal(llamadas[0][1].archivado, true);
    const guardado = await ex.obtenerExamenPorId(id);
    assert.ok(guardado.idServidor != null); assert.equal(guardado.archivado, 1);
  } finally { global.fetch = original; }
});

prueba("clases: crear sin conexión (días en orden de semana, color de su asignatura), validar y sincronizar con POST", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const asigS = servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Álgebra", { color: "#E83E8C" });
  await sync();
  const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
  const cl = require(path.join(BUILD, "models/repositories/clasesRepository.js"));
  const [asigL] = await tareas.listarAsignaturasElegibles(U);
  const base = { idAsignatura: asigL.idAsignatura, dias: ["Miercoles", "Lunes", "Lunes"], horaInicio: "07:00:00", horaFin: "08:30:00", repeticion: "Semanal", fechaBase: "2026-03-02", aula: " B-12 ", nota: null };

  await assert.rejects(cl.crearClaseLocal(U, { ...base, dias: [] }), /al menos un día/);
  await assert.rejects(cl.crearClaseLocal(U, { ...base, horaFin: "07:00:00" }), /posterior/);
  await assert.rejects(cl.crearClaseLocal(U, { ...base, idAsignatura: 99999 }), /Asignatura no encontrada/);
  assert.equal(await cola.contarOperacionesPendientes(U), 0, "los rechazos no dejan nada en la cola");

  const id = await cl.crearClaseLocal(U, base);
  const [c] = await cl.listarClasesLocales(U);
  assert.equal(c.dias, "Lunes,Miercoles"); assert.equal(c.aula, "B-12"); assert.equal(c.color, "#E83E8C"); assert.equal(c.asignatura, "Álgebra");

  const llamadas = []; const original = global.fetch;
  global.fetch = async (url, op = {}) => {
    if (/\/asignaturas\/\d+\/clases$/.test(String(url)) && op.method === "POST") {
      const cuerpo = JSON.parse(op.body); llamadas.push([String(url), cuerpo]);
      const x = servidor.sembrarClase(asigS.idAsignatura, cuerpo);
      return resp(201, { mensaje: "ok", clase: { idClase: x.idClase } });
    }
    return original(url, op);
  };
  try {
    const r = await sync();
    assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
    assert.equal(llamadas.length, 1);
    assert.ok(llamadas[0][0].endsWith(`/asignaturas/${asigS.idAsignatura}/clases`));
    assert.equal(llamadas[0][1].dias, "Lunes,Miercoles"); assert.equal(llamadas[0][1].horaFin, "08:30:00");
    assert.ok((await cl.obtenerClasePorId(id)).idServidor != null);
    assert.equal((await cl.listarClasesLocales(U)).length, 1, "tras la descarga sigue una sola clase");
  } finally { global.fetch = original; }
});


// ---------- Backend REAL (server.js + controladores) sobre el esquema de BD_AgendaTech.sql ----------
// La app habla por HTTP con el backend de verdad; las filas se leen directamente de las tablas.
let realPromesa = null;
const servidorReal = () => realPromesa ??= require("./servidorReal.js").iniciar({
  rutaBackend: path.join(__dirname, "../backend"), rutaSql: path.join(__dirname, "../database/BD_AgendaTech.sql"),
});

/** Conecta la app con el backend real durante `fn` y deja la BD del servidor limpia, con el usuario U. */
const conBackendReal = async (fn) => {
  const real = await servidorReal();
  if (!real) { console.log("      (omitida: faltan las dependencias del backend; ejecuta `npm install` en backend/)"); return; }
  real.db.exec("DELETE FROM usuario"); real.crearUsuario(U);
  almacen.set("agendaToken", real.token(U));
  const anterior = global.fetch;
  global.fetch = (url, op = {}) => {
    if (servidor.modo === "offline") throw new TypeError("Network request failed");
    const respuesta = fetchNativo(String(url).replace(URL_BASE_API, real.url), op);
    if (process.env.DEPURAR_HTTP) respuesta.then((x) => x.clone().text().then((t) => console.log("   HTTP", op.method || "GET", String(url).replace(URL_BASE_API, ""), x.status, t.slice(0, 160))));
    return respuesta;
  };
  try { await fn(real); } finally { global.fetch = anterior; }
};
const filas = (real, sql, ...p) => real.db.prepare(sql).all(...p);

prueba("backend real: tarea, examen, clase y recordatorio creados en la app quedan guardados en la BD (con vencido y archivado)", async () => {
  await conBackendReal(async (real) => {
    const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
    const ex = require(path.join(BUILD, "models/repositories/examenesRepository.js"));
    const cl = require(path.join(BUILD, "models/repositories/clasesRepository.js"));
    const venc = require(path.join(BUILD, "models/repositories/vencidosRepository.js"));

    const agenda = await repo.crearAgendaLocal(U, "Escuela");
    await repo.seleccionarAgendaLocal(U, agenda.idAgenda);
    const s1 = (await sem.listarSemestresLocales(agenda.idAgenda))[0];
    await asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Cálculo", color: "#E83E8C" });
    let r = await sync();
    assert.equal(r.estado, "sincronizado", "la primera sincronización: " + JSON.stringify(r));
    assert.equal(filas(real, "SELECT * FROM asignatura").length, 1, "la asignatura llega a la BD");

    const [a] = await tareas.listarAsignaturasElegibles(U);
    const base = { idAsignatura: a.idAsignatura, nota: "n", prioridad: "Alta", estado: "Pendiente" };
    const idT = await tareas.crearTareaLocal(U, { ...base, nombre: "Tarea 1", fechaVencimiento: "2020-01-02", horaVencimiento: "10:00:00" });
    const idE = await ex.crearExamenLocal(U, { ...base, nombre: "Parcial", tipo: "Oral", fechaVencimiento: "2099-05-05", horaVencimiento: "09:00:00" });
    const idC = await cl.crearClaseLocal(U, { idAsignatura: a.idAsignatura, dias: ["Martes", "Lunes"], horaInicio: "07:00:00", horaFin: "08:30:00", repeticion: "Semanal", fechaBase: s1.fechaInicio, aula: "A-1", nota: null });
    await recs.crearRecordatorioLocal(U, { nombre: "Pagar", nota: null, color: "#4B75FF", fechaBase: "2099-01-01", horaVencimiento: "12:00:00", repeticion: "Nula", prioridad: "Nula", estado: "Pendiente" });
    await tareas.cambiarArchivadoTareaLocal(U, idT, true);

    r = await sync();
    assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0); assert.equal(r.rechazadas.length, 0);

    const t = filas(real, "SELECT * FROM tarea"); assert.equal(t.length, 1, "la tarea llega a la BD");
    assert.equal(t[0].nombre, "Tarea 1"); assert.equal(t[0].archivado, 1, "archivado"); assert.equal(t[0].prioridad, "Alta");
    const e = filas(real, "SELECT * FROM examen"); assert.equal(e.length, 1, "el examen llega a la BD"); assert.equal(e[0].tipo, "Oral");
    const c = filas(real, "SELECT * FROM clase"); assert.equal(c.length, 1, "la clase llega a la BD"); assert.equal(c[0].dias, "Lunes,Martes");
    assert.equal(filas(real, "SELECT * FROM recordatorio").length, 1, "el recordatorio llega a la BD");

    // La tarea se creó ya vencida (2020): el servidor guarda ese valor desde el POST.
    assert.equal(t[0].vencido, 1, "vencido = 1 en la BD al crear");
    assert.equal(filas(real, "SELECT vencido FROM examen")[0].vencido, 0, "el examen de 2099 no está vencido");

    // Pasa el tiempo: el examen y el recordatorio vencen en el dispositivo y el servidor guarda el mismo valor.
    assert.equal(await venc.refrescarVencidos(U, "2100-01-01 00:00:00"), 2);
    r = await sync(); assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0);
    assert.equal(filas(real, "SELECT vencido FROM examen")[0].vencido, 1, "vencido = 1 en la BD tras vencer");
    assert.equal(filas(real, "SELECT vencido FROM recordatorio")[0].vencido, 1);
    assert.equal((await ex.listarExamenesLocales(U))[0].vencido, 1, "tras la descarga sigue vencido");
    assert.equal((await tareas.listarTareasLocales(U))[0].vencido, 1);

    // Edición y eliminación también llegan a la BD.
    await cl.editarClaseLocal(U, idC, { idAsignatura: a.idAsignatura, dias: ["Viernes"], horaInicio: "09:00:00", horaFin: "10:00:00", repeticion: "Semanal", fechaBase: s1.fechaInicio, aula: "B-2", nota: null });
    await ex.eliminarExamenLocal(U, idE);
    r = await sync(); assert.equal(r.estado, "sincronizado");
    assert.equal(filas(real, "SELECT dias, aula FROM clase")[0].aula, "B-2");
    assert.equal(filas(real, "SELECT * FROM examen").length, 0, "el examen se borra en la BD");
  });
});

prueba("clases: editar y eliminar sincronizan con PUT/DELETE; con la creación pendiente no se duplican operaciones; un rechazo restaura", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const asigS = servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Historia", { color: "#F2994A" });
  const clS = servidor.sembrarClase(asigS.idAsignatura, { dias: "Martes", horaInicio: "09:00:00", horaFin: "10:00:00" });
  await sync();
  const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
  const cl = require(path.join(BUILD, "models/repositories/clasesRepository.js"));
  const [asigL] = await tareas.listarAsignaturasElegibles(U);
  let [c] = await cl.listarClasesLocales(U);
  const datos = { idAsignatura: c.idAsignatura, dias: ["Jueves", "Martes"], horaInicio: "09:30:00", horaFin: "11:00:00", repeticion: "Semanal", fechaBase: "2026-01-05", aula: " C-3 ", nota: null };

  await assert.rejects(cl.editarClaseLocal(U, c.idClase, { ...datos, horaFin: "09:00:00" }), /posterior/);
  await assert.rejects(cl.editarClaseLocal(U, 99999, datos), /Clase no encontrada/);
  assert.equal(await cola.contarOperacionesPendientes(U), 0);

  const llamadas = []; const original = global.fetch; let rechazar = 0;
  global.fetch = async (url, op = {}) => {
    const u = String(url); const m = /\/clases\/(\d+)$/.exec(u);
    if (m && (op.method === "PUT" || op.method === "DELETE")) {
      const cuerpo = op.body && JSON.parse(op.body); llamadas.push([op.method, u, cuerpo]);
      if (rechazar) return resp(rechazar, { mensaje: "no" });
      if (op.method === "PUT") Object.assign(servidor.clases.find((x) => x.idClase === Number(m[1])), cuerpo);
      else servidor.clases = servidor.clases.filter((x) => x.idClase !== Number(m[1]));
      return resp(200, { mensaje: "ok" });
    }
    if (/\/asignaturas\/\d+\/clases$/.test(u) && op.method === "POST") {
      const cuerpo = JSON.parse(op.body); const x = servidor.sembrarClase(asigS.idAsignatura, cuerpo);
      return resp(201, { mensaje: "ok", clase: { idClase: x.idClase } });
    }
    return original(url, op);
  };
  try {
    await cl.editarClaseLocal(U, c.idClase, datos);
    await cl.editarClaseLocal(U, c.idClase, datos);
    const r = await sync();
    assert.equal(r.estado, "sincronizado");
    assert.equal(llamadas.filter((x) => x[0] === "PUT").length, 2, "una PUT por edición pendiente");
    assert.ok(llamadas[0][1].endsWith(`/clases/${clS.idClase}`));
    assert.equal(llamadas[0][2].dias, "Martes,Jueves"); assert.equal(llamadas[0][2].aula, "C-3"); assert.equal(llamadas[0][2].horaInicio, "09:30:00");
    [c] = await cl.listarClasesLocales(U); assert.equal(c.dias, "Martes,Jueves"); assert.equal(c.horaFin, "11:00:00");

    // Clase nueva aún no sincronizada: editar no agrega operaciones y eliminar no manda nada.
    llamadas.length = 0;
    const idNueva = await cl.crearClaseLocal(U, { ...datos, idAsignatura: asigL.idAsignatura });
    await cl.editarClaseLocal(U, idNueva, { ...datos, idAsignatura: asigL.idAsignatura, dias: ["Lunes"] });
    assert.equal(await cola.contarOperacionesPendientes(U), 1, "solo la creación");
    await cl.eliminarClaseLocal(U, idNueva);
    assert.equal(await cola.contarOperacionesPendientes(U), 0);
    assert.equal(await cl.obtenerClasePorId(idNueva), null);

    // Eliminar con rechazo 4xx (un 5xx solo se reintenta): la clase vuelve a mostrarse.
    rechazar = 403;
    await cl.eliminarClaseLocal(U, c.idClase);
    assert.equal((await cl.listarClasesLocales(U)).length, 0, "oculta mientras se envía");
    await sync();
    assert.equal((await cl.listarClasesLocales(U)).length, 1, "restaurada tras el rechazo");

    // Eliminar con éxito.
    rechazar = 0; llamadas.length = 0;
    await cl.eliminarClaseLocal(U, c.idClase);
    await sync();
    assert.equal(llamadas.length, 1); assert.equal(llamadas[0][0], "DELETE");
    assert.equal(await cl.obtenerClasePorId(c.idClase), null);
    assert.equal(servidor.clases.length, 0);

    // Eliminar con 404: ya no existe en el servidor, se da por cumplido.
    const x2 = servidor.sembrarClase(asigS.idAsignatura, {}); await sync();
    [c] = await cl.listarClasesLocales(U);
    rechazar = 404; await cl.eliminarClaseLocal(U, c.idClase);
    const r2 = await sync();
    assert.equal(r2.rechazadas.length, 0); assert.equal(await cl.obtenerClasePorId(c.idClase), null);
  } finally { global.fetch = original; }
});

prueba("horario semanal: reglas de repetición, solo días con clases, rango de horas y traslapes", async () => {
  const h = require(path.join(BUILD, "models/horarioSemanal.js"));
  const f = require(path.join(BUILD, "utils/fechas.js"));
  const d = (t) => f.textoAFecha(t);
  const clase = (extra) => ({ idClase: 1, idAsignatura: 1, dias: "Lunes,Miercoles", horaInicio: "07:00:00", horaFin: "08:30:00", repeticion: "Semanal", fechaBase: "2026-12-02", aula: null, nota: null, asignatura: "X", color: "#6035E8", ...extra });

  assert.equal(f.fechaATexto(h.inicioDeSemana(d("2026-12-13"))), "2026-12-07", "domingo pertenece a la semana que empezó el lunes 7");
  assert.equal(f.fechaATexto(h.inicioDeSemana(d("2026-12-07"))), "2026-12-07");

  // Semanal: desde fechaBase (miércoles 2) en los días elegidos.
  const s = clase();
  assert.equal(h.ocurreEn(s, d("2026-11-30")), false, "lunes anterior a fechaBase");
  assert.equal(h.ocurreEn(s, d("2026-12-02")), true);
  assert.equal(h.ocurreEn(s, d("2026-12-03")), false, "jueves no está en dias");
  assert.equal(h.ocurreEn(s, d("2027-03-01")), true, "semanas futuras");
  // Nula: solo la semana de fechaBase.
  const nula = clase({ repeticion: "Nula" });
  assert.equal(h.ocurreEn(nula, d("2026-12-02")), true);
  assert.equal(h.ocurreEn(nula, d("2026-12-09")), false);
  assert.equal(h.ocurreEn(clase({ repeticion: "Nula", dias: "Lunes" }), d("2026-11-30")), false, "antes de fechaBase");
  // Mensual: semana de fechaBase y la de cada aniversario (2 ene 2027 cae en la semana del 28 dic).
  const men = clase({ repeticion: "Mensual", dias: "Lunes,Viernes" });
  assert.equal(h.ocurreEn(men, d("2026-12-04")), true, "semana base (viernes >= fechaBase)");
  assert.equal(h.ocurreEn(men, d("2026-12-14")), false, "semana intermedia");
  assert.equal(h.ocurreEn(men, d("2026-12-28")), true, "semana del aniversario 02/01/2027");
  assert.equal(h.ocurreEn(men, d("2027-02-01")), true, "semana del 02/02/2027");
  assert.equal(h.ocurreEn(men, d("2027-02-15")), false);
  const anual = clase({ repeticion: "Anual", dias: "Miercoles" });
  assert.equal(h.ocurreEn(anual, d("2027-12-01")), true); assert.equal(h.ocurreEn(anual, d("2027-06-02")), false);

  // Semana: solo días con clases + rango de horas.
  const clases = [
    clase({ idClase: 1, dias: "Lunes,Miercoles", horaInicio: "07:30:00", horaFin: "09:00:00" }),
    clase({ idClase: 2, dias: "Miercoles", horaInicio: "08:00:00", horaFin: "10:15:00" }),
    clase({ idClase: 3, dias: "Miercoles", horaInicio: "10:15:00", horaFin: "11:00:00" }),
    clase({ idClase: 4, dias: "Sabado", horaInicio: "16:00:00", horaFin: "17:00:00" }),
  ];
  const sem = h.armarSemana(clases, d("2026-12-07"));
  assert.deepEqual(sem.dias.map((x) => x.etiqueta), ["Lun", "Mié", "Sáb"], "martes, jueves, viernes y domingo no aparecen");
  assert.equal(sem.horaInicio, 7); assert.equal(sem.horaFin, 17);
  assert.equal(f.fechaATexto(sem.domingo), "2026-12-13");
  const mie = sem.dias[1].bloques;
  const por = (id) => mie.find((b) => b.clase.idClase === id);
  assert.equal(por(1).columnas, 2); assert.notEqual(por(1).columna, por(2).columna, "1 y 2 se traslapan: lado a lado");
  assert.equal(por(3).columnas, 1, "3 empieza cuando termina 2: ocupa todo el ancho");
  assert.equal(h.armarSemana(clases, d("2026-11-23")).dias.length, 0, "antes de fechaBase no hay clases");
  assert.equal(h.armarSemana(clases, d("2026-11-23")).horaInicio, null);
});

prueba("recurrencia: diaria, semanal, mensual, anual, excepciones y límite del semestre", async () => {
  const r = require(path.join(BUILD, "models/recurrencia.js"));
  const diaria = { repeticion: "Diaria", fechaBase: "2026-12-10" };
  assert.deepEqual(r.fechasDeSerie(diaria, "2026-12-13"), ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"], "todos los días");
  assert.deepEqual(r.fechasDeSerie({ repeticion: "Semanal", fechaBase: "2026-12-07" }, "2027-01-05"), ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"], "todos los lunes");
  assert.deepEqual(r.fechasDeSerie({ repeticion: "Nula", fechaBase: "2026-12-07" }, "2030-01-01"), ["2026-12-07"]);
  assert.deepEqual(r.fechasDeSerie({ repeticion: "Mensual", fechaBase: "2026-01-31" }, "2026-04-30"), ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"], "el último día si el mes es corto");
  assert.deepEqual(r.fechasDeSerie({ repeticion: "Semestral", fechaBase: "2026-03-01" }, "2027-09-01"), ["2026-03-01", "2026-09-01", "2027-03-01", "2027-09-01"]);
  assert.deepEqual(r.fechasDeSerie({ repeticion: "Anual", fechaBase: "2026-03-01" }, "2028-03-01"), ["2026-03-01", "2027-03-01", "2028-03-01"]);
  assert.deepEqual(r.fechasDeSerie(diaria, "2026-12-01"), ["2026-12-10"], "si el límite es anterior, solo la fecha base");
  assert.deepEqual(r.fechasDeSerie({ ...diaria, excepciones: "2026-12-11,2026-12-10" }, "2026-12-12"), ["2026-12-12"], "las excepciones no se muestran (incluida la fecha base)");
  assert.equal(r.fechasDeSerie(diaria, "2100-01-01").length <= r.maxInstancias, true, "tope de instancias");
  assert.equal(r.agregarExcepcion("2026-12-11", "2026-12-09"), "2026-12-09,2026-12-11");
  assert.equal(r.agregarExcepcion(null, "2026-12-09"), "2026-12-09");
  assert.equal(r.esRepetido({ repeticion: "Nula", serie: null }), false); assert.equal(r.esRepetido({ repeticion: "Nula", serie: "x" }), true); assert.equal(r.esRepetido({ repeticion: "Diaria" }), true);
});

prueba("recordatorios repetidos: una instancia se separa al marcarla, se excluye o se eliminan todas; todo llega a la BD real", async () => {
  await conBackendReal(async (real) => {
    const agenda = await repo.crearAgendaLocal(U, "Casa");
    await repo.seleccionarAgendaLocal(U, agenda.idAgenda);
    const limite = await recs.obtenerLimiteRepeticion(U);
    assert.ok(limite, "hay límite: el fin del semestre activo");

    const id = await recs.crearRecordatorioLocal(U, { nombre: "Tomar agua", nota: null, color: "#4B75FF", fechaBase: "2099-03-02", horaVencimiento: "08:00:00", repeticion: "Semanal", prioridad: "Nula", estado: "Pendiente" });
    let [fila] = await recs.listarRecordatoriosLocales(U);
    assert.ok(fila.serie, "una repetición recibe su serie"); assert.equal(fila.excepciones, null);
    assert.equal((await recs.listarRecordatoriosLocales(U)).length, 1, "un solo registro; las instancias se calculan");

    // Marcar Hecho la instancia del 9/mar: se separa como registro propio y se excluye de la serie.
    const idSep = await recs.separarInstanciaRecordatorioLocal(U, id, "2099-03-09", { estado: "Hecho" });
    // Eliminar una sola instancia (16/mar) y la de la fecha base.
    await recs.excluirInstanciaRecordatorioLocal(U, id, "2099-03-16");
    let lista = await recs.listarRecordatoriosLocales(U);
    assert.equal(lista.length, 2);
    const serie = lista.find((x) => x.idRecordatorio === id), sep = lista.find((x) => x.idRecordatorio === idSep);
    assert.equal(serie.excepciones, "2099-03-09,2099-03-16");
    assert.equal(sep.repeticion, "Nula"); assert.equal(sep.estado, "Hecho"); assert.equal(sep.fechaBase, "2099-03-09"); assert.equal(sep.serie, serie.serie);

    let r = await sync(); assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0); assert.equal(r.rechazadas.length, 0);
    let bd = filas(real, "SELECT * FROM recordatorio ORDER BY idRecordatorio");
    assert.equal(bd.length, 2, "serie e instancia separada llegan a la BD");
    assert.equal(bd[0].repeticion, "Semanal"); assert.equal(bd[0].excepciones, "2099-03-09,2099-03-16"); assert.equal(bd[0].serie, serie.serie);
    assert.equal(bd[1].estado, "Hecho"); assert.equal(bd[1].serie, serie.serie);
    lista = await recs.listarRecordatoriosLocales(U);
    assert.equal(lista.find((x) => x.idRecordatorio === id).excepciones, "2099-03-09,2099-03-16", "la descarga conserva las excepciones");

    // Eliminar todas las instancias: borra la serie y la separada, aquí y en la BD.
    await recs.eliminarSerieRecordatorioLocal(U, idSep);
    r = await sync(); assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0);
    assert.equal((await recs.listarRecordatoriosLocales(U)).length, 0);
    assert.equal(filas(real, "SELECT * FROM recordatorio").length, 0, "la BD queda sin instancias");
  });
});

prueba("clases: no pueden empezar después del fin de su semestre (app y backend) y no se muestran más allá de él", async () => {
  await conBackendReal(async (real) => {
    const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
    const cl = require(path.join(BUILD, "models/repositories/clasesRepository.js"));
    const h = require(path.join(BUILD, "models/horarioSemanal.js"));
    const f = require(path.join(BUILD, "utils/fechas.js"));
    const agenda = await repo.crearAgendaLocal(U, "Escuela");
    await repo.seleccionarAgendaLocal(U, agenda.idAgenda);
    const s1 = (await sem.listarSemestresLocales(agenda.idAgenda))[0];
    await asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Física", color: "#27AE60" });
    await sync();
    const [a] = await tareas.listarAsignaturasElegibles(U);
    const dia = (t, n) => f.fechaATexto(f.sumarDias(f.textoAFecha(t), n));
    const base = { idAsignatura: a.idAsignatura, dias: ["Lunes"], horaInicio: "07:00:00", horaFin: "08:00:00", repeticion: "Semanal", aula: null, nota: null };

    await assert.rejects(cl.crearClaseLocal(U, { ...base, fechaBase: dia(s1.fechaFin, 1) }), /antes de que termine su semestre/);
    assert.equal(await cola.contarOperacionesPendientes(U), 0);
    const id = await cl.crearClaseLocal(U, { ...base, fechaBase: s1.fechaFin });   // el último día sí vale
    await assert.rejects(cl.editarClaseLocal(U, id, { ...base, fechaBase: dia(s1.fechaFin, 1) }), /antes de que termine su semestre/);
    await cl.eliminarClaseLocal(U, id);

    // El backend también lo rechaza (POST y PUT).
    const llamar = async (ruta, metodo, cuerpo) => { const x = await fetchNativo(real.url + "/api" + ruta, { method: metodo, headers: { Authorization: `Bearer ${real.token(U)}`, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }); return [x.status, await x.json()]; };
    const idAsigSrv = filas(real, "SELECT idAsignatura FROM asignatura")[0].idAsignatura;
    const cuerpo = { dias: "Lunes", horaInicio: "07:00:00", horaFin: "08:00:00", repeticion: "Semanal", fechaBase: dia(s1.fechaFin, 1) };
    const [st, m] = await llamar(`/asignaturas/${idAsigSrv}/clases`, "POST", cuerpo);
    assert.equal(st, 400); assert.match(m.mensaje, /termine su semestre/);
    const [st2] = await llamar(`/asignaturas/${idAsigSrv}/clases`, "POST", { ...cuerpo, fechaBase: s1.fechaFin }); assert.equal(st2, 201);
    const idClaseSrv = filas(real, "SELECT idClase FROM clase")[0].idClase;
    assert.equal((await llamar(`/clases/${idClaseSrv}`, "PUT", cuerpo))[0], 400);

    // En la cuadrícula: ninguna fecha posterior al fin del semestre.
    const clase = { idClase: 1, idAsignatura: 1, dias: "Lunes,Martes,Miercoles,Jueves,Viernes,Sabado,Domingo", horaInicio: "07:00:00", horaFin: "08:00:00", repeticion: "Semanal", fechaBase: s1.fechaInicio, aula: null, nota: null, asignatura: "X", color: "#000000", fechaFin: s1.fechaFin };
    assert.equal(h.ocurreEn(clase, f.textoAFecha(s1.fechaFin)), true, "el último día sí");
    assert.equal(h.ocurreEn(clase, f.textoAFecha(dia(s1.fechaFin, 1))), false, "el día siguiente no");
    assert.equal(h.armarSemana([clase], h.inicioDeSemana(f.textoAFecha(dia(s1.fechaFin, 14)))).dias.length, 0, "semanas posteriores vacías");
  });
});

prueba("vencimiento: solo vence al llegar la fecha y hora (no por la hora del día anterior ni antes de la hora)", async () => {
  const { calcularVencido } = require(path.join(BUILD, "models/vencimiento.js"));
  const vence = ["2026-12-11", "10:00:00"];
  assert.equal(calcularVencido("Pendiente", ...vence, "2026-12-10 10:00:00"), 0, "10:00 del día 10: nada");
  assert.equal(calcularVencido("Pendiente", ...vence, "2026-12-11 08:00:00"), 0, "08:00 del día 11: nada");
  assert.equal(calcularVencido("Pendiente", ...vence, "2026-12-11 09:59:59"), 0);
  assert.equal(calcularVencido("Pendiente", ...vence, "2026-12-11 10:00:00"), 1, "10:00 del 11: vencido");
  assert.equal(calcularVencido("Pendiente", ...vence, "2026-12-12 07:00:00"), 1, "días después: vencido");
  assert.equal(calcularVencido("Hecho", ...vence, "2026-12-20 10:00:00"), 0, "Hecho nunca está vencido");
  assert.equal(calcularVencido("Pendiente", "2026-12-11", "10:00", "2026-12-11 10:00:00"), 1, "acepta HH:MM");
});

prueba("vencimiento: refrescarVencidos marca, desmarca, encola una edición por cambio y es idempotente", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const asigS = servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Mate", { color: "#6035E8" });
  servidor.sembrarRecordatorio(a.idAgenda, "Rec", { fechaBase: "2026-12-11", horaVencimiento: "10:00:00", estado: "Pendiente" });
  servidor.sembrarTarea(asigS.idAsignatura, "Tar", { fechaVencimiento: "2026-12-11", horaVencimiento: "10:00:00", estado: "Pendiente" });
  servidor.sembrarExamen(asigS.idAsignatura, "Exa", { fechaVencimiento: "2026-12-11", horaVencimiento: "10:00:00", estado: "Hecho" });
  await sync();
  const { refrescarVencidos } = require(path.join(BUILD, "models/repositories/vencidosRepository.js"));
  const vencidos = async () => ({
    r: (await localesDe("recordatorio"))[0].vencido, t: (await localesDe("tarea"))[0].vencido, e: (await localesDe("examen"))[0].vencido,
  });

  assert.equal(await refrescarVencidos(U, "2026-12-10 10:00:00"), 0);
  assert.equal(await refrescarVencidos(U, "2026-12-11 08:00:00"), 0);
  assert.deepEqual(await vencidos(), { r: 0, t: 0, e: 0 });
  assert.equal(await cola.contarOperacionesPendientes(U), 0);

  assert.equal(await refrescarVencidos(U, "2026-12-11 10:00:00"), 2, "recordatorio y tarea (el examen está Hecho)");
  assert.deepEqual(await vencidos(), { r: 1, t: 1, e: 0 });
  assert.equal(await cola.contarOperacionesPendientes(U), 2);
  assert.equal(await refrescarVencidos(U, "2026-12-11 10:05:00"), 0, "no vuelve a cambiar nada");
  assert.equal(await cola.contarOperacionesPendientes(U), 2);

  // Si pasa a Hecho (aquí, directo en la tabla, como lo haría una descarga) se desmarca.
  await (await obtenerBaseDatos()).runAsync("UPDATE tarea SET estado = 'Hecho'");
  assert.equal(await refrescarVencidos(U, "2026-12-11 10:10:00"), 1);
  assert.deepEqual(await vencidos(), { r: 1, t: 0, e: 0 });
});

prueba("vencimiento: crear o editar calcula vencido; una creación pendiente no suma otra operación; el POST lo envía", async () => {
  const a = servidor.sembrar(U, "A", 1);
  const asigS = servidor.sembrarAsignatura(servidor.semestreDe(a.idAgenda).idSemestre, "Mate", { color: "#6035E8" });
  await sync();
  const tareas = require(path.join(BUILD, "models/repositories/tareasRepository.js"));
  const { refrescarVencidos } = require(path.join(BUILD, "models/repositories/vencidosRepository.js"));
  const [asigL] = await tareas.listarAsignaturasElegibles(U);
  const datos = { idAsignatura: asigL.idAsignatura, nombre: "T", nota: null, horaVencimiento: "10:00:00", prioridad: "Nula", estado: "Pendiente" };

  const vieja = await tareas.crearTareaLocal(U, { ...datos, fechaVencimiento: "2020-01-01" });
  const futura = await tareas.crearTareaLocal(U, { ...datos, fechaVencimiento: "2099-01-01" });
  assert.equal((await tareas.obtenerTareaPorId(vieja)).vencido, 1, "ya pasó: nace vencida");
  assert.equal((await tareas.obtenerTareaPorId(futura)).vencido, 0);
  assert.equal(await cola.contarOperacionesPendientes(U), 2);
  assert.equal(await refrescarVencidos(U), 0, "nada cambia, y sin otra operación por creaciones pendientes");

  await tareas.cambiarEstadoTareaLocal(U, vieja, "Hecho");
  assert.equal((await tareas.obtenerTareaPorId(vieja)).vencido, 0, "Hecho la desmarca");
  await tareas.cambiarEstadoTareaLocal(U, vieja, "Pendiente");
  assert.equal((await tareas.obtenerTareaPorId(vieja)).vencido, 1, "de nuevo Pendiente y ya pasó: vuelve a vencer");
  await tareas.cambiarArchivadoTareaLocal(U, vieja, true);
  assert.equal((await tareas.obtenerTareaPorId(vieja)).vencido, 1, "archivar no cambia vencido");

  const cuerpos = []; const original = global.fetch;
  global.fetch = async (url, op = {}) => {
    if (/\/asignaturas\/\d+\/tareas$/.test(String(url)) && op.method === "POST") {
      const cuerpo = JSON.parse(op.body); cuerpos.push(cuerpo);
      const t = servidor.sembrarTarea(asigS.idAsignatura, cuerpo.nombre, cuerpo);
      return resp(201, { mensaje: "ok", tarea: { idTarea: t.idTarea } });
    }
    return original(url, op);
  };
  try { await sync(); } finally { global.fetch = original; }
  assert.deepEqual(cuerpos.map((c) => c.vencido).sort(), [false, true]);
  assert.ok(cuerpos.every((c) => typeof c.vencido === "boolean"));
});

prueba("migración 3: las operaciones que ya estaban en la cola se conservan con entidad y acción", async () => {
  const d = new BaseSqlite(":memory:");
  d.exec(migraciones[1]); d.exec(migraciones[2]);
  d.exec(`INSERT INTO colaSincronizacion (idUsuario, tipo, idAgenda, nombre, intentos) VALUES
    (1,'crearAgenda',10,'Nueva',0),(1,'editarAgenda',11,'Ed',2),(1,'seleccionarAgenda',12,NULL,0),(2,'eliminarAgenda',13,NULL,1)`);
  d.exec(migraciones[3]);
  const filas = d.prepare("SELECT idOperacion,idUsuario,entidad,accion,idLocal,nombre,intentos FROM colaSincronizacion ORDER BY idOperacion").all().map((f) => ({ ...f }));
  assert.deepEqual(filas, [
    { idOperacion: 1, idUsuario: 1, entidad: "agenda", accion: "crear", idLocal: 10, nombre: "Nueva", intentos: 0 },
    { idOperacion: 2, idUsuario: 1, entidad: "agenda", accion: "editar", idLocal: 11, nombre: "Ed", intentos: 2 },
    { idOperacion: 3, idUsuario: 1, entidad: "agenda", accion: "seleccionar", idLocal: 12, nombre: null, intentos: 0 },
    { idOperacion: 4, idUsuario: 2, entidad: "agenda", accion: "eliminar", idLocal: 13, nombre: null, intentos: 1 },
  ]);
  assert.throws(() => d.exec("INSERT INTO colaSincronizacion (idUsuario, entidad, accion, idLocal) VALUES (1,'otra','crear',1)"));
  assert.ok(d.prepare("SELECT name FROM sqlite_master WHERE name='ix_cola_usuario'").get());
});

prueba("migración 4: 'Archivado' pasa a la columna archivado y estado queda solo en Pendiente/Hecho", async () => {
  const d = new BaseSqlite(":memory:");
  d.exec("PRAGMA foreign_keys = ON");
  d.exec(migraciones[1]); d.exec(migraciones[2]); d.exec(migraciones[3]);
  d.exec(`INSERT INTO agenda (idUsuario, nombre, estatus) VALUES (1,'A',1)`);
  d.exec(`INSERT INTO recordatorio (idAgenda, nombre, color, estado) VALUES
    (1,'p','#6035E8','Pendiente'),(1,'h','#6035E8','Hecho'),(1,'a','#6035E8','Archivado')`);
  d.exec(migraciones[4]);
  const filas = d.prepare("SELECT nombre, estado, archivado FROM recordatorio ORDER BY idRecordatorio").all().map((f) => ({ ...f }));
  assert.deepEqual(filas, [
    { nombre: "p", estado: "Pendiente", archivado: 0 },
    { nombre: "h", estado: "Hecho", archivado: 0 },
    { nombre: "a", estado: "Pendiente", archivado: 1 },
  ]);
  assert.throws(() => d.exec("INSERT INTO recordatorio (idAgenda, nombre, color, estado) VALUES (1,'x','#000000','Archivado')"));
  for (const n of ["ix_tarea_asignatura_fecha", "ix_examen_asignatura_fecha", "ix_recordatorio_agenda_fecha"]) {
    assert.ok(d.prepare("SELECT name FROM sqlite_master WHERE name=?").get(n), n);
  }
  // Las tablas de tareas y exámenes también aceptan la columna nueva.
  d.exec("INSERT INTO semestre (idAgenda, nombre, estatus) VALUES (1,'S',1)");
});

prueba("archivar y desarchivar un recordatorio no cambia su estado (ni al editar o cambiar el estado después)", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const id = await recs.crearRecordatorioLocal(U, { nombre: "Pagar", nota: null, color: "#6035E8", fechaBase: "2026-03-01", horaVencimiento: "09:00:00", repeticion: "Nula", prioridad: "Nula", estado: "Hecho" });
  await recs.cambiarArchivadoRecordatorioLocal(U, id, true);
  let [r] = await recs.listarRecordatoriosLocales(U);
  assert.equal(r.estado, "Hecho"); assert.equal(r.archivado, 1);
  // Editar los datos sin indicar `archivado` lo conserva.
  await recs.editarRecordatorioLocal(U, id, { nombre: "Pagar luz", nota: null, color: "#6035E8", fechaBase: "2026-03-01", horaVencimiento: "09:00:00", repeticion: "Nula", prioridad: "Nula", estado: "Hecho" });
  [r] = await recs.listarRecordatoriosLocales(U);
  assert.equal(r.archivado, 1); assert.equal(r.nombre, "Pagar luz");
  await recs.cambiarArchivadoRecordatorioLocal(U, id, false);
  [r] = await recs.listarRecordatoriosLocales(U);
  assert.equal(r.estado, "Hecho"); assert.equal(r.archivado, 0);
  // Cambiar el estado de un archivado tampoco lo desarchiva.
  await recs.cambiarArchivadoRecordatorioLocal(U, id, true);
  await recs.cambiarEstadoRecordatorioLocal(U, id, "Pendiente");
  [r] = await recs.listarRecordatoriosLocales(U);
  assert.equal(r.estado, "Pendiente"); assert.equal(r.archivado, 1);
  assert.equal(await cola.contarOperacionesPendientes(U), 1, "todo se fusiona con la creación pendiente");
});

prueba("una operación de una entidad sin manejador se descarta y no bloquea la cola", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const db = await obtenerBaseDatos();
  await db.runAsync("INSERT INTO colaSincronizacion (idUsuario, entidad, accion, idLocal) VALUES (?, 'semestre', 'crear', 1)", [U]);
  await repo.crearAgendaLocal(U, "Detrás");
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0);
  assert.deepEqual(nombresServidor(), ["Detrás", "Mi Agenda"]);
});

prueba("http: un 4xx/5xx que NO es JSON (HTML de nginx) es ErrorApi con su código, no un fallo de red", async () => {
  const original = global.fetch;
  try {
    for (const estado of [413, 502, 504]) {
      global.fetch = async () => respHtml(estado);
      const e = await solicitarJson("http://x/y", {}, "mensaje por defecto").catch((x) => x);
      assert.ok(esErrorApi(e) && e.estado === estado, `estado ${estado}`);
      assert.equal(esErrorDeRed(e), false);
      assert.equal(e.message, estado >= 500 ? "El servidor no está disponible. Inténtalo más tarde." : "mensaje por defecto");
    }
    global.fetch = async () => respHtml(200);                  // portal de Wi-Fi: 200 con HTML
    const e = await solicitarJson("http://x/y", {}, "m").catch((x) => x);
    assert.equal(esErrorDeRed(e), true); assert.ok(!esErrorApi(e));
    global.fetch = async () => resp(400, { mensaje: "Del servidor" });
    assert.equal((await solicitarJson("http://x/y", {}, "m").catch((x) => x)).message, "Del servidor");
  } finally { global.fetch = original; }
});

prueba("un 413 en HTML al crear se trata como rechazo (se descarta y se informa), no como 'sin conexión' eterno", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  await repo.crearAgendaLocal(U, "Demasiado");
  servidor.modo = "html413";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0);
  assert.equal(r.rechazadas.length, 1); assert.equal(r.rechazadas[0].entidad, "agenda"); assert.equal(r.rechazadas[0].accion, "crear");
  assert.deepEqual(await nombres(), ["Mi Agenda"]);
});

prueba("authService: iniciar sesión guarda el token; registrar y recuperar usan JSON con tiempo límite; 429 llega con su mensaje", async () => {
  const auth = require(path.join(BUILD, "models/services/authService.js"));
  const original = global.fetch; const llamadas = [];
  try {
    global.fetch = async (url, op) => { llamadas.push({ url, op }); return resp(200, { token: "T1", usuario: { idUsuario: 5 }, mensaje: "ok" }); };
    const d = await auth.iniciarSesion("a@b.com", "12345678");
    assert.equal(d.token, "T1"); assert.equal(almacen.get("agendaToken"), "T1");
    assert.ok(llamadas[0].op.signal, "lleva señal de cancelación (tiempo límite)");
    assert.equal(JSON.parse(llamadas[0].op.body).password, "12345678");
    await auth.registrarUsuario("Ana", "a@b.com", "12345678");
    await auth.recuperarPassword("a@b.com"); await auth.verificarCodigoRecuperacion("a@b.com", "123456"); await auth.restablecerPassword("a@b.com", "123456", "nuevaPass1");
    assert.deepEqual(llamadas.map((l) => l.url.split("/api/auth")[1]), ["/login", "/registro", "/recuperar", "/verificar-codigo", "/restablecer"]);
    assert.ok(llamadas.every((l) => l.op.signal));
    global.fetch = async () => resp(429, { mensaje: "Demasiados intentos fallidos." });
    const e = await auth.iniciarSesion("a@b.com", "x").catch((x) => x);
    assert.ok(esErrorApi(e) && e.estado === 429 && /Demasiados/.test(e.message));
    global.fetch = async () => respHtml(502);
    const e2 = await auth.iniciarSesion("a@b.com", "x").catch((x) => x);
    assert.ok(esErrorApi(e2) && e2.estado === 502);
  } finally { global.fetch = original; }
});


// ======================= ETAPA E: semestres y asignaturas =======================
const S2 = { nombre: "Semestre 2", fechaInicio: "2026-07-01", fechaFin: "2026-12-31" };
const agendaActivaId = async () => (await repo.obtenerAgendaActivaLocal(U)).idAgenda;
const nombresSem = async (idAgenda) => (await sem.listarSemestresLocales(idAgenda)).map((x) => x.nombre).sort();
const activosSem = async (idAgenda) => (await sem.listarSemestresLocales(idAgenda)).filter((x) => x.estatus).map((x) => x.nombre);

prueba("semestre sin conexión: crear, editar y seleccionar quedan en cola y al volver la red se envían y se enlazan", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  servidor.modo = "offline";
  const creado = await sem.crearSemestreLocal(U, idAgenda, S2);
  assert.equal(creado.idServidor, null); assert.equal(creado.estatus, 0, "nace inactivo");
  await sem.editarSemestreLocal(U, creado.idSemestre, { ...S2, fechaFin: "2027-01-15" });   // se fusiona con la creación
  await sem.seleccionarSemestreLocal(U, creado.idSemestre);
  assert.deepEqual(await activosSem(idAgenda), ["Semestre 2"]);
  assert.equal(await cola.contarOperacionesPendientes(U), 2);                              // crear + seleccionar
  assert.equal((await sync()).estado, "sinConexion");
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0); assert.equal(r.rechazadas.length, 0);
  const enServidor = servidor.semestres.find((x) => x.nombre === "Semestre 2");
  assert.equal(enServidor.fechaFin, "2027-01-15"); assert.equal(enServidor.estatus, 1);
  assert.equal(servidor.semestres.find((x) => x.nombre === "Semestre 1").estatus, 0);
  const locales = await sem.listarSemestresLocales(idAgenda);
  assert.equal(locales.length, 2, "sin duplicados tras la descarga");
  assert.ok(locales.every((x) => x.idServidor !== null));
  assert.equal(locales.find((x) => x.nombre === "Semestre 2").idSemestre, creado.idSemestre, "el id local se conserva");
});

prueba("asignatura creada en un semestre que también se creó sin conexión: se envían en orden con los ids traducidos", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  servidor.modo = "offline";
  const s2 = await sem.crearSemestreLocal(U, idAgenda, S2);
  const a = await asig.crearAsignaturaLocal(U, s2.idSemestre, { nombre: "Cálculo", color: "#2f80ed", profesor: " Ana López ", aula: "", notas: "  " });
  await asig.editarAsignaturaLocal(U, a.idAsignatura, { nombre: "Cálculo I", color: "#2F80ED", profesor: "Ana López", aula: "B-204" });
  assert.equal(await cola.contarOperacionesPendientes(U), 2);
  const [local] = await asig.listarAsignaturasLocales(s2.idSemestre);
  assert.deepEqual([local.nombre, local.color, local.profesor, local.aula, local.notas], ["Cálculo I", "#2F80ED", "Ana López", "B-204", null]);
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
  const sSrv = servidor.semestres.find((x) => x.nombre === "Semestre 2");
  assert.equal(servidor.asignaturas.length, 1);
  assert.equal(servidor.asignaturas[0].idSemestre, sSrv.idSemestre);
  assert.equal(servidor.asignaturas[0].nombre, "Cálculo I"); assert.equal(servidor.asignaturas[0].aula, "B-204");
  const [despues] = await asig.listarAsignaturasLocales(s2.idSemestre);
  assert.equal(despues.idAsignatura, a.idAsignatura); assert.equal(despues.idServidor, servidor.asignaturas[0].idAsignatura);
});

prueba("servidor sin la ruta de recordatorios (404 'Ruta no encontrada.'): el recordatorio se conserva y NO bloquea el resto de la cola", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  servidor.modo = "offline";
  await recs.crearRecordatorioLocal(U, { nombre: "Pagar", nota: null, color: "#6035E8", fechaBase: "2026-03-01", horaVencimiento: "09:00:00", repeticion: "Nula", prioridad: "Nula", estado: "Pendiente" });
  await sem.crearSemestreLocal(U, idAgenda, S2);
  const a = await asig.crearAsignaturaLocal(U, (await sem.obtenerSemestreActivoLocal(idAgenda)).idSemestre, { nombre: "Física", color: "#2F80ED" });
  servidor.modo = "ok";
  const fetchOriginal = global.fetch;
  global.fetch = async (url, op = {}) => (op.method === "POST" && /\/recordatorios$/.test(url))
    ? resp(404, { mensaje: "Ruta no encontrada." }) : fetchOriginal(url, op);
  try {
    const r = await sync();
    assert.equal(r.estado, "error"); assert.equal(r.rechazadas.length, 0);
    assert.equal(servidor.semestres.some((x) => x.nombre === "Semestre 2"), true, "el semestre sí llegó al servidor");
    assert.equal(servidor.asignaturas.some((x) => x.nombre === "Física"), true, "la asignatura sí llegó al servidor");
    assert.equal(await cola.contarOperacionesPendientes(U), 1, "solo queda el recordatorio");
    assert.equal((await recs.listarRecordatoriosLocales(U)).length, 1, "el recordatorio sigue en el dispositivo");
  } finally { global.fetch = fetchOriginal; }
  // Con el servidor actualizado, se envía.
});

prueba("editar una asignatura ya sincronizada varias veces sin conexión: gana lo último", async () => {
  const ag = servidor.sembrar(U, "Mi Agenda", 1);
  servidor.sembrarAsignatura(servidor.semestreDe(ag.idAgenda).idSemestre, "Física", { color: "#6035E8" });
  await sync();
  const idSem = (await sem.obtenerSemestreActivoLocal(await agendaActivaId())).idSemestre;
  const [f] = await asig.listarAsignaturasLocales(idSem);
  servidor.modo = "offline";
  await asig.editarAsignaturaLocal(U, f.idAsignatura, { nombre: "Física 1", color: "#EB5757" });
  await asig.editarAsignaturaLocal(U, f.idAsignatura, { nombre: "Física 2", color: "#27AE60", profesor: "Luis" });
  assert.equal(await cola.contarOperacionesPendientes(U), 2);
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
  assert.deepEqual([servidor.asignaturas[0].nombre, servidor.asignaturas[0].color, servidor.asignaturas[0].profesor], ["Física 2", "#27AE60", "Luis"]);
});

prueba("crear y eliminar sin conexión un semestre con asignaturas nunca sincronizado: no se envía nada", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  servidor.modo = "offline";
  const s2 = await sem.crearSemestreLocal(U, idAgenda, S2);
  await asig.crearAsignaturaLocal(U, s2.idSemestre, { nombre: "Química", color: "#00A6A6" });
  await sem.eliminarSemestreLocal(U, s2.idSemestre);
  assert.equal(await cola.contarOperacionesPendientes(U), 0);
  assert.deepEqual(await nombresSem(idAgenda), ["Semestre 1"]);
  servidor.modo = "ok"; servidor.peticiones = [];
  await sync();
  assert.ok(servidor.peticiones.length > 0 && servidor.peticiones.every((p) => p.startsWith("GET")), "solo descarga");
});

prueba("eliminar el semestre activo ya sincronizado: otro pasa a activo, se descartan las operaciones de lo que contenía y el servidor borra en cascada", async () => {
  const ag = servidor.sembrar(U, "Mi Agenda", 1);
  const s1 = servidor.semestreDe(ag.idAgenda);
  servidor.sembrarAsignatura(s1.idSemestre, "Historia");
  servidor.semestres.push({ idSemestre: servidor.sigIdJerarquia++, idAgenda: ag.idAgenda, nombre: "Semestre 2", estatus: 0, fechaInicio: "2026-07-01", fechaFin: "2026-12-31" });
  await sync();
  const idAgenda = await agendaActivaId();
  const activo = await sem.obtenerSemestreActivoLocal(idAgenda);
  assert.equal(activo.nombre, "Semestre 1");
  servidor.modo = "offline";
  await asig.crearAsignaturaLocal(U, activo.idSemestre, { nombre: "Arte", color: "#E83E8C" });   // se descartará con el semestre
  const [historia] = await asig.listarAsignaturasLocales(activo.idSemestre);
  assert.ok(historia);
  await sem.eliminarSemestreLocal(U, activo.idSemestre);
  assert.deepEqual(await nombresSem(idAgenda), ["Semestre 2"]); assert.deepEqual(await activosSem(idAgenda), ["Semestre 2"]);
  assert.equal(await cola.contarOperacionesPendientes(U), 2, "eliminar + seleccionar; la creación de 'Arte' se descartó");
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
  assert.deepEqual(servidor.semestres.map((x) => [x.nombre, x.estatus]), [["Semestre 2", 1]]);
  assert.equal(servidor.asignaturas.length, 0, "cascada en el servidor");
  assert.deepEqual(await nombresSem(idAgenda), ["Semestre 2"]);
  const db = await obtenerBaseDatos();
  assert.equal((await db.getFirstAsync("SELECT COUNT(*) AS n FROM asignatura")).n, 0, "cascada local");
});

prueba("reglas locales de semestre: único semestre, nombres sin acentos/mayúsculas, fechas y longitud", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  const [unico] = await sem.listarSemestresLocales(idAgenda);
  await assert.rejects(sem.eliminarSemestreLocal(U, unico.idSemestre), /único semestre/);
  await assert.rejects(sem.crearSemestreLocal(U, idAgenda, { ...S2, nombre: "SEMESTRE 1" }), /Ya existe un semestre/);
  const s2 = await sem.crearSemestreLocal(U, idAgenda, S2);
  await assert.rejects(sem.editarSemestreLocal(U, s2.idSemestre, { ...S2, nombre: "semestre 1" }), /Ya existe/);
  await sem.editarSemestreLocal(U, s2.idSemestre, S2);                                      // su propio nombre: permitido
  await assert.rejects(sem.crearSemestreLocal(U, idAgenda, { ...S2, nombre: "S3", fechaFin: "2026-07-01" }), /posterior/);
  await assert.rejects(sem.crearSemestreLocal(U, idAgenda, { ...S2, nombre: "S3", fechaInicio: "2026-02-30" }), /no son válidas/);
  await assert.rejects(sem.crearSemestreLocal(U, idAgenda, { ...S2, nombre: "N".repeat(21) }), /20 caracteres/);
  await assert.rejects(sem.crearSemestreLocal(U, idAgenda, { ...S2, nombre: "   " }), /obligatorio/);
});

prueba("reglas locales de asignatura: nombres únicos por semestre (sin acentos), color y longitudes", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  const s1 = await sem.obtenerSemestreActivoLocal(idAgenda);
  const s2 = await sem.crearSemestreLocal(U, idAgenda, S2);
  const a = await asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Matemáticas", color: "#6035E8" });
  await assert.rejects(asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "matematicas", color: "#6035E8" }), /Ya existe una asignatura/);
  await asig.crearAsignaturaLocal(U, s2.idSemestre, { nombre: "Matematicas", color: "#6035E8" });   // otro semestre: permitido
  await assert.rejects(asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "X", color: "rojo" }), /color/);
  await assert.rejects(asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Y".repeat(101), color: "#6035E8" }), /100 caracteres/);
  await assert.rejects(asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Z", color: "#6035E8", aula: "a".repeat(51) }), /aula/);
  await assert.rejects(asig.crearAsignaturaLocal(U, 9999, { nombre: "Z", color: "#6035E8" }), /Semestre no encontrado/);
  await assert.rejects(asig.editarAsignaturaLocal(2, a.idAsignatura, { nombre: "Q", color: "#6035E8" }), /no encontrada/, "otro usuario no puede editarla");
});

prueba("asignatura duplicada en el servidor (otro dispositivo la creó con el mismo nombre): se cura sin avisar y sin duplicar", async () => {
  const ag = servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  const s1 = await sem.obtenerSemestreActivoLocal(idAgenda);
  servidor.modo = "offline";
  await asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Fisica", color: "#2F80ED" });
  servidor.sembrarAsignatura(servidor.semestreDe(ag.idAgenda).idSemestre, "Física");            // otro dispositivo
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0, "no debe alertar");
  assert.deepEqual((await asig.listarAsignaturasLocales(s1.idSemestre)).map((x) => x.nombre), ["Física"]);
});

prueba("respuesta perdida al crear un semestre: el reintento (409) se cura solo, sin avisar ni duplicar", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  await sem.crearSemestreLocal(U, idAgenda, S2);
  servidor.perderRespuestaUnaVez = true;
  let r = await sync();
  assert.equal(r.estado, "sinConexion"); assert.equal(r.pendientes, 1);
  r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
  assert.deepEqual(await nombresSem(idAgenda), ["Semestre 1", "Semestre 2"]);
  assert.equal(servidor.semestres.length, 2);
});

prueba("el servidor rechaza una asignatura (400): se descarta con lo que dependía de ella y se informa", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  const idAgenda = await agendaActivaId();
  const s1 = await sem.obtenerSemestreActivoLocal(idAgenda);
  servidor.modo = "offline";
  await asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Rara", color: "#6035E8" });
  const db = await obtenerBaseDatos();
  await db.runAsync("UPDATE asignatura SET color = 'invalido'");                                  // fuerza el 400 del servidor
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0);
  assert.equal(r.rechazadas.length, 1); assert.equal(r.rechazadas[0].entidad, "asignatura"); assert.equal(r.rechazadas[0].nombre, "Rara");
  assert.deepEqual(await asig.listarAsignaturasLocales(s1.idSemestre), []);
});

prueba("eliminación de semestre o asignatura que ya no existe en el servidor (404): se cumple sin avisar", async () => {
  const ag = servidor.sembrar(U, "Mi Agenda", 1);
  const s1 = servidor.semestreDe(ag.idAgenda);
  const s2 = { idSemestre: servidor.sigIdJerarquia++, idAgenda: ag.idAgenda, nombre: "Semestre 2", estatus: 0, fechaInicio: "2026-07-01", fechaFin: "2026-12-31" };
  servidor.semestres.push(s2);
  const x = servidor.sembrarAsignatura(s1.idSemestre, "Música");
  await sync();
  const idAgenda = await agendaActivaId();
  const locS2 = (await sem.listarSemestresLocales(idAgenda)).find((y) => y.nombre === "Semestre 2");
  const [locA] = await asig.listarAsignaturasLocales((await sem.obtenerSemestreActivoLocal(idAgenda)).idSemestre);
  await sem.eliminarSemestreLocal(U, locS2.idSemestre);
  await asig.eliminarAsignaturaLocal(U, locA.idAsignatura);
  servidor.semestres = servidor.semestres.filter((y) => y !== s2);                                // otro dispositivo ya los borró
  servidor.borrarAsignaturas(new Set([x.idAsignatura]));
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
  assert.deepEqual(await nombresSem(idAgenda), ["Semestre 1"]);
  assert.deepEqual(await asig.listarAsignaturasLocales((await sem.obtenerSemestreActivoLocal(idAgenda)).idSemestre), []);
});

prueba("garantizarUnSemestreActivo: corrige 0 o varios activos y lo sincroniza", async () => {
  const ag = servidor.sembrar(U, "Mi Agenda", 1);
  servidor.semestres.push({ idSemestre: servidor.sigIdJerarquia++, idAgenda: ag.idAgenda, nombre: "Semestre 2", estatus: 0, fechaInicio: "2026-07-01", fechaFin: "2026-12-31" });
  servidor.semestres.forEach((x) => (x.estatus = 0));
  await sync();
  const idAgenda = await agendaActivaId();
  assert.equal(await sem.garantizarUnSemestreActivo(U, idAgenda), true);
  assert.equal((await activosSem(idAgenda)).length, 1);
  assert.equal(await sem.garantizarUnSemestreActivo(U, idAgenda), false);
  await sync();
  assert.equal(servidor.semestres.filter((x) => x.estatus).length, 1);
});

prueba("eliminar una agenda descarta las operaciones pendientes de sus semestres y asignaturas", async () => {
  servidor.sembrar(U, "A", 1); servidor.sembrar(U, "B", 0); await sync();
  const B = (await repo.listarAgendasLocales(U)).find((x) => x.nombre === "B");
  servidor.modo = "offline";
  const sB = await sem.crearSemestreLocal(U, B.idAgenda, S2);
  await asig.crearAsignaturaLocal(U, sB.idSemestre, { nombre: "Dibujo", color: "#8E8E93" });
  assert.equal(await cola.contarOperacionesPendientes(U), 2);
  await repo.eliminarAgendaLocal(U, B.idAgenda);
  assert.equal(await cola.contarOperacionesPendientes(U), 1, "solo queda eliminar la agenda");
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.rechazadas.length, 0);
  assert.deepEqual(nombresServidor(), ["A"]);
});

prueba("agendas: crear una agenda con semestres y asignaturas sin conexión y sincronizar todo en orden", async () => {
  servidor.sembrar(U, "Mi Agenda", 1); await sync();
  servidor.modo = "offline";
  const nueva = await repo.crearAgendaLocal(U, "Escuela");
  const s1 = (await sem.listarSemestresLocales(nueva.idAgenda))[0];
  assert.equal(s1.nombre, "Semestre 1");
  const s2 = await sem.crearSemestreLocal(U, nueva.idAgenda, S2);
  await asig.crearAsignaturaLocal(U, s1.idSemestre, { nombre: "Biología", color: "#27AE60" });
  await asig.crearAsignaturaLocal(U, s2.idSemestre, { nombre: "Ética", color: "#F2994A" });
  servidor.modo = "ok";
  const r = await sync();
  assert.equal(r.estado, "sincronizado"); assert.equal(r.pendientes, 0); assert.equal(r.rechazadas.length, 0);
  const aSrv = servidor.agendas.find((x) => x.nombre === "Escuela");
  const semSrv = servidor.semestres.filter((x) => x.idAgenda === aSrv.idAgenda);
  assert.deepEqual(semSrv.map((x) => x.nombre).sort(), ["Semestre 1", "Semestre 2"], "Semestre 1 no se duplica");
  assert.deepEqual(servidor.asignaturas.map((x) => x.nombre).sort(), ["Biología", "Ética"]);
  assert.equal(servidor.asignaturas.find((x) => x.nombre === "Ética").idSemestre, semSrv.find((x) => x.nombre === "Semestre 2").idSemestre);
});

prueba("validaciones puras: fechas y utilidades", async () => {
  const f = require(path.join(BUILD, "utils/fechas.js"));
  assert.equal(f.esFechaValida("2028-02-29"), true); assert.equal(f.esFechaValida("2027-02-29"), false);
  assert.equal(f.esFechaValida("2026-13-01"), false); assert.equal(f.esFechaValida("26-1-1"), false);
  assert.equal(f.fechaATexto(new Date(2026, 0, 5)), "2026-01-05");
  assert.equal(f.fechaATexto(f.textoAFecha("2026-12-31")), "2026-12-31"); assert.equal(f.textoAFecha("2026-02-30"), null);
  assert.equal(f.fechaATexto(f.sumarMeses(new Date(2026, 7, 31), 6)), "2027-02-28", "no desborda a marzo");
  assert.equal(f.fechaATexto(f.sumarMeses(new Date(2026, 11, 9), 6)), "2027-06-09");
  assert.equal(f.formatearFecha("2026-12-09"), "09/12/2026"); assert.equal(f.formatearFecha("basura"), "basura");
});

(async () => {
  let fallos = 0;
  for (const { nombre, fn } of pruebas) {
    try { await reiniciar(); await fn(); console.log("  ✔", nombre); }
    catch (e) { fallos++; console.log("  ✘", nombre, "\n      ", e.message.split("\n").join("\n       ")); }
  }
  console.log(`\n${pruebas.length - fallos}/${pruebas.length} pruebas correctas`);
  process.exit(fallos ? 1 : 0);
})();
