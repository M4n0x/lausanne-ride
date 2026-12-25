"""Streets against the aerial photo: does the paint the game draws show there, and where not?

  .venv/bin/python tools/street-audit.py                        how much of every kind of mark the photo shows (about 30 s)
  .venv/bin/python tools/street-audit.py --list 20              the longest stretches of paint on bare asphalt, too
  .venv/bin/python tools/street-audit.py --at 37,-558 out.png   the photo there, and the same with kerbs, pavements and paint drawn over it
                                          (--half 15: half the side of the square, m;  --px 700: its size)
  .venv/bin/python tools/street-audit.py --strips               pale strips in the middle of a street that are no paler than the asphalt beside
                                          them (with --fix: cut from pipeline/roads/street_survey.json)

Photo: SWISSIMAGE 10 cm (swisstopo, open data, https://www.swisstopo.admin.ch/en/orthoimage-swissimage-10), the GeoTIFF tiles as they
come, swissimage-dop10_<year>_<E km>-<N km>_0.1_2056.tif, in data-raw/swissimage10/ (--photo <folder>). Not in the repository.
A mark counts as seen where it is lighter (white) or yellower (yellow) than the asphalt 0.35 m beside it. Shade, trees and vehicles hide paint: only
sunlit asphalt without a trace is `bare`. The photo has its date (now: summer 2023): what was painted later is bare here and still right, see
pipeline/roads/SURVEY.md.
"""
import argparse
import glob
import gzip
import json
import math
import os
import re

import numpy as np
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
E0, N0 = 2538250, 1151750        # x = E - E0, z = N0 - N
COLOUR = ['white', 'yellow', 'blue', 'red']


class Photo:
    """RGB at any (x, z); every tile is read once (0.3 GB each)"""

    def __init__(self, folder):
        self.tiles, self.read = {}, {}
        for p in sorted(glob.glob(os.path.join(folder, 'swissimage-dop10_*.tif'))):
            m = re.search(r'_(\d{4})-(\d{4})_0\.1_', p)
            if m:
                self.tiles[int(m[1]), int(m[2])] = p        # (the newest year last)
        if not self.tiles:
            raise SystemExit(f'no swissimage-dop10_*.tif in {folder}')

    def at(self, x, z):
        E, N = np.asarray(x, float) + E0, N0 - np.asarray(z, float)
        out, e, n = np.full(E.shape + (3,), np.nan, np.float32), np.floor(E / 1000).astype(int), np.floor(N / 1000).astype(int)
        for (te, tn), path in self.tiles.items():
            m = (e == te) & (n == tn)
            if m.any():
                a = self.read.setdefault((te, tn), None)
                if a is None:
                    a = self.read[te, tn] = np.asarray(Image.open(path).convert('RGB'))
                k = a.shape[0] / 1000
                out[m] = a[np.clip(((tn + 1) * 1000 - N[m]) * k, 0, a.shape[0] - 1).astype(int), np.clip((E[m] - te * 1000) * k, 0, a.shape[1] - 1).astype(int)]
        return out


def load(data):
    return json.load(open(os.path.join(data, 'roads.json')))['ways'], json.load(gzip.open(os.path.join(data, 'markings.json.gz')))


def strokes(marks):
    """every painted piece as (kind, colour, width, ax, az, bx, bz, way, m from dash to dash or 0), dash by dash"""
    for colour, width, dash, gap, way, *p in marks['lines']:
        if colour > 1 or width > 1.2:
            continue
        P = np.reshape(p, (-1, 2)).astype(float)
        S = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        kind = 'stop bars' if width > 0.6 else f'{COLOUR[colour]} ' + (f'{dash:g}/{gap:g}' if dash else 'solid')
        for a in np.arange(0, S[-1], dash + gap) if dash else np.arange(0, S[-1], 3.0):
            b = min(S[-1], a + (dash or 3.0))
            if b - a > 0.4:
                yield (kind, colour, width, np.interp(a, S, P[:, 0]), np.interp(a, S, P[:, 1]), np.interp(b, S, P[:, 0]), np.interp(b, S, P[:, 1]), way, dash and dash + gap)
    for ax, az, bx, bz, width, slant, way, *bars in marks.get('zebras', []):
        L = math.hypot(bx - ax, bz - az)
        ux, uz = (bx - ax) / L, (bz - az) / L
        for m in (np.array(bars[0]) / 100 if bars and bars[0] else np.arange(0.5, L, 1.0)):
            h = width / 2 - 0.3
            yield ('crossing stripes', 1, 0.5, ax + ux * (m - slant * h) + uz * h, az + uz * (m - slant * h) - ux * h,
                   ax + ux * (m + slant * h) - uz * h, az + uz * (m + slant * h) + ux * h, way, 0)


