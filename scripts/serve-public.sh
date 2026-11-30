#!/usr/bin/env bash
# Keep the app + localhost.run tunnel alive. Run detached:
#   setsid nohup bash scripts/serve-public.sh > runs/supervisor.log 2>&1 < /dev/null &
# Writes the current public URL to runs/current-url.txt whenever it changes.
# NOTE: after a VM reboot, re-run this one command. The anonymous localhost.run
# subdomain rotates when the tunnel reconnects — always read the live URL from
# runs/current-url.txt, never hardcode it.
set -u
cd "$(dirname "$0")/.."
APP_DIR="$(pwd)"
RUNS="$APP_DIR/runs"
mkdir -p "$RUNS"
PROXY_HELPER="$HOME/workspace/tools/connect-proxy.mjs"

server_up() { curl -s --max-time 5 http://localhost:8931/api/health >/dev/null 2>&1; }
tunnel_up() { pgrep -f 'nokey@localhost\.run' >/dev/null 2>&1; }

start_server() {
  setsid nohup node server.js >> "$RUNS/server-deploy.log" 2>&1 < /dev/null &
  echo "[supervisor] $(date -u +%FT%TZ) started app server (pid $!)"
}
start_tunnel() {
  setsid nohup ssh -o StrictHostKeyChecking=accept-new \
    -o "ProxyCommand=node $PROXY_HELPER %h %p" \
    -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes \
    -R 80:localhost:8931 nokey@localhost.run >> "$RUNS/localhostrun.log" 2>&1 < /dev/null &
  echo "[supervisor] $(date -u +%FT%TZ) started tunnel ssh (pid $!)"
}
publish_url() {
  local url
  url=$(grep -o 'https://[a-z0-9]*\.app\.lhr\.life' "$RUNS/localhostrun.log" | tail -1)
  if [ -n "$url" ] && [ "$url" != "$(cat "$RUNS/current-url.txt" 2>/dev/null)" ]; then
    echo "$url" > "$RUNS/current-url.txt"
    echo "[supervisor] $(date -u +%FT%TZ) public URL: $url"
  fi
}

echo "[supervisor] $(date -u +%FT%TZ) supervisor started"
while true; do
  server_up || start_server
  tunnel_up || start_tunnel
  publish_url
  sleep 60
done
