#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: bash scripts/restore.sh <backup-directory>" >&2
  exit 2
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
BACKUP_DIR="$(cd "$1" && pwd)"

for file in database.dump product_uploads.tar.gz SHA256SUMS; do
  [[ -f "$BACKUP_DIR/$file" ]] || { echo "Missing backup file: $file" >&2; exit 2; }
done

(cd "$BACKUP_DIR" && sha256sum -c SHA256SUMS)
echo "WARNING: this overwrites the current PostgreSQL database and uploaded product images."
read -r -p "Type RESTORE to continue: " confirmation
[[ "$confirmation" == "RESTORE" ]] || { echo "Restore cancelled."; exit 1; }

docker compose stop web api || true
docker compose up -d db
docker compose exec -T db sh -lc 'until pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"; do sleep 1; done'
echo "Restoring PostgreSQL..."
docker compose exec -T db sh -lc 'pg_restore --clean --if-exists --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$BACKUP_DIR/database.dump"

docker compose up -d api
api_ready=0
for attempt in {1..60}; do
  if docker compose exec -T api python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health/ready', timeout=3)" >/dev/null 2>&1; then
    api_ready=1
    break
  fi
  sleep 2
done
[[ "$api_ready" == "1" ]] || { echo "API did not become ready after restore." >&2; exit 1; }
echo "Restoring product uploads..."
docker compose exec -T api sh -lc 'find /app/uploads -mindepth 1 -delete && tar -xzf - -C /app/uploads' < "$BACKUP_DIR/product_uploads.tar.gz"
docker compose up -d web

echo "Restore complete. Verify /health/ready and perform application smoke tests."
