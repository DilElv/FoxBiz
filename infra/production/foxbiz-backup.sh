#!/bin/sh
# Automated FoxBiz production database backup.
# Runs as root; writes to a private directory; verifies archive readability;
# prunes only automatic backups older than retention. Manual dumps are untouched.
set -eu
umask 077

DB_NAME="${FOXBIZ_DB_NAME:-foxbiz_production}"
BACKUP_DIR="${FOXBIZ_BACKUP_DIR:-/var/backups/foxbiz}"
RETENTION_DAYS="${FOXBIZ_BACKUP_RETENTION_DAYS:-14}"
POSTGRES_USER="${FOXBIZ_POSTGRES_USER:-postgres}"

install -d -m 700 "$BACKUP_DIR"

stamp=$(date +%Y%m%d-%H%M%S)
backup="$BACKUP_DIR/foxbiz_production-auto-$stamp.dump"
tmp="$backup.partial"

# Write to a temporary file first, verify, then atomically move into place.
runuser -u "$POSTGRES_USER" -- pg_dump -Fc "$DB_NAME" > "$tmp"
test -s "$tmp"
pg_restore --list "$tmp" > "$tmp.list"
test -s "$tmp.list"
mv "$tmp" "$backup"
mv "$tmp.list" "$backup.list"

sha256sum "$backup"
stat -c 'BACKUP %n BYTES %s' "$backup"
printf '%s\n' "$backup" > "$BACKUP_DIR/latest-automatic-backup.txt"

# Prune only automatic backups older than retention; never touch manual dumps.
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'foxbiz_production-auto-*.dump' -mtime +"$RETENTION_DAYS" -print -delete
find "$BACKUP_DIR" -maxdepth 1 -type f -name 'foxbiz_production-auto-*.dump.list' -mtime +"$RETENTION_DAYS" -print -delete
