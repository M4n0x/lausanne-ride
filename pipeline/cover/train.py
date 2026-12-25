#!/usr/bin/env python3
"""Learns how grass, loose ground, asphalt and paving look -> pipeline/cover/weights.json

Samples: where the map says what the ground is (areas and ways with a surface). Two models: `open` with the photo and the laser, `under`
with the laser alone (under crowns the photo shows leaves). Squares of 125 m are held back in turn: printed is how well those are told.
"""
import json, os, pathlib, sys
import numpy as np
from scipy import ndimage as ndi

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[1]
WORK = os.environ.get('COVER_WORK', '')
RES, W, H = .25, 10000, 12000
KINDS = ['grass', 'loose', 'asphalt', 'paving']
mm = lambda n: np.memmap(f'{WORK}/{n}.u8', np.uint8, 'r', shape=(H, W))


def features(get):
    """get(name) -> float32 array of a window; -> dict of the model inputs (all windows at once)"""
    g = lambda a, s: ndi.gaussian_filter(a, s)
    top = get('top') / 10
    clear = (top < .35).astype(np.float32)                     # the photo shows the ground here
    w = g(clear, 2.4) + 1e-3
    r, gr, b = (g(get(c) * clear, 2.4) / w for c in 'rgb')     # 0.6 m, crowns and cars left out
    r1, g1, b1 = (g(get(c), .8) for c in 'rgb')
    s, s1 = r + gr + b + 6, r1 + g1 + b1 + 6
    i, i2 = get('int') / 32, g(get('int'), 6) / 32
    ro = np.log(get('rough') + 3)
    lum = np.log(s)
    F = dict(rg=(r - gr) / s * 20, gb=(gr - b) / s * 20, rg1=(r1 - g1) / s1 * 20, gb1=(g1 - b1) / s1 * 20, lum=lum, lum1=np.log(s1), std=np.log(get('std') + 4),
             std2=np.log(g(get('std') * clear, 4) / (g(clear, 4) + 1e-3) + 4), int=i, int2=i2, rough=ro, rough2=g(ro, 4))
    return F, top, w


OPEN = ['rg', 'gb', 'rg1', 'gb1', 'lum', 'lum1', 'std', 'std2', 'int', 'int2', 'rough', 'rough2']
UNDER = ['int', 'int2', 'rough', 'rough2']


def expand(X):
    n = X.shape[-1]
    return np.concatenate([np.ones(X.shape[:-1] + (1,), np.float32), X] + [X[..., k:k + 1] * X[..., k:] for k in range(n)], -1)


def fit(X, y, w, steps=350, lam=2e-4):
    mu, sd = X.mean(0), X.std(0) + 1e-6
    Z = expand((X - mu) / sd).astype(np.float32); Z = np.clip(Z, -12, 12)
    n, k = Z.shape[1], len(KINDS)
    B, m, v = np.zeros((n, k), np.float32), 0, 0
    Y = np.eye(k, dtype=np.float32)[y]; w = (w / w.mean())[:, None]
    for t in range(1, steps + 1):                               # Adam on the whole batch
        P = Z @ B; P = np.exp(P - P.max(1, keepdims=True)); P /= P.sum(1, keepdims=True)
        G = Z.T @ ((P - Y) * w) / len(Z) + lam * B
        m, v = .9 * m + .1 * G, .99 * v + .01 * G * G
        B -= .05 * (m / (1 - .9 ** t)) / (np.sqrt(v / (1 - .99 ** t)) + 1e-8)
    return mu, sd, B


def predict(M, X):
    mu, sd, B = (np.asarray(M[k], np.float32) for k in ('mean', 'std', 'b'))
    P = np.clip(expand((X - mu) / sd), -12, 12) @ B
    P = np.exp(P - P.max(-1, keepdims=True))
    return P / P.sum(-1, keepdims=True)


