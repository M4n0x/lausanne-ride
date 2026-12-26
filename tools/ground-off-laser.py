"""Places outside houses where the ground the game draws is more than 1 m off the ground points of the laser of 2025, the largest first (w19).

  .venv/bin/python -W ignore tools/ground-off-laser.py <folder with pts.npy (x, z, y) and cls.npy> [number of lines] [--data public/data] [--all]

Per place: square metres, how far the game is over (+) or under (-) the laser, its middle, the nearest named street, a bridge deck if one is near.
Left out by rule: ground swisstopo made up under bridges (points on a grid of 25 cm, laid between the abutments), and bridges, quays and jetties the game
draws on a deck of their own at the laser's height; stairs, ways down to the metro and terraces with levels of their own. Places where the game is right and the laser shows something else (a building pit, a roof filed as
ground) are listed with their reason in pipeline/terrain/off_laser.json and left out as well; --all shows those too. The first run counts the points
(half a minute) and keeps the result in the temporary folder; after that it takes about 10 s."""
import argparse
import gzip
import hashlib
import json
import os
import struct
import subprocess
import tempfile

import numpy as np
import shapely
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
KNOWN = os.path.join(ROOT, 'pipeline', 'terrain', 'off_laser.json')
NX, NZ, X0, Z0 = 2498, 2998, -1249.0, -1499.0      # cells of 1 m, as tools/drawn-ground.mjs writes them
OFF, LEAST, CLEAR = 1.0, 6, 0.8                    # m off; m2 a place has at least; m kept from the houses (their walls stand in the points)
STEP, EVEN = 0.25, 0.97                            # m between made-up points; how alike their places on that grid are (1 = the same)


def laser(folder):
    """The highest thing of each cell among ground and houses, NaN where that is not the ground, or made up, or fewer than three points show it."""
    files = [os.path.join(folder, n) for n in ('pts.npy', 'cls.npy')]
    key = hashlib.md5(repr([(os.path.abspath(f), os.path.getmtime(f)) for f in files]).encode()).hexdigest()[:10]
    keep = os.path.join(tempfile.gettempdir(), f'laser-ground-2-{key}.npy')
    if os.path.exists(keep):
        return np.load(keep)
    P, K = (np.load(f, mmap_mode='r') for f in files)
    top, n, no = np.full(NX * NZ, -np.inf, 'f4'), np.zeros(NX * NZ, 'i4'), np.zeros(NX * NZ, 'i4')
    grid = np.zeros((2, NX * NZ), 'c16')      # per cell, for x and z: the sum of the points' places on a grid of STEP, as angles
    for turn in range(2):
        for a in range(0, len(P), 10_000_000):
            q, k = np.asarray(P[a:a + 10_000_000]), np.asarray(K[a:a + 10_000_000])
            i, j = np.floor(q[:, 0] - X0).astype(int), np.floor(q[:, 1] - Z0).astype(int)
            m = (i >= 0) & (j >= 0) & (i < NX) & (j < NZ) & np.isin(k, (2, 6, 26))
            c, y, k, q = (j * NX + i)[m], q[m, 2], k[m], q[m, :2]
            if not turn:
                np.maximum.at(top, c, y)
                continue
            m = y > top[c] - 0.4
            n += np.bincount(c[m], minlength=len(n))
            no += np.bincount(c[m & (k != 2)], minlength=len(n))
            for g, v in zip(grid, q[m].T.astype(float)):
                a = 2 * np.pi * v / STEP
                g += np.bincount(c[m], np.cos(a), len(n)) + 1j * np.bincount(c[m], np.sin(a), len(n))
    made_up = (np.abs(grid) > EVEN * np.maximum(n, 1)).all(0)
    out = np.where((n >= 3) & (no < 0.2 * n) & ~made_up, top, np.nan).reshape(NZ, NX)
    np.save(keep, out)
    return out


def drawn(data):
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['node', os.path.join(ROOT, 'tools', 'drawn-ground.mjs'), t + '/g.f32', data], check=True, cwd=ROOT)
        return np.fromfile(t + '/g.f32', '<f4').reshape(NZ, NX)


def houses(data):
    b = gzip.open(data + '/buildings/footprints.bin.gz').read()
    out, o = [], 8
    for _ in range(struct.unpack_from('<I', b, 4)[0]):
        c, = struct.unpack_from('<I', b, o + 12)
        out.append(shapely.Polygon(np.frombuffer(b, '<f4', 2 * c, o + 16).reshape(-1, 2)).buffer(0))
        o += 16 + 8 * c
    return out


def decks(data):
    """[(outline, points along it [n, 3])] of what the game draws over the ground: bridges, and the decks and jetties at the lake."""
    out = []
    for d in json.load(open(data + '/roads/bridges.json'))['decks']:
        p = np.array([q if len(q) > 3 else [*q, d['width']] for q in d['pts']], float)      # x, z, y, width
        for a, b in zip(p[:-1], p[1:]):
            u = (b - a)[:2]
            if np.hypot(*u) > 1e-6:
                s = np.array([-u[1], u[0]]) / np.hypot(*u) / 2
                out.append((shapely.MultiPoint([a[:2] + s * a[3], a[:2] - s * a[3], b[:2] - s * b[3], b[:2] + s * b[3]]).convex_hull, np.array([a[:3], b[:3]])))
    shore = json.load(open(data + '/shore/shore.json'))
    for d in shore['decks']:
        a, b = np.array(d['a'], float), np.array(d['b'], float)
        out.append((shapely.LineString([a, b]).buffer(d['w'] / 2, cap_style='flat'), np.array([[*a, shore['lake'] + d['ya']], [*b, shore['lake'] + d['yb']]])))
    return out


