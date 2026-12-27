#!/usr/bin/env python3
"""Sports pitches and running tracks (OSM leisure=pitch / leisure=track) -> public/data/terrain/pitches.json.

    .venv/bin/python pipeline/ground/build_pitches.py                       # pitches.json, from the map, pitch_fixes.py and pitch_colours.json
    .venv/bin/python -W ignore pipeline/ground/pitch_colours.py <photo folder>   # measures pitch_colours.json (only after a change of a place), then build again

Each closed way (or the outer ring of a multipolygon) becomes an oriented rectangle (shapely minimum
rotated rectangle, long axis = u): {c:[x,z], a: angle of u (rad, atan2(uz, ux)), l: half length, w: half
width, t: surface type, m: lines, k: colour}. What the photo and the laser show otherwise than the map: pitch_fixes.py (also where the
ground is larger than the lines). More keys: o: colour of the ground outside a tennis court's lines, q: the lines' own box [du, dv, half length, half width],
i: colour of lines that are not white, r: a disc. Colours are the photo's own values in the sun (sRGB; drawn as pow(rgb / 255, 2.2), as the ground cover's). The ground shader (src/world/terrain/ground-shader.js) paints the surface and
the line markings analytically inside that rectangle (tracks: a stadium oval). Order = paint order:
big first, so an infield pitch is drawn over its track.
Types: 0 natural grass, 1 artificial turf, 2 tartan, 3 clay, 4 hard court (acrylic), 5 asphalt,
6 sand, 7 gravel / boules, 8 a sheet over a sand pit. The type gives the pattern (stripes of mowing, grain), and the colour where none could be measured (KIND).
Lines: 0 none, 1 soccer, 2 tennis, 3 basketball, 4 track, 5 handball, 6 padel, 7 a halfway line only, 8 a square with a cross.
"""
import json, math, pathlib, sys
from pyproj import Transformer
from shapely.geometry import Polygon

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from pitch_fixes import FIX, OWN  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
OSM = json.load(open(ROOT / 'data-raw/osm/osm.json'))['elements']
TR = Transformer.from_crs(4326, 2056, always_xy=True)
OUT = ROOT / 'public/data/terrain/pitches.json'
COLOURS = pathlib.Path(__file__).resolve().parent / 'pitch_colours.json'
# natural grass, turf, tartan, clay, hard court, asphalt, sand, gravel, sheet: the middle of those measured in the sun
KIND = [[121, 126, 87], [110, 139, 96], [172, 103, 89], [174, 123, 89], [132, 146, 117], [150, 149, 149], [190, 170, 140], [201, 197, 186], [109, 137, 147]]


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


def mapped():
    """the rectangles of the map, as they are there"""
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
                        l=round(max(L0, L1) / 2, 2), w=round(min(L0, L1) / 2, 2), t=typ, m=mk))
    return out


def laid(p, f):
    """a pitch of the map as it really lies: `f` from pitch_fixes.py"""
    p = {**p, **{k: f[k] for k in ('c', 'a', 't', 'm') if k in f}}
    (x, z), a = p['c'], p['a']
    r = f.get('rect') or [-p['l'], p['l'], -p['w'], p['w']]
    du, dv, l, w = (r[0] + r[1]) / 2, (r[2] + r[3]) / 2, (r[1] - r[0]) / 2, (r[3] - r[2]) / 2
    p.update(c=[round(x + du * math.cos(a) - dv * math.sin(a), 2), round(z + du * math.sin(a) + dv * math.cos(a), 2)], a=round(math.atan2(math.sin(a), math.cos(a)), 4), l=round(l, 2), w=round(w, 2))
    if 'box' in f:
        b = f['box']
        p['q'] = [round(v, 2) for v in ((b[0] + b[1]) / 2 - du, (b[2] + b[3]) / 2 - dv, (b[1] - b[0]) / 2, (b[3] - b[2]) / 2)]
    if 'ink' in f:
        p['i'] = f['ink']
    if 'round' in f:
        p['r'] = 1
    return p


def pitches():
    out = [laid(p, FIX.get(p['id'], {})) for p in mapped() if not FIX.get(p['id'], {}).get('drop')] + [laid({'id': o['id']}, o) for o in OWN]
    return sorted(out, key=lambda p: -p['l'] * p['w'])


def main():
    seen, out = json.loads(COLOURS.read_text()), pitches()
    more = {**FIX, **{o['id']: o for o in OWN}}
    for p in out:
        f = more.get(p['id'], {})
        m = seen.get(str(f.get('like', p['id'])), {})
        p['k'] = m.get(f.get('only', 'k')) or m.get('k') or KIND[p['t']]
        if p['m'] == 2:
            p['o'] = m.get('o') or p['k']
        if f.get('like') and m.get('o'):
            p['k'] = m['o']
    OUT.write_text(json.dumps({'version': 2, 'source': 'OpenStreetMap contributors (ODbL); colours and places: swisstopo', 'pitches': out}, separators=(',', ':')))
    print(f"{len(out)} pitches -> {OUT.name} ({OUT.stat().st_size} B), colour of their kind only: {[p['id'] for p in out if p['k'] is KIND[p['t']]]}")


if __name__ == '__main__':
    main()
