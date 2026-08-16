#!/usr/bin/env bash
# Install Cheat on Content Web UI as a macOS launchd service so it:
#   - starts automatically at login (RunAtLoad)
#   - restarts automatically if it crashes or is killed (KeepAlive)
#   - survives terminal close and sleep/wake (no controlling terminal)
#
# Paths are computed at install time, so the generated plist is correct for
# whatever machine runs this — which is exactly what we want for distribution.
#
# Usage:  ./install-service.sh
# Logs:   logs/service.out.log  /  logs/service.err.log
# Remove: ./uninstall-service.sh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${PORT:-3000}"
HOST="${HOST:-127.0.0.1}"

LABEL="com.cheatoncontent.webui"
PLIST_DIR="$HOME/Library/LaunchAgents"
PLIST_PATH="$PLIST_DIR/$LABEL.plist"

# Data root resolution:
#   1. explicit CHEAT_ON_CONTENT_ROOT env var (highest priority)
#   2. an existing install's data root (preserve it on reinstall — don't
#      silently repoint someone away from their existing data)
#   3. portable default in the home dir
if [ -n "${CHEAT_ON_CONTENT_ROOT:-}" ]; then
  DATA_ROOT="$CHEAT_ON_CONTENT_ROOT"
elif [ -f "$PLIST_PATH" ] && grep -q "CHEAT_ON_CONTENT_ROOT" "$PLIST_PATH"; then
  DATA_ROOT="$(grep -A1 "CHEAT_ON_CONTENT_ROOT" "$PLIST_PATH" | tail -1 | sed -E 's/.*<string>(.*)<\/string>.*/\1/')"
  echo "检测到已有安装，沿用原数据目录：$DATA_ROOT"
else
  DATA_ROOT="$HOME/CheatOnContent"
fi
LOG_DIR="$ROOT_DIR/logs"
RUN_SCRIPT="$ROOT_DIR/run-prod.sh"

if [ ! -f "$RUN_SCRIPT" ]; then
  echo "找不到 run-prod.sh，请确认在项目根目录运行此脚本。"
  exit 1
fi
chmod +x "$RUN_SCRIPT"

mkdir -p "$PLIST_DIR" "$LOG_DIR"

# Resolve node's directory (auto-downloads a portable node if none installed),
# so launchd's minimal PATH can find it.
NODE_DIR="$(bash "$ROOT_DIR/ensure-node.sh")"
if [ -z "$NODE_DIR" ] || [ ! -x "$NODE_DIR/node" ]; then
  echo "Node.js 运行环境准备失败，请联网后重试或手动安装 https://nodejs.org/zh-cn"
  exit 1
fi
export PATH="$NODE_DIR:$PATH"

# Build once up front so the first launch is fast and we fail loudly here
# (rather than silently inside launchd) if the build is broken.
cd "$ROOT_DIR"
if [ ! -d "$ROOT_DIR/node_modules" ]; then
  echo "安装依赖..."
  npm install
fi
echo "构建生产产物..."
npm run build

# If an instance is already loaded, unload it before replacing.
if launchctl list | grep -q "$LABEL"; then
  echo "卸载已存在的服务实例..."
  launchctl unload "$PLIST_PATH" 2>/dev/null || true
fi

echo "生成 $PLIST_PATH"
cat > "$PLIST_PATH" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>-l</string>
    <string>$RUN_SCRIPT</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$ROOT_DIR</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PORT</key>
    <string>$PORT</string>
    <key>HOST</key>
    <string>$HOST</string>
    <key>CHEAT_ON_CONTENT_ROOT</key>
    <string>$DATA_ROOT</string>
    <key>NODE_ENV</key>
    <string>production</string>
    <key>PATH</key>
    <string>$NODE_DIR:/usr/local/bin:/usr/bin:/bin</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/service.out.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/service.err.log</string>
  <key>ProcessType</key>
  <string>Interactive</string>
</dict>
</plist>
PLIST

echo "加载服务..."
launchctl load "$PLIST_PATH"

echo ""
echo "✅ 已安装并启动。"
echo "   地址：http://$HOST:$PORT"
echo "   开机自动启动、崩溃自动重启、关终端/睡眠都不掉。"
echo "   日志：$LOG_DIR/service.out.log"
echo "   停止/卸载：./uninstall-service.sh"
echo ""
echo "   提示：以后改了代码，需要重新构建并重启服务："
echo "   npm run build && launchctl kickstart -k gui/\$(id -u)/$LABEL"
