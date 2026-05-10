#!/bin/sh
# Entrypoint helper that prints the resolved bridge URL to stderr before
# handing off to node. Useful when troubleshooting "why isn't it connecting?".
set -eu

echo "[blender-mcp] bridge target: ws://${BLENDER_BRIDGE_HOST:-127.0.0.1}:${BLENDER_BRIDGE_PORT:-9876}${BLENDER_BRIDGE_PATH:-/mcp}" >&2

exec node /app/src/server.js "$@"
