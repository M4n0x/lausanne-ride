#!/bin/sh
# usage: sh reports/docks/station-shots.sh <tag>   (dev server on 5213)
cd "$(dirname "$0")/../.."
EYE=$(node -e "
import('./src/world/docks/layout.js').then(({dockLayout})=>{const d=require('./public/data/docks/docks.json').docks.find(k=>k.id==='navigation');
const L=dockLayout(d);const [tx,tz]=L.at(L.terminalU+1.5,0.6);const [cx,cz]=L.at(L.terminalU-2.2,4.2);const [c2x,c2z]=L.at(L.half+1.5,3.2);const [t2x,t2z]=L.at(0,0.6);
console.log([cx,d.y+1.65,cz,tx,d.y+0.9,tz].map(v=>v.toFixed(2)).join(',')+' '+[c2x,d.y+1.65,c2z,t2x,d.y+0.7,t2z].map(v=>v.toFixed(2)).join(','))})")
set -- $1 $EYE
node tools/shot.mjs --url "http://127.0.0.1:5213/?nohud&cam=$2" --out reports/docks/station-$1-eye.png --wait 2000 | grep -c '"errors": \[\]'
node tools/shot.mjs --url "http://127.0.0.1:5213/?nohud&cam=$3" --out reports/docks/station-$1-eye-row.png --wait 2000 | grep -c '"errors": \[\]'
