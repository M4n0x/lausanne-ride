"""Boats in the berths of Ouchy, one by one, off the aerial photo of 2023 with 10 cm a pixel (w19).
   .venv/bin/python pipeline/boats/berths.py --photo <folder of the SWISSIMAGE tiles>   ->  pipeline/boats/berths.json (a source: build.mjs reads it)

Every row lies along a line: a pontoon of the map or a measured edge of the harbour (pipeline/shore/traced.json). The photo is unrolled along that line,
sheared to the slant of the boats (they lie up to 20 degrees off square, alike over some 30 m), and what is not water is cut into boats of 1.6 to 4.2 m where the
water between them shows best (dynamic programme over the whole row). Per boat: middle, length, beam, heading of the bow (the end that is narrower; where that is
not clear, as most boats of the row), share of blue cover.
"""
import argparse, json, math, os, sys
import numpy as np
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path[:0] = [os.path.join(ROOT, 'tools'), os.path.join(ROOT, 'pipeline', 'shore')]
ST = 0.1                       # m
WINDOW, SLANTS = 24.0, np.arange(-24, 25, 1.0)
W0, W1 = 1.6, 4.2              # m: beam of a boat with what hangs over its side


def rows():
    from shore import TRACED
    osm = {p['id']: p['pts'] for p in json.load(open(f'{ROOT}/data-raw/boats/osm_harbour.json'))['piers']}
    edge = {q['id']: [p[:2] for p in q['pts']] for q in TRACED['quays']} | {m['id']: [p[:2] for p in m['edge']] for m in TRACED['moles']}
    out = []
    for name, i in (('L', 44157283), ('K', 44157284), ('I', 44157285), ('H', 44157286)):
        for side in (1, -1):
            out.append(dict(id=f'pier-{name}-{"w" if side > 0 else "e"}', pts=osm[i], side=side, d0=1.3))
    mole = [p for p in edge['ouchy'] if p[1] > 838 and p[0] < -731]
    out.append(dict(id='breakwater', pts=mole, side=-1, d0=0.2))                       # (the land is on the right of these: the water on the left)
    out.append(dict(id='east-quay', pts=edge['navigation'], side=-1, d0=0.2))
    out.append(dict(id='cgn-west', pts=edge['osches'][1:], side=-1, d0=0.2))
    return out


