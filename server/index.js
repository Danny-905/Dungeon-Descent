const path = require("node:path");
const fs = require("node:fs");
const express = require("express");
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const app = express();
const port = Number(process.env.PORT || 3000);
process.env.PUBLIC_URL ||= `http://localhost:${port}/`;
const publicUrl = new URL(process.env.PUBLIC_URL);
const root = path.resolve(__dirname, "..");

app.disable("x-powered-by");
app.set("trust proxy", ["loopback", "uniquelocal"]);
app.get("/favicon.ico", (req, res) => res.sendStatus(204));
app.get(["/", "/index.html"], (req, res) => res.sendFile(path.join(root, "index.html")));
for (const dir of ["css", "js", "images", "sounds"]) {
  app.use("/" + dir, express.static(path.join(root, dir), { index: false }));
}

app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (["GET", "HEAD"].includes(req.method)) return next();
  if (req.get("Origin") !== publicUrl.origin) return res.status(403).json({ error: "INVALID_ORIGIN" });
  if (!req.is("application/json")) return res.status(415).json({ error: "INVALID_INPUT" });
  next();
}, express.json({ limit: "32kb" }), (req, res, next) => {
  if (["POST", "PUT"].includes(req.method) && (!req.body || Array.isArray(req.body))) {
    return res.status(400).json({ error: "INVALID_INPUT" });
  }
  next();
});

app.use("/api", require("./routes/auth"), require("./routes/runs"));
if (fs.existsSync(path.join(__dirname, "routes/progress.js"))) {
  app.use("/api", require("./routes/progress"));
}
app.use((req, res) => res.status(404).json({ error: "NOT_FOUND" }));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: "INVALID_INPUT" });
  }
  console.error(err.code || err.name);
  res.status(503).json({ error: "SERVICE_UNAVAILABLE" });
});

if (require.main === module) app.listen(port, () => console.log("Dungeon Descent", publicUrl.href));
module.exports = app;
