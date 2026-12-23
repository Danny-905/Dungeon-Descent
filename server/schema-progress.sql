-- 세션과 저장 데이터 테이블 (담당: Srit + Claude)
-- users를 참조하므로 schema.sql을 먼저 실행한 뒤에 실행한다.
-- 시간은 전부 UTC로 넣는다.

CREATE TABLE IF NOT EXISTS sessions (
  -- 토큰 원문은 저장하지 않고 SHA-256 해시만 둔다. DB가 털려도 로그인은 못 하게.
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (token_hash),
  KEY idx_sessions_expires (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_progress (
  user_id         INT UNSIGNED NOT NULL,
  soul_shards     INT UNSIGNED NOT NULL DEFAULT 0,
  total_kills     INT UNSIGNED NOT NULL DEFAULT 0,
  total_bosses    INT UNSIGNED NOT NULL DEFAULT 0,
  runs            INT UNSIGNED NOT NULL DEFAULT 0,
  highest_floor   INT UNSIGNED NOT NULL DEFAULT 1,
  rebirths        INT UNSIGNED NOT NULL DEFAULT 0,
  total_synergies INT UNSIGNED NOT NULL DEFAULT 0,
  -- 저장할 때마다 1씩 오른다. 다른 기기의 옛날 저장이 덮어쓰지 못하게 막는 번호.
  -- 0은 "아직 저장한 적 없음"이라 행에는 들어가지 않는다.
  revision        INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_upgrades (
  user_id    INT UNSIGNED NOT NULL,
  upgrade_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  -- 5는 js/progression.js의 maxLevel. 게임에서 올리면 여기도 같이 올려야 한다.
  level      TINYINT UNSIGNED NOT NULL DEFAULT 0 CHECK (level <= 5),
  PRIMARY KEY (user_id, upgrade_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_unlocks (
  user_id INT UNSIGNED NOT NULL,
  kind    ENUM('character','relic','enemy','boss','event','achievement') NOT NULL,
  item_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (user_id, kind, item_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
