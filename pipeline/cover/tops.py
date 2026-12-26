#!/usr/bin/env python3
"""What lies on the gardens and car parks on garages (pipeline/terrain/tops.json) -> tops.json: outlines over the measured cover (drawn.mjs)

The measured cover knows nothing where it took a house for granted. Here the same rasters are opened on those places (no house, heights over the
garden instead of the street below) and labelled again; every place gets its commonest class as a whole and the others on top.

    COVER_SRC=<laser folder> COVER_WORK=<copy of the rasters of label.py, changed here> .venv/bin/python pipeline/cover/tops.py [open|label|trace]
"""
import json, os, pathlib, subprocess, sys
import numpy as np
import shapely
from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'terrain'))
import tops                                                     # noqa: E402

RES, W, H, T, Q = .25, 10000, 12000, 1000, 10
WORK = os.environ['COVER_WORK']
NAMES = [None, 'grass', 'bed', 'loose', 'soil', 'asphalt', 'paving']
LEAST = {1: 5., 2: 2.5, 3: 6., 4: 8., 5: 8., 6: 6.}
mm = lambda n, mode='r': np.memmap(f'{WORK}/{n}.u8', np.uint8, mode, shape=(H, W))


def window(p, margin=0):
    x0, z0, x1, z1 = p.bounds
    return max(int((z0 + 1500) / RES) - margin, 0), min(int((z1 + 1500) / RES) + 2 + margin, H), max(int((x0 + 1250) / RES) - margin, 0), min(int((x1 + 1250) / RES) + 2 + margin, W)


def inside(p, w):
    a0, a1, b0, b1 = w
    X, Z = np.meshgrid(-1250 + RES * (np.arange(b0, b1) + .5), -1500 + RES * (np.arange(a0, a1) + .5))
    return shapely.contains_xy(p, X, Z)


