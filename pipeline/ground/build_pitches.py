#!/usr/bin/env python3
"""Sports pitches and running tracks (OSM leisure=pitch / leisure=track) -> public/data/terrain/pitches.json.

Each closed way (or the outer ring of a multipolygon) becomes an oriented rectangle (shapely minimum
rotated rectangle, long axis = u): {c:[x,z], a: angle of u (rad, atan2(uz, ux)), l: half length, w: half
width, t: surface type}. The ground shader (src/world/terrain/ground-shader.js) paints the surface and
the line markings analytically inside that rectangle (tracks: a stadium oval). Order = paint order:
big first, so an infield pitch is drawn over its track.
Types: 0 natural grass, 1 artificial turf, 2 tartan, 3 clay, 4 hard court (acrylic), 5 asphalt,
6 sand, 7 gravel / boules. Sport (markings): 0 none, 1 soccer, 2 tennis, 3 basketball, 4 track, 5 multi.
"""
import json, math, pathlib
from pyproj import Transformer
from shapely.geometry import Polygon

ROOT = pathlib.Path(__file__).resolve().parents[2]
OSM = json.load(open(ROOT / 'data-raw/osm/osm.json'))['elements']
TR = Transformer.from_crs(4326, 2056, always_xy=True)
OUT = ROOT / 'public/data/terrain/pitches.json'


def local(p):
    e, n = TR.transform(p['lon'], p['lat'])
    return e - 2538250, 1151750 - n


def ring(el):
    if el['type'] == 'way':
        g = [local(p) for p in el.get('geometry', [])]
        return g if len(g) >= 4 and g[0] == g[-1] else None
    if el['type'] == 'relation':
        for m in el.get('members', []):
            if m.get('role') == 'outer' and m.get('geometry'):
                g = [local(p) for p in m['geometry']]
                if len(g) >= 4 and g[0] == g[-1]:
                    return g
    return None


SURF = {'grass': 0, 'artificial_turf': 1, 'tartan': 2, 'rubber': 2, 'clay': 3, 'acrylic': 4, 'asphalt': 5,
        'concrete': 5, 'paved': 5, 'sand': 6, 'compacted': 7, 'fine_gravel': 7, 'gravel': 7, 'dirt': 7,
        'pebblestone': 7}


def classify(t):
    sport = (t.get('sport') or '').split(';')[0]
    surf = t.get('surface')
    if t.get('leisure') == 'track' or sport in ('athletics', 'running'):
        mk = 4 if t.get('leisure') == 'track' else 0
        return SURF.get(surf, 2 if mk else 6), mk
    mk = {'soccer': 1, 'tennis': 2, 'basketball': 3, 'multi': 5}.get(sport, 0)
    if surf in SURF:
        return SURF[surf], mk
    default = {'soccer': 0, 'tennis': 3, 'basketball': 5, 'multi': 5, 'beachvolleyball': 6, 'volleyball': 6,
               'boules': 7, 'skateboard': 5, 'table_tennis': 5}.get(sport, 5)
    return default, mk


out = []
for el in OSM:
    t = el.get('tags', {})
    if t.get('leisure') not in ('pitch', 'track') or t.get('indoor') == 'yes' or t.get('location') == 'indoor':
        continue
    if t.get('sport') in ('chess', 'table_tennis') and t.get('leisure') == 'pitch':
        continue  # a table on the ground, not a surface
    g = ring(el)
    if not g or not any(abs(x) <= 1250 and abs(z) <= 1500 for x, z in g):
        continue
    poly = Polygon(g)
    if not poly.is_valid or poly.area < 30:
        continue
    r = list(poly.minimum_rotated_rectangle.exterior.coords)[:4]
    e0, e1 = (r[1][0] - r[0][0], r[1][1] - r[0][1]), (r[2][0] - r[1][0], r[2][1] - r[1][1])
    L0, L1 = math.hypot(*e0), math.hypot(*e1)
    u = e0 if L0 >= L1 else e1
    c = poly.minimum_rotated_rectangle.centroid
    typ, mk = classify(t)
    out.append(dict(id=el['id'], c=[round(c.x, 2), round(c.y, 2)], a=round(math.atan2(u[1], u[0]), 4),
                    l=round(max(L0, L1) / 2, 2), w=round(min(L0, L1) / 2, 2), t=typ, m=mk, area=poly.area))
out.sort(key=lambda p: -p['area'])
for p in out:
    del p['area']
OUT.write_text(json.dumps({'version': 1, 'source': 'OpenStreetMap contributors (ODbL)', 'pitches': out},
                          separators=(',', ':')))
print(f'{len(out)} pitches -> {OUT} ({OUT.stat().st_size} B)')