def unroll(P, pts, side, slant=None):
    p = np.array(pts, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    S = np.arange(0, s[-1], ST)
    q = np.c_[np.interp(S, s, p[:, 0]), np.interp(S, s, p[:, 1])]
    t = np.gradient(np.c_[ndimage.gaussian_filter1d(q[:, 0], 20, mode='nearest'), ndimage.gaussian_filter1d(q[:, 1], 20, mode='nearest')], axis=0)
    t /= np.hypot(*t.T)[:, None]
    n = np.c_[-t[:, 1], t[:, 0]] * side
    a = np.radians(np.zeros(len(S)) if slant is None else slant)[:, None]
    u = n * np.cos(a) + t * np.sin(a)                                                      # the way out along a boat
    d = np.arange(0, 15, ST)
    X, Z = q[:, :1] + u[:, :1] * d, q[:, 1:] + u[:, 1:] * d
    return S, d, X, Z, u, np.asarray(P.at(X, Z)).astype(float)


def things(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    blue = (b > r + 25) & (b > 80) & (b > g + 10)
    m = (c.max(-1) > 105) | blue | ((r > g + 22) & (r > 70))
    return ndimage.binary_opening(ndimage.binary_closing(m, iterations=1), iterations=1), blue


def slants(P, row):
    """The slant of the boats along the row: where the stripes of water between them stand out most."""
    S, d, *_ = unroll(P, row['pts'], row['side'])
    score = []
    for a in SLANTS:
        *_, c = unroll(P, row['pts'], row['side'], np.full(len(S), a))
        m, _ = things(c)
        f = ndimage.gaussian_filter1d(m[:, int((row['d0'] + 1) / ST):int((row['d0'] + 6) / ST)].mean(1), 1.5)
        score.append(ndimage.uniform_filter1d(np.gradient(f) ** 2, int(WINDOW / ST), mode='nearest'))
    score = np.array(score) * (1 - 0.0004 * SLANTS[:, None] ** 2)
    return ndimage.gaussian_filter1d(SLANTS[score.argmax(0)], 40, mode='nearest')


def split(p, gap):
    """Boats as intervals [i, j) of the profile p (share of the first metres that is not water)."""
    n, k0, k1 = len(p), int(W0 / ST), int(W1 / ST)
    c, g = np.r_[0, np.cumsum(p - 0.5)] * ST, np.r_[np.zeros(gap), p, np.zeros(gap)]
    side = np.array([g[i:i + gap].mean() for i in range(n + gap + 1)])                    # side[i]: mean over the gap that ends before i
    best, prev = np.zeros(n + 1), np.full(n + 1, -1)
    for j in range(1, n + 1):
        best[j] = best[j - 1]
        lo, hi = max(0, j - k1), j - k0
        if hi < lo:
            continue
        i = np.arange(lo, hi + 1)
        v = best[np.maximum(0, i - 1)] + (c[j] - c[i]) + 0.9 * (0.75 - side[i]) + 0.9 * (0.75 - side[min(j + gap, n + gap)]) - 0.55
        k = int(v.argmax())
        if v[k] > best[j]:
            best[j], prev[j] = v[k], i[k]
    out, j = [], n
    while j > 0:
        if prev[j] >= 0:
            out.append((int(prev[j]), j)); j = max(0, prev[j] - 1)
        else:
            j -= 1
    return out[::-1]


def detect(P, row):
    a = slants(P, row)
    S, d, X, Z, u, c = unroll(P, row['pts'], row['side'], a)
    m, blue = things(c)
    d0 = int(row['d0'] / ST)
    p = m[:, d0 + 12:d0 + 55].mean(1)
    out = []
    for i, j in split(p, 2):
        q = m[i + 2:j - 2].mean(0)
        on = np.nonzero(q[d0:] > 0.4)[0]
        if len(on) < 30:
            continue
        run = np.split(on, np.nonzero(np.diff(on) > 9)[0] + 1)                            # (up to 0.9 m of shade across a boat)
        run = max(run, key=len) + d0
        k0, k1 = run[0], run[-1] + 1
        L = (k1 - k0) * ST
        if not 3.6 <= L <= 14.5:
            continue
        w = m[max(0, i - 2):j + 2, k0:k1].sum(0) * ST
        near, far = np.median(w[:max(3, int(len(w) * .14))]), np.median(w[-max(3, int(len(w) * .14)):])
        x = m[i:j, k0:k1] * np.arange(i, j)[:, None]
        mid = int(round(x.sum() / max(1, m[i:j, k0:k1].sum())))
        km = min(len(d) - 1, (k0 + k1) // 2)
        out.append(dict(x=X[mid, km], z=Z[mid, km], len=L, beam=float(np.percentile(w, 80)), out=[float(v) for v in u[mid]], gap=(k0 * ST),
                        asym=float(near - far) / (j - i) / ST, blue=float(blue[i + 2:j - 2, k0:k1].mean()), row=row['id']))
    sure = [b['asym'] for b in out if abs(b['asym']) > 0.2]
    most = np.mean([v > 0 for v in sure]) >= 0.5 if sure else False                        # True: the far end is narrower, the bow looks away from the pontoon
    for b in out:
        away = b['asym'] > 0 if abs(b['asym']) > 0.3 else most
        h = b.pop('out')
        b['heading'] = math.atan2(h[0], -h[1]) if away else math.atan2(-h[0], h[1])
        b['away'] = int(away)
    print(row['id'], len(out), 'boats; slant %.0f..%.0f' % (a.min(), a.max()), 'median length %.1f, beam %.1f' % (np.median([b['len'] for b in out]), np.median([b['beam'] for b in out])), 'bow away', round(float(np.mean([b['away'] for b in out])), 2))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--photo', required=True)
    args = ap.parse_args()
    from importlib import import_module
    P = import_module('street-audit').Photo(args.photo)
    boats = [b for row in rows() for b in detect(P, row)]
    for b in boats:
        for k, v in b.items():
            b[k] = round(v, 2) if isinstance(v, float) else v
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'berths.json'), 'w') as f:
        f.write('{"source": "measured on SWISSIMAGE 10 cm (summer 2023), (c) swisstopo; pontoons (c) OpenStreetMap contributors (ODbL); x = E - 2538250, z = 1151750 - N",\n "boats": [\n  '
                + ',\n  '.join(json.dumps(b, separators=(',', ':')) for b in boats) + '\n ]}\n')
    print('total', len(boats))


if __name__ == '__main__':
    main()
