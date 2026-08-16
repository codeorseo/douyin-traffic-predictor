#!/usr/bin/env bash
# Stop and remove the Cheat on Content Web UI launchd service.
set -euo pipefail

LABEL="com.cheatoncontent.webui"
PLIST_PATH="$HOME/Library/LaunchAgents/$LABEL.plist"

if launchctl list | grep -q "$LABEL"; then
  echo "卸载服务..."
  launchctl unload "$PLIST_PATH" 2>/dev/null || true
fi

if [ -f "$PLIST_PATH" ]; then
  rm -f "$PLIST_PATH"
  echo "已删除 $PLIST_PATH"
fi

echo "✅ 服务已停止并移除。本地 3000 端口不再自动启动。"