def audit(photo, marks, name, listed):
    Q = list(strokes(marks))
    f = (np.arange(7) + 0.5) / 7
    a = np.array([q[3:7] for q in Q])
    d = a[:, 2:] - a[:, :2]
    L = np.hypot(*d.T)
    u = d / L[:, None]
    X, Z = a[:, :1] + d[:, :1] * f, a[:, 1:2] + d[:, 1:] * f
    side = np.array([q[2] for q in Q])[:, None] / 2 + 0.35
    yellow = np.array([q[1] == 1 for q in Q])[:, None]
    tone = lambda v: np.where(yellow, v[..., 0] / 2 + v[..., 1] / 2 - v[..., 2], v.mean(-1))       # noqa: E731
    # the photo lies within 0.2 m, and a real line need not begin where the drawn one does: the nearest dash counts
    period = np.array([q[8] for q in Q])[:, None]

    def look(across, along):
        """per piece: the paint against both sides of it, and those sides"""
        def row(o):
            x, z = X + u[:, :1] * period * along - u[:, 1:] * o, Z + u[:, 1:] * period * along + u[:, :1] * o
            return photo.at(x, z)
        c, l, r = row(0 * side + across), row(across - side), row(across + side)
        return np.median(tone(c) - np.maximum(tone(l), tone(r)), axis=1), l, r

    step, l, r = look(0.0, 0.0)
    for along in (0.0, -0.25, 0.25, 0.5):
        for across in (-0.2, -0.1, 0.0, 0.1, 0.2):
            step = np.fmax(step, look(across, along)[0])
    ground = np.median((l.mean(-1) + r.mean(-1)) / 2, axis=1)
    green = np.median((2 * l[..., 1] - l[..., 0] - l[..., 2] + 2 * r[..., 1] - r[..., 0] - r[..., 2]) / 2, axis=1)
    uneven = np.median(np.abs(l.mean(-1) - r.mean(-1)), axis=1)
    seen = step > np.where(yellow[:, 0], 9, 7)
    known = np.isfinite(step)
    bare = known & ~seen & (ground > 75) & (ground < 175) & (green < 18) & (uneven < 14) & (step < 4)
    print(f'{"":18}{"m drawn":>9}{"seen":>7}{"hidden":>8}{"bare":>7}')
    for k in sorted({q[0] for q in Q}):
        m = np.array([q[0] == k for q in Q]) & known
        t = L[m].sum()
        if t > 100:
            print(f'{k:18}{t:9.0f}{100 * L[m & seen].sum() / t:6.0f}%{100 * L[m & ~seen & ~bare].sum() / t:7.0f}%{100 * L[m & bare].sum() / t:6.0f}%')
    runs, last = [], None
    for i in np.flatnonzero(bare):          # (strokes of one line follow each other)
        q = Q[i]
        if last is not None and q[7] == Q[last][7] and q[0] == Q[last][0] and math.hypot(q[3] - Q[last][5], q[4] - Q[last][6]) < 8:
            runs[-1][0] += L[i]
        else:
            runs.append([L[i], q])
        last = i
    for m, q in sorted(runs, key=lambda v: -v[0])[:listed]:
        print(f'{m:6.0f} m {q[0]:17} from {q[3]:.0f},{q[4]:.0f}  {name.get(q[7], "")}')


def picture(photo, ways, marks, x, z, half, px, out):
    g = (np.arange(px) + 0.5) / px * 2 * half - half
    img = np.nan_to_num(photo.at(*np.broadcast_arrays(x + g[None], z + g[:, None]))).astype(np.uint8)
    a, b = Image.fromarray(img), Image.fromarray(img)
    d, at = ImageDraw.Draw(b), lambda P: [((p[0] - x + half) * px / 2 / half, (p[1] - z + half) * px / 2 / half) for p in P]
    for w in ways:
        if not w.get('e'):
            continue
        P, e = np.reshape(w['pts'], (-1, 2)).astype(float), np.reshape(w['e'], (-1, 5)) / [10, 100, 100, 100, 100]
        S = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        if np.hypot(P[:, 0] - x, P[:, 1] - z).min() > half * 1.5 + 60:
            continue
        s = np.unique(np.r_[np.arange(0, S[-1], 1.0), S[-1]])
        c = np.c_[np.interp(s, S, P[:, 0]), np.interp(s, S, P[:, 1])]
        t = np.gradient(c, axis=0)
        t /= np.hypot(*t.T)[:, None] + 1e-9
        row = np.clip(np.searchsorted(e[:, 0], s, side='right') - 1, 0, len(e) - 1)
        for k, sg in ((1, -1), (2, 1)):
            edge, pave = np.interp(s, e[:, 0], e[:, k]), e[row, k + 2]
            side = lambda o: c + np.c_[-t[:, 1], t[:, 0]] * (sg * o)[:, None]        # noqa: E731, B023
            d.line(at(side(edge)), fill=(255, 60, 60), width=2)
            for i in np.flatnonzero(pave > 0.3):
                d.point(at(side(edge + pave)[i:i + 1]), fill=(90, 220, 255))
    for q in strokes(marks):
        d.line(at([q[3:5], q[5:7]]), fill=(255, 0, 255) if q[1] else (0, 255, 120), width=max(1, round(q[2] * px / 2 / half / 3)))
    both = Image.new('RGB', (2 * px + 4, px))
    both.paste(a, (0, 0)), both.paste(b, (px + 4, 0))
    both.save(out)
    print(out, '| red kerb, blue back of the pavement, magenta yellow paint, green white paint')


