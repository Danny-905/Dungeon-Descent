// 세션 담당 파일
// 세션을 생성하고 조회하며 만료 처리와 폐기를 담당한다.
const crypto = require("node:crypto");
// crypto = node.js rand ver
const pool = require("./db");

// 학교 공용 PC에서 브라우저를 닫으면 쿠키가 사라지도록 maxAge와 expires를 생략한다.
// DB에서 8시간 만료를 적용한다.
const sessionCookieUrl = new URL(process.env.PUBLIC_URL || "http://localhost:3000/");
const sessionCookie = {
  name: "dd_sid", // sid = session id
  options: {
    httpOnly: true, // = js block
    sameSite: "lax",
    secure: sessionCookieUrl.protocol === "https:",
    path: sessionCookieUrl.pathname,
  },
};

function readToken(req) {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(";")) {
    const cookie = part.trim();
    const separator = cookie.indexOf("=");
    if (separator === -1 || cookie.slice(0, separator) !== sessionCookie.name) continue;

    const token = cookie.slice(separator + 1);
    return /^[0-9a-f]{64}$/.test(token) ? token : null;
  }

  return null;
}

// 세션 토큰 원문은 저장하지 않고 해시만 저장한다.
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  // DB는 UTC를 저장하고 서버·DB 시간대가 다를 수 있어 SQL에서 UTC_TIMESTAMP()를 쓴다.
  // 만료 비교와 만료 행 정리를 함께 한다.
  await pool.execute("DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP()");
  await pool.execute(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL 8 HOUR)",
    [hashToken(token), userId]
  );
  return { token, userId };
}

// DB 오류를 잡지 않아 앱이 전체 사용자를 로그아웃시키지 않고 503으로 응답하게 한다.
async function requireUser(req) {
  const token = readToken(req);
  if (!token) return null;

  const [rows] = await pool.execute(
    "SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()",
    [hashToken(token)]
  );
  return rows[0]?.user_id ?? null;
}

async function destroySession(req) {
  const token = readToken(req);
  if (!token) return;

  await pool.execute("DELETE FROM sessions WHERE token_hash = ?", [hashToken(token)]);
}

module.exports = { createSession, requireUser, destroySession, sessionCookie };
