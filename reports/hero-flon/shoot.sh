#!/bin/sh
# usage: reports/hero-flon/shoot.sh <views.json> <outdir> [layers]  — one page per view (dev-server reloads from other agents' edits break multi-view runs)
cd "$(dirname "$0")/../.."
L=${3:-sky,horizon,clouds,terrain,water,buildings,roads,rail,metro,traffic,trees,grass,docks,props,signs,landmarks,heroes,hero-flon}
mkdir -p "$2"
for n in $(node -e "for (const v of JSON.parse(require('fs').readFileSync('$1'))) console.log(v.name)"); do
  node -e "const v=JSON.parse(require('fs').readFileSync('$1')).filter(v=>v.name==='$n');require('fs').writeFileSync('/tmp/hf-view-$n.json',JSON.stringify(v))"
  for try in 1 2 3; do
    node tools/shot.mjs --url "http://127.0.0.1:5289/?skipIntro&nohud&layers=$L" --views /tmp/hf-view-$n.json --outdir "$2" --size ${SIZE:-1600x1000} --wait 6000 > /tmp/hf-shot-$n.json 2>&1
    st=$(node -e "try{const d=JSON.parse(require('fs').readFileSync('/tmp/hf-shot-$n.json'));const s=d.shots[0];console.log(s.state+' '+s.calls+' '+s.triangles)}catch(e){console.log('fail')}")
    case "$st" in debug*) echo "$n $st"; break;; *) echo "$n retry ($st)";; esac
  done
done
