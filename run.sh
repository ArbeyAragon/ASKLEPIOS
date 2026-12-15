#!/usr/bin/env bash
# ASKLEPIOS: one-command install and run.
#
#   ./run.sh                 build (host emulation) and run the controller + digital twin
#   ./run.sh --port 9000     same, on another port (default 8080)
#   ./run.sh --program 2     start with the lunar-hospital program (1 = OR suture, 0 = hold)
#   ./run.sh --no-browser    do not open the browser
#   ./run.sh test            build, collision check and smoke test (what CI runs)
#   ./run.sh qnx [aarch64le|x86_64]        cross-build for QNX 8.0 (needs qnxsdp-env.sh)
#   ./run.sh deploy <target-ip> [arch]     build for QNX, copy to the target and start it there
#   ./run.sh estop | reset   send an e-stop / re-arm to a running controller
#   ./run.sh stop            stop a controller started by this script
#   ./run.sh clean           remove build output
#
# Proposed design for research only. Not a medical device. Never used in real surgery.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CTRL="$ROOT/controller"
WEB="$ROOT/web"
PIDFILE="$ROOT/.asklepios.pid"
LOG="$ROOT/.asklepios.log"
PORT=8080
PROGRAM=""
OPEN=1

c_g=$'\033[32m'; c_c=$'\033[36m'; c_y=$'\033[33m'; c_r=$'\033[31m'; c_0=$'\033[0m'
info() { printf '%s==>%s %s\n' "$c_c" "$c_0" "$*"; }
ok()   { printf '%s ✔ %s %s\n' "$c_g" "$c_0" "$*"; }
warn() { printf '%s ! %s %s\n' "$c_y" "$c_0" "$*"; }
die()  { printf '%s ✖ %s %s\n' "$c_r" "$c_0" "$*" >&2; exit 1; }

banner() {
  printf '%s' "$c_g"
  cat <<'EOF'
   _   ___ _  ___    ___ ___ ___ ___  ___
  /_\ / __| |/ / |  | __| _ \_ _/ _ \/ __|
 / _ \\__ \ ' <| |__| _||  _/| | (_) \__ \
/_/ \_\___/_|\_\____|___|_| |___\___/|___/
EOF
  printf '%s' "$c_0"
  echo "  Open-source surgical robot · QNX Neutrino 8.0 controller · Three.js twin"
  echo "  ${c_y}Proposed design for research only. Not a medical device.${c_0}"
  echo
}

# ---------------------------------------------------------------- dependencies
install_toolchain() {
  case "$(uname -s)" in
    Darwin)
      warn "A C compiler is needed. Starting the Xcode Command Line Tools installer…"
      xcode-select --install 2>/dev/null || true
      die "Finish the installer window, then run ./run.sh again." ;;
    Linux)
      if command -v apt-get >/dev/null; then sudo apt-get update && sudo apt-get install -y build-essential
      elif command -v dnf >/dev/null; then sudo dnf install -y gcc make
      elif command -v pacman >/dev/null; then sudo pacman -S --needed --noconfirm base-devel
      elif command -v apk >/dev/null; then sudo apk add build-base
      else die "Install a C compiler (gcc or clang) and make, then run ./run.sh again."; fi ;;
    *) die "Unsupported host OS $(uname -s). Use Linux, macOS or WSL." ;;
  esac
}

need_toolchain() {
  if ! command -v make >/dev/null || ! { command -v cc >/dev/null || command -v gcc >/dev/null || command -v clang >/dev/null; }; then
    install_toolchain
  fi
  ok "C toolchain: $( (cc --version 2>/dev/null || gcc --version) | head -1)"
}

build_host() {
  need_toolchain
  info "Building the controller (host emulation of the QNX Neutrino API)…"
  make -C "$CTRL" host >/dev/null
  ok "Built controller/build/host/asklepios_rt"
}

