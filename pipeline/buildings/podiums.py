"""One-storey fronts on the pavement with a terrace or a garden on their roof (w19, report 118).

The laser calls the garden on such a roof "ground", so the game made a terrace with a plain wall out of it (`terrain/tops.json`) and put the shops of the
storey below up there. `podiums.json` says where a wall like that is the front of a house in reality: its line on the pavement, the level of the roof, its look
and its bays (shops, windows, doors, gates, an arch). `build.py` calls build() last, behind all houses, so that no number moves. A front is a strip of house
DEEP thick before the wall of the terrace (which stays, the ground is cut along it), with an outline of its own: signs, shop windows, doors and awnings
find it as they find any other front. README.md, section "Fronts under a terrace".

    .venv/bin/python -W ignore pipeline/buildings/podiums.py        # lists the fronts and their bays"""
import json
import math
import os
import zlib

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'podiums.json')
DEEP = 0.28            # m, from the front back to the face of the terrace's wall
BEFORE = 0.3           # m, from the line of that wall to the front
LEDGE = 0.62           # m, the coping reaches back over that wall
F_FACADE, F_STONE = 1 << 12, 1 << 15
K_WALL, K_STONE = 2, 3
AWNING_TOP = 3.28      # m over the pavement (build.py: 3.2; the grid read here is up to 5 cm off the drawn one)
GLASS = {'supermarket': 0, 'cafe': 1, 'restaurant': 2, 'bakery': 3, 'pharmacy': 4, 'bank': 5, 'shop': 6, 'goods': 7, 'hotel': 8, 'salon': 11, 'books': 13, 'office': 16}


def records():
    return json.load(open(FILE))['fronts']


def looks():
    """The houses behind, as HOUSE_LOOKS of build.py: one for each line (`lines` = the walls of one house of a block, its street front first)."""
    out = []
    for h in json.load(open(FILE))['houses']:
        for i, ln in enumerate(h['lines']):
            out.append({'wall': h['wall'], 'ground': h.get('ground'), 'era': h.get('era', 2), 'line': ln, 'panel': h.get('panel') if i == 0 else None,
                        'balcony': tuple(h['balcony']) if h.get('balcony') and i == 0 else None})
    return out


def split_houses(bi, T, inv, arrays):
    """A row of houses is one wall in swissBUILDINGS3D: cut at the ends of the houses' lines, each part a facade of its own (bays, colour, balconies)."""
    return split_lines([ln for h in json.load(open(FILE))['houses'] if h['b'] == bi for ln in h['lines']], T, inv, arrays)


def split_lines(lines, T, inv, arrays):
    """... at the ends of any lines [[x, z], [x, z]]"""
    for ln in lines:
        for a, b in (ln,):
            a, b = np.array(a), np.array(b)
            L = float(np.hypot(*(b - a)))
            t = (b - a) / L
            nrm = np.array([t[1], -t[0]])
            C = T[:, :, [0, 2]] - a
            u, d = C @ t, C @ nrm
            on = (np.abs(d) < 1.0).all(axis=1) & (np.ptp(d, axis=1) < 0.15) & (u.max(axis=1) > 0.05) & (u.min(axis=1) < L - 0.05)
            if not on.any():
                continue
            keep = []
            for k in np.flatnonzero(on):
                P = [np.eye(3)[i] for i in range(3)]
                for x, sg in ((0.0, 1), (L, -1)):              # what lies past each end stays with the neighbour
                    f = lambda w: sg * (float(w @ u[k]) - x)     # noqa: E731,B023
                    ins, out = [], []
                    for i, v in enumerate(P):
                        w = P[(i + 1) % len(P)]
                        (ins if f(v) >= 0 else out).append(v)
                        if (f(v) >= 0) != (f(w) >= 0):
                            m = v + (w - v) * (f(v) / (f(v) - f(w)))
                            ins.append(m)
                            out.append(m)
                    keep += [(k, np.array([out[0], out[i], out[i + 1]]), False) for i in range(1, len(out) - 1)]
                    P = ins
                keep += [(k, np.array([P[0], P[i], P[i + 1]]), True) for i in range(1, len(P) - 1)]
            src = np.r_[np.flatnonzero(~on), [k for k, _, _ in keep]].astype(int)
            new = np.concatenate([T[~on], np.array([w @ T[k] for k, w, _ in keep])])
            mine = np.r_[np.zeros((~on).sum(), bool), [m for _, _, m in keep]].astype(bool)
            ok = np.linalg.norm(np.cross(new[:, 1] - new[:, 0], new[:, 2] - new[:, 0]), axis=1) > 2e-3
            T, src, mine = new[ok], src[ok], mine[ok]
            inv, arrays = inv[src], [q[src] for q in arrays]
            ids = np.unique(inv[mine])
            to = {int(v): int(inv.max()) + 1 + j for j, v in enumerate(ids)}
            inv = np.where(mine, [to.get(int(v), 0) for v in inv], inv)
    return T, np.unique(inv, return_inverse=True)[1].ravel(), arrays


