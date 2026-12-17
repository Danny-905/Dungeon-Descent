// 세션 담당 파일 (Srit + Claude). 아래 두 함수는 임시 구현이라 항상 user id 1을 돌려준다.
// 진짜 구현은 sessions 테이블 작업 때 교체한다. 호출하는 쪽 코드는 바뀌지 않는다.

// 로그인 성공 직후 호출. 응답에 실어 보낼 토큰을 돌려준다.
function createSession(userId) {
  return { token: "dev-token", userId };
}

// 로그인이 필요한 라우트에서 호출. 로그인한 사용자의 id를 돌려주고, 아니면 null.
function requireUser(req) {
  return 1;
}

module.exports = { createSession, requireUser };
