#!/usr/bin/env python3
"""Build public/data/landmarks/landmarks.json from OSM / Overture positions and the game heightfield.

    .venv/bin/python pipeline/landmarks/build.py
"""
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[2]
TO_LV95 = Transformer.from_crs(4326, 2056, always_xy=True)

# (id, name, source, radius, label height above ground, blurb)
# source: ('osm', way/node id) | ('overture', primary name) | ('at', x, z) for places without a single feature.
L = [
    ('cathedrale', 'Cathédrale de Lausanne', ('overture', 'Cathédrale de Lausanne'), 80, 80,
     'The Gothic cathedral, consecrated in 1275, still has a night watch calling the hours from its tower.'),
    ('chateau-saint-maire', 'Château Saint-Maire', ('osm', 53158012), 60, 45,
     "Once the bishops' castle, this square stronghold is now the seat of the cantonal government."),
    ('escaliers-du-marche', 'Escaliers du Marché', ('osm', 23395578), 35, 28,
     'A much-loved old stairway, partly roofed in wood, climbing from the market towards the cathedral.'),
    ('palud', 'Place de la Palud', ('osm', 140773248), 40, 35,
     'The old market square, with the Town Hall and the colourful Fountain of Justice.'),
    ('rumine', 'Palais de Rumine', ('osm', 53013854), 60, 45,
     'A grand Italian Renaissance-style palace on Place de la Riponne, home to museums and a library.'),
    ('saint-francois', 'Église Saint-François', ('osm', 44152109), 50, 48,
     'This church, once part of a Franciscan friary, anchors one of the busiest squares in town.'),
    ('grand-pont', 'Grand-Pont', ('osm', 934480363), 55, 42,
     'A 19th-century arched bridge spanning the Flon valley between Saint-François and Bel-Air.'),
    ('flon', 'Le Flon', ('at', -460, -800), 80, 35,
     'A former warehouse district in the valley floor, now full of shops, bars and nightlife.'),
    ('tour-bel-air', 'Tour Bel-Air', ('osm', 86061098), 50, 75,
     "One of Switzerland's early high-rises, built around the start of the 1930s."),
    ('pont-chauderon', 'Pont Chauderon', ('osm', 934480362), 70, 45,
     'A long arched bridge carrying traffic high above the Flon valley.'),
    ('gare', 'Gare de Lausanne', ('at', -369, -314), 80, 35,
     "Lausanne's main railway station, halfway up the slope between the lake and the old town."),
    ('montbenon', 'Esplanade de Montbenon', ('osm', 355149360), 65, 30,
     'A garden terrace beside the old court house, with wide views over the lake to the Alps.'),
    ('mon-repos', 'Parc de Mon-Repos', ('osm', 330269687), 80, 30,
     'A leafy park with an elegant old mansion, a short ride east of the old town.'),
    ('plateforme-10', 'Plateforme 10', ('osm', 13196229614), 70, 38,
     "An arts district beside the station, gathering the canton's fine arts, design and photography museums."),
    ('musee-olympique', 'Musée Olympique', ('osm', 44784574), 70, 30,
     'The museum of the Olympic Games, set in a sculpture park that slopes down to the lake.'),
    ('chateau-ouchy', "Château d'Ouchy", ('osm', 44772362), 60, 38,
     'A lakeside hotel in castle style, built around an old medieval tower.'),
    ('port-ouchy', "Port d'Ouchy", ('at', -555, 845), 75, 24,
     'The harbour at Ouchy, where lake boats call and Lausanne comes to stroll by the water.'),
    ('denantou', 'Parc du Denantou', ('at', 505, 892), 75, 24,
     'A lakeside park east of Ouchy, home to an ornate Thai pavilion.'),
]


def local(lon, lat):
    e, n = TO_LV95.transform(lon, lat)
    return e - 2538250, 1151750 - n


def main():
    osm = {el['id']: el for el in json.loads((ROOT / 'data-raw/osm/osm.json').read_text())['elements']}
    places = json.loads((ROOT / 'data-raw/overture/place.geojson').read_text())['features']
    meta = json.loads((ROOT / 'public/data/terrain/meta.json').read_text())
    hm = np.fromfile(ROOT / 'public/data/terrain/height.bin', '<u2').reshape(meta['rows'], meta['cols'])

    def height(x, z):  # same NE-SW triangle split as src/core/heightfield.js
        gx, gz = (x - meta['x0']) / meta['res'], (z - meta['z0']) / meta['res']
        i, j = int(gx), int(gz)
        fx, fz = gx - i, gz - j
        a, b, c, d = (meta['offset'] + float(hm[j + q, i + p]) * meta['scale']
                      for p, q in ((0, 0), (1, 0), (0, 1), (1, 1)))
        if fx + fz <= 1:
            return a + (b - a) * fx + (c - a) * fz
        return d + (c - d) * (1 - fx) + (b - d) * (1 - fz)

    out = []
    for id_, name, src, radius, label, blurb in L:
        if src[0] == 'osm':
            el = osm[src[1]]
            pts = [local(p['lon'], p['lat']) for p in el.get('geometry') or [el]]
            x, z = ((min(v) + max(v)) / 2 for v in zip(*pts))
            source = f"osm:{el['type']}/{el['id']}"
        elif src[0] == 'overture':
            f = max((f for f in places if (f['properties'].get('names') or {}).get('primary') == src[1]),
                    key=lambda f: f['properties']['confidence'])
            x, z = local(*f['geometry']['coordinates'])
            source = f"overture:{f['id']}"
        else:
            x, z, source = src[1], src[2], 'manual'
        x, z = round(x, 1), round(z, 1)
        out.append({'id': id_, 'name': name, 'x': x, 'z': z, 'y': round(height(x, z), 2),
                    'radius': radius, 'labelHeight': label, 'blurb': blurb, 'source': source})

    dest = ROOT / 'public/data/landmarks/landmarks.json'
    dest.write_text(json.dumps({'version': 1, 'landmarks': out}, ensure_ascii=False, indent=1) + '\n')
    for m in out:
        print(f"{m['id']:22} {m['x']:8} {m['z']:8} {m['y']:7}")


main()
