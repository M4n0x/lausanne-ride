#!/bin/sh
# CC0 scans for the tree atlas -> data-raw/trees/cc0 (git-ignored). ambientCG leaves, Poly Haven barks.
set -e
root="$(cd "$(dirname "$0")/../.." && pwd)/data-raw/trees/cc0"
for n in 001 004 010 014 019; do
  d="$root/LeafSet$n"; mkdir -p "$d"
  [ -s "$d/set.zip" ] || curl -sfL -A ca-monte-build/0.1 -o "$d/set.zip" "https://ambientcg.com/get?file=LeafSet${n}_1K-PNG.zip"
  unzip -oq "$d/set.zip" '*_Color.png' '*_Opacity.png' -d "$d"
done
for n in bark_platanus bark_brown_02 pine_bark; do
  mkdir -p "$root/$n"
  [ -s "$root/$n/diff.jpg" ] || curl -sfL -A ca-monte-build/0.1 -o "$root/$n/diff.jpg" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$n/${n}_diff_1k.jpg"
done
