require("dotenv").config();

const express = require("express");
const cors = require("cors");
const pool = require("./config/database");

const app = express();

// Detrás de nginx: la IP real del cliente viene en X-Forwarded-For.
app.set("trust proxy", 1);

app.use(cors());
app.use(express.json({ limit: "10kb" }));


app.use((req, res, next) => {
    console.log("\n========== PETICIÓN HTTP ==========");
    console.log("Método:", req.method);
    console.log("Ruta:", req.url);
    console.log("Hora:", new Date().toLocaleTimeString());

    // Guarda el mensaje de la respuesta JSON para distinguir, p. ej., un 404 del
    // enrutador ("Ruta no encontrada.") de uno del controlador ("Agenda no encontrada.").
    const jsonOriginal = res.json.bind(res);
    res.json = (cuerpo) => {
        res.locals.mensaje = cuerpo && cuerpo.mensaje;
        return jsonOriginal(cuerpo);
    };

    res.on("finish", () => {
        console.log("Respuesta enviada:", res.statusCode);
        if (res.locals.mensaje) console.log("Mensaje:", res.locals.mensaje);
        console.log("==================================");
    });

    next();
});


// Ruta principal
app.get("/", (req, res) => {
    res.json({
        mensaje: "API AgendaTech funcionando correctamente."
    });
});

// Ruta de autenticación
app.use("/api/auth", require("./routes/authRoutes"));

// Rutas de agendas (CRUD)
app.use("/api/agendas", require("./routes/agendasRoutes"));

// Rutas de semestres (y de sus asignaturas)
app.use("/api/semestres", require("./routes/semestresRoutes"));

// Rutas de asignaturas
app.use("/api/asignaturas", require("./routes/asignaturasRoutes"));

// Rutas de recordatorios
app.use("/api/recordatorios", require("./routes/recordatoriosRoutes"));

// Rutas de tareas
app.use("/api/tareas", require("./routes/tareasRoutes"));

// Rutas de exámenes
app.use("/api/examenes", require("./routes/examenesRoutes"));

// Rutas de clases
app.use("/api/clases", require("./routes/clasesRoutes"));

// Ruta inexistente
app.use((req, res) => {
    res.status(404).json({
        mensaje: "Ruta no encontrada."
    });
});

// Manejador global de errores: siempre responde JSON (el cliente lo necesita
// para distinguir un rechazo del servidor de un fallo de red).
app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    const estado = error.status || error.statusCode || 500;

    if (estado >= 400 && estado < 500) {
        return res.status(estado).json({
            mensaje: error.type === "entity.too.large"
                ? "La petición es demasiado grande."
                : "Petición no válida."
        });
    }

    console.error("Error no controlado:", error);

    return res.status(500).json({
        mensaje: "Error interno del servidor."
    });
});

// Iniciar servidor
const iniciarServidor = async () => {
    try {
        await pool.query("SELECT 1");

        // Bases creadas con una version anterior del esquema: crea las tablas
        // (clase, tarea, examen, recordatorio) y columnas que falten.
        try {
            const agregadas = await require("./utils/asegurarEsquema")(pool);
            if (agregadas.length) console.log("Cambios aplicados a la base de datos:", agregadas.join(", "));
        } catch (error) {
            console.error("No se pudo revisar el esquema de la base de datos:", error);
        }

        const PORT = process.env.PORT || 3000;

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Servidor AgendaTech activo en puerto ${PORT}`);
            console.log("Rutas de recordatorios: POST /api/agendas/:id/recordatorios, PUT|DELETE /api/recordatorios/:id");
            console.log("Rutas de tareas: POST /api/asignaturas/:id/tareas|examenes|clases, PUT|DELETE /api/tareas/:id, /api/examenes/:id y /api/clases/:id");
        });

    } catch (error) {
        console.error("Error conectando con MySQL:", error);
        process.exit(1);
    }
};

iniciarServidor();
