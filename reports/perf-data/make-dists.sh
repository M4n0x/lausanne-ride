#!/bin/sh
# Build the A/B dists: /tmp/perf-dist-data (with meta.encoded) and /tmp/perf-dist-data-before (same build,
# meta.encoded stripped + height.*.gz removed -> old height.bin path).
set -e
cd "$(dirname "$0")/../.."
VITE_CACHE_DIR=/tmp/perf-vite-cache-data npx vite build --outDir /tmp/perf-dist-data --emptyOutDir --logLevel warn
rm -rf /tmp/perf-dist-data-before && cp -R /tmp/perf-dist-data /tmp/perf-dist-data-before
python3 - <<'PY'
import json, re
p = '/tmp/perf-dist-data-before/data/terrain/meta.json'
s = re.sub(r',\s*"encoded"\s*:\s*\{[^{}]*\}', '', open(p).read()); json.loads(s); open(p, 'w').write(s)
PY
rm -f /tmp/perf-dist-data-before/data/terrain/height.*.gz
