#!/bin/bash
# 맥에서 한 번: 매일 오전 9시에 서버 백업을 받아 오도록 launchd 에 등록 (자고 있었으면 깨어난 뒤 실행)
#   bash scripts/install-mac-backup.sh        끄기: launchctl bootout gui/$(id -u)/com.hy-control.pull-backups
set -euo pipefail
cd "$(dirname "$0")/.."
LABEL=com.hy-control.pull-backups
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$PWD/scripts/pull-backups.sh</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>0</integer></dict>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/hy-control-backup.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/hy-control-backup.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "✅ 등록: 매일 9시 (+ 지금 한 번). 기록: ~/Library/Logs/hy-control-backup.log"
