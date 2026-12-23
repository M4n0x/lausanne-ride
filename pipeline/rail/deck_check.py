#!/usr/bin/env python3
"""QA: catenary vs road bridge decks. Counts masts, portals, cantilevers and wire spans that run into a road or
foot bridge deck (public/data/roads/bridges.json) and reports the wire clearance under each deck.

  .venv/bin/python pipeline/rail/deck_check.py [rail.json.gz]     (default public/data/rail/rail.json.gz)
"""
import gzip, json, os, sys
import numpy as np
from shapely.geometry import LineString, Point

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'public/data/rail/rail.json.gz')
doc = json.loads(gzip.open(src).read())
CW, SYS, RT = doc['cwH'], doc['sysH'], doc['railTop']
SYS_LO = doc.get('sysLo', 0.45)

decks = []
for st in json.load(open(os.path.join(ROOT, 'public/data/roads/bridges.json')))['structures']:
    S = np.array(st['stations'], float).reshape(-1, 5)
    if len(S) < 2:
        continue
    ch = LineString(S[:, :2])
    hw = float(np.max(np.abs(S[:, 3:5])))
    ds = np.r_[0.0, np.cumsum(np.hypot(*np.diff(S[:, :2], axis=0).T))]
    decks.append({'name': st.get('name') or st['id'], 'ch': ch, 'ds': ds, 'y': S[:, 2], 'thick': float(st.get('thick', 1.0)),
                  'head': 2.6 if st.get('style') == 'foot' else 4.6,  # railings/people, vehicles
                  'foot': ch.buffer(hw + 0.3, cap_style=2)})


def hit(pt, y0, y1):
    for d in decks:
        if d['foot'].contains(pt):
            y = float(np.interp(d['ch'].project(pt), d['ds'], d['y']))
            if y - d['thick'] < y1 and y + d['head'] > y0:
                return d['name']
    return None


def line_hit(a, b, y0, y1, n=12):
    for t in np.linspace(0, 1, n):
        r = hit(Point(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), y0, y1)
        if r:
            return r
    return None


def dec(v, scale=100):
    Q = np.cumsum(np.array(v, np.int64).reshape(-1, 3), axis=0)
    return Q / scale


out = {'masts': [], 'portals': [], 'cants': [], 'anchors': [], 'spans': []}
for x, z, y, hd, h in doc['masts']:
    r = hit(Point(x, z), y, y + h)
    if r:
        out['masts'].append((r, x, z))
for xa, za, ya, xb, zb, yb, yt in doc['portals']:
    r = hit(Point(xa, za), ya, yt) or hit(Point(xb, zb), yb, yt) or line_hit((xa, za), (xb, zb), yt - 1.2, yt + 0.3)
    if r:
        out['portals'].append((r, xa, za))
for mx, mz, tx, tz, yr in doc['cants']:
    r = line_hit((mx, mz), (tx, tz), yr + CW - 0.2, yr + CW + SYS + 0.5)
    if r:
        out['cants'].append((r, mx, mz))
for a in doc.get('anchors', []):
    r = hit(Point(a[0], a[1]), a[2] - 1, a[2] + CW + SYS + 0.7)
    if r:
        out['anchors'].append((r, a[0], a[1]))
for w in doc['wires']:
    P = dec(w['sup']); m = w['m']
    for i in range(len(P) - 1):
        a, b = P[i], P[i + 1]
        sa = SYS_LO if m[i] == 3 else SYS; sb = SYS_LO if m[i + 1] == 3 else SYS
        L = float(np.hypot(b[0] - a[0], b[1] - a[1])); n = max(2, int(L / 0.5))
        for j in range(n + 1):
            t = j / n
            yr = a[2] + (b[2] - a[2]) * t
            ym = yr + CW + sa + (sb - sa) * t - max(0.0, min(sa, sb) - 0.45) * 4 * t * (1 - t)
            r = hit(Point(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), yr + CW - 0.05, ym)
            if r:
                out['spans'].append((r, round(float(a[0]), 1), round(float(a[1]), 1)))
                break
print(src)
for k, v in out.items():
    names = sorted(set(r[0] for r in v))
    print(f'  {k}: {len(v)}', names)
