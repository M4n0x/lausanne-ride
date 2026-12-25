#!/bin/sh
# swissSURFACE3D 2025 (classified laser points, open data of swisstopo) for the map, 1.6 GB: sh pipeline/trees/fetch_laser.sh <folder>
mkdir -p "$1" && cd "$1" || exit 1
for e in 2537 2538 2539; do for n in 1150 1151 1152 1153; do
  f=swisssurface3d_2025_$e-${n}_2056_5728.copc.laz
  [ -s "$f" ] || echo "https://data.geo.admin.ch/ch.swisstopo.swisssurface3d/swisssurface3d_2025_$e-$n/$f"
done; done | xargs -P 4 -n 1 curl -sf -A "generic-osm-client" -O
