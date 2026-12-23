#!/usr/bin/env python3
"""OSM lawns and parking areas for the parked-car validator -> pipeline/traffic/data/landcover.json (committed: the placement test reads it).

lawn: landuse grass / meadow / forest / flowerbed / allotments / village_green / recreation_ground, leisure park /
garden / playground / pitch / dog_park (outer ways; the grass layer's mask only covers where 3D grass grows,
the Montbenon esplanade lawns are not in it). parking: amenity parking / parking_space (a car there is fine
even inside a park outline). Polygons as flat [x, z, ...] rings in game coordinates.
Run: .venv/bin/python -I pipeline/traffic/build_landcover.py
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'roads'))
from common import ROOT, RAW_OSM, to_local  # noqa: E402

LAWN = {('landuse', v) for v in ('grass', 'meadow', 'forest', 'flowerbed', 'allotments', 'village_green', 'recreation_ground')} | \
       {('leisure', v) for v in ('park', 'garden', 'playground', 'pitch', 'dog_park')}
PARK = {('amenity', 'parking'), ('amenity', 'parking_space')}


def main():
    els = json.load(open(RAW_OSM))['elements']
    nodes = {e['id']: e for e in els if e['type'] == 'node'}
    out = {'lawn': [], 'parking': []}
    for e in els:
        if e['type'] != 'way':
            continue
        t = e.get('tags', {})
        kv = {(k, t[k]) for k in ('landuse', 'leisure', 'amenity') if k in t}
        kind = 'parking' if kv & PARK else 'lawn' if kv & LAWN else None
        if not kind or t.get('parking') in ('underground', 'multi-storey') or t.get('location') == 'underground':
            continue
        geom = e.get('geometry') or [{'lon': nodes[n]['lon'], 'lat': nodes[n]['lat']} for n in e.get('nodes', []) if n in nodes]
        if len(geom) < 4 or e['nodes'][0] != e['nodes'][-1]:
            continue
        xs, zs = to_local([g['lon'] for g in geom], [g['lat'] for g in geom])
        out[kind].append([round(float(v), 1) for p in zip(xs, zs) for v in p])
    path = os.path.join(ROOT, 'pipeline', 'traffic', 'data', 'landcover.json')
    json.dump({'version': 1, 'source': 'OpenStreetMap contributors (ODbL)', **out}, open(path, 'w'), separators=(',', ':'))
    print(json.dumps({k: len(v) for k, v in out.items()}))


if __name__ == '__main__':
    main()
