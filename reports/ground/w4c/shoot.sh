#!/bin/sh
# usage: shoot.sh <outdir>   (from repo root)
OUT=$1
node tools/shot.mjs --size 1920x1080 --url "http://127.0.0.1:5222/?skipIntro&nohud" --views reports/ground/w4c/views.json --outdir $OUT | grep -E '"errors"|pageerror'
node tools/shot.mjs --size 1920x1080 --url "http://127.0.0.1:5222/?nohud" --wait 2500 --eval "(()=>{const f=__game.ctx.flyover; f.hold=true; f.seek(16);})()" --out $OUT/opening-fly-16.png | grep -E '"errors"|pageerror'
