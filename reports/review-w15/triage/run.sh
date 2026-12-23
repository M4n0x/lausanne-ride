#!/bin/zsh
T=reports/review-w15/triage
for b in 0 1 2; do
  while [ -d /tmp/gpu-bench.lock ]; do sleep 2; done
  node tools/shot.mjs --url "http://127.0.0.1:4300/?skipIntro&nohud" --views $T/views-$b.json --outdir $T/now --size 1200x675 > $T/sum-$b.json
done
