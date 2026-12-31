#!/bin/sh
# Raw data for the land round the map, about 430 MB: sh pipeline/horizon/belt_fetch.sh <empty folder>   (fetch.py alti and image, and the Overture houses, first: README)
set -e
mkdir -p "$1/dsm" "$1/img" "$1/osm"; cd "$1"; UA=generic-osm-client
# swissSURFACE3D Raster, newest year of each square km (the twelve of the map itself: pipeline/trees/fetch_dsm.sh)
for e in 2534 2535 2536 2537 2538 2539 2540 2541; do for n in 1149 1150 1151 1152 1153 1154 1155; do
  case "$e-$n" in 253[789]-115[0123]) continue;; esac
  for y in 2025 2023; do echo "https://data.geo.admin.ch/ch.swisstopo.swisssurface3d-raster/swisssurface3d-raster_${y}_$e-$n/swisssurface3d-raster_${y}_$e-${n}_0.5_2056_5728.tif"; done
done; done | xargs -P 4 -n 2 sh -c 'cd dsm; for u; do f=$(basename "$u"); [ -s "$f" ] && exit 0; curl -sf --max-time 300 -A '$UA' -O "$u" && exit 0; done; exit 0' sh
# SWISSIMAGE, 1 m a pixel (WMTS 2056_28, level 25): x -2150..2150, z -2400..2400
for r in $(seq 765 783); do for c in $(seq 453 470); do echo "$c $r"; done; done | xargs -P 4 -n 2 sh -c '[ -s "img/$0_$1.jpeg" ] || curl -sf --max-time 60 -A '$UA' "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/2056/25/$0/$1.jpeg" -o "img/$0_$1.jpeg"'
B=46.4870,6.5850,46.5560,6.6850
[ -s osm/belt.json ] || curl -sf --max-time 240 -A $UA https://overpass-api.de/api/interpreter -o osm/belt.json --data-urlencode "data=[out:json][timeout:180];(way[highway]($B);nwr[landuse]($B);nwr[leisure]($B);nwr[natural]($B);way[amenity=parking]($B););out tags geom;"
