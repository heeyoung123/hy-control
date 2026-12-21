#!/bin/bash
# 서버에서 한 번: sudo bash deploy/disk-health/install.sh
# 디스크 건강(SMART)을 30분마다 /var/log/hy-control/smart.json 에 적는다. 관리 화면 점검표 '디스크 건강'이 읽음.
# 관리 화면 컨테이너에 디스크 장치 권한을 주는 대신, root cron 이 적고 화면은 파일만 읽는다. 다시 실행해도 안전하다.
set -euo pipefail

apt-get install -y smartmontools
# ponytail: 첫 번째 디스크만. 디스크를 더 달면 장치별 파일로
DEV=$(smartctl --scan | awk 'NR==1 {print $1}')
[ -n "$DEV" ] || { echo "❌ SMART 를 읽을 디스크를 못 찾음" >&2; exit 1; }

mkdir -p /var/log/hy-control
OUT=/var/log/hy-control/smart.json
# smartctl 은 경고가 있으면 0 이 아닌 코드로 끝나서 && 대신 ; (경고도 그대로 적혀야 화면이 알린다)
cat > /etc/cron.d/hy-control-smart <<CRON
# hy-control 디스크 건강 (deploy/disk-health/install.sh)
*/30 * * * * root smartctl -a -j $DEV > $OUT.tmp; mv $OUT.tmp $OUT
CRON
smartctl -a -j "$DEV" > "$OUT.tmp" || true
mv "$OUT.tmp" "$OUT"
chmod 644 "$OUT"

echo "== $DEV"
smartctl -H "$DEV" | grep -iE "result|status" || true
grep -oE '"(percentage_used|media_errors|critical_warning)": [0-9]+' "$OUT" || true
echo "✅ 끝. 30분마다 갱신, 관리 화면 서버상태 → 디스크 건강"
