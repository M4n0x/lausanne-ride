#!/bin/sh
# Horizon check shots via ?cam= (one page per view): sh pipeline/horizon/shoot_refs.sh <outdir> [port]
OUT=$1; PORT=${2:-5215}
mkdir -p "$OUT"
shoot() { node tools/shot.mjs --url "http://127.0.0.1:$PORT/?nohud&cam=$2" --out "$OUT/$1.png" --size 1920x1080 --wait 5000 \
  --eval "(()=>{const c=window.__game.ctx.camera;c.fov=${3:-60};c.updateProjectionMatrix();})()" > "$OUT/$1.json" 2>&1; }
shoot from-lake-1 -1030.9,376.0,2611.5,-200.0,470.0,-600.0 50
shoot from-lake-2 -923.7,376.0,945.0,450.0,530.0,-1000.0 50
shoot from-lake-3 237.5,376.0,1182.0,-350.0,385.0,800.0 50
shoot alps-from-ouchy -400,376,830,-300,700,9000 60
shoot north-to-alps 100,800,-1700,0,380,2000 60