def panels(T, U, pid, vertical, info, looked, seed):
    """Painted fields between the windows (`panel` of a house: colour, floor -> height within it) as (T, C)."""
    m = Mesh(seed)
    for p, h in looked.items():
        bay = float(int(info['flags'][p]) & 1023) / 100
        if not h.get('panel') or bay <= 0:
            continue
        on = (pid == p) & vertical
        V, Q = T[on].reshape(-1, 3), U[on].reshape(-1) * bay
        i, j = int(np.argmin(Q)), int(np.argmax(Q))
        o, t = V[i][[0, 2]], (V[j] - V[i])[[0, 2]] / max(Q[j] - Q[i], 1e-6)
        a, b = np.array(h['line'], float)
        n = np.array([b[1] - a[1], a[0] - b[0]]) / np.hypot(*(b - a))
        flip = float(np.array([t[1], -t[0]]) @ n) < 0
        n_bays = int(round((Q[j] - Q[i]) / bay))
        for c in h['panel']:
            y0 = float(info['base'][p] + info['plinth'][p] + c['floor'] * info['pitch'][p])
            lo, hi = y0 + c['from'], min(y0 + c['to'], float(info['top'][p]) - 0.25)
            if hi - lo < 0.1:
                continue
            for k in range(n_bays + 1):
                s0, s1 = max(0.12, (k - 0.5) * bay + c.get('gap', 0.92)), min(n_bays * bay - 0.12, (k + 0.5) * bay - c.get('gap', 0.92))
                if s1 - s0 < 0.2:
                    continue
                A, B = (o + t * (s - Q[i]) + n * 0.06 for s in ((s1, s0) if flip else (s0, s1)))
                m.quad([B[0], lo, B[1]], [A[0], lo, A[1]], [A[0], hi, A[1]], [B[0], hi, B[1]], rgb(c['colour']))
    return np.array(m.T, float).reshape(-1, 3, 3), np.array(m.C, float).reshape(-1, 4)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


class Line:
    """A line on the pavement; outwards = (dz, -dx) of its direction, s = metres along it."""

    def __init__(self, pts):
        self.p = np.array(pts, float)
        d = np.diff(self.p, axis=0)
        self.len = np.hypot(d[:, 0], d[:, 1])
        self.t = d / self.len[:, None]
        self.n = np.column_stack([self.t[:, 1], -self.t[:, 0]])
        self.s = np.r_[0, np.cumsum(self.len)]
        self.L = float(self.s[-1])

    def off(self, d):
        """The corners moved out by d (mitred)."""
        out = []
        for i, q in enumerate(self.p):
            a, b = self.n[max(i - 1, 0)], self.n[min(i, len(self.n) - 1)]
            m = a + b
            out.append(q + m * (2 * d / max(float(m @ m), 0.8)))
        return np.array(out)

    def part(self, s):
        return int(min(max(np.searchsorted(self.s, s, side='right') - 1, 0), len(self.len) - 1))

    def at(self, s, d=0.0, i=None):
        i = self.part(s) if i is None else i
        return self.p[i] + self.t[i] * (s - self.s[i]) + self.n[i] * d


