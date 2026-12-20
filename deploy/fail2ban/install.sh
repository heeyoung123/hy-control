#!/bin/bash
# 서버에서 한 번: sudo bash deploy/fail2ban/install.sh
# fail2ban 설치 + 털기 주소 차단 규칙. 다시 실행해도 안전하다.
set -euo pipefail
cd "$(dirname "$0")"

apt-get install -y fail2ban
# 예전 이름(home-control) 설정이 있으면 치운다
rm -f /etc/fail2ban/filter.d/home-control-scanner.conf /etc/fail2ban/jail.d/home-control.local
install -m 644 filter.d/hy-control-scanner.conf /etc/fail2ban/filter.d/
install -m 644 jail.d/hy-control.local /etc/fail2ban/jail.d/

echo "== 규칙을 지금 로그에 대 보기 (이만큼 잡혔을 것)"
fail2ban-regex /var/log/nginx/access.log /etc/fail2ban/filter.d/hy-control-scanner.conf | grep -E "^(Lines|Failregex):"

systemctl enable fail2ban
systemctl restart fail2ban
sleep 2
fail2ban-client status hy-control-scanner
echo "✅ 끝. 풀어 주기: sudo fail2ban-client set hy-control-scanner unbanip <IP>"
