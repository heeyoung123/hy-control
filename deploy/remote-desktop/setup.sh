#!/bin/bash
# 서버에서 한 번: sudo bash ~/hy-control/deploy/remote-desktop/setup.sh
# 우분투에 이미 들어 있는 원격 데스크톱(gnome-remote-desktop, RDP)을 켠다. 맥에서는 'Windows App'(무료)으로 접속.
# Tailscale 로만 열린다 (방화벽에서 tailscale0 에만 3389 허용, 공유기는 이 포트를 안 넘김). 다시 실행해도 안전.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "sudo 로 실행하세요"; exit 1; }

GRD_HOME=$(getent passwd gnome-remote-desktop | cut -d: -f6)
CRT="$GRD_HOME/rdp-tls.crt"
KEY="$GRD_HOME/rdp-tls.key"

echo "== 1/4 접속 암호화용 인증서 (자체 서명, 10년)"
if [ ! -f "$CRT" ]; then
  sudo -u gnome-remote-desktop openssl req -new -newkey rsa:4096 -days 3650 -nodes -x509 \
    -subj "/CN=$(hostname)" -out "$CRT" -keyout "$KEY" 2>/dev/null
fi
grdctl --system rdp set-tls-cert "$CRT"
grdctl --system rdp set-tls-key "$KEY"

echo "== 2/4 원격 접속 아이디·비밀번호 (우분투 로그인 비밀번호와 따로. 화면에 안 보임)"
read -r -p "아이디: " RDP_USER
read -rs -p "비밀번호 (12자 이상): " RDP_PASS; echo
[ ${#RDP_PASS} -ge 12 ] || { echo "❌ 12자 이상으로"; exit 1; }
grdctl --system rdp set-credentials "$RDP_USER" "$RDP_PASS"
unset RDP_PASS

echo "== 3/4 켜기"
grdctl --system rdp disable-view-only
grdctl --system rdp enable
systemctl enable --now gnome-remote-desktop.service

echo "== 4/4 방화벽: Tailscale 로 들어오는 것만"
if systemctl is-active -q ufw; then
  ufw allow in on tailscale0 to any port 3389 proto tcp comment 'hy-control RDP (tailnet only)'
fi

grdctl --system status | grep -iE "status|port|view" || true
echo "✅ 끝. 맥 'Windows App' → Add PC → 이 서버의 Tailscale 이름, 아이디·비밀번호는 방금 정한 것"
echo "   접속하면 우분투 로그인 화면이 한 번 더 나옴 (그건 우분투 계정 비밀번호)"
