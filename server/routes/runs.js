const router = require("express").Router();
const pool = require("../db");
const { requireUser } = require("../sessions");

router.post("/runs", async (req, res) => {
  const userId = await requireUser(req);
  if (userId == null) return res.status(401).json({ error: "UNAUTHENTICATED" });
  if (req.get("X-DD-User") !== String(userId)) {
    return res.status(409).json({ error: "ACCOUNT_CHANGED" });
  }

  const { character_id, floor_reached, kills, boss_kills, gold } = req.body;
  const stats = [floor_reached, kills, boss_kills, gold];
  if (Object.keys(req.body).length !== 5 || !["knight", "mage"].includes(character_id) ||
      !stats.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff) ||
      floor_reached < 1 || boss_kills > kills) {
    return res.status(400).json({ error: "INVALID_INPUT" });
  }

  const [result] = await pool.execute(
    "INSERT INTO runs (user_id, character_id, floor_reached, kills, boss_kills, gold) VALUES (?, ?, ?, ?, ?, ?)",
    [userId, character_id, ...stats]
  );
  res.status(201).json({ id: result.insertId });
});

router.get("/ranking", async (req, res) => {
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
    LIMIT 50
  `);
  res.json({ ranking });
});

module.exports = router;