def opened():
    """built, square and top as they are without the garages."""
    pts = tops.Points(os.environ['COVER_SRC'])
    built, square, top = (mm(n, 'r+') for n in ('built', 'square', 'top'))
    for a in tops.records():
        p = tops.outline(a); w = window(p); m = inside(p.buffer(.3), w); a0, a1, b0, b1 = w
        built[a0:a1, b0:b1][m & (built[a0:a1, b0:b1] == 1)] = 0
        q, c = pts.box(*p.buffer(1).bounds)
        k = ((q[:, 1] + 1500) / RES / 2).astype(int) - a0 // 2, ((q[:, 0] + 1250) / RES / 2).astype(int) - b0 // 2      # half metres
        ny, nx = (a1 - a0) // 2 + 2, (b1 - b0) // 2 + 2
        ok = (k[0] >= 0) & (k[1] >= 0) & (k[0] < ny) & (k[1] < nx)
        hi = np.full((ny, nx), -1e9); np.maximum.at(hi, (k[0][ok], k[1][ok]), q[ok, 2])
        gy = np.full((ny, nx), np.nan); g = ok & (c == tops.GROUND); lo = np.full((ny, nx), 1e9); np.minimum.at(lo, (k[0][g], k[1][g]), q[g, 2])
        gy = np.where(lo < 1e8, lo, a['y50'])
        h = np.clip((hi - gy) * 10, 0, 255).astype(np.uint8)
        full = h[(np.arange(a0, a1) // 2 - a0 // 2)[:, None], np.arange(b0, b1) // 2 - b0 // 2]
        top[a0:a1, b0:b1][m] = full[m]


def label():
    tiles, bands = set(), set()
    for a in tops.records():
        a0, a1, b0, b1 = window(tops.outline(a))
        for j in range(a0 // T, (a1 - 1) // T + 1):
            bands.add(j * T // 1500), bands.add(min((j * T + T - 1) // 1500, 7))
            tiles |= {j * (W // T) + i for i in range(b0 // T, (b1 - 1) // T + 1)}
    s = lambda v: ','.join(map(str, sorted(v)))
    subprocess.run([sys.executable, str(HERE / 'label.py'), 'cells', s(tiles)], check=True)
    subprocess.run([sys.executable, str(HERE / 'label.py'), 'clean', s(tiles), s(bands)], check=True)


def shapes(m, w, least):
    """The cells of a mask as outlines: straight runs, corners."""
    j, i = np.nonzero(m); h = RES / 2 + .01
    x, z = -1250 + RES * (w[2] + i + .5), -1500 + RES * (w[0] + j + .5)
    g = shapely.union_all(shapely.box(x - h, z - h, x + h, z + h)) if len(x) else shapely.Polygon()
    for p in shapely.get_parts(g):
        if p.area >= least:
            yield shapely.Polygon(p.exterior).simplify(.33)


# Drawn on the photo where parasols, tables and planters break up what lies under them: (class, colour, outline), the first one is all of the area
BY_HAND = {'p1044': [('grass', (70, 108, 58), None),       # terrace of a hotel: artificial lawn in the west, pale slabs in the east
                     ('paving', (199, 192, 181), [[-244.6, -577], [-201.2, -577], [-201.2, -559.9], [-244.6, -561.4]])],
           # the sunken garden of mudac / Photo Elysée: lawn, a way of small pavers along the wall, the stair and the glass (photo of 2023; what lies in the cube's shade: a photo from the edge)
           'mudac-g': [('grass', (99, 115, 72), None), ('paving', (163, 158, 147), [[-745.9, -505.4], [-745.3, -507.2], [-782.7, -519.9], [-783.4, -517.9], [-764.6, -511.5]]),
                       ('paving', (163, 158, 147), [[-745.9, -505.5], [-748.3, -506.3], [-754.6, -492.6], [-756.0, -489.4], [-751.8, -487.9]]),
                       ('paving', (163, 158, 147), [[-762.8, -511.0], [-764.7, -511.7], [-770.7, -494.4], [-768.7, -493.7]])]}


def trace():
    lab, rgb, out = mm('label'), [mm(c) for c in 'rgb'], []
    for a in tops.records():
        p = tops.outline(a)
        if a['name'] in BY_HAND:
            for k, c, q in BY_HAND[a['name']]:
                g = p.buffer(.15, join_style='mitre') if q is None else p.buffer(.15, join_style='mitre').intersection(shapely.Polygon(q))
                out += [dict(k=k, n=a['name'], rgb=list(c), p=np.round(np.array(h.exterior.coords)[:-1], 1).tolist()) for h in shapely.get_parts(g) if h.area > 1]
            continue
        w = window(p); a0, a1, b0, b1 = w; m = inside(p, w)
        L = np.array(lab[a0:a1, b0:b1]); C = np.stack([np.array(c[a0:a1, b0:b1]) for c in rgb], -1); own = L * m
        n = np.bincount(own.ravel(), minlength=7); n[0] = 0
        if not n.any():
            print('nothing seen on', a['name']); continue
        first = int(n.argmax())
        def add(k, g):
            for q in shapely.get_parts(g.intersection(p.buffer(.15, join_style='mitre'))):
                if q.geom_type == 'Polygon' and q.area > 1:
                    see = inside(q, w) & (own == k)
                    c = np.median(C[see], 0) if see.sum() > 12 else np.median(C[own == k], 0)
                    ring = np.round(np.array(q.exterior.coords)[:-1], 1).tolist()
                    out.append(dict(k=NAMES[k], n=a['name'], rgb=[int(v) for v in c], p=ring))
        add(first, p.buffer(.15, join_style='mitre'))
        rest = sorted(((g.area, k, g) for k in range(1, 7) if k != first for g in shapes(own == k, w, LEAST[k])), key=lambda t: -t[0])
        # an island of the first class in another one lies on that again
        rest += sorted(((g.area, first, g) for g in shapes(own == first, w, LEAST[first]) if any(o[2].contains(g.representative_point()) and o[0] > g.area for o in rest)), key=lambda t: -t[0])
        for _, k, g in sorted(rest, key=lambda t: -t[0]):
            add(k, g)
    head = 'What lies on the gardens and car parks on garages (tops.py): photo of 2023, laser of 2025'
    (HERE / 'tops.json').write_text('{"about":' + json.dumps(head) + ',"pieces":[\n' + ',\n'.join(json.dumps(o, separators=(',', ':')) for o in out) + '\n]}\n')
    print(len(out), 'pieces', (HERE / 'tops.json').stat().st_size, 'B')


if __name__ == '__main__':
    for step in sys.argv[1:] or ('open', 'label', 'trace'):
        dict(open=opened, label=label, trace=trace)[step]()