def openings(data):
    """[outline] of what is cut out of the ground or stands on it with levels of its own: open stairs, the round one at the Flon, ways down to the metro, terraces beside stairs."""
    s, m = json.load(open(data + '/stairs/stairs.json')), json.load(open(data + '/metro/metro.json'))
    out = [shapely.LineString(np.reshape(f['p'], (-1, 2))).buffer(f['w'] / 2 + 0.5, cap_style='flat') for f in s['flights']]
    out += [shapely.Point(w['x'], w['z']).buffer(w['r'] + 0.5) for w in s['wells']]
    out += [shapely.LineString([w['a'], w['b']]).buffer(w['w'] / 2 + 0.5, cap_style='square') for w in m['stairwells']]
    return out + [shapely.Polygon(np.reshape(t['p'], (-1, 2))).buffer(0.3) for t in s['solids']]


def known(path=KNOWN):
    """[(outline, why)]: `poly`, or everything within `r` m of `at`."""
    return [(shapely.Polygon(p['poly']) if 'poly' in p else shapely.Point(p['at']).buffer(p['r']), p['why']) for p in json.load(open(path))['places']]


def places(ground, top, data, skip=()):
    """(mask, [dict]): the cells that are off, and the places they form, the largest first."""
    off = ndimage.binary_opening(np.abs(ground - top) > OFF, np.ones((2, 2)))      # (NaN is not over OFF)
    j, i = np.nonzero(off)
    at = shapely.points(X0 + i + .5, Z0 + j + .5)
    q = shapely.STRtree(houses(data)).query(at, predicate='dwithin', distance=CLEAR)[0]
    q = np.r_[q, shapely.STRtree([*skip, *openings(data)]).query(at, predicate='intersects')[0]]
    off[j[q], i[q]] = False
    built = decks(data)
    p, q = shapely.STRtree([d[0] for d in built]).query(at, predicate='intersects')
    for k in np.unique(q):
        a, b = built[k][1]
        m = p[q == k]
        u = np.clip(((X0 + i[m] + .5 - a[0]) * (b[0] - a[0]) + (Z0 + j[m] + .5 - a[1]) * (b[1] - a[1])) / ((b[:2] - a[:2]) ** 2).sum(), 0, 1)
        m = m[np.abs(a[2] + u * (b[2] - a[2]) - top[j[m], i[m]]) < OFF]
        off[j[m], i[m]] = False
    named = [(w['name'], shapely.LineString(np.reshape(w['pts'], (-1, 2)))) for w in json.load(open(data + '/roads/roads.json'))['ways']
             if w.get('name') and len(w['pts']) > 3 and not w.get('tunnel')]
    streets = shapely.STRtree([w[1] for w in named])
    bridges = shapely.STRtree([shapely.LineString(np.asarray(d['pts'])[:, :2]) for d in json.load(open(data + '/roads/bridges.json'))['decks'] if len(d['pts']) > 1])
    L, _ = ndimage.label(off, np.ones((3, 3)))
    out = []
    for w, sl in enumerate(ndimage.find_objects(L), 1):
        j, i = np.nonzero(L[sl] == w)
        if len(j) < LEAST:
            continue
        j, i = j + sl[0].start, i + sl[1].start
        d = float(np.median((ground - top)[j, i]))
        p = shapely.Point(X0 + i.mean() + .5, Z0 + j.mean() + .5)
        s = streets.nearest(p)
        out.append(dict(m2=len(j), off=d, x=round(p.x), z=round(p.y), street=named[s][0], far=named[s][1].distance(p),
                        deck=bridges.geometries[bridges.nearest(p)].distance(p), cells=(j, i)))
    return off, sorted(out, key=lambda p: -p['m2'] * min(abs(p['off']), 4))


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('laser')
    a.add_argument('lines', nargs='?', type=int, default=40)
    a.add_argument('--data', default=os.path.join(ROOT, 'public', 'data'))
    a.add_argument('--all', action='store_true')
    a = a.parse_args()
    data = os.path.abspath(a.data)
    off, P = places(drawn(data), laser(a.laser), data, [] if a.all else [k[0] for k in known()])
    print(ndimage.label(off, np.ones((3, 3)))[1], 'places,', int(off.sum()), 'm2;', len(P), f'of {LEAST} m2 or more')
    for p in P[:a.lines]:
        print(f"{p['m2']:5} m2 {p['off']:+5.1f}  ({p['x']}, {p['z']})  {p['street']} {p['far']:.0f} m" + (f", deck {p['deck']:.0f} m" if p['deck'] < 12 else ''))
