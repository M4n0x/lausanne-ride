"""Mapped retaining walls that build.py left out although the laser of 2025 shows their step (w19). build.py joins them to its lists (join()).

    .venv/bin/python -W ignore pipeline/walls/mapped.py <folder with pts.npy, cls.npy, off.npy> <missing.json>      # -> mapped_faces.json

Left out were walls whose mapped line lies up to 1.5 m off, on a way or in the 2 m cell of another level: there the grid shows no step beside
the line. Measured here every metre along the mapped line: the cut across it with the largest step between the ground points 0.1 to 0.75 m on
both sides, kept where at least STATIONS in a row lie on one line (JUMP). `missing.json`: [[way, [[x, z], ...], [[x, z], ...]], ...]:
the mapped line and the places on it that no wall of the game stands beside (only those are measured).
Each line is (x, z, ground at its foot, ground on top), the low side on the right. Reading the file needs no raw data."""
import json
import os
import sys

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mapped_faces.json')
FACES = json.load(open(FILE)) if os.path.exists(FILE) else {}
REACH, STEP, STATIONS, JUMP, SKIP = 1.6, 0.4, 4, 0.5, 3      # m to either side of the mapped line; least step; stations in a row; m between neighbours; stations hidden between two that show it


def join(spots, exact, fine, levels):
    """Adds the walls to the lists of build.py."""
    for name, pts in FACES.items():
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(FACES)
    fine |= set(FACES)


def measure(folder, lines):
    import numpy as np
    X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604
    P, K, O = (np.load(os.path.join(folder, n + '.npy'), mmap_mode='r') for n in ('pts', 'cls', 'off'))

    def ground(x0, x1, z0, z1):
        q = []
        for j in range(max(0, int((z0 - Z0) // C)), min(NZ - 1, int((z1 - Z0) // C)) + 1):
            s = slice(O[j * NX + max(0, int((x0 - X0) // C))], O[j * NX + min(NX - 1, int((x1 - X0) // C)) + 1])
            q.append(np.asarray(P[s])[np.asarray(K[s]) == 2])
        return np.concatenate(q).astype(float)

    def stations(line):
        d = np.diff(line, axis=0); L = np.hypot(*d.T); S = np.r_[0, np.cumsum(L)]
        q = ground(line[:, 0].min() - 3, line[:, 0].max() + 3, line[:, 1].min() - 3, line[:, 1].max() + 3)
        for s in np.arange(0.5, S[-1], 1.0):
            i = min(np.searchsorted(S, s, 'right') - 1, len(L) - 1)
            t = d[i] / L[i]; p = line[i] + t * (s - S[i]); r = q[:, :2] - p
            m = abs(r @ t) < 0.9; v = (t[0] * r[:, 1] - t[1] * r[:, 0])[m]; y = q[m, 2]
            o = np.argsort(v); v, y = v[o], y[o]; best = []
            for c in np.arange(-REACH, REACH + .01, .1):
                a, b = y[np.searchsorted(v, c - .75):np.searchsorted(v, c - .1)], y[np.searchsorted(v, c + .1):np.searchsorted(v, c + .75)]
                if len(a) > 4 and len(b) > 4:
                    best.append((np.median(a) - np.median(b), c, np.median(b), np.median(a)))
            if not best or max(best)[0] < STEP:
                yield None
                continue
            top = max(best)[0]; near = [b for b in best if b[0] > top - .08]; k = near[len(near) // 2]
            yield p + k[1] * np.array([-t[1], t[0]]), k[2], k[3], k[1]
    out = {}
    for way, line, gaps in lines:
        line = np.array(line, float); line = line[np.r_[True, np.hypot(*np.diff(line, axis=0).T) > 0.05]]
        if len(line) < 2 or np.abs(line[:, 0]).max() > 1240 or np.abs(line[:, 1]).max() > 1490:
            continue
        gaps = np.array(gaps, float)
        a, b = ([q if q is None or np.hypot(*(gaps - q[0]).T).min() < 2.0 else None for q in stations(l)] for l in (line, line[::-1]))
        S = max(a, b, key=lambda s: sum(q is not None for q in s))
        runs, now, last = [], [], 0
        for k, q in enumerate(S + [None] * (SKIP + 1)):
            if now and (q is None and k - last > SKIP or q is not None and abs(q[3] - now[-1][3]) > JUMP):
                runs.append(now); now = []
            if q is not None:
                now.append(q); last = k
        n = 0
        for r in runs:
            if len(r) < STATIONS:
                continue
            xz = np.array([q[0] for q in r]); lo, hi = np.array([q[1] for q in r]), np.array([q[2] for q in r])
            soft = lambda v: np.convolve(np.pad(v, 1, 'edge'), [.25, .5, .25], 'valid')
            med = lambda v: np.array([np.median(v[max(0, i - 1):i + 2]) for i in range(len(v))])
            x, z, lo, hi = soft(med(xz[:, 0])), soft(med(xz[:, 1])), soft(med(lo)), soft(med(hi))
            keep, st = {0, len(x) - 1}, [(0, len(x) - 1)]
            Q = np.column_stack([x, z, lo, hi])
            while st:                                          # (the fewest points: 0.12 m in plan, 0.12 m in height)
                i, j = st.pop()
                if j - i > 1:
                    f = np.linspace(0, 1, j - i + 1)[1:-1, None]; e = np.abs(Q[i + 1:j] - Q[i] - (Q[j] - Q[i]) * f).max(1); m = int(e.argmax())
                    if e[m] > .12:
                        keep.add(i + 1 + m); st += [(i, i + 1 + m), (i + 1 + m, j)]
            out[f'osm-{way}' + (f'-{n}' if n else '')] = [[round(float(v), 2) for v in Q[k]] for k in sorted(keep)]
            n += 1
    return out


if __name__ == '__main__':
    faces = measure(sys.argv[1], json.load(open(sys.argv[2])))
    with open(FILE, 'w') as f:
        f.write('{\n' + ',\n'.join(f'"{k}": {json.dumps(v)}' for k, v in faces.items()) + '\n}\n')
    print(len(faces), 'walls')
