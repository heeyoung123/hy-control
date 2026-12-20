#!/bin/bash
# 로컬에서 api + web 을 띄우고 실서버의 docker·nginx 에 SSH 터널로 붙는다.
# 서버 주소와 키는 .env.dev (git 에 안 올림): SERVER=user@host, SSH_KEY=개인키 경로
# 주의: 컨테이너 버튼은 실서버에 그대로 적용된다.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env.dev ] && source .env.dev
SSH=(-o BatchMode=yes -o ExitOnForwardFailure=yes ${SSH_KEY:+-i "$SSH_KEY"} "${SERVER:?.env.dev 에 SERVER=user@host 를 적어 주세요}")
TMP=$(mktemp -d)
mkdir "$TMP/sites"

# ponytail: nginx 설정은 시작 시 한 번 복사. 서버에서 바꾸면 재시작.
for f in $(ssh "${SSH[@]}" 'ls /etc/nginx/sites-enabled'); do
  ssh "${SSH[@]}" "cat /etc/nginx/sites-enabled/$f" > "$TMP/sites/$f"
done

ssh -nNT -L "$TMP/docker.sock:/var/run/docker.sock" -L 8443:127.0.0.1:443 "${SSH[@]}" &
trap 'kill $(jobs -p) 2>/dev/null; rm -rf "$TMP"' EXIT

# 로그: 어제 파일은 한 번 복사, 오늘 파일은 tail -F 로 실시간 스트리밍
mkdir -p "$TMP/log/nginx"
ssh "${SSH[@]}" 'cat /var/log/nginx/access.log.1' > "$TMP/log/nginx/access.log.1"
ssh -n "${SSH[@]}" 'tail -n +1 -F /var/log/nginx/access.log 2>/dev/null' > "$TMP/log/nginx/access.log" &
if ssh "${SSH[@]}" 'test -f /var/log/fail2ban.log'; then
  ssh -n "${SSH[@]}" 'tail -n +1 -F /var/log/fail2ban.log 2>/dev/null' > "$TMP/log/fail2ban.log" &
fi
sleep 3

pnpm --filter @home/api build
ADMIN_PASSWORD="${ADMIN_PASSWORD:-local-dev-password}" DOCKER_SOCK="$TMP/docker.sock" SITES_DIR="$TMP/sites" NGINX_PORT=8443 \
  LOG_DIR="$TMP/log" DATA_DIR="$PWD/.dev-data" \
  node apps/api/dist/main.js &
pnpm --filter @home/web dev
