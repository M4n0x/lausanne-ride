#!/usr/bin/env python3
"""Check views for the signs (shot.mjs cam views, 50° fov):

  .venv/bin/python pipeline/signs/views.py <out.json> <spec> ...
    spec = name=x,z,headingDeg[,pitchDeg[,eye]]   street-level camera at (x, z), eye 1.7 m above the ground
         | sign:<name substring>[#idx][@dist[@sideDeg[@eye]]]  looking at a sign from `dist` m in front (debug-signs.json)
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from build import Terrain  # noqa: E402

T = Terrain()
FOV = "(()=>{const c=window.__game.ctx.camera;c.fov=50;c.updateProjectionMatrix();})()"
out = []
for arg in sys.argv[2:]:
    if arg.startswith('sign:'):
        sg = json.load(open('data-raw/signs/debug-signs.json'))
        parts = arg[5:].split('@')
        name, dist = parts[0], float(parts[1]) if len(parts) > 1 else 9.0
        idx = 0
        if '#' in name:
            name, idx = name.split('#')[0], int(name.split('#')[1])
        side = float(parts[2]) if len(parts) > 2 else 25.0
        hits = [s for s in sg if name.lower() in s['name'].lower() and s['kind'] not in ('blade', 'cross', 'valance')] \
            or [s for s in sg if name.lower() in s['name'].lower()]
        if not hits:
            print('no sign', name)
            continue
        if idx >= len(hits):
            continue
        s = hits[idx]
        base = s['h'] - math.pi / 2 if s['kind'] in ('blade', 'cross', 'banner') else s['h']   # their frame looks along the wall
        h = base + math.radians(side)
        ex, ez = s['x'] + math.sin(h) * dist, s['z'] - math.cos(h) * dist
        eye = float(parts[3]) if len(parts) > 3 else 1.7
        ey = float(T.height(ex, ez)) + eye
        tag = ''.join(c for c in name if c.isalnum())[:20] + (f'-{idx}' if idx else '') + (f'-{int(dist)}' if len(parts) > 1 else '')
        out.append(dict(name='s-' + tag, cam=[round(ex, 2), round(ey, 2), round(ez, 2),
                        s['x'], s['y'] - 0.5, s['z']], eval=FOV, wait=2500))
        continue
    name, rest = arg.split('=')
    v = [float(t) for t in rest.split(',')]
    x, z, hd = v[0], v[1], math.radians(v[2])
    pitch = math.radians(v[3]) if len(v) > 3 else math.radians(4)
    eye = v[4] if len(v) > 4 else 1.7
    y = float(T.height(x, z)) + eye
    tx, tz = x + math.sin(hd) * 40, z - math.cos(hd) * 40
    out.append(dict(name=name, cam=[x, round(y, 2), z, round(tx, 2), round(y + 40 * math.tan(pitch), 2), round(tz, 2)],
                    eval=FOV, wait=2500))
json.dump(out, open(sys.argv[1], 'w'))
print(len(out), 'views')
