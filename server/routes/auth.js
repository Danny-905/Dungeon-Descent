const router = require("express").Router();
const bcrypt = require("bcrypt");
const pool = require("../db");
const { createSession, sessionCookie } = require("../sessions");

const attempts = new Map();
setInterval(() => attempts.clear(), 60000).unref();

function validate(req, res, next) {
  const count = (attempts.get(req.ip) || 0) + 1;
  attempts.set(req.ip, count);
  if (count > 20) return res.status(429).json({ error: "RATE_LIMITED" });

  const { username, password } = req.body;
  if (Object.keys(req.body).length !== 2 || typeof username !== "string" ||
      !/^[가-힣a-zA-Z0-9_]{3,20}$/.test(username) ||
      typeof password !== "string" || [...password].length < 8 ||
      Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: "INVALID_INPUT" });
  }
  next();
}

router.post("/register", validate, async (req, res) => {
  const { username, password } = req.body;
  const hash = await bcrypt.hash(password, 12);
  try {
    const [result] = await pool.execute(
      "INSERT INTO users (username, password_hash) VALUES (?, ?)", [username, hash]
    );
    res.status(201).json({ user: { id: result.insertId, username } });
  } catch (err) {
    if (err.code !== "ER_DUP_ENTRY") throw err;
    res.status(409).json({ error: "USERNAME_TAKEN" });
  }
});

// 계정이 없어도 같은 비용으로 비밀번호를 비교한다.
const dummyHash = bcrypt.hashSync(require("node:crypto").randomBytes(32), 12);
router.post("/login", validate, async (req, res) => {
  const { username, password } = req.body;
  const [[user]] = await pool.execute(
    "SELECT id, username, password_hash FROM users WHERE username = ?", [username]
  );
  const match = await bcrypt.compare(password, user?.password_hash || dummyHash);
  if (!user || !match) return res.status(401).json({ error: "INVALID_CREDENTIALS" });

  const { token } = await createSession(user.id);
  res.cookie(sessionCookie.name, token, sessionCookie.options);
  res.json({ user: { id: user.id, username: user.username } });
});

module.exports = router;
