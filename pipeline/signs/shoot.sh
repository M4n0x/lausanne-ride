#!/bin/sh
# pipeline/signs/shoot.sh <views.json> <outdir> [size]  — screenshots (other layers isolated) + a contact sheet
L="sky,horizon,clouds,terrain,water,buildings,roads,trees,grass,signs,heroes,boats,metro,rail,landmarks"
# LAYERS=all: the full game (no layer isolation)
Q="&layers=${LAYERS:-$L}"; [ "$LAYERS" = all ] && Q=""
node tools/shot.mjs --url "http://127.0.0.1:5283/?skipIntro&nohud&signsNow$Q" --views "$1" --outdir "$2" --size "${3:-1280x720}" > "$2.json" 2>&1
.venv/bin/python - "$2" <<'PY'
import glob, json, sys
from PIL import Image
d = sys.argv[1]
fs = sorted(f for f in glob.glob(d + '/*.png') if not f.endswith('sheet.png'))
ims = [Image.open(f).convert('RGB').resize((800, 450)) for f in fs]
W = Image.new('RGB', (1600, 450 * ((len(ims) + 1) // 2)))
for i, im in enumerate(ims):
    W.paste(im, ((i % 2) * 800, (i // 2) * 450))
W.save(d + '/sheet.png')
r = json.load(open(d + '.json'))
print('errors', r.get('errors'), [ (s.get('calls'), s.get('triangles')) for s in r['shots']])
print([f.split('/')[-1] for f in fs])
PY
