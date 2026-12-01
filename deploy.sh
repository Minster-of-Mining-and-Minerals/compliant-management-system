#!/usr/bin/env bash
# Deploys the latest `production` branch on the server, in one command:
#
#   ./deploy.sh
#
# Pulls the code, rebuilds and restarts the backend and frontend, then runs the
# database migrations and seeders. Every seeder only adds what is missing, so
# this is safe to run on a server that already has data.
set -euo pipefail
cd "$(dirname "$0")"

branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$branch" != "production" ]; then
  echo "deploy: this folder is on branch '$branch', expected 'production'. Stopping." >&2
  exit 1
fi

echo "== Pulling the latest code"
git pull --ff-only origin production
git log --oneline -1

echo "== Rebuilding and restarting backend and frontend"
docker compose build backend frontend
docker compose up -d backend frontend

echo "== Updating the database (migrations, then seeders)"
docker compose exec -T backend npm run db:update

echo "== Status"
docker compose ps
docker compose logs --tail=15 backend
