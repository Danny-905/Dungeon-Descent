# MySQL 진입점이 이 파일을 source하므로 실행 권한 없이 둔다.
docker_process_sql <<SQL
CREATE USER 'dungeon_app'@'%' IDENTIFIED BY '${DB_PASSWORD}';
GRANT SELECT, INSERT, UPDATE, DELETE ON dungeon_descent.* TO 'dungeon_app'@'%';
SQL

# 게임 컨테이너에는 첫 인증에 필요한 공개 키만 공유한다.
chmod 0755 /var/lib/mysql-files
install -m 0644 "${DATADIR}/public_key.pem" /var/lib/mysql-files/public_key.pem
