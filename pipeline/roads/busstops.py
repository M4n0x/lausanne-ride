#!/usr/bin/env python3
"""Bus stops for the road markings (Wave 5): OSM highway=bus_stop / public_transport=platform nodes.

The main OSM extract (data-raw/osm/osm.json) only has ways, so this fetches the stop nodes once from
Overpass (cached in data-raw/roads-real/busstops.osm.json) and writes public/data/roads/busstops.json:
  { "version": 1, "stops": [[x, z], ...] }   local frame (x east, z south), 0.1 m
The render side (src/world/roads/build.js) snaps each stop to the nearest carriageway edge and paints
the Swiss yellow zigzag there.

    python3 pipeline/roads/busstops.py
"""
import json
import os
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
import older  # noqa: E402
from common import BOUNDS, OUT, ROOT, to_local  # noqa: E402

RAW = os.path.join(ROOT, 'data-raw', 'roads-real', 'busstops.osm.json')
UA = 'ca-monte-build/0.1'
ENDPOINTS = ('https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter')


def bbox():
    from pyproj import Transformer
    t = Transformer.from_crs('EPSG:2056', 'EPSG:4326', always_xy=True)
    from common import ORIGIN_E, ORIGIN_N
    lon0, lat0 = t.transform(ORIGIN_E + BOUNDS['xMin'] - 50, ORIGIN_N - BOUNDS['zMax'] - 50)
    lon1, lat1 = t.transform(ORIGIN_E + BOUNDS['xMax'] + 50, ORIGIN_N - BOUNDS['zMin'] + 50)
    return min(lat0, lat1), min(lon0, lon1), max(lat0, lat1), max(lon0, lon1)


def fetch():
    if os.path.exists(RAW):
        return json.load(open(RAW))
    s, w, n, e = bbox()
    q = (f'[out:json][timeout:60];(node["highway"="bus_stop"]({s},{w},{n},{e});'
         f'node["public_transport"="platform"]["bus"="yes"]({s},{w},{n},{e}););out body;')
    for ep in ENDPOINTS:
        try:
            req = urllib.request.Request(ep, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                data = json.load(r)
            os.makedirs(os.path.dirname(RAW), exist_ok=True)
            json.dump(data, open(RAW, 'w'))
            return data
        except Exception as ex:  # try the next mirror
            print('overpass', ep, ex, file=sys.stderr)
    raise SystemExit('overpass failed')


def main():
    data = fetch()
    nodes = {e['id']: e for e in older.nodes(data['elements']) if e['type'] == 'node'}
    lons = [e['lon'] for e in nodes.values()]
    lats = [e['lat'] for e in nodes.values()]
    xs, zs = to_local(lons, lats)
    stops, seen = [], set()
    for x, z in zip(xs, zs):
        if not (BOUNDS['xMin'] <= x <= BOUNDS['xMax'] and BOUNDS['zMin'] <= z <= BOUNDS['zMax']):
            continue
        k = (round(x / 3), round(z / 3))  # stop + platform node of the same stop
        if k in seen:
            continue
        seen.add(k)
        stops.append([round(float(x), 1), round(float(z), 1)])
    json.dump({'version': 1, 'source': 'OpenStreetMap contributors (ODbL)', 'stops': stops},
              open(os.path.join(OUT, 'busstops.json'), 'w'), separators=(',', ':'))
    print(f'{len(stops)} bus stops')


if __name__ == '__main__':
    main()
