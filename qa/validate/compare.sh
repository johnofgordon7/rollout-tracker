#!/usr/bin/env bash
# Check the TypeScript sync port against the original Python sync.py.
# Usage: qa/validate/compare.sh <original rollout folder> [latest.xlsx]
# Needs python3 + openpyxl, and the original folder with sync/sync.py and data.db.
set -euo pipefail
ORIG=$(cd "$1" && pwd); XLSX=${2:-$ORIG/sync/latest.xlsx}
HERE=$(cd "$(dirname "$0")/../.." && pwd); T=$(mktemp -d); TODAY=$(date +%F)
cd "$HERE"
python3 script/export_snapshot.py "$ORIG/data.db" "$T/snap.json" >/dev/null
python3 qa/validate/make_variants.py "$XLSX" "$T/v" >/dev/null
cp "$XLSX" "$T/v/latest.xlsx"
for v in latest flip many dates; do
  python3 qa/validate/run_py.py "$ORIG/sync/sync.py" "$ORIG/data.db" "$T/v/$v.xlsx" "$T/py-$v.json" >/dev/null
  npx tsx qa/validate/run_ts.ts "$T/snap.json" "$T/v/$v.xlsx" "$TODAY" "$T/ts-$v.json" >/dev/null
  echo "== $v.xlsx"; python3 qa/validate/compare.py "$T/py-$v.json" "$T/ts-$v.json"
done
