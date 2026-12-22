#!/usr/bin/env python3
"""Street objects missing from data-raw/osm: Overpass -> data-raw/props/city.json (cached)."""
import json, pathlib, time, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'data-raw/props/city.json'
B = '(46.495,6.605,46.533,6.662)'
Q = f'''[out:json][timeout:90];
(node["emergency"="fire_hydrant"]{B}; node["highway"~"^(bus_stop|stop|give_way)$"]{B};
 node["public_transport"~"platform|stop_position"]{B}; way["public_transport"="platform"]{B};
 node["barrier"="bollard"]{B}; node["man_made"="flagpole"]{B}; node["traffic_sign"]{B};
 node["vending"]{B}; node["amenity"~"^(post_box|recycling)$"]{B};);
out center;'''
if not OUT.exists():
    for url in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
        try:
            req = urllib.request.Request(url, urllib.parse.urlencode({'data': Q}).encode(), {'User-Agent': 'ca-monte-build/0.1'})
            data = urllib.request.urlopen(req, timeout=120).read()
            json.loads(data)
            OUT.parent.mkdir(parents=True, exist_ok=True)
            OUT.write_bytes(data)
            break
        except Exception as e:
            print(url, e)
            time.sleep(15)
els = json.loads(OUT.read_text())['elements']
import collections
c = collections.Counter()
for e in els:
    t = e.get('tags', {})
    for k in ('emergency', 'highway', 'barrier', 'man_made', 'traffic_sign', 'vending', 'amenity', 'public_transport'):
        if k in t:
            c[f'{k}={t[k]}'] += 1
print(len(els), c.most_common(30))
