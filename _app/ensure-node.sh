#!/usr/bin/env bash
# Ensure a usable Node.js (>= 18) exists, WITHOUT requiring the user to install
# anything by hand. Strategy:
#   1. Use the system node if present and new enough.
#   2. Else use a previously-downloaded portable node.
#   3. Else download the official portable node tarball into
#      ~/.cheat-on-content/runtime — no admin password, no Homebrew, no system
#      changes. Deleting that folder fully uninstalls it.
#
# Prints the node *bin directory* to stdout (last line). All progress goes to
# stderr so callers can do:  NODE_DIR="$(bash ensure-node.sh)"
set -eu

MIN_MAJOR=18
NODE_LINE="v20.x"                       # current LTS line
RUNTIME_DIR="$HOME/.cheat-on-content/runtime"

log() { echo "$@" >&2; }

# Is the node binary at $1 usable (exists, executable, major >= MIN_MAJOR)?
usable() {
  local n="${1:-}"
  [ -n "$n" ] && [ -x "$n" ] || return 1
  local maj
  maj="$("$n" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  case "$maj" in
    ''|*[!0-9]*) return 1 ;;
  esac
  [ "$maj" -ge "$MIN_MAJOR" ]
}

# 1) System node already good?
if command -v node >/dev/null 2>&1; then
  SYS="$(command -v node)"
  if usable "$SYS"; then
    dirname "$SYS"
    exit 0
  fi
fi

# 2) Portable node already downloaded?
if [ -d "$RUNTIME_DIR" ]; then
  CACHED="$(find "$RUNTIME_DIR" -maxdepth 3 -name node -type f 2>/dev/null | head -1 || true)"
  if usable "${CACHED:-}"; then
    dirname "$CACHED"
    exit 0
  fi
fi

# 3) Download a portable node (no sudo, one time).
log ""
log "未检测到 Node.js 运行环境，正在自动下载便携版（约 30MB，需联网，仅此一次）…"

ARCH="$(uname -m)"
if [ "$ARCH" = "x86_64" ]; then NARCH="x64"; else NARCH="arm64"; fi

BASE="https://nodejs.org/dist/latest-${NODE_LINE}"
FILE="$(curl -fsSL "$BASE/" 2>/dev/null | grep -o "node-v[0-9.]*-darwin-${NARCH}\.tar\.gz" | head -1 || true)"
if [ -z "$FILE" ]; then
  log "❌ 无法获取下载地址（可能没联网或被网络限制）。"
  log "   请手动安装 Node.js：https://nodejs.org/zh-cn ，装完重新双击启动即可。"
  exit 1
fi

mkdir -p "$RUNTIME_DIR"
TMP="$(mktemp -d)"
log "正在下载 $FILE …"
if ! curl -fSL "$BASE/$FILE" -o "$TMP/node.tar.gz"; then
  log "❌ 下载失败。请检查网络后重试，或手动安装：https://nodejs.org/zh-cn"
  rm -rf "$TMP"
  exit 1
fi

log "正在解压…"
tar -xzf "$TMP/node.tar.gz" -C "$RUNTIME_DIR"
rm -rf "$TMP"

NEWBIN="$(find "$RUNTIME_DIR" -maxdepth 3 -name node -type f 2>/dev/null | head -1 || true)"
if usable "${NEWBIN:-}"; then
  log "✅ Node.js 便携版安装完成（位于 $RUNTIME_DIR）。"
  dirname "$NEWBIN"
  exit 0
fi

log "❌ Node 安装失败。请手动安装：https://nodejs.org/zh-cn"
exit 1
