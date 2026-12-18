const auth = require("./auth");
const { randomBytes } = require("node:crypto");

if (auth.sessionCookie) {
  module.exports = auth;
} else {
  // 팀 세션 모듈 합류 전에는 고정 토큰 대신 개발 서버 메모리에서만 인증한다.
  if (process.env.NODE_ENV === "production") throw new Error("정식 세션 모듈이 필요합니다.");
  const sessions = new Map();
  const url = new URL(process.env.PUBLIC_URL);
  const sessionCookie = {
    name: "dd_dev",
    options: { httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", path: url.pathname }
  };

  async function createSession(userId) {
    const session = await auth.createSession(userId);
    const token = randomBytes(32).toString("hex");
    sessions.set(token, session.userId);
    setTimeout(() => sessions.delete(token), 8 * 3600000).unref();
    return { token, userId };
  }

  async function requireUser(req) {
    const token = req.headers.cookie?.match(/(?:^|;\s*)dd_dev=([a-f0-9]{64})(?:;|$)/)?.[1];
    return sessions.get(token) ?? null;
  }

  module.exports = { sessionCookie, createSession, requireUser };
}
