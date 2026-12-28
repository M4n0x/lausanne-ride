#!/usr/bin/env python3
"""Open-air pools of the map: outline (OpenStreetMap, `leisure=swimming_pool`), level of the rim (laser 2025) -> src/world/water/pools-plan.js (w24).

    .venv/bin/python -W ignore pipeline/water/pools.py <pts.npy> <cls.npy> <off.npy> [--dry]

The three files are the laser points (x, z, y), their classes and the offsets of the 5 m cells (pipeline/roads/SURVEY.md). KIND says what the aerial photo of 2023 shows of each pool of 15 m2 and more;
`clear`: light blue floor, `dark`: dark lining, `green`: natural water. Under a slatted cover, a telescopic roof or a sheet, empty, abandoned or on a roof: no water. Montchoisi has its own
levels (src/world/hero-palud/montchoisi-plan.js).
"""
import json
import os
import sys

import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'src', 'world', 'water', 'pools-plan.js')
KIND = {426575673: 'green', 108523174: 'clear', 426575674: 'dark', 1033699225: 'clear', 1248970325: 'clear', 1248970324: 'dark', 108523177: 'clear', 1248970327: 'clear', 1295271601: 'clear',
        1281912737: 'clear', 108523176: 'clear', 1331908429: 'clear', 1358694075: 'clear', 1274410319: 'clear'}
DRY = {1156006123: 'slatted cover', 1199361240: 'on a roof', 426575675: 'telescopic roof', 1223205782: 'sheet', 1274410313: 'slatted cover', 1274410314: 'sheet', 1248970328: 'slatted cover', 958375916: 'empty',
       1274410318: 'slatted cover', 241870273: 'sheet', 1245690201: 'slatted cover', 1315069998: 'slatted cover', 1528719473: 'telescopic roof', 1274410316: 'telescopic roof', 781464730: 'empty',
       769095946: 'abandoned', 769095948: 'abandoned', 769095949: 'abandoned', 769095950: 'abandoned', 47986844: 'Montchoisi', 47986869: 'Montchoisi'}
X0, Z0, C, NX = -1260., -1510., 5., 504


def main():
    pts, cls, off = (np.load(p, mmap_mode='r') for p in sys.argv[1:4])
    T = Transformer.from_crs(4326, 2056, always_xy=True)
    E = json.load(open(os.path.join(ROOT, 'data-raw', 'osm', 'osm.json')))['elements']
    nodes = {e['id']: e for e in E if e['type'] == 'node'}
    out = []
    for e in E:
        if e['type'] != 'way' or e.get('tags', {}).get('leisure') != 'swimming_pool':
            continue
        g = e.get('geometry') or [nodes[n] for n in e['nodes'] if n in nodes]
        x, y = T.transform([p['lon'] for p in g], [p['lat'] for p in g])
        ring = np.c_[np.array(x) - 2538250, 1151750 - np.array(y)][:-1]
        P = Polygon(ring)
        at = P.representative_point()
        if P.area < 15 or abs(at.x) > 1249 or abs(at.y) > 1499:
            continue
        if e['id'] not in KIND:
            if e['id'] not in DRY:
                raise SystemExit(f"pool {e['id']} at {at.x:.0f}, {at.y:.0f} is new on the map: look at the photo and enter it in KIND or DRY")
            continue
        a, b, c, d = P.buffer(1.3).bounds
        near = []
        for j in range(int((b - Z0) // C), int((d - Z0) // C) + 1):
            s, t = off[j * NX + int((a - X0) // C)], off[j * NX + int((c - X0) // C) + 1]
            near.append(np.asarray(pts[s:t])[np.asarray(cls[s:t]) == 2])
        q = np.concatenate(near)
        m = shapely.contains_xy(P.buffer(1.2).difference(P.buffer(0.3)), q[:, 0], q[:, 1])
        if P.exterior.is_ccw:
            ring = ring[::-1]
        out.append(dict(id=e['id'], kind=KIND[e['id']], rim=round(float(np.median(q[m, 2])), 2), ring=np.round(ring, 2).tolist()))
    out.sort(key=lambda p: p['id'])
    text = ("// Open-air pools with water: outline (OpenStreetMap), level of the rim (laser 2025), kind of floor (aerial photo 2023). Written by pipeline/water/pools.py; one JSON record per line, read by\n"
            "// src/world/water/pools.js and pipeline/terrain/forecourts.py.\nexport const POOLS = [\n" + ''.join('  ' + json.dumps(p, separators=(',', ':')) + ',\n' for p in out) + '];\n')
    print(len(out), 'pools with water')
    if '--dry' not in sys.argv:
        open(OUT, 'w').write(text)


if __name__ == '__main__':
    main()
