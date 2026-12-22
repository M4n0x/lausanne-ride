#!/bin/sh
# usage: reports/light/shot.sh <outdir> <views.json> [extra url params]
cd "$(dirname "$0")/../.."
node tools/shot.mjs --url "http://127.0.0.1:5250/?skipIntro&nohud$3" --size 1920x1080 --views "$2" --outdir "$1" 2>&1 | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s.slice(s.indexOf("{")));console.log(JSON.stringify({ready:j.ready,errors:(j.errors||[]).map(e=>e.slice(0,300)),console:(j.console||[]).slice(0,6).map(e=>e.slice(0,400)),shots:j.shots.map(x=>[x.file,x.calls,x.triangles])}))}catch(e){console.log(s.slice(-3000))}})'
