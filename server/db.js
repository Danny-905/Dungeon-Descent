const fs = require("node:fs");
const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  serverPublicKey: process.env.DB_PUBLIC_KEY_PATH ? fs.readFileSync(process.env.DB_PUBLIC_KEY_PATH) : undefined,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  charset: "utf8mb4",
  timezone: "Z",
  connectTimeout: 3000,
  queueLimit: 50
});

pool.on("connection", connection => {
  connection.query("SET time_zone = '+00:00'");
});

module.exports = pool;
