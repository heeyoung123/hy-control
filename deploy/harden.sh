#!/bin/bash
# 서버에서 한 번: sudo bash ~/hy-control/deploy/harden.sh
# 보안 점검(2026-12-20)에서 나온 것 중 sudo 가 필요한 것을 한 번에. 다시 실행해도 안전.
# 단계마다 설정 검사(nginx -t, sshd -t)를 통과해야 적용하고, 실패하면 그 단계만 되돌린다.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "sudo 로 실행하세요"; exit 1; }
OWNER="${SUDO_USER:?sudo 로 실행하세요}"

echo "== 1/3 fail2ban: 고친 털기 주소 규칙 설치"
bash fail2ban/install.sh

echo "== 2/3 nginx: 버전 숨기기 + 모르는 도메인·IP 직접 접속은 끊기"
# 지금은 IP 로 직접 들어오거나 없는 도메인을 대면 첫 번째 사이트(dev)가 대신 답함 → 스캐너가 사이트를 봄
CONF=/etc/nginx/conf.d/hy-hardening.conf
MAIN=/etc/nginx/nginx.conf
# 버전 숨김은 nginx.conf 에 이미 server_tokens 줄(우분투 기본 build)이 있어서 거기를 바꿔야 함.
# conf.d 에 한 번 더 쓰면 '중복 지시어'로 nginx -t 실패 (2026-12-20 첫 실행 때 그랬음)
cp -n "$MAIN" "$MAIN.hy-backup"
sed -i -E 's/^([[:space:]]*)server_tokens[[:space:]]+[a-z]+;/\1server_tokens off;/' "$MAIN"
cat > "$CONF" <<'NGINX'
# deploy/harden.sh 가 만든 파일 (버전 숨김은 nginx.conf 의 server_tokens)

# 등록 안 된 이름(IP 직접 접속, 아무 Host)은 응답 없이 끊는다
server {
    listen 80 default_server;
    server_name _;
    return 444;
}
server {
    listen 443 ssl default_server;
    server_name _;
    ssl_reject_handshake on;
}
NGINX
if nginx -t 2>/dev/null; then
  systemctl reload nginx && echo "✅ nginx 적용"
else
  nginx -t || true
  rm -f "$CONF"
  cp "$MAIN.hy-backup" "$MAIN"
  echo "❌ nginx 설정 검사 실패 → 되돌림"
fi

echo "== 3/3 SSH: 비밀번호 로그인 끄기 (키로만)"
KEYS="/home/$OWNER/.ssh/authorized_keys" # private-allow: 일반 경로
if [ ! -s "$KEYS" ]; then
  echo "⏭  $KEYS 에 키가 없어서 건너뜀 (끄면 못 들어올 수 있음)"
else
  read -r -p "SSH 비밀번호 로그인을 끌까요? 다른 기기에서 비밀번호로 들어온다면 n [y/N] " ans
  if [ "${ans:-n}" = y ]; then
    SSHD=/etc/ssh/sshd_config.d/10-hy-hardening.conf
    printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' > "$SSHD"
    if sshd -t; then
      systemctl reload ssh && echo "✅ SSH 키로만 (지금 열린 접속은 그대로)"
    else
      rm -f "$SSHD"
      echo "❌ sshd 설정 검사 실패 → 되돌림"
    fi
  else
    echo "⏭  건너뜀"
  fi
fi
echo "끝. 관리 화면 '보안' 탭에서 차단이 쌓이는지 확인하세요."
