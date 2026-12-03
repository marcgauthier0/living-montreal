#!/bin/sh
# Deploy or update from your machine:  deploy/push.sh user@server [tunnel|caddy|none]
# Sends the committed code, builds, restarts, checks health.
set -e
cd "$(dirname "$0")/.."; H=$1; P=${2:-tunnel}; D=${DIR:-/opt/living-montreal}; [ -n "$H" ] || { sed -n '2,3p' "$0"; exit 1; }
PROFILE=$([ "$P" = none ] || echo "--profile $P")
[ -z "$(git status --porcelain)" ] || echo "note: uncommitted changes are not deployed"
git archive HEAD | ssh "$H" "mkdir -p $D && tar -xf - -C $D"
for f in .env .env.tunnel; do [ ! -f "$f" ] || scp -q "$f" "$H:$D/$f"; done; ssh "$H" "cd $D && chmod 600 .env .env.tunnel 2>/dev/null || true"
ssh "$H" "cd $D && docker compose $PROFILE up -d --build --remove-orphans && docker image prune -f >/dev/null"
echo "waiting for health"; ssh "$H" "cd $D && for i in \$(seq 1 24); do s=\$(docker inspect -f '{{.State.Health.Status}}' \$(docker compose ps -q app)); [ \"\$s\" = healthy ] && break; sleep 5; done; curl -fsS localhost:8787/api/health && echo"