class Mesh:
    def __init__(self, seed):
        self.T, self.C, self.U, self.E, self.seed = [], [], [], [], seed

    def tri(self, a, b, c, col, kind=K_WALL, u=(0, 0, 0), e=None):
        self.T.append([a, b, c])
        self.C.append([*np.clip(col, 0, 255), kind << 6 | self.seed])
        self.U.append(u)
        self.E.append(np.zeros((3, 4)) if e is None else e)

    def quad(self, a, b, c, d, col, kind=K_WALL, u=(0, 0, 0, 0), e=None):
        """a b c d: anticlockwise as seen from outside."""
        E = None if e is None else np.asarray(e, float)
        self.tri(a, b, c, col, kind, (u[0], u[1], u[2]), None if e is None else E[[0, 1, 2]])
        self.tri(a, c, d, col, kind, (u[0], u[2], u[3]), None if e is None else E[[0, 2, 3]])

    def prism(self, at, face, d0, d1, col, kind=K_WALL):
        """A convex piece of wall in front of another: corners `face` [(s, y)], anticlockwise from outside, from depth d0 out to d1 (no back)."""
        F, B = [at(s, y, d1) for s, y in face], [at(s, y, d0) for s, y in face]
        for i in range(1, len(F) - 1):
            self.tri(F[0], F[i], F[i + 1], col, kind)
        for i in range(len(F)):
            j = (i + 1) % len(F)
            self.quad(B[i], B[j], F[j], F[i], col, kind)


def face(m, ln, foot, top, base, col, kind, flags, era):
    """The wall itself: with the coordinates of the facade shader (metres along it, metres over the pavement)."""
    for i in range(len(ln.len)):
        a, b = ln.p[i], ln.p[i + 1]
        y0, y1, bs = foot[i], top, base[i]
        z = era * 8192 + min(2047, round((y1 - bs) * 20))
        e = [[y - bs, flags, z, 0] for y in (y0, y0, y1, y1)]
        # outwards = (dz, -dx): seen from there the line runs to the left
        m.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], col, kind, (ln.len[i], 0, 0, ln.len[i]), e)


def band(m, ln, d0, d1, y0, y1, col, back=False):
    """A ledge along the whole front, mitred at the corners."""
    P, Q = ln.off(d0), ln.off(d1)
    v = lambda q, y: [q[0], y, q[1]]         # noqa: E731
    for i in range(len(P) - 1):
        a, b, c, d = P[i], P[i + 1], Q[i], Q[i + 1]
        m.quad(v(d, y0), v(c, y0), v(c, y1), v(d, y1), col)
        m.quad(v(d, y1), v(c, y1), v(a, y1), v(b, y1), col)
        m.quad(v(c, y0), v(d, y0), v(b, y0), v(a, y0), col)
        if back:
            m.quad(v(a, y0), v(b, y0), v(b, y1), v(a, y1), col)
    m.quad(v(P[0], y0), v(P[0], y1), v(Q[0], y1), v(Q[0], y0), col)
    m.quad(v(P[-1], y0), v(Q[-1], y0), v(Q[-1], y1), v(P[-1], y1), col)


