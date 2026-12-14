/**
 * Pruebas de la lógica pura de notificaciones (models/notificaciones).
 * No necesita SQLite ni servidor: solo el código compilado del Model.
 *
 * Uso: node --no-warnings pruebas/pruebasNotificaciones.js <carpeta build>
 */
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

const { DatabaseSync } = require("node:sqlite");

const BUILD = process.argv[2];

// Mock de expo-sqlite sobre node:sqlite (para probar las preferencias guardadas).
class BaseMock {
  constructor() { this.d = new DatabaseSync(":memory:"); }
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

const cargaOriginal = Module._load;
Module._load = function (request, ...resto) {
  if (request === "expo-sqlite") return sqliteMock;
  if (request.startsWith("@/")) request = path.join(BUILD, request.slice(2));
  return cargaOriginal.call(this, request, ...resto);
};

const {
  planificarAvisos, preferenciasPorDefecto, etiquetaAntelacion, maxAvisos, maxAvisosElementos,
} = require(path.join(BUILD, "models/notificaciones.js"));

// ---------- Datos de apoyo ----------
// Lunes 14 de diciembre de 2026, 08:00 (hora local del equipo que corre la prueba).
const AHORA = new Date(2026, 11, 14, 8, 0, 0);

const prefs = (extra = {}) => ({ ...preferenciasPorDefecto, activadas: true, ...extra });
const vacia = { clases: [], tareas: [], examenes: [], recordatorios: [] };

const tarea = (id, fecha, hora, extra = {}) => ({
  idTarea: id, idAsignatura: 1, nombre: `Tarea ${id}`, fechaVencimiento: fecha, horaVencimiento: hora,
  prioridad: "Nula", estado: "Pendiente", archivado: 0, vencido: 0, nota: null,
  asignatura: "Cálculo", color: "#6035E8", ...extra,
});
const examen = (id, fecha, hora, extra = {}) => ({
  idExamen: id, idAsignatura: 1, nombre: `Examen ${id}`, tipo: "Escrito", fechaVencimiento: fecha,
  horaVencimiento: hora, prioridad: "Nula", estado: "Pendiente", archivado: 0, vencido: 0, nota: null,
  asignatura: "Física", color: "#6035E8", ...extra,
});
const recordatorio = (id, fecha, hora, extra = {}) => ({
  idRecordatorio: id, idAgenda: 1, nombre: `Recordatorio ${id}`, color: "#6035E8", repeticion: "Nula",
  fechaBase: fecha, horaVencimiento: hora, prioridad: "Nula", estado: "Pendiente", archivado: 0,
  vencido: 0, nota: null, excepciones: null, ...extra,
});
const clase = (id, dias, hora, extra = {}) => ({
  idClase: id, idAsignatura: 1, dias, horaInicio: hora, horaFin: "23:00:00", repeticion: "Semanal",
  fechaBase: "2026-12-14", aula: null, nota: null, excepciones: null,
  asignatura: "Programación", color: "#6035E8", fechaFin: "2027-06-30", ...extra,
});

const ids = (avisos) => avisos.map((a) => a.identificador);
const hora = (a) => `${a.fecha.getFullYear()}-${String(a.fecha.getMonth() + 1).padStart(2, "0")}-${String(a.fecha.getDate()).padStart(2, "0")} ${String(a.fecha.getHours()).padStart(2, "0")}:${String(a.fecha.getMinutes()).padStart(2, "0")}`;

let pruebas = 0;
const pendientes = [];
const prueba = (nombre, fn) => {
  pendientes.push(async () => {
    await fn();
    pruebas++;
    console.log(`  ok  ${nombre}`);
  });
};

// ---------- Pruebas ----------
prueba("apagadas: no se programa nada", () => {
  const entrada = { ...vacia, tareas: [tarea(1, "2026-12-20", "10:00:00")] };
  assert.deepEqual(planificarAvisos(entrada, { ...prefs(), activadas: false }, AHORA), []);
});

prueba("tarea: 1 día antes a la hora elegida (09:00) y texto con 'mañana'", () => {
  const [a, ...resto] = planificarAvisos(
    { ...vacia, tareas: [tarea(1, "2026-12-15", "10:00:00")] }, prefs(), AHORA);
  assert.equal(resto.length, 0);
  assert.equal(a.identificador, "tarea-1");
  assert.equal(hora(a), "2026-12-14 09:00");
  assert.equal(a.titulo, "Tarea de Cálculo: Tarea 1");
  assert.equal(a.cuerpo, "Vence mañana a las 10:00 a.m.");
});

prueba("1 día antes usa la hora elegida aunque el vencimiento sea 23:59 (sin horas tranquilas)", () => {
  const [a] = planificarAvisos(
    { ...vacia, tareas: [tarea(1, "2026-12-16", "23:59:00")] }, prefs({ horaAvisoDias: 15 * 60 + 30 }), AHORA);
  assert.equal(hora(a), "2026-12-15 15:30");
  assert.equal(a.cuerpo, "Vence mañana a las 11:59 p.m.");
});

prueba("1 y 3 horas antes: exactamente esas horas antes, sin ajustes nocturnos", () => {
  const entrada = { ...vacia, tareas: [tarea(1, "2026-12-15", "02:30:00")] };
  const [uno] = planificarAvisos(entrada, prefs({ minutosElementos: 60 }), AHORA);
  assert.equal(hora(uno), "2026-12-15 01:30");
  assert.equal(uno.cuerpo, "Vence hoy a las 2:30 a.m.");
  const [tres] = planificarAvisos(entrada, prefs({ minutosElementos: 180 }), AHORA);
  assert.equal(hora(tres), "2026-12-14 23:30");
  assert.equal(tres.cuerpo, "Vence mañana a las 2:30 a.m.");
});

prueba("no avisa lo que ya pasó ni lo hecho o archivado", () => {
  const entrada = {
    ...vacia,
    tareas: [
      tarea(1, "2026-12-14", "06:00:00"),                    // aviso 1 día antes ya pasó
      tarea(2, "2026-12-20", "10:00:00", { estado: "Hecho" }),
      tarea(3, "2026-12-20", "10:00:00", { archivado: 1 }),
      tarea(4, "2026-12-20", "10:00:00"),
    ],
  };
  assert.deepEqual(ids(planificarAvisos(entrada, prefs(), AHORA)), ["tarea-4"]);
});

prueba("examen: título 'Examen de Asignatura: Nombre' y fecha relativa al día del aviso", () => {
  const entrada = { ...vacia, examenes: [examen(7, "2026-12-18", "09:30:00")] };

  const [uno] = planificarAvisos(entrada, prefs(), AHORA);
  assert.equal(uno.identificador, "examen-7");
  assert.equal(uno.titulo, "Examen de Física: Examen 7");
  assert.equal(hora(uno), "2026-12-17 09:00");
  assert.equal(uno.cuerpo, "Vence mañana a las 9:30 a.m.");

  // Con 2 días de antelación el aviso cae dos días antes: "pasado mañana".
  const [dos] = planificarAvisos(entrada, prefs({ minutosElementos: 2880, horaAvisoDias: 18 * 60 }), AHORA);
  assert.equal(hora(dos), "2026-12-16 18:00");
  assert.equal(dos.cuerpo, "Vence pasado mañana a las 9:30 a.m.");

  // Más allá de pasado mañana se muestra la fecha.
  const lejos = { ...vacia, examenes: [examen(8, "2026-12-30", "15:00:00")] };
  const [tres] = planificarAvisos(lejos, prefs({ minutosElementos: 180 }), AHORA);
  assert.equal(tres.cuerpo, "Vence hoy a las 3:00 p.m.");
});

prueba("ejemplo del enunciado: Examen de Física - Unidad 2, vence mañana a las 10:00 a.m.", () => {
  const e = examen(9, "2026-12-15", "10:00:00", { nombre: "Unidad 2" });
  const [a] = planificarAvisos({ ...vacia, examenes: [e] }, prefs(), AHORA);
  assert.equal(a.titulo, "Examen de Física: Unidad 2");
  assert.equal(a.cuerpo, "Vence mañana a las 10:00 a.m.");
});

prueba("recordatorio semanal: una instancia por semana; excepciones y base hecha se omiten", () => {
  const r = recordatorio(3, "2026-12-14", "18:00:00", {
    repeticion: "Semanal", estado: "Hecho", excepciones: "2026-12-28",
  });
  const avisos = planificarAvisos({ ...vacia, recordatorios: [r] }, prefs({ minutosElementos: 60 }), AHORA)
    .slice(0, 4);
  // Base (14) hecha -> omitida; 28 es excepción -> omitida.
  assert.deepEqual(ids(avisos), [
    "recordatorio-3-2026-12-21", "recordatorio-3-2027-01-04",
    "recordatorio-3-2027-01-11", "recordatorio-3-2027-01-18",
  ]);
  assert.equal(avisos[0].titulo, "Recordatorio: Recordatorio 3");
  assert.equal(avisos[0].cuerpo, "Vence hoy a las 6:00 p.m.");
});

prueba("clase semanal: respeta los días y avisa N minutos antes con el formato nuevo", () => {
  // Hoy es lunes 08:00 y la clase de hoy es a las 07:00 -> ya pasó; sigue el miércoles.
  const c = clase(1, "Lunes,Miercoles", "07:00:00", { aula: "A-3" });
  const avisos = planificarAvisos({ ...vacia, clases: [c] }, prefs(), AHORA).slice(0, 3);
  assert.deepEqual(avisos.map(hora), ["2026-12-16 06:45", "2026-12-21 06:45", "2026-12-23 06:45"]);
  assert.equal(avisos[0].titulo, "Clase de Programación");
  assert.equal(avisos[0].cuerpo, "Empieza en 15 minutos");
  assert.equal(avisos[0].identificador, "clase-1-2026-12-16");

  const [cinco] = planificarAvisos({ ...vacia, clases: [c] }, prefs({ minutosClase: 5 }), AHORA);
  assert.equal(cinco.cuerpo, "Empieza en 5 minutos");
});

prueba("clase: excepciones", () => {
  const c = clase(2, "Lunes", "09:00:00", { excepciones: "2026-12-14" });
  const avisos = planificarAvisos({ ...vacia, clases: [c] }, prefs({ minutosClase: 5 }), AHORA).slice(0, 2);
  assert.deepEqual(avisos.map(hora), ["2026-12-21 08:55", "2026-12-28 08:55"]);
});

prueba("clase: no avisa después del fin del semestre", () => {
  const c = clase(3, "Lunes", "09:00:00", { fechaFin: "2026-12-21" });
  const avisos = planificarAvisos({ ...vacia, clases: [c] }, prefs({ minutosClase: 5 }), AHORA);
  assert.deepEqual(avisos.map(hora), ["2026-12-14 08:55", "2026-12-21 08:55"]);
});

prueba("tope: nunca más de maxAvisos y las tareas tienen prioridad sobre las clases", () => {
  const tareas = Array.from({ length: 50 }, (_, i) =>
    tarea(i + 1, `2027-01-${String((i % 28) + 1).padStart(2, "0")}`, "12:00:00"));
  const clases = [clase(1, "Lunes,Martes,Miercoles,Jueves,Viernes,Sabado,Domingo", "07:00:00", { repeticion: "Diaria" })];
  const avisos = planificarAvisos({ ...vacia, tareas, clases }, prefs(), AHORA);

  assert.equal(avisos.length, maxAvisos);
  assert.equal(avisos.filter((a) => a.identificador.startsWith("tarea-")).length, maxAvisosElementos);
  assert.equal(avisos.filter((a) => a.identificador.startsWith("clase-")).length, maxAvisos - maxAvisosElementos);
});

prueba("sin tareas, las clases pueden usar todo el tope", () => {
  const clases = [clase(1, "Lunes,Martes,Miercoles,Jueves,Viernes,Sabado,Domingo", "07:00:00", { repeticion: "Diaria" })];
  assert.equal(planificarAvisos({ ...vacia, clases }, prefs(), AHORA).length, maxAvisos);
});

prueba("resultado ordenado por momento e identificadores únicos", () => {
  const entrada = {
    clases: [clase(1, "Lunes,Miercoles,Viernes", "07:00:00")],
    tareas: [tarea(1, "2026-12-17", "10:00:00"), tarea(2, "2026-12-16", "09:00:00")],
    examenes: [examen(1, "2026-12-19", "11:00:00")],
    recordatorios: [recordatorio(1, "2026-12-16", "12:00:00", { repeticion: "Diaria" })],
  };
  const avisos = planificarAvisos(entrada, prefs(), AHORA);
  const tiempos = avisos.map((a) => a.fecha.getTime());
  assert.deepEqual([...tiempos].sort((x, y) => x - y), tiempos);
  assert.equal(new Set(ids(avisos)).size, avisos.length);
});

prueba("opciones: sin 'a la hora exacta' y etiquetas", () => {
  const { opcionesMinutosClase, opcionesMinutosElementos, esAntelacionEnDias, normalizarPreferencias } =
    require(path.join(BUILD, "models/notificaciones.js"));
  assert.deepEqual([...opcionesMinutosClase], [5, 10, 15, 30, 60]);
  assert.deepEqual([...opcionesMinutosElementos], [60, 180, 1440, 2880]);
  assert.equal(etiquetaAntelacion(15), "15 minutos antes");
  assert.equal(etiquetaAntelacion(60), "1 hora antes");
  assert.equal(etiquetaAntelacion(180), "3 horas antes");
  assert.equal(etiquetaAntelacion(1440), "1 día antes");
  assert.equal(etiquetaAntelacion(2880), "2 días antes");
  assert.equal(esAntelacionEnDias(180), false);
  assert.equal(esAntelacionEnDias(1440), true);
  // Preferencias viejas con "a la hora" (0) pasan a una opción válida.
  const n = normalizarPreferencias({ activadas: true, minutosClase: 0, minutosElementos: 0 });
  assert.deepEqual(n, { activadas: true, minutosClase: 15, minutosElementos: 1440, horaAvisoDias: 540 });
});

prueba("preferencias: por defecto apagadas; se guardan, se reemplazan y no se mezclan entre usuarios", async () => {
  const {
    obtenerPreferenciasNotificaciones, guardarPreferenciasNotificaciones,
  } = require(path.join(BUILD, "models/repositories/preferenciasNotificacionesRepository.js"));
  const { obtenerBaseDatos } = require(path.join(BUILD, "models/database/baseDatos.js"));

  // La migración 10 deja la tabla creada.
  const db = await obtenerBaseDatos();
  assert.equal((await db.getFirstAsync("PRAGMA user_version")).user_version >= 10, true);

  assert.deepEqual(await obtenerPreferenciasNotificaciones(1), {
    activadas: false, minutosClase: 15, minutosElementos: 1440, horaAvisoDias: 540,
  });

  await guardarPreferenciasNotificaciones(1, {
    activadas: true, minutosClase: 30, minutosElementos: 180, horaAvisoDias: 8 * 60 + 15,
  });
  assert.deepEqual(await obtenerPreferenciasNotificaciones(1), {
    activadas: true, minutosClase: 30, minutosElementos: 180, horaAvisoDias: 495,
  });

  await guardarPreferenciasNotificaciones(1, {
    activadas: false, minutosClase: 5, minutosElementos: 2880, horaAvisoDias: 20 * 60,
  });
  assert.deepEqual(await obtenerPreferenciasNotificaciones(1), {
    activadas: false, minutosClase: 5, minutosElementos: 2880, horaAvisoDias: 1200,
  });
  assert.equal((await db.getAllAsync("SELECT * FROM preferenciaNotificaciones")).length, 1);

  // Otro usuario conserva los valores por defecto.
  assert.equal((await obtenerPreferenciasNotificaciones(2)).activadas, false);
  assert.equal((await obtenerPreferenciasNotificaciones(2)).minutosClase, 15);
});

(async () => {
  for (const ejecutar of pendientes) await ejecutar();
  console.log(`\n${pruebas} pruebas de notificaciones correctas.`);
})().catch((error) => {
  console.error("\n  FALLÓ:", error);
  process.exit(1);
});
