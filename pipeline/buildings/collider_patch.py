"""Surgical edits of the shipped building colliders (public/data/buildings/footprints.bin.gz).

The shipped collider rings come from an earlier build (they are restored after render-only rebuilds,
see README "keep-colliders"), and a fresh build.py run no longer reproduces them exactly. Spot fixes
therefore edit the shipped ring set directly; every other ring stays byte-identical.

Patches (pipeline/buildings/collider_patches.json, applied in order):
  {"op": "cut", "building": id, "way": osm way id, "at": [x, z], "radius": m, "half": m, "why": "..."}
      cut a corridor (way centreline +- half, flat caps) out of that building's rings, only within
      `radius` of `at`; pieces < 0.3 m2 are dropped, holes are split into simple rings.
      With "ring": [[x, z], ...] instead of way, at, radius and half: everything inside that outline (a forecourt a model builds).
      Optional "under": y keeps the building solid below that height (a deck over a lower part of it).
      Optional "over": y keeps it solid above that height (open ground under a house on columns).
      Optional "stands": 1 when a hand-made house with walls of its own stands in that outline: to the ground it is a house as before
      (pipeline/terrain/start.py). With it "walls": its name in src/world/hero-palud/known.js. The walls of that model (own_walls.mjs) become outlines
      of the building instead of what was cut, after all other patches: whatever is set down beside houses keeps clear of them (w36).
      (Without "walls" where the cut only takes the strip before the real walls: the rest of the outline still shows the house.)
  {"op": "drop", "building": id, "at": [x, z], "maxArea": m2, "why": "..."}
      drop that building's ring containing / nearest to `at` (within 2 m) if it is smaller than maxArea.
  {"op": "add", "building": id, "ring": [[x, z], ...], "why": "..."}
      add a ring (heights of that building's nearest ring): where a way only grazes a facade the wall is drawn
      whole, and the shipped collider had a niche the bike could ride into (build.py logs these as GRAZE).

Idempotent: a ring that the corridor no longer touches (> 0.01 m2) is left untouched.

  .venv/bin/python -I pipeline/buildings/collider_patch.py [--dry]
"""
import gzip, json, os, struct, subprocess, sys
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FP = os.path.join(ROOT, 'public', 'data', 'buildings', 'footprints.bin.gz')
META = os.path.join(ROOT, 'public', 'data', 'buildings', 'meta.json')
ROADS = os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')
OPENINGS = os.path.join(ROOT, 'public', 'data', 'buildings', 'openings.json')
PATCHES = os.path.join(os.path.dirname(__file__), 'collider_patches.json')


def despike(xy, thin=0.08, least=0.3):
    """Takes the tips of spikes off a ring: places where the outline runs out and back on itself (cut corridors leave them; they have no
    area, nothing is drawn there, and the bike hit them: w19, the footbridge through house 741). Returns (ring, how many)."""
    xy, n = list(map(tuple, xy)), 0
    i = 0
    while len(xy) > 4 and i < len(xy):
        (ax, az), (px, pz), (cx, cz) = xy[i - 1], xy[i], xy[(i + 1) % len(xy)]
        ux, uz, vx, vz = px - ax, pz - az, cx - px, cz - pz
        U, V = float(np.hypot(ux, uz)), float(np.hypot(vx, vz))
        if min(U, V) >= least and ux * vx + uz * vz < -0.99 * U * V and min(U, V) * abs(ux * vz - uz * vx) < thin * U * V:
            del xy[i]
            n += 1
            i = max(0, i - 2)
        else:
            i += 1
    return np.array(xy), n


def read_rings(path):
    raw = gzip.open(path).read()
    assert raw[:4] == b'CMF1'
    n, = struct.unpack_from('<I', raw, 4)
    o, out = 8, []
    for _ in range(n):
        i, y0, y1, m = struct.unpack_from('<IffI', raw, o)
        o += 16
        xy = np.frombuffer(raw, '<f4', 2 * m, o).reshape(-1, 2).copy()
        o += 8 * m
        out.append({'id': i, 'y0': y0, 'y1': y1, 'xy': xy, 'raw': raw[o - 16 - 8 * m:o]})
    return out