def arch(m, ln, b, ground, top, look):
    """A round arch of blocks with a keystone, a dark field under it and a gable that swings up over it."""
    c, half, i = sum(b['s']) / 2, b['w'] / 2, ln.part(sum(b['s']) / 2)
    at = lambda s, y, d: (lambda q: [q[0], y, q[1]])(ln.at(c - s, d, i))        # noqa: E731  (s to the right as seen from outside)
    spring, stone, pale = ground + b['spring'], rgb(look.get('stone', look['wall'])), rgb(look.get('trim', look['wall']))
    tone = lambda k: stone * (0.9 + 0.2 * ((k * 7919 % 13) / 13))             # noqa: E731
    R, n = 0.46, 11
    k = 0
    for sg in (-1, 1):                        # jambs, long and short
        rows = 5
        for j in range(rows):
            y0, y1 = (ground - 0.6 if j == 0 else ground + b['spring'] * j / rows), ground + b['spring'] * (j + 1) / rows
            w = R + (0.12 if j % 2 else 0.0)
            s0, s1 = (half, half + w) if sg > 0 else (-half - w, -half)
            m.prism(at, [(s0, y0), (s1, y0), (s1, y1), (s0, y1)], 0, 0.13 - 0.02 * (j % 2), tone(k))
            k += 1
    on = lambda t, r: (r * math.cos(t), spring + r * math.sin(t))             # noqa: E731
    for j in range(n):
        t0, t1 = math.pi * j / n, math.pi * (j + 1) / n
        r1 = half + R + (0.14 if j == n // 2 else 0.05 * (j % 2))
        m.prism(at, [on(t0, half), on(t0, r1), on(t1, r1), on(t1, half)], 0, 0.24 if j == n // 2 else 0.13, tone(k))
        k += 1
    dark = rgb(b.get('field', '#17181a'))
    for j in range(12):                       # the field over the door
        t0, t1 = math.pi * j / 12, math.pi * (j + 1) / 12
        m.tri(at(0, spring, 0.06), at(*on(t0, half), 0.06), at(*on(t1, half), 0.06), dark)      # (under 5 cm encode.mjs takes it for a wall that is there twice)
    # the gable: level at both ends, a round swing over the arch
    a, crown, low, e = (b['s'][1] - b['s'][0]) / 2, spring + half + R + 0.2, top - b.get('swing', 0.75) - 0.3, 0.2
    high = max(crown, low + 0.3)
    P = []
    for j in range(17):
        s = -a + 2 * a * j / 16
        q = min(1.0, max(0.0, (a * 0.86 - abs(s)) / (a * 0.6)))
        P.append((s, low + (high - low) * q * q * (3 - 2 * q)))
    for (s0, y0), (s1, y1) in zip(P, P[1:]):
        m.prism(at, [(s0, y0), (s1, y1), (s1, y1 + e), (s0, y0 + e)], 0, 0.3, pale)
        m.prism(at, [(s0, y0 + e), (s1, y1 + e), (s1, y1 + e + 0.08), (s0, y0 + e + 0.08)], 0, 0.38, pale * 1.04)
        m.prism(at, [(s0, y0 + e), (s1, y1 + e), (s1, top), (s0, top)], 0, 0.1, pale)                     # the smooth wall over it


def line_of(r):
    """The front: `line` as given, or `wall`: the line of the terrace's wall (walls.json, half a metre thick), the front stands before it."""
    return r['line'] if 'line' in r else [[round(float(v), 2) for v in q] for q in Line(r['wall']).off(BEFORE)]


def bays_of(r, L):
    """The bays of a front: as given, or a row of them (`bay` metres each) with the shops where they stand."""
    if r.get('bays') is not None:
        return r['bays']
    n = max(1, round((L - 0.6) / r.get('bay', 4.6)))
    w = (L - 0.6) / n
    out = [{'s': [round(0.3 + w * k + 0.25, 2), round(0.3 + w * (k + 1) - 0.25, 2)], **r.get('fill', {'what': 'window', 'glass': 'office'})} for k in range(n)]
    for q in r.get('shops', []):
        free = [k for k in range(n) if out[k]['what'] != 'shop']
        k = min(free, key=lambda k: abs(sum(out[k]['s']) / 2 - q['s']))
        out[k] = {'s': out[k]['s'], 'what': 'shop', **{a: v for a, v in q.items() if a != 's'}}
    for q in r.get('doors', []):
        k = min((k for k in range(n) if out[k]['what'] != 'shop'), key=lambda k: abs(sum(out[k]['s']) / 2 - q['s']), default=None)
        if k is not None:
            c = sum(out[k]['s']) / 2
            out[k] = {'what': 'door', 'look': 9, **q, 's': [round(c - q.get('w', 1.3) / 2, 2), round(c + q.get('w', 1.3) / 2, 2)]}
    return out


def build(height, first):
    """[front]: number (from `first` on), mesh (T, C, U, E), outline, heights, awnings and what the later steps read (meta.json `podiums`)."""
    out = []
    for k, r in enumerate(records()):
        ln, look, box = Line(line_of(r)), r['look'], r.get('box', False)
        seed = look.get('seed', zlib.crc32(r['id'].encode()) & 63)
        # the pavement in front: the 2 m grid still climbs to the terrace over the first metre or two (the game cuts it along the wall)
        ground = lambda s: float(height(*np.array([ln.at(s, d) for d in (0.6, 1.2, 1.9, 2.6)]).T).min())      # noqa: E731
        low = []
        for i in range(len(ln.len)):
            low.append(min(ground(s) for s in np.linspace(ln.s[i] + 0.05, ln.s[i + 1] - 0.05, max(2, int(ln.len[i]) + 1))))
        m, wall, trim = Mesh(seed), rgb(look['wall']), rgb(look.get('trim', look['wall']))
        roof, top = r['roof'], r['roof'] + r.get('parapet', 0.15)
        era, stone = look.get('era', 0), bool(look.get('stone'))
        face(m, ln, [g - 1.2 for g in low], top, low, rgb(look['stone']) if stone else wall, K_WALL, F_FACADE | (F_STONE if look.get('courses') else 0), era)
        if look.get('ledge', True):
            band(m, ln, 0.0, 0.13, roof - 0.42, roof - 0.24, trim)
        bays = bays_of(r, ln.L)
        if box:                                # a glazed porch: its own roof, a thin edge, a post at each corner
            band(m, ln, -0.05, 0.1, top - 0.16, top, trim, True)
            v = [[q[0], top - 0.02, q[1]] for q in ln.off(0.02)]
            c = np.mean(v, axis=0).tolist()
            for a, b in zip(v, v[1:] + v[:1]):
                m.tri(c, b, a, rgb(look.get('roof', look['wall'])))
        else:
            band(m, ln, -LEDGE, 0.07, top - 0.14, top, trim, True)
            P, Q = ln.off(-DEEP), ln.p
            for i, sg in ((0, 1), (-1, -1)):   # the ends
                a, b = (P[i], Q[i]) if sg > 0 else (Q[i], P[i])
                y0 = low[i] - 1.2
                m.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], top, a[1]], [b[0], top, b[1]], wall)
        panels, doors, shops, awnings = [], [], [], []
        for b in bays:
            s0, s1 = b['s']
            i = ln.part((s0 + s1) / 2)
            A, B = ln.at(s0, 0, i), ln.at(s1, 0, i)
            g = max(ground(s) for s in np.linspace(s0, s1, 4))
            seg = [round(float(v), 2) for v in (*A, *B)]
            if b['what'] == 'arch':
                arch(m, ln, b, g, top, look)
                c, h = (s0 + s1) / 2, b['w'] / 2
                doors.append([*[round(float(v), 2) for v in (*ln.at(c - h, 0.02, i), *ln.at(c + h, 0.02, i))], b.get('spring', 2.2), b.get('look', 8)])
            elif b['what'] == 'shop':
                shops.append({'name': b['name'], 'seg': seg})
            elif b['what'] == 'window':
                panels.append([*seg, min(b.get('h', 3.0), roof - 0.55 - g), GLASS[b.get('glass', 'office')], b.get('frame', 0)])
            elif b['what'] in ('door', 'gate'):
                doors.append([*seg, b.get('h', 2.3), b.get('look', 9 if b['what'] == 'door' else 0)])
            if b.get('awning') is not None:
                n = max(1, round((s1 - s0) / 3.4))
                for j in range(n):
                    w, q = (s1 - s0) / n, ln.at(s0 + (s1 - s0) * (j + 0.5) / n, 0.02, i)
                    y = max(ground(s0 + (s1 - s0) * (j + f) / n) for f in (0.1, 0.5, 0.9)) + b.get('awning_top', AWNING_TOP)
                    awnings.append((1, b['awning'], float(q[0]), y, float(q[1]), math.atan2(ln.n[i][0], -ln.n[i][1]), w - 0.12))
        for row in r.get('rows', []):          # windows of a storey above the shops: at one level, however the street climbs
            for s0, s1 in row['s']:
                i = ln.part((s0 + s1) / 2)
                panels.append([*[round(float(v), 2) for v in (*ln.at(s0, 0, i), *ln.at(s1, 0, i))], round(row['top'] - row['sill'], 2), GLASS[row.get('glass', 'office')], row.get('frame', 0), row['sill']])
        for b in r.get('boards', []):          # a panel before the wall
            i = ln.part(sum(b['s']) / 2)
            m.prism(lambda s, y, d: (lambda q: [q[0], y, q[1]])(ln.at(-s, d, i)), [(-b['s'][1], b['y'][0]), (-b['s'][0], b['y'][0]), (-b['s'][0], b['y'][1]), (-b['s'][1], b['y'][1])], 0, b.get('out', 0.2), rgb(b['colour']))      # noqa: B023
        T, C = np.array(m.T, float), np.array(m.C, float)
        ring = ln.p if box else np.concatenate([ln.p, ln.off(-DEEP)[::-1]])
        out.append({'bi': first + k, 'T': T, 'C': C, 'U': np.array(m.U, float), 'E': np.array(m.E, float), 'ring': ring, 'low': min(low) - 2.0, 'top': top,
                    'at': ring.mean(axis=0), 'awnings': awnings, 'era': era,
                    'meta': {'id': r['id'], 'b': first + k, 'roof': roof, 'line': line_of(r), 'shops': shops, 'panels': panels, 'doors': doors}})
    return out


LOOKS = looks()
HOUSES = {h_['b'] for h_ in json.load(open(FILE))['houses']}

if __name__ == '__main__':
    for r_ in records():
        L_ = Line(line_of(r_)).L
        print(r_['id'], '%.1f m' % L_, [(b.get('name', b['what']), b['s']) for b in bays_of(r_, L_)])