def samples(rng):
    """-> x, z, kind"""
    osm, drawn, built = mm('osm'), mm('drawn'), mm('built')
    out = []
    from known import CODES, LOOSE, STONES
    o = np.asarray(osm[2::4, 2::4]); b = np.asarray(built[2::4, 2::4]); d = np.asarray(drawn[2::4, 2::4])
    core = ndi.minimum_filter(o, 5) == ndi.maximum_filter(o, 5)              # two metres inside the area
    for k, name, n in ((0, 'grass', 14000), (1, 'loose', 9000), (2, 'asphalt', 7000), (3, 'paving', 4000)):
        m = core & (b == 0) & (o == CODES[name])
        if k == 0: m &= d == 0
        j, i = np.nonzero(m); q = rng.permutation(len(j))[:n]
        out.append(np.c_[i[q] - 1250 + .625, j[q] - 1500 + .625, np.full(len(q), k)])
    count = {1: 0, 2: 0, 3: 0}
    for w in json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']:
        s = w.get('surface'); k = 1 if s in LOOSE else 3 if s in STONES - {'wood', 'paved'} else 2 if s == 'asphalt' else None
        if k is None or w.get('bridge') or w.get('tunnel') or w.get('indoor') or w.get('steps') or w.get('area') or w['kind'] in ('steps', 'platform'): continue
        p = np.array(w['pts']).reshape(-1, 2); L = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        s = np.arange(1, L[-1], 1.5 if k == 1 else 4 if k == 3 else 14); half = max(w['width'] / 2 - .5, .2)
        x, z = np.interp(s, L, p[:, 0]), np.interp(s, L, p[:, 1])
        out.append(np.c_[x + rng.uniform(-1, 1, len(s)) * half * .7, z + rng.uniform(-1, 1, len(s)) * half * .7, np.full(len(s), k)]); count[k] += len(s)
    a = np.concatenate(out); a = a[(abs(a[:, 0]) < 1245) & (abs(a[:, 1]) < 1495)]
    return a


def main():
    sys.path.insert(0, str(HERE))
    rng = np.random.default_rng(3); S = samples(rng)
    u, v = ((S[:, 0] + 1250) / RES).astype(int), ((S[:, 1] + 1500) / RES).astype(int); y = S[:, 2].astype(int)
    T = 500                                                     # 125 m windows
    key = (v // T) * (W // T) + u // T; X = np.zeros((len(S), len(OPEN)), np.float32); top = np.zeros(len(S)); seen = np.zeros(len(S))
    for k in np.unique(key):
        q = np.nonzero(key == k)[0]; a, b = k // (W // T) * T, k % (W // T) * T; e = 24
        a0, a1, b0, b1 = max(a - e, 0), min(a + T + e, H), max(b - e, 0), min(b + T + e, W)
        F, tp, w = features(lambda n: np.array(mm(n)[a0:a1, b0:b1]).astype(np.float32))
        for i, n in enumerate(OPEN): X[q, i] = F[n][v[q] - a0, u[q] - b0]
        top[q] = tp[v[q] - a0, u[q] - b0]; seen[q] = w[v[q] - a0, u[q] - b0]
    # a mapped lawn has bare corners and a mapped park its paths: grass only where the photo or the laser agrees
    good = (y != 0) | (X[:, 0] < -.35) | (X[:, OPEN.index('int')] > 6.6)
    isopen = (top < .35) & (seen > .3)
    print('samples', {k: [int((y == i).sum()), int(((y == i) & isopen & good).sum()), int(((y == i) & (top > 2.5) & good).sum())] for i, k in enumerate(KINDS)})
    out = {'kinds': KINDS, 'source': 'learned from OpenStreetMap surfaces, SWISSIMAGE 2023 and swissSURFACE3D 2025 (c) swisstopo'}
    for name, cols, m in (('open', OPEN, isopen), ('under', UNDER, top > 2.5)):
        q = np.nonzero(m & good)[0]; ci = [OPEN.index(c) for c in cols]; Xq, yq = X[q][:, ci], y[q]
        wt = (1 / np.sqrt(np.bincount(yq, minlength=4) + 1))[yq]; fold = (key[q] * 2654435761 % 2 ** 32 // 7) % 2
        conf = np.zeros((4, 4))
        for f in range(2):
            tr = fold != f; mu, sd, B = fit(Xq[tr], yq[tr], wt[tr], 250)
            P = predict(dict(mean=mu, std=sd, b=B), Xq[~tr]); np.add.at(conf, (yq[~tr], P.argmax(1)), 1)
        print(name, 'rows = truth', KINDS); print((conf / conf.sum(1, keepdims=True) * 100).round().astype(int))
        mu, sd, B = fit(Xq, yq, wt)
        out[name] = dict(inputs=cols, mean=[round(float(a), 5) for a in mu], std=[round(float(a), 5) for a in sd], b=[[round(float(a), 4) for a in r] for r in B])
    (HERE / 'weights.json').write_text(json.dumps(out, separators=(',', ':')))


if __name__ == '__main__':
    main()
