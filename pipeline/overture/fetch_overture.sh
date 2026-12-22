#!/usr/bin/env bash
# Download Overture Maps features for the Lausanne area as GeoJSON (WGS84).
# Output: data-raw/overture/<type>.geojson   Usage: bash pipeline/overture/fetch_overture.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/data-raw/overture"
mkdir -p "$OUT"
BBOX="6.605,46.495,6.662,46.533"   # W,S,E,N (core area + margin)
for t in building building_part segment connector place water land_use land_cover infrastructure; do
  if [ -s "$OUT/$t.geojson" ]; then echo "skip $t"; continue; fi
  echo "fetch $t"
  "$ROOT/.venv/bin/overturemaps" download --bbox="$BBOX" -f geojson --type="$t" -o "$OUT/$t.geojson" || echo "FAILED $t"
done
ls -la "$OUT"
