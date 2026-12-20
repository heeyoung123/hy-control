#!/bin/bash
# 맥에서 서버로 배포: 검사 → 코드 보내기 → 새 이미지 빌드 → 교체 → 점검 → 실패하면 직전 이미지로 되돌림.
#   pnpm release
# 가원 deploy.sh 방식. 빌드가 실패하면 지금 돌고 있는 컨테이너는 건드리지 않는다.
# 서버 주소와 키는 .env.dev (dev:remote 와 같음).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env.dev ] && source .env.dev
: "${SERVER:?.env.dev 에 SERVER=user@host 를 적어 주세요}"
SSH_OPTS="-o BatchMode=yes${SSH_KEY:+ -i $SSH_KEY}"
# 점검할 주소. 되돌리기를 시험할 때만 없는 주소로 바꿔 본다: HEALTH_PATH=/api/nope pnpm release
HEALTH_PATH="${HEALTH_PATH:-/api/checks}"

echo "== 1/4 검사"
pnpm test >/dev/null && pnpm build >/dev/null && node scripts/check-private.mjs

echo "== 2/4 코드 보내기"
rsync -az --delete -e "ssh $SSH_OPTS" \
  --exclude node_modules --exclude dist --exclude .env --exclude .env.dev --exclude .dev-data --exclude data --exclude .git --exclude '*.tsbuildinfo' \
  ./ "$SERVER:~/hy-control/"

echo "== 3/4 서버에서 빌드 · 교체 · 점검"
ssh $SSH_OPTS "$SERVER" HEALTH_PATH="$HEALTH_PATH" bash -s <<'REMOTE'
set -euo pipefail
cd ~/hy-control
IMAGE=hy-control:latest
# 지금 이미지를 prev 로 보관 (처음 배포면 없음)
docker image inspect $IMAGE >/dev/null 2>&1 && docker tag $IMAGE hy-control:prev && echo "직전 이미지 보관: hy-control:prev"

# 빌드가 실패하면 여기서 끝. 돌고 있는 컨테이너는 그대로
docker compose build --pull -q
docker compose up -d --no-build

P=$(grep ^ADMIN_PASSWORD= .env | cut -d= -f2-)
for i in $(seq 1 30); do
  sleep 2
  code=$(curl -s -o /dev/null -w '%{http_code}' -u "x:$P" "http://127.0.0.1:9000$HEALTH_PATH" || true)
  # 성공하면 이름 없는 옛 이미지만 치움 (prev 는 이름이 있어서 남음)
  [ "$code" = 200 ] && { echo "✅ 새 버전 정상 ($HEALTH_PATH 200)"; docker image prune -f >/dev/null; exit 0; }
done

echo "❌ 새 버전 점검 실패 ($HEALTH_PATH → $code). 직전 이미지로 되돌립니다" >&2
docker compose logs --tail 20 hy-control >&2 || true
if docker image inspect hy-control:prev >/dev/null 2>&1; then
  docker tag hy-control:prev $IMAGE
  docker compose up -d --no-build --force-recreate
  for i in $(seq 1 30); do
    sleep 2
    [ "$(curl -s -o /dev/null -w '%{http_code}' -u "x:$P" http://127.0.0.1:9000/api/system || true)" = 200 ] && { echo "↩️  직전 버전으로 되돌림 (정상)" >&2; exit 1; }
  done
  echo "‼️ 되돌린 버전도 응답 없음. 서버에서 확인 필요" >&2
fi
exit 1
REMOTE

echo "== 4/4 끝"
