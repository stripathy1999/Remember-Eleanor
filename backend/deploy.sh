#!/usr/bin/env bash
# Remember Eleanor — Vultr deploy script.
#
#   1. Pull feature/backend-api on Vultr
#   2. npm ci
#   3. Verify firebase-service-account.json exists (or warn)
#   4. pm2 restart (start if first time)
#   5. curl /health and echo result
#
# Run as:   bash deploy.sh

set -euo pipefail

cd "$(dirname "$0")"

echo "─── Remember Eleanor backend deploy ─────────────────────────"
echo "Branch:   $(git rev-parse --abbrev-ref HEAD)"
echo "Commit:   $(git rev-parse --short HEAD)"
echo "Node:     $(node -v)"
echo "─────────────────────────────────────────────────────────────"

git fetch origin
git pull --ff-only

if [ -f package-lock.json ]; then
  echo "[1/4] npm ci"
  npm ci --omit=dev
else
  echo "[1/4] npm install"
  npm install --omit=dev
fi

if [ ! -f firebase-service-account.json ]; then
  echo "WARN  firebase-service-account.json missing - Firebase pushes will be no-ops."
fi

if [ ! -f .env ]; then
  echo "FATAL .env missing - copy .env.example to .env and fill in secrets."
  exit 1
fi

mkdir -p logs

echo "[2/4] pm2 restart memoryquest (or start if first time)"
if pm2 list | grep -q "memoryquest"; then
  pm2 restart memoryquest --update-env
else
  pm2 start ecosystem.config.js
  pm2 save
fi

sleep 2

echo "[3/4] /health check"
HEALTH=$(curl -fsS http://127.0.0.1:3000/health || echo "DOWN")
echo "$HEALTH"

echo "[4/4] external check"
curl -fsS "http://${VULTR_IP:-127.0.0.1}:3000/health" || true
echo
echo "Done."
