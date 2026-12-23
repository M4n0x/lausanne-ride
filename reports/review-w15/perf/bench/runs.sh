#!/bin/bash
# runs.sh <ride|flight> <secs> spec…   spec = cold:build | warm:build
cd "$(dirname "$0")"; m=$1; s=$2; shift 2
for r in "$@"; do c=; [ ${r%%:*} = cold ] && c=1; COLD=$c BRIEF=${BRIEF-1} node trace.mjs ${r#*:} $m $s "$Q" ${SIZE:-1728x1117@2} 2>&1 | grep -v "^lock" | cut -c1-${CUT:-330}; done
