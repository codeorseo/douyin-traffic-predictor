#!/usr/bin/env bash
# Production runner — used by the launchd service and as a manual fallback.
# Builds once if needed, then runs `next start` (stable, low-memory, no HMR).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${PORT:-3000}"
HOST="${HOST:-127.0.0.1}"
DATA_ROOT="${CHEAT_ON_CONTENT_ROOT:-$HOME/CheatOnContent}"

cd "$ROOT_DIR"

# Resolve node: ask ensure-node.sh first (handles portable cache + download),
# then fall back to common install locations. This makes the script work even
# under launchd's minimal PATH where nvm/homebrew entries are absent.
if NODE_BIN="$(bash "$ROOT_DIR/ensure-node.sh" 2>/dev/null)"; then
  export PATH="$NODE_BIN:$PATH"
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"

# First-run seeding: if the data folder has no project yet, copy the bundled
# example data (6 real retros) so a new user starts with a working history
# instead of an empty pool. Guarded by .cheat-state.json — never overwrites
# existing data, so re-runs and existing installs are untouched.
if [ ! -f "$DATA_ROOT/.cheat-state.json" ] && [ -d "$ROOT_DIR/seed-data" ]; then
  echo "首次启动：正在写入示例数据（6 条复盘）到 $DATA_ROOT ..."
  mkdir -p "$DATA_ROOT"
  # -a preserves structure; the trailing /. copies contents including dotfiles.
  cp -a "$ROOT_DIR/seed-data/." "$DATA_ROOT/"
fi

if [ ! -d "$ROOT_DIR/node_modules" ]; then
  echo "首次启动：正在安装依赖..."
  npm install
fi

# Build if there's no prior build output. Code changes require a manual rebuild
# (npm run build); production mode does NOT hot-reload by design.
if [ ! -d "$ROOT_DIR/.next" ]; then
  echo "未找到构建产物，正在构建..."
  npm run build
fi

echo "Cheat on Content Web UI（生产模式）"
echo "数据项目：$DATA_ROOT"
echo "本地地址：http://$HOST:$PORT"

exec env CHEAT_ON_CONTENT_ROOT="$DATA_ROOT" npm run start -- --hostname "$HOST" --port "$PORT"
