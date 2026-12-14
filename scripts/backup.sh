#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups/$STAMP}"
mkdir -p "$BACKUP_DIR"

echo "Backing up PostgreSQL..."
docker compose exec -T db sh -lc 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$BACKUP_DIR/database.dump"

echo "Backing up product uploads..."
docker compose exec -T api tar -czf - -C /app/uploads . > "$BACKUP_DIR/product_uploads.tar.gz"

(
  cd "$BACKUP_DIR"
  sha256sum database.dump product_uploads.tar.gz > SHA256SUMS
)

echo "Backup complete: $BACKUP_DIR"
echo "Copy this directory to encrypted off-host storage. A backup is not disaster recovery until restore has been tested."
