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
const servidor = {
  agendas: [], siguienteId: 1,
  modo: "ok",            // ok | offline | 500 | 401
  perderRespuestaUnaVez: false,
  peticiones: [],
  reiniciar() { this.agendas = []; this.siguienteId = 1; this.modo = "ok"; this.perderRespuestaUnaVez = false; this.peticiones = []; },
  sembrar(idUsuario, nombre, estatus = 0) {
    const a = { idAgenda: this.siguienteId++, idUsuario, nombre, estatus }; this.agendas.push(a); return a;
  },
};
const resp = (estado, cuerpo) => ({ ok: estado >= 200 && estado < 300, status: estado, json: async () => cuerpo });

global.fetch = async (url, opciones = {}) => {
  if (servidor.modo === "offline") throw new TypeError("Network request failed");
  const metodo = opciones.method || "GET";
  const ruta = url.replace("http://192.168.100.52:3000/api/agendas", "");
  servidor.peticiones.push(`${metodo} ${ruta || "/"}`);
  if (servidor.modo === "500") return resp(500, { mensaje: "Error interno" });
  if (servidor.modo === "401") return resp(401, { mensaje: "Sesión inválida o expirada." });
  const auth = opciones.headers?.Authorization;
  const mUsuario = /^Bearer token-u(\d+)$/.exec(auth || "");
  if (!mUsuario) return resp(401, { mensaje: "No autorizado." });
  const idUsuario = Number(mUsuario[1]);
  const cuerpo = opciones.body ? JSON.parse(opciones.body) : {};
  const propias = () => servidor.agendas.filter((a) => a.idUsuario === idUsuario);
  let r;

  if (metodo === "GET" && ruta === "") {
    r = resp(200, { agendas: propias().sort((a, b) => b.idAgenda - a.idAgenda).map((a) => ({ ...a })) });
  } else if (metodo === "POST" && ruta === "") {
    const nombre = (cuerpo.nombre || "").trim();
    if (!nombre) r = resp(400, { mensaje: "El nombre de la agenda es obligatorio." });
    // OJO: el backend real compara el nombre contra TODOS los usuarios.
    else if (servidor.agendas.some((a) => a.nombre.toLowerCase() === nombre.toLowerCase())) r = resp(409, { mensaje: "Ya existe una agenda con ese nombre." });
    else { const a = servidor.sembrar(idUsuario, nombre, 0); r = resp(201, { agenda: { ...a } }); }
  } else {
    const m = /^\/(\d+)(\/seleccionar)?$/.exec(ruta);
    const id = m && Number(m[1]);
    const agenda = m && propias().find((a) => a.idAgenda === id);
    if (!m || !agenda) r = resp(404, { mensaje: "Agenda no encontrada." });
    else if (metodo === "PUT" && m[2]) { propias().forEach((a) => (a.estatus = 0)); agenda.estatus = 1; r = resp(200, { agenda: { ...agenda } }); }
    else if (metodo === "PUT") {
      const nombre = (cuerpo.nombre || "").trim();
      if (servidor.agendas.some((a) => a.idAgenda !== id && a.idUsuario === idUsuario && a.nombre.toLowerCase() === nombre.toLowerCase())) r = resp(409, { mensaje: "Ya existe una agenda con ese nombre." });
      else { agenda.nombre = nombre; r = resp(200, { agenda: { ...agenda } }); }
    } else if (metodo === "DELETE") {
      if (propias().length <= 1) r = resp(400, { mensaje: "No puedes eliminar tu única agenda." });
      else { servidor.agendas = servidor.agendas.filter((a) => a.idAgenda !== id); r = resp(200, { mensaje: "ok" }); }
    }
  }
  if (servidor.perderRespuestaUnaVez && metodo === "POST") { servidor.perderRespuestaUnaVez = false; throw new TypeError("Network request failed"); }
  return r;
};

// ---------- Código bajo prueba ----------
const repo = require(path.join(BUILD, "models/repositories/agendasRepository.js"));
const cola = require(path.join(BUILD, "models/repositories/colaSincronizacionRepository.js"));
const sesion = require(path.join(BUILD, "models/repositories/sesionRepository.js"));
const { sincronizarAgendas } = require(path.join(BUILD, "models/services/sincronizacionService.js"));
const { obtenerBaseDatos } = require(path.join(BUILD, "models/database/baseDatos.js"));
const { ErrorApi, esErrorApi, esErrorDeConexion } = require(path.join(BUILD, "models/services/errorApi.js"));

const U = 1;
const nombres = async () => (await repo.listarAgendasLocales(U)).map((a) => a.nombre);
const activas = async () => (await repo.listarAgendasLocales(U)).filter((a) => a.estatus).map((a) => a.nombre);
const nombresServidor = (u = U) => servidor.agendas.filter((a) => a.idUsuario === u).sort((a, b) => b.idAgenda - a.idAgenda).map((a) => a.nombre);
const sync = () => sincronizarAgendas(U);

async function reiniciar() {
  servidor.reiniciar();
  const db = await obtenerBaseDatos();
  await db.execAsync("DELETE FROM agenda; DELETE FROM colaSincronizacion; DELETE FROM sesion; DELETE FROM sqlite_sequence;");
  almacen.clear();
  almacen.set("agendaToken", `token-u${U}`);
}

const pruebas = [];
const prueba = (nombre, fn) => pruebas.push({ nombre, fn });

prueba("migración: user_version = 2 y tablas creadas", async () => {
  const db = await obtenerBaseDatos();
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version, 2);
  const t = (await db.getAllAsync("SELECT name FROM sqlite_master WHERE type='table'")).map((x) => x.name);
  for (const n of ["agenda", "sesion", "colaSincronizacion"]) assert.ok(t.includes(n), n);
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
  assert.deepEqual(servidor.peticiones, ["GET /"], "solo la descarga, sin POST/DELETE");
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
  assert.equal(r.rechazadas.length, 1); assert.equal(r.rechazadas[0].nombreAgenda, "Gimnasio");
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
  const r2 = await sincronizarAgendas(2);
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

(async () => {
  let fallos = 0;
  for (const { nombre, fn } of pruebas) {
    try { await reiniciar(); await fn(); console.log("  ✔", nombre); }
    catch (e) { fallos++; console.log("  ✘", nombre, "\n      ", e.message.split("\n").join("\n       ")); }
  }
  console.log(`\n${pruebas.length - fallos}/${pruebas.length} pruebas correctas`);
  process.exit(fallos ? 1 : 0);
})();
