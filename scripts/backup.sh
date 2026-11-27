#!/usr/bin/env bash
# Compressed MongoDB backup (the Atlas free tier has no automated backups).
# Usage: MONGODB_URI="mongodb+srv://..." scripts/backup.sh [output-dir]
# Needs mongodump from the MongoDB Database Tools. Restore with:
#   mongorestore --uri "$MONGODB_URI" --gzip --archive=<file>
set -euo pipefail
: "${MONGODB_URI:?Set MONGODB_URI}"
out="${1:-backups}"
mkdir -p "$out"
file="$out/openxp-$(date -u +%Y%m%dT%H%M%SZ).archive.gz"
mongodump --uri "$MONGODB_URI" --gzip --archive="$file"
# keep the newest 14
ls -1t "$out"/openxp-*.archive.gz 2>/dev/null | tail -n +15 | xargs -r rm --
echo "Backup written to $file"
