#!/bin/bash
# 서버에서 한 번: sudo bash deploy/tailscale/setup.sh
# 관리 화면을 내 Tailscale 기기에서만 열리게 한다 (가원 방식). 공유기 포트·도메인 필요 없음.
#   https://<서버이름>.<tailnet>.ts.net  →  127.0.0.1:9000 (hy-control)
set -euo pipefail
OWNER="${SUDO_USER:?sudo 로 실행하세요}"

if ! command -v tailscale >/dev/null; then
  curl -fsSL https://tailscale.com/install.sh | sh
fi

# 처음이면 로그인 링크가 뜬다. 브라우저에서 열어 내 계정으로 승인하면 이어서 진행된다.
tailscale status >/dev/null 2>&1 || tailscale up

# 이후 serve 설정은 sudo 없이 hy 가 바꿀 수 있게
tailscale set --operator="$OWNER"

# tailnet 안에서만 (공개 Funnel 아님). HTTPS 인증서는 Tailscale 이 자동으로.
tailscale serve --bg --yes --https=443 http://127.0.0.1:9000
tailscale serve status
echo "✅ 위 https 주소를 Tailscale 앱이 켜진 폰/노트북에서 여세요."
