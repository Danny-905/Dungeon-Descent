// 계정 저장 데이터 라우터
// 진행 상황을 불러오고 저장하며 로그아웃을 처리한다.
const express = require("express");
const pool = require("../db");
const { requireUser, destroySession, sessionCookie } = require("../auth");

const router = express.Router();
const counters = {
  soulShards: "soul_shards",
  totalKills: "total_kills",
  totalBosses: "total_bosses",
  runs: "runs",
  highestFloor: "highest_floor",
  rebirths: "rebirths",
  totalSynergies: "total_synergies",
};
const lists = {
  unlockedCharacters: "character",
  discoveredRelics: "relic",
  discoveredEnemies: "enemy",
  discoveredBosses: "boss",
  discoveredEvents: "event",
  unlockedAchievements: "achievement",
};
// maxLevel은 progression.js와 schema CHECK에 맞춰 5로 둔다.
const upgradeIds = ["vitality", "might", "fortune", "ward"];
const progressKeys = [...Object.keys(counters), "upgrades", ...Object.keys(lists)];
const isPlainObject = (value) => value !== null && typeof value === "object" &&
  !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
const hasExactKeys = (value, keys) => isPlainObject(value) &&
  Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));

function isValidProgress(body) {
  if (!hasExactKeys(body, ["revision", "progress"]) ||
      !Number.isInteger(body.revision) || body.revision < 0 ||
      !hasExactKeys(body.progress, progressKeys)) return false;

  const { progress } = body;
  if (!hasExactKeys(progress.upgrades, upgradeIds)) return false;
  if (Object.entries(counters).some(([key]) =>
    !Number.isInteger(progress[key]) || progress[key] < (key === "highestFloor" ? 1 : 0) ||
    progress[key] > 1_000_000_000)) return false;
  if (upgradeIds.some((id) => !Number.isInteger(progress.upgrades[id]) ||
      progress.upgrades[id] < 0 || progress.upgrades[id] > 5)) return false;

  return Object.keys(lists).every((key) => {
    const items = progress[key];
    return Array.isArray(items) && items.length <= 500 &&
      items.every((item) => typeof item === "string" && /^[a-z0-9_]{1,64}$/.test(item)) &&
      new Set(items).size === items.length;
  });
}

router.get("/progress", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const userId = await requireUser(req);
  if (userId === null) return res.status(401).json({ error: "UNAUTHENTICATED" });

  const conn = await pool.getConnection();
  try {
    // 한 스냅샷에서 읽어 응답에 서로 다른 revision의 데이터가 섞이지 않게 한다.
    await conn.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const columns = Object.values(counters).map((column) => `p.${column}`).join(", ");
    const [[user]] = await conn.query(
      `SELECT u.id, u.username, p.revision, ${columns} FROM users u LEFT JOIN user_progress p ON p.user_id = u.id WHERE u.id = ?`,
      [userId]
    );
    const [upgradeRows] = await conn.query(
      "SELECT upgrade_id, level FROM user_upgrades WHERE user_id = ?", [userId]
    );
    const [unlockRows] = await conn.query(
      "SELECT kind, item_id FROM user_unlocks WHERE user_id = ? ORDER BY kind, item_id", [userId]
    );
    await conn.commit();

    if (user.revision === null) {
      return res.json({ user: { id: user.id, username: user.username }, revision: 0, progress: null });
    }
    const progress = Object.fromEntries(Object.entries(counters).map(([key, column]) => [key, user[column]]));
    progress.upgrades = Object.fromEntries(upgradeIds.map((id) => [
      id, upgradeRows.find((row) => row.upgrade_id === id)?.level ?? 0,
    ]));
    for (const [key, kind] of Object.entries(lists)) {
      progress[key] = unlockRows.filter((row) => row.kind === kind).map((row) => row.item_id);
    }
    return res.json({ user: { id: user.id, username: user.username }, revision: user.revision, progress });
  } catch (err) {
    // 열린 트랜잭션이 남은 연결을 풀에 돌려주지 않으려고 롤백한다.
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

router.put("/progress", async (req, res) => {
  const userId = await requireUser(req);
  if (userId === null) return res.status(401).json({ error: "UNAUTHENTICATED" });
  // 쿠키는 인증 수단이며, 이 헤더는 뒤늦게 로그인한 계정에 옛 탭이 저장하는 일을 막는다.
  if (req.get("X-DD-User") !== String(userId)) {
    return res.status(409).json({ error: "ACCOUNT_CHANGED" });
  }
  // 클라이언트가 저장 필드를 기본값에 펼치므로 알 수 없는 키는 거부한다.
  if (!isValidProgress(req.body)) return res.status(400).json({ error: "INVALID_INPUT" });

  const { revision, progress } = req.body;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const columns = Object.values(counters);
    const values = Object.keys(counters).map((key) => progress[key]);
    if (revision === 0) {
      // 중복 키는 다른 기기가 먼저 첫 저장을 마친 경우라 충돌로 처리한다.
      try {
        await conn.query(
          `INSERT INTO user_progress (user_id, ${columns.join(", ")}, revision) VALUES (?, ${columns.map(() => "?").join(", ")}, 1)`,
          [userId, ...values]
        );
      } catch (err) {
        if (err.code !== "ER_DUP_ENTRY") throw err;
        await conn.rollback();
        return res.status(409).json({ error: "REVISION_CONFLICT" });
      }
    } else {
      // WHERE revision은 클라이언트가 본 최신 저장본일 때만 갱신한다.
      const [result] = await conn.query(
        `UPDATE user_progress SET ${columns.map((column) => `${column} = ?`).join(", ")}, revision = revision + 1 WHERE user_id = ? AND revision = ?`,
        [...values, userId, revision]
      );
      if (result.affectedRows === 0) {
        // 오래된 revision은 409로 거부하고, 클라이언트는 GET으로 서버 저장본을 읽는다.
        // 강제 덮어쓰기 경로는 추가하지 않는다.
        await conn.rollback();
        return res.status(409).json({ error: "REVISION_CONFLICT" });
      }
    }

    await conn.query("DELETE FROM user_upgrades WHERE user_id = ?", [userId]);
    await conn.query("INSERT INTO user_upgrades (user_id, upgrade_id, level) VALUES ?", [
      upgradeIds.map((id) => [userId, id, progress.upgrades[id]]),
    ]);
    await conn.query("DELETE FROM user_unlocks WHERE user_id = ?", [userId]);
    const unlocks = Object.entries(lists).flatMap(([key, kind]) =>
      progress[key].map((itemId) => [userId, kind, itemId])
    );
    if (unlocks.length) {
      await conn.query("INSERT INTO user_unlocks (user_id, kind, item_id) VALUES ?", [unlocks]);
    }
    await conn.commit();
    return res.json({ revision: revision + 1 });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

router.post("/logout", async (req, res) => {
  await destroySession(req);
  res.clearCookie(sessionCookie.name, sessionCookie.options);
  return res.status(204).end();
});

module.exports = router;