# ---------------------------------------------------------------- helpers
port_busy() {
  if command -v lsof >/dev/null; then lsof -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
  else (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; fi
}

open_url() {
  [ "$OPEN" = 1 ] || return 0
  if command -v open >/dev/null && [ "$(uname -s)" = Darwin ]; then open "$1"
  elif command -v xdg-open >/dev/null; then xdg-open "$1" >/dev/null 2>&1 &
  elif command -v wslview >/dev/null; then wslview "$1"
  fi
}

stop_ctrl() {
  if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
    kill "$(cat "$PIDFILE")" && ok "Stopped controller (pid $(cat "$PIDFILE"))"
  else
    warn "No controller started by run.sh is running"
  fi
  rm -f "$PIDFILE"
}

# ---------------------------------------------------------------- commands
cmd_run() {
  banner
  build_host
  [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null && stop_ctrl
  while port_busy "$PORT"; do warn "Port $PORT is busy, trying $((PORT+1))"; PORT=$((PORT+1)); done
  local args=(--auto --web "$WEB" --port "$PORT")
  [ -n "$PROGRAM" ] && args+=(--program "$PROGRAM")
  info "Starting asklepios_rt ${args[*]}"
  ( cd "$CTRL" && exec ./build/host/asklepios_rt "${args[@]}" ) >"$LOG" 2>&1 &
  echo $! >"$PIDFILE"
  for _ in $(seq 1 50); do port_busy "$PORT" && break; sleep 0.1; done
  kill -0 "$(cat "$PIDFILE")" 2>/dev/null || { cat "$LOG"; die "The controller exited; log above."; }
  local url="http://localhost:$PORT/"
  ok "Digital twin: ${c_g}$url${c_0}"
  echo "   Space bar = e-stop · ./run.sh estop / reset from another terminal · Ctrl-C to quit"
  echo
  open_url "$url"
  trap 'echo; stop_ctrl; exit 0' INT TERM
  tail -n +1 -f "$LOG" &
  local tailpid=$!
  wait "$(cat "$PIDFILE")" 2>/dev/null || true
  kill "$tailpid" 2>/dev/null || true
  rm -f "$PIDFILE"
}

cmd_test() {
  banner
  build_host
  if command -v node >/dev/null; then
    info "Collision check of the three arms (tools/check-collisions.mjs)…"
    node "$ROOT/tools/check-collisions.mjs"
  else
    warn "Node.js not found: skipping the collision check (install Node ≥ 18 to run it)"
  fi
  info "Smoke test: the controller must reach TELEOP within 5 s…"
  local p=18080; while port_busy "$p"; do p=$((p+1)); done
  ( cd "$CTRL" && ./build/host/asklepios_rt --auto --web "$WEB" --port "$p" ) >"$LOG.test" 2>&1 &
  local pid=$!
  local okk=0
  for _ in $(seq 1 50); do grep -q TELEOP "$LOG.test" && { okk=1; break; }; sleep 0.1; done
  kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true
  [ "$okk" = 1 ] || { cat "$LOG.test"; die "Smoke test failed"; }
  grep TELEOP "$LOG.test" | tail -1
  rm -f "$LOG.test"
  ok "All checks passed"
}

cmd_qnx() {
  local arch="${1:-aarch64le}"
  if ! command -v qcc >/dev/null; then
    for f in "${QNX_SDP_ENV:-}" "$HOME/qnx800/qnxsdp-env.sh" "$HOME/qnx/qnx800/qnxsdp-env.sh"; do
      [ -n "$f" ] && [ -f "$f" ] && { info "Sourcing $f"; # shellcheck disable=SC1090
        source "$f"; break; }
    done
  fi
  command -v qcc >/dev/null || die "qcc not found. Install QNX SDP 8.0 (free non-commercial licence at qnx.com/getqnx) and source qnxsdp-env.sh, or set QNX_SDP_ENV=/path/to/qnxsdp-env.sh"
  info "Cross-building for QNX 8.0 $arch with qcc…"
  make -C "$CTRL" qnx ARCH="$arch"
  ok "Binaries in controller/build/qnx-$arch/"
}

cmd_deploy() {
  local target="${1:-}"; local arch="${2:-aarch64le}"
  [ -n "$target" ] || die "usage: ./run.sh deploy <target-ip> [aarch64le|x86_64]"
  cmd_qnx "$arch"
  info "Copying to root@$target:/tmp …"
  scp "$CTRL/build/qnx-$arch/asklepios_rt" "$CTRL/build/qnx-$arch/asklepios_estop" "root@$target:/tmp/"
  scp -r "$WEB" "root@$target:/tmp/web"
  ok "Open http://$target:$PORT/ once it starts (Ctrl-C stops it)"
  open_url "http://$target:$PORT/"
  ssh -t "root@$target" "/tmp/asklepios_rt --web /tmp/web --port $PORT --auto ${PROGRAM:+--program $PROGRAM}"
}

cmd_estop() {
  # The host emulation keeps all servers in one process, so commands go over the twin's WebSocket.
  command -v node >/dev/null || die "Use the e-stop button or the space bar in the twin (Node.js needed for the CLI)."
  local id; case "$1" in estop) id=4;; reset) id=5;; esac
  node -e "const w=new WebSocket('ws://127.0.0.1:$PORT/');w.onopen=()=>{w.send('cmd $id 0');setTimeout(()=>process.exit(0),200)};w.onerror=()=>{console.error('no controller on port $PORT');process.exit(1)}"
  ok "Sent $1"
}

# ---------------------------------------------------------------- arguments
SUB="run"
case "${1:-}" in
  run|test|qnx|deploy|estop|reset|stop|clean|help|-h|--help) SUB="$1"; shift ;;
esac
POS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --port) PORT="$2"; shift 2 ;;
    --program) PROGRAM="$2"; shift 2 ;;
    --no-browser) OPEN=0; shift ;;
    *) POS+=("$1"); shift ;;
  esac
done

case "$SUB" in
  run) cmd_run ;;
  test) cmd_test ;;
  qnx) cmd_qnx "${POS[0]:-aarch64le}" ;;
  deploy) cmd_deploy "${POS[0]:-}" "${POS[1]:-aarch64le}" ;;
  estop|reset) cmd_estop "$SUB" ;;
  stop) stop_ctrl ;;
  clean) make -C "$CTRL" clean >/dev/null 2>&1 || rm -rf "$CTRL/build"; ok "Cleaned" ;;
  help|-h|--help) sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//' ;;
esac
