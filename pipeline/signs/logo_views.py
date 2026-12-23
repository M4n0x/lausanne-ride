#!/usr/bin/env python3
"""Rider-height views of named signs (tools/shot.mjs --views), clear of the buildings in between:

  .venv/bin/python pipeline/signs/logo_views.py <out.json> 'Migros' 'Coop#1' 'Zara@8' ...
    name[#n-th wall sign][@distance m]; positions from data-raw/signs/debug-signs.json (written by build.py)
"""
import json
import math
import os
import re
import sys

from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(__file__))
from build import parse_footprints  # noqa: E402

signs = json.load(open('data-raw/signs/debug-signs.json'))
polys = [Polygon(r[3]).buffer(-0.3) for r in parse_footprints()]
tree = STRtree(polys)
out = []
for spec in sys.argv[2:]:
    m = re.match(r'^(.*?)(?:#(\d+))?(?:@([\d.]+))?$', spec)
    name, idx, dist = m[1], int(m[2] or 0), float(m[3] or 11)
    hits = [s for s in signs if s['name'].lower().startswith(name.lower()) and s['kind'] not in ('blade', 'cross', 'vinyl')]
    if idx >= len(hits):
        print('no sign', spec, len(hits))
        continue
    s = hits[idx]
    best = None
    for side in (25, -25, 40, -40, 5):
        for d in (dist, dist * 0.75, dist * 0.55):
            a = s['h'] + math.radians(side)
            x, z = s['x'] + math.sin(a) * d, s['z'] - math.cos(a) * d
            n = (s['x'] + math.sin(s['h']) * 0.6, s['z'] - math.cos(s['h']) * 0.6)
            ln = LineString([(x, z), n])
            if not any(polys[int(j)].intersects(ln) for j in tree.query(ln)):
                if best is None or d > best[0] + 0.1:
                    best = (d, x, z)
                break
    if best is None:
        print('blocked', spec)
        continue
    d, x, z = best
    tag = re.sub(r'[^a-z0-9]+', '-', spec.lower()).strip('-')
    out.append(dict(name=tag, cam=[round(x, 2), round(s['y'] - 0.9, 2), round(z, 2), round(s['x'], 2), round(s['y'] - 0.5, 2), round(s['z'], 2)], wait=700))
json.dump(out, open(sys.argv[1], 'w'), indent=0)
print(len(out), 'views')
