"""Surgical edits of the shipped building colliders (public/data/buildings/footprints.bin.gz).

The shipped collider rings come from an earlier build (they are restored after render-only rebuilds,
see README "keep-colliders"), and a fresh build.py run no longer reproduces them exactly. Spot fixes
therefore edit the shipped ring set directly; every other ring stays byte-identical.

Patches (pipeline/buildings/collider_patches.json, applied in order):
  {"op": "cut", "building": id, "way": osm way id, "at": [x, z], "radius": m, "half": m, "why": "..."}
      cut a corridor (way centreline +- half, flat caps) out of that building's rings, only within
      `radius` of `at`; pieces < 0.3 m2 are dropped, holes are split into simple rings.
      Optional "under": y keeps the building solid below that height (a deck over a lower part of it).
  {"op": "drop", "building": id, "at": [x, z], "maxArea": m2, "why": "..."}
      drop that building's ring containing / nearest to `at` (within 2 m) if it is smaller than maxArea.
  {"op": "add", "building": id, "ring": [[x, z], ...], "why": "..."}
      add a ring (heights of that building's nearest ring): where a way only grazes a facade the wall is drawn
      whole, and the shipped collider had a niche the bike could ride into (build.py logs these as GRAZE).

Idempotent: a ring that the corridor no longer touches (> 0.01 m2) is left untouched.

  .venv/bin/python -I pipeline/buildings/collider_patch.py [--dry]
"""
import gzip, json, os, struct, sys
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FP = os.path.join(ROOT, 'public', 'data', 'buildings', 'footprints.bin.gz')
META = os.path.join(ROOT, 'public', 'data', 'buildings', 'meta.json')
ROADS = os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')
PATCHES = os.path.join(os.path.dirname(__file__), 'collider_patches.json')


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


def main():
    dry = '--dry' in sys.argv
    patches = json.load(open(PATCHES))['patches']
    rings = read_rings(FP)
    ways = {w['id']: w for w in json.load(open(ROADS))['ways']}
    log, added = [], 0
    for P in patches:
        bid, at = P['building'], Point(P['at'] if 'at' in P else np.mean(P['ring'], axis=0))
        if P['op'] == 'cut':
            w = ways.get(P['way'])
            if w is None:
                log.append(f"skip {P['building']}/{P['way']}: way not in roads.json")
                continue
            ln = LineString(np.asarray(w['pts']).reshape(-1, 2))
            corr = ln.buffer(P['half'], cap_style='flat').intersection(at.buffer(P['radius']))
            out, cut = [], 0.0
            for r in rings:
                if r['id'] != bid:
                    out.append(r)
                    continue
                poly = Polygon(r['xy']).buffer(0)
                inter = poly.intersection(corr).area
                if inter < 0.01 or r['y1'] <= P.get('under', -1e9) + 0.01:
                    out.append(r)
                    continue
                cut += inter
                rest = [(poly.difference(corr), r['y1'])]
                if 'under' in P:
                    rest.append((poly.intersection(corr), P['under']))
                for g, y1 in rest:
                    for s in (s for q in polys(g) for s in split_holes(q)):
                        if s.area < (0.6 if 'under' in P else 0.3):   # (test: no ring under 0.5 m2)
                            continue
                        s = shapely.set_precision(s, 0.001)
                        xy = np.asarray(s.exterior.coords)[:-1]
                        out.append({'id': r['id'], 'y0': r['y0'], 'y1': y1, 'xy': xy, 'raw': None})
            rings = out
            log.append(f"cut {bid} along way {P['way']}: {cut:.2f} m2")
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
            near = min(own, key=lambda r: Polygon(r['xy']).distance(at))
            rings.append({'id': bid, 'y0': near['y0'], 'y1': near['y1'], 'xy': np.asarray(ring.exterior.coords)[:-1], 'raw': None})
            added += 1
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
        json.dump(meta, f, indent=1)


if __name__ == '__main__':
    main()
