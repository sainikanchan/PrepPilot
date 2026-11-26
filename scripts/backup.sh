#!/usr/bin/env bash
# PrepPilot PostgreSQL backup (Docker Compose stack).
#
# Usage:
#   ./scripts/backup.sh              # writes ./backups/preppilot-YYYYMMDD-HHMMSS.dump
#   ./scripts/backup.sh /path/dir    # custom destination directory
#
# Restore (interactive, drops existing objects):
#   docker compose exec -T db pg_restore -U preppilot -d preppilot --clean --if-exists < backups/preppilot-<stamp>.dump
#
# Cron example (daily at 03:15):
#   15 3 * * * cd /path/to/PrepPilot && ./scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail

DEST_DIR="${1:-backups}"
STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$DEST_DIR/preppilot-$STAMP.dump"

mkdir -p "$DEST_DIR"

# POSTGRES_USER/DB default to the compose defaults; override via env if changed.
POSTGRES_USER="${POSTGRES_USER:-preppilot}"
POSTGRES_DB="${POSTGRES_DB:-preppilot}"

# pg_dump -Fc = custom format: compressed, selective restore.
docker compose exec -T db pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > "$OUT"

# Sanity check: a valid custom-format dump starts with the PGDMP magic.
if ! head -c 5 "$OUT" | grep -q "PGDMP"; then
  echo "ERROR: $OUT does not look like a valid pg_dump archive" >&2
  rm -f "$OUT"
  exit 1
fi

echo "wrote $OUT ($(du -h "$OUT" | cut -f1))"
