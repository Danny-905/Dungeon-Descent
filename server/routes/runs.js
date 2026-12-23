const router = require("express").Router();
const pool = require("../db");
const { requireUser } = require("../sessions");

router.post("/runs", async (req, res) => {
  const userId = await requireUser(req);
  if (userId == null) return res.status(401).json({ error: "UNAUTHENTICATED" });
  if (req.get("X-DD-User") !== String(userId)) {
    return res.status(409).json({ error: "ACCOUNT_CHANGED" });
  }

  const { character_id, floor_reached, kills, boss_kills, gold, level } = req.body;
  const stats = [floor_reached, kills, boss_kills, gold];
  if (level !== undefined) stats.push(level);
  if (Object.keys(req.body).length !== stats.length + 1 || level < 1 || !["knight", "mage"].includes(character_id) ||
      !stats.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff) ||
      floor_reached < 1 || boss_kills > kills) {
    return res.status(400).json({ error: "INVALID_INPUT" });
  }

  const [result] = await pool.execute(
    "INSERT INTO runs (user_id, character_id, floor_reached, kills, boss_kills, gold, player_level) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [userId, character_id, floor_reached, kills, boss_kills, gold, level ?? null]
  );
  res.status(201).json({ id: result.insertId });
});

router.get("/runs", async (req, res) => {
  const userId = await requireUser(req);
  if (userId == null) return res.status(401).json({ error: "UNAUTHENTICATED" });
  if (req.get("X-DD-User") !== String(userId)) {
    return res.status(409).json({ error: "ACCOUNT_CHANGED" });
  }
  const before = Number(req.query.before ?? 4294967296);
  if (!Number.isSafeInteger(before) || before < 1) return res.status(400).json({ error: "INVALID_INPUT" });
  const [rows] = await pool.execute(
    "SELECT id, character_id, floor_reached, kills, player_level AS level, gold FROM runs WHERE user_id = ? AND id < ? ORDER BY id DESC LIMIT 51",
    [userId, before]
  );
  const next = rows.length > 50 ? rows[49].id : null;
  res.json({ runs: rows.slice(0, 50).map(({ id, ...record }) => record), next });
});

router.get("/ranking", async (req, res) => {
  const offset = Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) return res.status(400).json({ error: "INVALID_INPUT" });
  // 동점이면 먼저 등록한 기록이 앞선다.
  const [ranking] = await pool.execute(`
    WITH best AS (
      SELECT runs.*, ROW_NUMBER() OVER (
        PARTITION BY user_id ORDER BY floor_reached DESC, kills DESC, id
      ) AS position_in_user
      FROM runs
    )
    SELECT u.username, b.character_id, b.floor_reached, b.kills, b.boss_kills, b.gold, b.ended_at
    FROM best b JOIN users u ON u.id = b.user_id
    WHERE b.position_in_user = 1
    ORDER BY b.floor_reached DESC, b.kills DESC, b.id
    LIMIT 51 OFFSET ?
  `, [String(offset)]);
  res.json({ ranking: ranking.slice(0, 50), next: ranking.length > 50 ? offset + 50 : null });
});

module.exports = router;
