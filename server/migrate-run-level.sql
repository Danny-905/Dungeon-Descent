-- 기존 runs 테이블에 한 번만 적용한다. 이전 기록의 레벨은 알 수 없다.
ALTER TABLE runs ADD COLUMN player_level INT UNSIGNED NULL AFTER boss_kills;
