"""Formal gardens measured by hand (gardens.json): the outlines of the beds, and the hedges and bushes that stand on them."""
import json, pathlib, random
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


def beds(g):
    """-> outlines [(x, z) x 4] of the beds in rows on both sides of each path. A row: from z, to z, depth away from the path (m)."""
    out = []
    for p in g['paths']:
        (ax, az), (bx, bz) = p['axis']
        at = lambda z: ax + (bx - ax) * (z - az) / (bz - az)
        for side, s in (('left', -1), ('right', 1)):
            for z0, z1, depth in p.get(side, []):
                a, b = at(z0) + s * p['half'], at(z1) + s * p['half']
                out.append([(a, z0), (a + s * depth, z0), (b + s * depth, z1), (b, z1)])
    return out


def theatre():
    """The bushes and hedges along the Avenue du Théâtre (theatre.json), in the garden below the cathedral (cite.json) and in the beds of the quay (quai.json), and the hedges along the
    Chemin des Pêcheurs (rhodanie.json), the Avenue Général-Guisan (lakefront.json) and at the Royal Savoy (savoy.json), the flowers of the roundabouts (roundabouts.json) and the hedges round the basins at the Rue du Bugnon (basins.json) and on the Place de la Madeleine (madeleine.json) and in the planters of the Place du Tunnel (tunnel.json), and the hedge of a terrace (greens.json), like plants()."""
    return by_hand('theatre.json') + by_hand('cite.json') + by_hand('quai.json') + by_hand('rhodanie.json') + by_hand('lakefront.json') + by_hand('savoy.json') + by_hand('roundabouts.json') + by_hand('basins.json') + by_hand('madeleine.json') + by_hand('viret.json') + by_hand('tunnel.json') + by_hand('tribunal.json') + by_hand('greens.json')


def by_hand(name):
    g, out = json.loads((HERE / name).read_text()), []
    for h in g['hedges']:
        for (ax, az), (bx, bz) in zip(h['line'][:-1], h['line'][1:]):
            n = max(1, round(np.hypot(bx - ax, bz - az) / 4.5))
            out += [[ax + (bx - ax) * k / n, az + (bz - az) * k / n, ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n, h['h'], h['w'], 0] for k in range(n)]
    for i, (x, z, h, w, *kind) in enumerate(g['shrubs']):
        a = i * 2.4
        out.append([x - .2 * np.cos(a), z - .2 * np.sin(a), x + .2 * np.cos(a), z + .2 * np.sin(a), h, w, *(kind or [2])])
    return out


def plants():
    """-> [x0, z0, x1, z1, height, width, kind] (kind 0 clipped hedge, 1 rose bush, 2 shrub, 3 yew cut to a dome, 4 yellow and red flowers, 5 yellow perennials, 6 pale grasses)"""
    rnd, out = random.Random(5), theatre()
    for g in json.loads((HERE / 'gardens.json').read_text())['gardens']:
        for h in g['hedges']:
            for (ax, az), (bx, bz) in zip(h['line'][:-1], h['line'][1:]):
                n = max(1, round(np.hypot(bx - ax, bz - az) / 4.5))
                for k in range(n):
                    out.append([ax + (bx - ax) * k / n, az + (bz - az) * k / n, ax + (bx - ax) * (k + 1) / n, az + (bz - az) * (k + 1) / n, h['h'], h['w'], 0])
        box, bush = g.get('box'), g.get('bush')
        for q in beds(g):
            m = np.mean(q, 0)
            inner = [tuple(np.add(v, np.sign(np.subtract(m, v)) * box['w'] / 2)) for v in q]
            for a, b in zip(inner, inner[1:] + inner[:1]):
                n = max(1, round(np.hypot(b[0] - a[0], b[1] - a[1]) / 4))
                for k in range(n):
                    p, r = np.add(a, np.subtract(b, a) * k / n), np.add(a, np.subtract(b, a) * (k + 1) / n)
                    out.append([*p, *r, box['h'], box['w'], 0])
            (x0, z0), (x1, _), (x2, z1), (x3, _) = q
            nz, nx = max(1, int((z1 - z0 - .7) / bush['every'])), max(1, int((abs(x1 - x0) - .7) / bush['every']))
            for j in range(nz):
                for i in range(nx):
                    if rnd.random() < .12:
                        continue
                    v, u = (j + .5) / nz * (1 - .7 / (z1 - z0)) + .35 / (z1 - z0), (i + .5) / nx * (1 - .7 / abs(x1 - x0)) + .35 / abs(x1 - x0)
                    x = (x0 + (x1 - x0) * u) * (1 - v) + (x3 + (x2 - x3) * u) * v + rnd.uniform(-.1, .1); z = z0 + (z1 - z0) * v + rnd.uniform(-.1, .1)
                    a = rnd.uniform(0, 6.283); r = .16
                    out.append([x - r * np.cos(a), z - r * np.sin(a), x + r * np.cos(a), z + r * np.sin(a), rnd.uniform(*bush['h']), rnd.uniform(.6, .85), 1])
    return out