FLAT = 0.08      # a strip this little lighter or darker than the asphalt on both sides, in the sun, is asphalt
SUN = 95         # asphalt darker than this lies in the shade: nothing to see there


def bare_ends(photo, strips):
    """Paved strips in the middle of a street [way, colour, x, z left, x, z right, ...]: what lies at their ends (or all along) and does not show on the
    photo is no strip but asphalt, found where a refuge or a crossing begins (w19: beige patches before the arch of the Avenue d'Ouchy)."""
    out, cut = [], []
    for way, colour, *p in strips:
        q = np.array(p).reshape(-1, 4)
        flat = []
        for k in range(len(q)):
            j = k + 1 if k + 1 < len(q) else k - 1              # the piece that begins (at the end: ends) here
            f, g = np.meshgrid(np.linspace(0.05, 0.95, 24), np.linspace(0.15, 0.85, 6))
            l, r = (q[k, None, a:b] + (q[j, None, a:b] - q[k, None, a:b]) * f.ravel()[:, None] for a, b in ((0, 2), (2, 4)))
            n = (r - l) / np.maximum(np.hypot(*(r - l).T), 1e-6)[:, None]
            at = lambda w: np.asarray(photo.at(w[:, 0], w[:, 1]), float).mean(-1)
            inner, beside = at(l + (r - l) * g.ravel()[:, None]), np.concatenate([at(e) for e in (l - n * 0.6, l - n * 1.2, r + n * 0.6, r + n * 1.2)])
            if np.isnan(inner).all() or np.isnan(beside).all():
                flat.append(False)
                continue
            a, b = np.nanmedian(inner), np.nanmedian(beside)
            flat.append(colour == 4 and b > SUN and abs(a / b - 1) < FLAT)
        a, b = 0, len(q)
        while a < b and flat[a]:
            a += 1
        while b > a and flat[b - 1]:
            b -= 1
        if (a, b) != (0, len(q)):
            cut.append((way, len(q), a, len(q) - b, [round(v, 1) for v in q[0, :2]]))
        if b - a > 1:
            out.append([way, colour, *p[a * 4:b * 4]] if (a, b) != (0, len(q)) else [way, colour, *p])
    return out, cut


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('out', nargs='?', default='street.png')
    ap.add_argument('--at')
    ap.add_argument('--half', type=float, default=15)
    ap.add_argument('--px', type=int, default=700)
    ap.add_argument('--list', type=int, default=0)
    ap.add_argument('--photo', default=os.path.join(ROOT, 'data-raw', 'swissimage10'))
    ap.add_argument('--data', default=os.path.join(ROOT, 'public', 'data', 'roads'), help='roads.json and markings.json.gz of another build')
    ap.add_argument('--strips', action='store_true')
    ap.add_argument('--fix', action='store_true')
    o = ap.parse_args()
    if o.strips:
        path = os.path.join(ROOT, 'pipeline', 'roads', 'street_survey.json')
        d = json.load(open(path))
        kept, cut = bare_ends(Photo(o.photo), d['strips'])
        for way, n, a, b, at in cut:
            print(f'way {way} at {at}: {a} + {b} of {n} places are plain asphalt')
        if o.fix and cut:
            d['strips'] = kept
            with open(path, 'w') as f:
                json.dump(d, f, separators=(',', ':'))
        return
    ways, marks = load(o.data)
    photo = Photo(o.photo)
    if o.at:
        picture(photo, ways, marks, *(float(v) for v in o.at.split(',')), o.half, o.px, o.out)
    else:
        audit(photo, marks, {w['id']: w['name'] or w['kind'] for w in ways}, o.list)


if __name__ == '__main__':
    main()
