#!/bin/zsh
# ride.sh <views.json> <outdir>: shoots the views in groups of 24, one browser at a time, and waits between groups
# while somebody measures performance (/tmp/gpu-bench.lock). Safe to run again: finished pictures are skipped.
V=$1 O=$2 U=${3:-http://127.0.0.1:4302/}; mkdir -p $O; T=$(mktemp -d)
python3 - $V $O $T <<'PY'
import json, os, sys
v = json.load(open(sys.argv[1])); out = sys.argv[2]
todo = []; pend = []
for x in v:  # a side view belongs to the chase view before it (same place): keep them together
    if 'teleport' in x and pend: todo.append(pend); pend = []
    pend.append(x)
if pend: todo.append(pend)
todo = [g for g in todo if not all(os.path.exists(f"{out}/{x['name']}.png") for x in g)]
part = []; n = 0
def flush():
    global part, n
    if part: part[0] = dict(part[0], wait=max(part[0].get('wait', 0), 6500)); json.dump(part, open(f'{sys.argv[3]}/{n:03d}.json', 'w')); n += 1; part = []
for g in todo:
    part += g
    if len(part) >= 24: flush()
flush(); print(sum(len(g) for g in todo), 'views in', n, 'groups')
PY
for f in $T/*.json(N); do
  while [ -d /tmp/gpu-bench.lock ]; do sleep 2; done
  node tools/shot.mjs --url "$U?skipIntro&nohud" --views $f --outdir $O --size 1280x720 > $f.log 2>&1 || { sleep 3; node tools/shot.mjs --url "$U?skipIntro&nohud" --views $f --outdir $O --size 1280x720 > $f.log 2>&1; }
  cat $f.log >> $O/shot.log
done
rm -r $T; ls $O/*.png | wc -l
