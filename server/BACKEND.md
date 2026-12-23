# 서버 실행

Node.js 22 이상과 MySQL 8 기준이다. 개발 중에는 임시 세션이 서버 재시작 시 만료된다. 배포 전 feat-sessions의 정식 세션 모듈을 연결한다.

1. 빈 데이터베이스를 만들고 같은 DB에 schema.sql을 적용한다. feat-sessions 통합 후 schema-progress.sql도 적용한다.
2. server 폴더에서 .env.example을 .env로 복사하고 DB 접속 정보를 설정한다. 실행 계정에는 SELECT, INSERT, UPDATE, DELETE 권한만 준다.
3. .env에 PUBLIC_URL=http://localhost:3000/ 을 추가한다. 배포 시 실제 HTTPS 주소와 경로를 끝 슬래시까지 적는다.
4. server에서 npm ci 후 npm start를 실행하고 PUBLIC_URL로 접속한다.

쓰기 요청은 같은 출처에서 JSON으로 보낸다. 회원가입 후 별도로 로그인한다.
아이디는 한글 완성형, 영문, 숫자, 밑줄을 조합한 3~20자다. 비밀번호는 8자 이상, UTF-8 기준 72바이트 이하다.
가입과 로그인은 서버가 보는 IP당 1분에 합계 20회까지다. 프록시 배포 시 모든 사용자가 한 IP로 잡힐 수 있으므로 신뢰할 프록시 구성을 확인한다.

로그인 후 기록 제출 예시

```js
await fetch("api/runs", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-DD-User": String(user.id) },
  body: JSON.stringify({ character_id: "knight", floor_reached: 4, kills: 25, boss_kills: 1, level: 3, gold: 120 })
});
```

GET api/ranking은 클라이언트가 보낸 기록을 사용자별로 한 건씩 페이지당 최대 50명씩 반환한다.
층, 처치 수, 먼저 등록된 순으로 비교한다. 서버가 실제 플레이를 검증하지는 않는다.
MySQL 8에서 PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED 오류가 나면 DB_PUBLIC_KEY_PATH에 신뢰할 수 있는 MySQL 서버의 public_key.pem 절대 경로를 설정한다.

기존 DB는 배포 전에 migrate-run-level.sql을 한 번 실행한다. 새 DB는 schema.sql에 이미 레벨이 포함되어 있다.
GET api/runs는 로그인 쿠키와 X-DD-User 헤더를 확인하고 본인 기록만 최신순으로 반환한다.
이전 기록의 레벨은 null이다. 다음 페이지는 응답의 next 값을 플레이 조회의 before 또는 랭킹의 offset으로 보낸다.
