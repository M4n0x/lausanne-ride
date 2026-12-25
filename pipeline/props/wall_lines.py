#!/usr/bin/env python3
"""Where the mapped walls really stand, from the laser points of 2025 -> wall_lines.json (measured; only when the map or the survey is new).

    .venv/bin/python -W ignore pipeline/props/wall_lines.py <osm.json> <folder with pts.npy, cls.npy, off.npy>

Free-standing walls are in no class of the survey, but the ground under one is not seen: a strip WIDE without ground points along the line, with
ground on both sides. Such a strip lies beside 49 % of the pieces of mapped walls, and along 8 % of lines laid 5 m beside them. So one station
says little, a row of them says where the wall stands: the line moves by the median of the stations within SPAN m (at least LEAST of them).
A fence leaves no such strip (28 %): fences keep their mapped line.
  "<way>": {"p": [[x, z], ...] the line moved, only where it moved by 0.15 m or more, "no": [[x, z], ...] places with ground points right across the line for GONE m}"""
import json
import os
import sys

import numpy as np
from pyproj import Transformer

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wall_lines.json')
WIDE, REACH, HALF = 0.3, 1.3, 1.2      # m: the strip; how far beside the line it is looked for; half a station
SPAN, LEAST, GONE = 5.0, 4, 8          # m to either side; stations; m
X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604


def main(osm, folder):
    P, K, O = (np.load(os.path.join(folder, n + '.npy'), mmap_mode='r') for n in ('pts', 'cls', 'off'))
    tr = Transformer.from_crs(4326, 2056, always_xy=True)

    def ground(a, b):
        q = []
        for j in range(max(0, int((a[1] - Z0) // C)), min(NZ - 1, int((b[1] - Z0) // C)) + 1):
            s = slice(O[j * NX + max(0, int((a[0] - X0) // C))], O[j * NX + min(NX - 1, int((b[0] - X0) // C)) + 1])
            q.append(np.asarray(P[s])[np.asarray(K[s]) == 2][:, :2])
        return np.concatenate(q).astype(float)
    out, m = {}, [0, 0, 0]
    e = np.arange(-REACH, REACH + .01, .1)
    for w in json.load(open(osm))['elements']:
        t = w.get('tags', {})
        if w['type'] != 'way' or t.get('barrier') not in ('wall', 'city_wall') or t.get('wall') == 'retaining_wall' or not w.get('geometry'):
            continue
        E, N = tr.transform([p['lon'] for p in w['geometry']], [p['lat'] for p in w['geometry']])
        line = np.column_stack([np.array(E) - 2538250, 1151750 - np.array(N)])
        line = line[np.r_[True, np.hypot(*np.diff(line, axis=0).T) > 0.05]]
        if len(line) < 2 or np.abs(line[:, 0]).max() > 1240 or np.abs(line[:, 1]).max() > 1490:
            continue
        d = np.diff(line, axis=0); L = np.hypot(*d.T); S = np.r_[0, np.cumsum(L)]
        at = np.unique(np.r_[np.arange(0, S[-1], 1.0), S]); q = ground(line.min(0) - 4, line.max(0) + 4)
        i = np.clip(np.searchsorted(S, at, 'right') - 1, 0, len(L) - 1); u = d[i] / L[i][:, None]; X = line[i] + u * (at - S[i])[:, None]
        off, no = np.full(len(at), np.nan), np.zeros(len(at), bool)
        for k in range(len(at)):
            r = q - X[k]; v = np.sort((u[k][0] * r[:, 1] - u[k][1] * r[:, 0])[abs(r @ u[k]) < HALF])
            beside = min(np.sum((v > -2.2) & (v < 0)), np.sum((v > 0) & (v < 2.2))) / 2.2 * WIDE
            if beside < 4:
                continue
            n = np.searchsorted(v, e + WIDE / 2) - np.searchsorted(v, e - WIDE / 2)
            if n.min() <= 0.2 * beside:
                c = e[n <= 0.2 * beside]; off[k] = c[abs(c).argmin()] if abs(c).min() > .05 else 0.0
            elif n.min() > 0.45 * beside:
                no[k] = True
        move = np.zeros(len(at))
        for k in range(len(at)):                           # (stations of the same straight piece only: past a corner the offset is another)
            o = off[(abs(at - at[k]) < SPAN) & (u @ u[k] > 0.9)]; o = o[~np.isnan(o)]
            if len(o) >= LEAST and np.percentile(abs(o - np.median(o)), 60) < 0.25:
                move[k] = np.median(o)
        move = np.convolve(np.pad(move, 2, 'edge'), np.ones(5) / 5, 'valid')
        rec = {}
        if (abs(move) >= .15).any():
            Y = X + move[:, None] * np.column_stack([-u[:, 1], u[:, 0]])
            keep, st = {0, len(Y) - 1}, [(0, len(Y) - 1)]
            while st:
                a, b = st.pop()
                if b - a > 1:
                    g = np.abs(Y[a + 1:b] - Y[a] - (Y[b] - Y[a]) * ((at[a + 1:b] - at[a]) / (at[b] - at[a]))[:, None]).max(1); c = int(g.argmax())
                    if g[c] > .08:
                        keep.add(a + 1 + c); st += [(a, a + 1 + c), (a + 1 + c, b)]
            rec['p'] = [[round(float(v), 2) for v in Y[k]] for k in sorted(keep)]
            m[0] += float((abs(move) >= .15).sum())
        run = np.r_[0, np.flatnonzero(np.diff(no.astype(int))) + 1, len(no)]
        gone = [k for a, b in zip(run, run[1:]) if no[a] and at[b - 1] - at[a] >= GONE for k in range(a, b, 1)]
        if gone:
            rec['no'] = [[round(float(v), 1) for v in X[k]] for k in gone]; m[1] += len(gone)
        m[2] += S[-1]
        if rec:
            out[str(w['id'])] = rec
    with open(OUT, 'w') as f:
        f.write('{\n' + ',\n'.join(f'"{k}": {json.dumps(v, separators=(",", ":"))}' for k, v in out.items()) + '\n}\n')
    print(f'{len(out)} walls; {m[0]:.0f} m of {m[2]:.0f} m moved by 0.15 m or more, {m[1]} m not there')


if __name__ == '__main__':
    main(*sys.argv[1:3])
