#!/bin/sh
# CC0 scans for the tree atlas -> data-raw/trees/cc0 (git-ignored). ambientCG leaves, Poly Haven barks.
set -e
root="$(cd "$(dirname "$0")/../.." && pwd)/data-raw/trees/cc0"
for n in 001 004 010 014 019; do
  d="$root/LeafSet$n"; mkdir -p "$d"
  [ -s "$d/set.zip" ] || curl -sfL -A ca-monte-build/0.1 -o "$d/set.zip" "https://ambientcg.com/get?file=LeafSet${n}_1K-PNG.zip"
  unzip -oq "$d/set.zip" '*_Color.png' '*_Opacity.png' -d "$d"
done
for n in japanese_sycamore bark_brown_02 bark_willow_02 pine_bark tree_bark_03; do
  mkdir -p "$root/$n"
  for m in diff:diff nor_gl:nor; do
    f="$root/$n/${m#*:}.jpg"
    [ -s "$f" ] || curl -sfL -A ca-monte-build/0.1 -o "$f" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$n/${n}_${m%:*}_1k.jpg"
  done
done
