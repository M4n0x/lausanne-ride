#!/bin/sh
# usage (repo root): sh reports/ground/w5/shoot.sh <outdir> [extra-query]
node tools/shot.mjs --size 1920x1080 --url "http://127.0.0.1:5222/?skipIntro&nohud&nopost$2" --views ${VIEWS:-reports/ground/w5/views.json} --outdir $1 --wait 3000 | grep -E '"errors"|pageerror|Shader|ERROR' | head -5
