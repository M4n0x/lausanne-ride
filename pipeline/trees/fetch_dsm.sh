#!/bin/sh
# swissSURFACE3D Raster 2025 (0.5 m DSM) for the core area -> data-raw/trees/dsm (git-ignored)
set -e
out="$(dirname "$0")/../../data-raw/trees/dsm"
mkdir -p "$out" && cd "$out"
for e in 2537 2538 2539; do for n in 1150 1151 1152 1153; do
  f=swisssurface3d-raster_2025_$e-${n}_0.5_2056_5728.tif
  [ -s "$f" ] || curl -sf -A ca-monte-build/0.1 -O "https://data.geo.admin.ch/ch.swisstopo.swisssurface3d-raster/swisssurface3d-raster_2025_$e-$n/$f"
done; done
