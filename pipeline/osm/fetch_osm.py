#!/usr/bin/env python3
"""Fetch the OpenStreetMap features the game needs for the Lausanne area.

Tries several Overpass endpoints (query below, `out body geom`), and falls back to the
OSM API /map call over a grid of small tiles if every Overpass server is overloaded.
Output (normalised to Overpass `out geom` JSON): data-raw/osm/osm.json

Usage: python3 pipeline/osm/fetch_osm.py
"""
import json, os, sys, time, urllib.parse, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT_DIR = os.path.join(ROOT, 'data-raw', 'osm')
# WGS84 box = core area (lat 46.5006-46.5278, lon 6.6179-6.6501) plus a margin for context
S, W, N, E = 46.495, 6.605, 46.533, 6.662
UA = 'ca-monte-lausanne-bike-game/0.1 (open-data browser game build)'

QUERY = f"""[out:json][timeout:240][bbox:{S},{W},{N},{E}];
(
  way[highway];
  way[railway]; way[public_transport=platform];
  way[building]; way["building:part"]; relation[building];
  node[natural=tree]; way[natural=tree_row];
  way[natural~"^(wood|scrub|grassland|water|beach|cliff)$"]; relation[natural~"^(wood|water)$"];
  way[landuse]; relation[landuse];
  way[leisure]; relation[leisure];
  way[waterway]; way[man_made~"^(pier|breakwater|bridge)$"]; relation[man_made=bridge];
  way[barrier~"^(wall|retaining_wall|fence|city_wall)$"];
  way[amenity]; node[amenity]; node[tourism]; way[tourism]; node[historic]; way[historic];
  node[highway~"^(street_lamp|traffic_signals|crossing)$"];
  way[place]; node[place];
);
out body geom qt;"""

OVERPASS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
]


def try_overpass():
    data = urllib.parse.urlencode({'data': QUERY}).encode()
    for attempt in range(3):
        for url in OVERPASS:
            try:
                req = urllib.request.Request(url, data=data, headers={'User-Agent': UA})
                with urllib.request.urlopen(req, timeout=300) as r:
                    raw = r.read()
                d = json.loads(raw)
                if d.get('elements'):
                    print('overpass ok', url, len(d['elements']), 'elements')
                    return d
                print('overpass empty/remark', url, d.get('remark'))
            except Exception as ex:  # noqa: BLE001 - try the next server
                print('overpass fail', url, type(ex).__name__, str(ex)[:120])
        time.sleep(20 * (attempt + 1))
    return None


def osm_api_tiles(step=0.008):
    """Fallback: OSM API /map over small tiles, merged and normalised to `out geom` shape."""
    nodes, ways, rels = {}, {}, {}
    lat = S
    while lat < N:
        lon = W
        while lon < E:
            bb = f'{lon:.5f},{lat:.5f},{min(lon + step, E):.5f},{min(lat + step, N):.5f}'
            url = f'https://api.openstreetmap.org/api/0.6/map.json?bbox={bb}'
            for attempt in range(4):
                try:
                    req = urllib.request.Request(url, headers={'User-Agent': UA})
                    with urllib.request.urlopen(req, timeout=180) as r:
                        d = json.load(r)
                    break
                except Exception as ex:  # noqa: BLE001
                    print('api retry', bb, ex)
                    time.sleep(5 * (attempt + 1))
            else:
                raise SystemExit(f'OSM API failed for tile {bb}')
            for el in d['elements']:
                {'node': nodes, 'way': ways, 'relation': rels}[el['type']][el['id']] = el
            print('tile', bb, len(d['elements']))
            time.sleep(1.0)
            lon += step
        lat += step
    out = []
    for n in nodes.values():
        if n.get('tags'):
            out.append(n)
    for w in ways.values():
        geom = [{'lat': nodes[i]['lat'], 'lon': nodes[i]['lon']} for i in w['nodes'] if i in nodes]
        out.append({**w, 'geometry': geom})
    for r in rels.values():
        mem = []
        for m in r.get('members', []):
            m = dict(m)
            if m['type'] == 'way' and m['ref'] in ways:
                m['geometry'] = [{'lat': nodes[i]['lat'], 'lon': nodes[i]['lon']} for i in ways[m['ref']]['nodes'] if i in nodes]
            mem.append(m)
        out.append({**r, 'members': mem})
    return {'version': 0.6, 'generator': 'osm-api-tiles', 'elements': out}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    d = None if '--api' in sys.argv else try_overpass()
    if d is None:
        print('falling back to OSM API tiles')
        d = osm_api_tiles()
    d['bbox'] = [S, W, N, E]
    d['fetched'] = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    path = os.path.join(OUT_DIR, 'osm.json')
    with open(path, 'w') as f:
        json.dump(d, f)
    print('wrote', path, os.path.getsize(path) // 1024, 'KiB', len(d['elements']), 'elements')


if __name__ == '__main__':
    main()
