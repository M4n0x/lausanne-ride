#!/bin/sh
# Controlled A/B robot run for the bridges fix: snapshot src/tools/public/data now (other agents keep
# changing the world), run A = original bridges.json + roads.json (from $ORIG), B = current, side by side.
#   sh reports/bridges-fix/ab.sh <label> [orig dir]
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
LABEL=${1:-ab}
ORIG=${2:-/tmp/bf-orig}
for v in A B; do
  D=/tmp/bf-snap-$v
  rm -rf $D && mkdir -p $D/public
  cp -R $ROOT/src $ROOT/tools $ROOT/package.json $D/
  cp -R $ROOT/public/data $D/public/
  [ -e $ROOT/node_modules ] && ln -s $ROOT/node_modules $D/node_modules
done
cp $ORIG/roads.json $ORIG/bridges.json /tmp/bf-snap-A/public/data/roads/
(cd /tmp/bf-snap-A && node tools/robot.mjs --out $ROOT/reports/bridges-fix/robot-$LABEL-A --quiet) &
(cd /tmp/bf-snap-B && node tools/robot.mjs --out $ROOT/reports/bridges-fix/robot-$LABEL-B --quiet) &
wait