def pack(r):
    if r.get('raw') is not None:
        return r['raw']
    xy = np.asarray(r['xy'], dtype='<f4')
    return struct.pack('<IffI', r['id'], r['y0'], r['y1'], len(xy)) + xy.tobytes()


def split_holes(p):
    if not p.interiors:
        return [p]
    cx = Polygon(p.interiors[0]).centroid.x
    minx, minz, maxx, maxz = p.bounds
    try:
        parts = split(p, LineString([(cx, minz - 1), (cx, maxz + 1)]))
    except Exception:
        return [Polygon(p.exterior)]
    out = []
    for q in parts.geoms:
        if isinstance(q, Polygon) and q.area > 0.05:
            out.extend(split_holes(q))
    return out


def polys(g):
    if g.is_empty:
        return []
    if isinstance(g, Polygon):
        return [g]
    return [q for q in getattr(g, 'geoms', []) if isinstance(q, Polygon)]


def number(rings, P, at, log):
    """The building a patch means. Canopies, filled-in and new houses come after the surveyed ones: one more or fewer moves their numbers, so
    a patch that is nowhere near its building goes to the one it touches."""
    bid, g = P['building'], Polygon(P['ring']) if 'ring' in P else at
    far = [(Polygon(r['xy']).buffer(0).distance(g), r['id']) for r in rings if np.abs(r['xy'] - [at.x, at.y]).max(1).min() < 60]
    if min((d for d, i in far if i == bid), default=1e9) <= 5 or not far or min(far)[0] > 1:
        return bid
    log.append(f'{bid} -> {min(far)[1]}: the building at {at.x:.0f}, {at.y:.0f}')
    return min(far)[1]


def own_walls(names):
    """Outlines of the walls that hand-made houses bring themselves: {name: [(corners, top)]}."""
    out = subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'own_walls.mjs'), *names], capture_output=True, text=True, check=True).stdout
    return {k: [(np.array(w['ring'], dtype=float), w['y1']) for w in v] for k, v in json.loads(out).items()}


