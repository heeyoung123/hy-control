#!/bin/bash
# 백업이 진짜 되살아나는지 확인: 최신 덤프를 임시 postgres 에 복원하고 표별 행 수를 운영 DB 와 비교한 뒤 지운다.
# 운영 DB 는 읽기만 한다. 한 달에 한 번쯤: pnpm restore:test
set -euo pipefail
cd "$(dirname "$0")/.."
source .env.dev
PG="${1:-postgres}" # 운영 postgres 컨테이너 이름

ssh -o BatchMode=yes ${SSH_KEY:+-i $SSH_KEY} "$SERVER" PG="$PG" bash -s <<'REMOTE'
set -euo pipefail
DUMP=$(ls -t ~/hy-control/data/backups/"$PG"-*.dump | head -1)
IMAGE=$(docker inspect -f '{{.Config.Image}}' "$PG")
PGU=$(docker exec "$PG" sh -c 'echo ${POSTGRES_USER:-postgres}')
DB=$(docker exec "$PG" sh -c 'echo ${POSTGRES_DB:-${POSTGRES_USER:-postgres}}')
T=hy-restore-test
trap 'docker rm -f $T >/dev/null 2>&1 || true' EXIT
echo "== $(basename "$DUMP") → 임시 $IMAGE"

# 네트워크 없이, 포트도 안 열고 (운영 DB 와 섞일 일 없게)
docker run -d --rm --name $T --network none -e POSTGRES_USER="$PGU" -e POSTGRES_DB="$DB" -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGE" >/dev/null
for _ in $(seq 30); do docker exec $T pg_isready -U "$PGU" -q 2>/dev/null && break; sleep 1; done
# 첫 기동 때 initdb 후 한 번 재시작해서 잠깐 더 기다림
sleep 3; until docker exec $T pg_isready -U "$PGU" -q 2>/dev/null; do sleep 1; done

docker exec -i $T pg_restore -U "$PGU" -d "$DB" --no-owner --exit-on-error < "$DUMP"

# 표마다 정확한 행 수 (통계 추정치 말고 count(*))
COUNT="SELECT format('SELECT %L t, count(*) n FROM %I.%I', tablename, schemaname, tablename) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')"
rows() {
  local q
  q=$(docker exec "$1" psql -U "$PGU" -d "$DB" -Atc "$COUNT" | paste -sd'|' - | sed 's/|/ UNION ALL /g')
  docker exec "$1" psql -U "$PGU" -d "$DB" -AtF' ' -c "$q ORDER BY 1"
}
BACKUP=$(rows $T)
diff <(echo "$BACKUP") <(rows "$PG") > /tmp/hy-restore-diff || true

TABLES=$(echo "$BACKUP" | wc -l | tr -d ' ')
if [ -s /tmp/hy-restore-diff ]; then
  echo "표 $TABLES 개 복원됨. 행 수가 다른 표 (< 백업, > 지금. 백업 뒤 새로 쌓인 거면 정상):"
  grep -E '^[<>]' /tmp/hy-restore-diff
else
  echo "✅ 표 $TABLES 개, 행 수 전부 지금 DB 와 같음"
fi
rm -f /tmp/hy-restore-diff
REMOTE
