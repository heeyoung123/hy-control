#!/bin/bash
# 서버 백업(DB 덤프 + 설정 tgz)을 맥으로 한 부 더 받는다 (노트북 서버 디스크가 죽어도 남게).
# launchd 가 매일 부른다 (scripts/install-mac-backup.sh). 손으로 돌려도 됨: pnpm backup:pull
set -euo pipefail
cd "$(dirname "$0")/.."
source .env.dev
DEST="${BACKUP_LOCAL_DIR:-$HOME/Backups/hy-control}"
umask 077 # 회원 정보·비밀값(env, 인증서 키)이 들어 있어서 나만 읽게
mkdir -p "$DEST" && chmod 700 "$DEST"

# --delete 없이: 서버에서 지워져도(30일 정리, 사고) 맥에는 남긴다. 맥은 90일 지난 것만 정리
rsync -az -e "ssh -o BatchMode=yes -o ConnectTimeout=15${SSH_KEY:+ -i $SSH_KEY}" "$SERVER:~/hy-control/data/backups/" "$DEST/"
find "$DEST" \( -name '*.dump' -o -name '*.tgz' \) -mtime +90 -delete
echo "$(date '+%F %T') 받음: DB $(ls "$DEST"/*.dump 2>/dev/null | wc -l | tr -d ' ')개 · 설정 $(ls "$DEST"/*.tgz 2>/dev/null | wc -l | tr -d ' ')개 · 최신 $(ls -t "$DEST"/*.dump | head -1 | xargs basename)"