def main():
    dry = '--dry' in sys.argv
    patches = json.load(open(PATCHES))['patches']
    rings = read_rings(FP)
    ways = {w['id']: w for w in json.load(open(ROADS))['ways']}
    # (w19: a wall that was whole when the patch was written may have an opening today, e.g. the covered passage through house 716)
    opened = [o for o in json.load(open(OPENINGS))['openings'] if o['do'] in ('open', 'passage', 'notch', 'clear')]
    log, added = [], 0
    models = own_walls([P['walls'] for P in patches if P.get('walls')])
    same = lambda r, xy: r['xy'].shape == xy.shape and np.abs(r['xy'] - xy).max() < 0.005      # noqa: E731
    foot = {}
    for r in rings:
        foot[r['id']] = min(r['y0'], foot.get(r['id'], 1e9))
    rings = [r for r in rings if not any(same(r, xy) for w in models.values() for xy, _ in w)]      # (those of an earlier run)
    stand = []
    for P in patches:
        at = Point(P['at'] if 'at' in P else np.mean(P['ring'], axis=0))
        bid = number(rings, P, at, log)
        if P['op'] == 'cut':
            w = ways.get(P.get('way'))
            if 'ring' in P:
                corr = Polygon(P['ring'])
            elif w is None:
                log.append(f"skip {P['building']}/{P['way']}: way not in roads.json")
                continue
            else:
                ln = LineString(np.asarray(w['pts']).reshape(-1, 2))
                corr = ln.buffer(P['half'], cap_style='flat').intersection(at.buffer(P['radius']))
            out, cut = [], 0.0
            for r in rings:
                if r['id'] != bid:
                    out.append(r)
                    continue
                poly = Polygon(r['xy']).buffer(0)
                inter = poly.intersection(corr).area
                if inter < 0.01 or r['y1'] <= P.get('under', -1e9) + 0.01 or r['y0'] >= P.get('over', 1e9) - 0.01:
                    out.append(r)
                    continue
                cut += inter
                rest = [(poly.difference(corr), r['y0'], r['y1'])]
                if 'under' in P:
                    rest.append((poly.intersection(corr), r['y0'], P['under']))
                if P.get('over', 1e9) < r['y1']:
                    rest.append((poly.intersection(corr), P['over'], r['y1']))
                for g, y0, y1 in rest:
                    for s in (s for q in polys(g) for s in split_holes(q)):
                        if s.area < (0.6 if 'under' in P or 'over' in P else 0.3):   # (test: no ring under 0.5 m2)
                            continue
                        s = shapely.set_precision(s, 0.001)
                        xy = np.asarray(s.exterior.coords)[:-1]
                        out.append({'id': r['id'], 'y0': y0, 'y1': y1, 'xy': xy, 'raw': None})
            rings = out
            log.append(f"cut {bid} along way {P.get('way', 'none: ring')}: {cut:.2f} m2")
            stand += [(bid, xy, y1, P['walls']) for xy, y1 in models.get(P.get('walls'), [])]
        elif P['op'] == 'drop':
            best = None
            for k, r in enumerate(rings):
                if r['id'] != bid:
                    continue
                poly = Polygon(r['xy'])
                d = poly.distance(at)
                if d < 2.0 and poly.area < P['maxArea'] and (best is None or d < best[0]):
                    best = (d, k, poly.area)
            if best:
                rings.pop(best[1])
                log.append(f"drop {bid} ring of {best[2]:.1f} m2 at {P['at']}")
            else:
                log.append(f"drop {bid} at {P['at']}: nothing (already dropped?)")
        elif P['op'] == 'add':
            ring = Polygon(P['ring'])
            own = [r for r in rings if r['id'] == bid]
            if not own or any(Polygon(r['xy']).buffer(0.02).contains(ring) for r in own):
                log.append(f"add {bid} at {at.x:.0f},{at.y:.0f}: nothing (already there?)")
                continue
            through = [o['way'] for o in opened if o['b'] == bid and Polygon(np.reshape(o['p'], (-1, 2))).buffer(0).intersection(ring).area > 0.5 * ring.area]
            if through:
                log.append(f"add {bid} at {at.x:.0f},{at.y:.0f}: not in the opening of way {through[0]}")
                continue
            near = min(own, key=lambda r: Polygon(r['xy']).distance(at))
            rings.append({'id': bid, 'y0': near['y0'], 'y1': near['y1'], 'xy': np.asarray(ring.exterior.coords)[:-1], 'raw': None})
            added += 1
    for bid, xy, y1, name in stand:
        rings.append({'id': bid, 'y0': foot[bid], 'y1': y1, 'xy': xy, 'raw': None})
        log.append(f'walls of {name}: {len(xy)} corners, {Polygon(xy).area:.0f} m2, to {bid}')
    spikes = 0
    for r in rings:
        xy, n = despike(np.asarray(r['xy'], dtype=float))
        if n:
            r.update(xy=xy, raw=None)
            spikes += n
    log.append(f'{spikes} spikes without area taken off the rings')
    print('\n'.join(log))
    print('rings', len(rings), 'added', added)
    if dry:
        return
    body = b''.join(pack(r) for r in rings)
    data = b'CMF1' + struct.pack('<I', len(rings)) + body
    with open(FP, 'wb') as f:
        f.write(gzip.compress(data, compresslevel=9, mtime=0))
    meta = json.load(open(META))
    meta['colliderRings'] = len(rings)
    meta['footprints']['bytes'] = os.path.getsize(FP)
    meta['totalBytes'] = meta['mesh']['bytes'] + meta['footprints']['bytes']
    meta['colliderPatches'] = len(patches)
    with open(META, 'w') as f:
        json.dump(meta, f, indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
