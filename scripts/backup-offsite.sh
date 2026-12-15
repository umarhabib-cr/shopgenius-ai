#!/usr/bin/env bash
set -Eeuo pipefail

# Encrypt a verified local backup and copy it to an rclone remote.
# Requirements on the machine running this script: Docker Compose, age, rclone.
# Configure AGE_RECIPIENT (age public recipient) and BACKUP_REMOTE (rclone:path).
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${AGE_RECIPIENT:?Set AGE_RECIPIENT to an age public recipient (age1...)}"
: "${BACKUP_REMOTE:?Set BACKUP_REMOTE to an rclone remote path, e.g. s3:bucket/shopgenius}"
command -v age >/dev/null || { echo "age is required: https://age-encryption.org" >&2; exit 1; }
command -v rclone >/dev/null || { echo "rclone is required: https://rclone.org" >&2; exit 1; }

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT
BACKUP_DIR="$WORK_DIR/$STAMP"
mkdir -p "$BACKUP_DIR"

echo "Creating PostgreSQL dump..."
docker compose -f "$ROOT_DIR/docker-compose.yml" exec -T db sh -lc 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$BACKUP_DIR/database.dump"
echo "Creating product-upload archive..."
docker compose -f "$ROOT_DIR/docker-compose.yml" exec -T api tar -czf - -C /app/uploads . > "$BACKUP_DIR/product_uploads.tar.gz"
(
  cd "$BACKUP_DIR"
  sha256sum database.dump product_uploads.tar.gz > SHA256SUMS
)
tar -czf "$WORK_DIR/$STAMP.tar.gz" -C "$WORK_DIR" "$STAMP"
age --encrypt --recipient "$AGE_RECIPIENT" --output "$WORK_DIR/$STAMP.tar.gz.age" "$WORK_DIR/$STAMP.tar.gz"
(
  cd "$WORK_DIR"
  sha256sum "$STAMP.tar.gz.age" > "$STAMP.tar.gz.age.sha256"
)
echo "Uploading encrypted backup..."
rclone copy "$WORK_DIR/$STAMP.tar.gz.age" "$BACKUP_REMOTE/"
rclone copy "$WORK_DIR/$STAMP.tar.gz.age.sha256" "$BACKUP_REMOTE/"
echo "Encrypted off-site backup uploaded: $BACKUP_REMOTE/$STAMP.tar.gz.age"
