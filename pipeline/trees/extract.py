#!/usr/bin/env python3
"""OSM -> local-frame vegetation inputs (data-raw/trees/local.json) for build.mjs."""
import json, pathlib
from pyproj import Transformer
from shapely.geometry import Polygon, LineString
from shapely.ops import unary_union, polygonize

ROOT = pathlib.Path(__file__).resolve().parents[2]
TR = Transformer.from_crs(4326, 2056, always_xy=True)

def local(geom):
    e, n = TR.transform([p['lon'] for p in geom], [p['lat'] for p in geom])
    return [(round(a - 2538250, 2), round(1151750 - b, 2)) for a, b in zip(e, n)]

def area_kind(t):
    if t.get('natural') == 'wood' or t.get('landuse') == 'forest': return 'wood'
    if t.get('natural') == 'scrub': return 'scrub'
    if t.get('leisure') == 'park': return 'park'
    if t.get('leisure') == 'garden': return 'garden'
    if t.get('landuse') == 'cemetery': return 'cemetery'
    if t.get('landuse') == 'grass': return 'grass'
    if (t.get('leisure') in ('pitch', 'swimming_pool', 'playground', 'track') or t.get('amenity') == 'parking'
            or t.get('natural') == 'water'): return 'exclude'
    return None

def rings(el):
    if el['type'] == 'way':
        g = el.get('geometry') or []
        if len(g) < 4 or g[0] != g[-1]: return []
        return [Polygon(local(g))]
    out = {}
    for role in ('outer', 'inner'):
        lines = [LineString(local(m['geometry'])) for m in el.get('members', [])
                 if m.get('role') == role and len(m.get('geometry') or []) > 1]
        out[role] = list(polygonize(unary_union(lines))) if lines else []
    if not out['outer']: return []
    g = unary_union(out['outer'])
    if out['inner']: g = g.difference(unary_union(out['inner']))
    return list(getattr(g, 'geoms', [g]))

def main():
    els = json.loads((ROOT / 'data-raw/osm/osm.json').read_text())['elements']
    res = {'trees': [], 'rows': [], 'areas': [], 'rails': [], 'parking': []}
    for el in els:
        t = el.get('tags') or {}
        if el['type'] == 'node':
            if t.get('natural') == 'tree':
                (x, z), = local([el])
                res['trees'].append({'x': x, 'z': z, 'tags': {k: t[k] for k in
                    ('genus', 'species', 'leaf_type', 'height', 'diameter_crown') if k in t}})
            continue
        if el['type'] == 'way' and t.get('natural') == 'tree_row':
            res['rows'].append({'pts': local(el['geometry']), 'leaf_type': t.get('leaf_type')})
            continue
        if el['type'] == 'way' and t.get('railway') in ('rail', 'tram', 'light_rail', 'narrow_gauge', 'funicular', 'subway') \
                and not t.get('tunnel'):
            res['rails'].append(local(el['geometry']))
            continue
        if t.get('amenity') == 'parking' and t.get('parking') not in ('underground', 'multi-storey'):
            res['parking'] += [[list(c) for c in p.exterior.coords] for p in rings(el)]
        kind = area_kind(t)
        if not kind: continue
        for p in rings(el):
            p = p if p.is_valid else p.buffer(0)
            for q in getattr(p, 'geoms', [p]):
                if q.is_empty or q.area < 20: continue
                res['areas'].append({'kind': kind, 'id': el['id'], 'rings':
                    [[list(c) for c in r.coords] for r in (q.exterior, *q.interiors)]})
    out = ROOT / 'data-raw/trees/local.json'
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(res, separators=(',', ':')))
    print({k: len(v) for k, v in res.items()})

if __name__ == '__main__':
    main()
