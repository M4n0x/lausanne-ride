#!/bin/sh
# Before/after shots for the post chain. Usage: sh reports/post/shots.sh <outdir> [extra url params]
OUT=$1; EXTRA=$2; mkdir -p $OUT
V='[{"name":"palud","teleport":[-56,-838,-0.6],"wait":3000},{"name":"flon","teleport":[-507,-806,1.9],"wait":3000},{"name":"escaliers","teleport":[-8.4,-873,0.2],"wait":3000},{"name":"ouchy","teleport":[-402.9,808,4.33],"wait":3000},{"name":"aerial","cam":[-300,1100,2300,0,430,-600],"wait":3000}]'
F='[{"name":"fly10","eval":"window.__game.ctx.flyover.hold=true;window.__game.ctx.flyover.seek(10)","wait":3000},{"name":"fly20","eval":"window.__game.ctx.flyover.seek(20)","wait":3000}]'
for mode in after before; do
  P=""; [ $mode = before ] && P="&nopost"
  node tools/shot.mjs --url "http://127.0.0.1:5251/?skipIntro&nohud$P$EXTRA" --size 1920x1080 --views "$V" --outdir $OUT/$mode > $OUT/$mode-street.json 2>&1
  node tools/shot.mjs --url "http://127.0.0.1:5251/?nohud$P$EXTRA" --size 1920x1080 --views "$F" --outdir $OUT/$mode > $OUT/$mode-fly.json 2>&1
done
