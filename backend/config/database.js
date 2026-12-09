const mysql = require("mysql2/promise");
require("dotenv").config();

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    // DATE, TIME y DATETIME llegan como texto ("2026-12-09", "07:00:00") y no
    // como objetos Date: evita que el huso horario del contenedor (UTC) corra
    // las fechas un día al convertirlas a JSON.
    dateStrings: true,
});

module.exports = pool;
