#!/usr/bin/env python3
"""Build public/data/landmarks/landmarks.json from OSM / Overture positions and the game heightfield.

    .venv/bin/python pipeline/landmarks/build.py
"""
import gzip
import json
import math
import struct
from pathlib import Path

import numpy as np
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[2]
TO_LV95 = Transformer.from_crs(4326, 2056, always_xy=True)

# (id, name, source, tag height for open places, blurb)
# source: ('osm', way/node id) | ('overture', primary name) | ('at', (x, z))
# Tags of BUILDINGS sit on the tallest swissBUILDINGS3D footprint of the landmark, BRIDGES on the deck.
L = [
    ('cathedrale', 'Cathédrale de Lausanne', ('overture', 'Cathédrale de Lausanne'), 80,
     'The Gothic cathedral, consecrated in 1275, still has a night watch calling the hours from its tower.'),
    ('chateau-saint-maire', 'Château Saint-Maire', ('osm', 53158012), 45,
     "Once the bishops' castle, this square stronghold is now the seat of the cantonal government."),
    ('escaliers-du-marche', 'Escaliers du Marché', ('at', (-6.0, -874.0)), 28,
     'A much-loved old stairway, partly roofed in wood, climbing from the market towards the cathedral.'),
    ('palud', 'Place de la Palud', ('osm', 140773248), 35,
     'The old market square, with the Town Hall and the colourful Fountain of Justice.'),
    ('rumine', 'Palais de Rumine', ('osm', 53013854), 45,
     'A grand Italian Renaissance-style palace on Place de la Riponne, home to museums and a library.'),
    ('saint-francois', 'Église Saint-François', ('osm', 44152109), 48,
     'This church, once part of a Franciscan friary, anchors one of the busiest squares in town.'),
    ('grand-pont', 'Grand-Pont', ('osm', 934480363), 42,
     'A 19th-century arched bridge spanning the Flon valley between Saint-François and Bel-Air.'),
    ('flon', 'Le Flon', ('osm', 352055796), 35,
     'A former warehouse district in the valley floor, now full of shops, bars and nightlife.'),
    ('tour-bel-air', 'Tour Bel-Air', ('osm', 86061098), 75,
     "One of Switzerland's early high-rises, built around the start of the 1930s."),
    ('pont-chauderon', 'Pont Chauderon', ('osm', 934480362), 45,
     'A long arched bridge carrying traffic high above the Flon valley.'),
    ('gare', 'Gare de Lausanne', ('osm', 9351245317), 35,
     "Lausanne's main railway station, halfway up the slope between the lake and the old town."),
    ('montbenon', 'Esplanade de Montbenon', ('osm', 355149360), 30,
     'A garden terrace beside the old court house, with wide views over the lake to the Alps.'),
    ('mon-repos', 'Parc de Mon-Repos', ('osm', 330269687), 30,
     'A leafy park with an elegant old mansion, a short ride east of the old town.'),
    ('tribunal-federal', 'Tribunal fédéral', ('osm', 46787956), 45,
     "Switzerland's supreme court, seated behind a tall portico above the park of Mon-Repos since 1927."),
    ('plateforme-10', 'Plateforme 10', ('osm', 13196229614), 38,
     "An arts district beside the station, gathering the canton's fine arts, design and photography museums."),
    ('musee-olympique', 'Musée Olympique', ('osm', 44784574), 30,
     'The museum of the Olympic Games, set in a sculpture park that slopes down to the lake.'),
    ('chateau-ouchy', "Château d'Ouchy", ('osm', 44772362), 38,
     'A lakeside hotel in castle style, built around an old medieval tower.'),
    ('port-ouchy', "Port d'Ouchy", ('overture', 'Place de la Navigation'), 24,
     'The harbour at Ouchy, where lake boats call and Lausanne comes to stroll by the water.'),
    ('denantou', 'Parc du Denantou', ('osm', 26619551), 24,
     'A lakeside park east of Ouchy, home to an ornate Thai pavilion.'),
    ('parc-de-milan', 'Parc de Milan', ('at', (-905.0, -90.0)), 24,
     'A wide lawn with a round pool at the foot of Montriond, named after the city of Milan.'),
    ('montriond', 'Montriond', ('osm', 2004390879), 24,
     'A wooded hill with an open-air stage at the top and a wide view over the lake to the Alps.'),
]


BUILDINGS = {'cathedrale', 'chateau-saint-maire', 'rumine', 'saint-francois', 'tour-bel-air',
             'musee-olympique', 'chateau-ouchy', 'tribunal-federal'}
BRIDGES = {'grand-pont': 'Grand-Pont', 'pont-chauderon': 'Chauderon'}


# The cathedral footprint is one ring, so its tower top is given: highest mesh vertex at the western tower.
TOWERS = {'cathedrale': ([74.8, 592.0, -927.3], 75)}


def footprints():
    b = gzip.decompress((ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes())
    o = 8
    for _ in range(struct.unpack_from('<I', b, 4)[0]):
        house, _, ymax, n = struct.unpack_from('<IffI', b, o)
        v = struct.unpack_from(f'<{2 * n}f', b, o + 16)
        o += 16 + 8 * n
        yield house, ymax, list(zip(v[::2], v[1::2]))


def anchor(id_, x, z, y, height, rings, ways):
    """-> ([x, y, z] of the tag, metres around it that its own structure occupies)."""
    if id_ in TOWERS:
        return TOWERS[id_]
    if id_ in BUILDINGS:
        near = []
        for house, ymax, ring in rings:
            cx, cz = (sum(v) / len(ring) for v in zip(*ring))
            if math.hypot(cx - x, cz - z) < 40:
                near.append((ymax, cx, cz, ring, house))
        if not near:  # no mapped building here (e.g. a museum set into the slope)
            return [x, round(y + height, 1), z], 25
        print(id_, 'footprints', len(near))
        reach = lambda r: max(math.hypot(px - r[1], pz - r[2]) for px, pz in r[3])
        top = max(near, key=lambda r: r[0])
        ymax, cx, cz, *_ = best = max((r for r in near if r[4] == top[4]), key=reach)      # a house in several outlines: its largest one
        clear = reach(best) + 4
        return [round(cx, 1), round(ymax + 2, 1), round(cz, 1)], round(clear)
    if id_ in BRIDGES:
        deck = [(math.hypot(w['pts'][2 * i] - x, w['pts'][2 * i + 1] - z), h)
                for w in ways if w['bridge'] and BRIDGES[id_] in (w.get('name') or '')
                for i, h in enumerate(w['ys'])]
        return [x, round(min(deck)[1] + 7, 1), z], 20
    return [x, round(y + min(height, 12), 1), z], 15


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

    posts = json.loads((ROOT / 'pipeline/landmarks/posts.json').read_text())   # by hand: where a story is told and what one sees there
    rings = list(footprints())
    ways = json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']
    out = []
    for id_, name, src, label, blurb in L:
        if src[0] == 'at':            # the street at its foot: half way up the ground is cut open for the flights (w19)
            x, z = src[1]
            source = 'by hand'
        elif src[0] == 'osm':
            el = osm[src[1]]
            pts = [local(p['lon'], p['lat']) for p in el.get('geometry') or [el]]
            x, z = ((min(v) + max(v)) / 2 for v in zip(*pts))
            if len(pts) > 1 and math.dist(pts[0], pts[-1]) > 1:   # a line (stairs): half way along it, not in the yard beside the bend
                leg = [math.dist(a, b) for a, b in zip(pts, pts[1:])]; half = sum(leg) / 2; k = 0
                while half > leg[k]:
                    half -= leg[k]; k += 1
                x, z = (a + (b - a) * half / leg[k] for a, b in zip(pts[k], pts[k + 1]))
            source = f"osm:{el['type']}/{el['id']}"
        else:
            f = max((f for f in places if (f['properties'].get('names') or {}).get('primary') == src[1]),
                    key=lambda f: f['properties']['confidence'])
            x, z = local(*f['geometry']['coordinates'])
            source = f"overture:{f['id']}"
        x, z = round(x, 1), round(z, 1)
        y = round(height(x, z), 2)
        tag, clear = anchor(id_, x, z, y, label, rings, ways)
        (px, _, pz), told = posts[id_]['post'], posts[id_]   # its post stands on the ground as it is now
        out.append({'id': id_, 'name': name, 'x': x, 'z': z, 'y': y,
                    'anchor': tag, 'clear': clear, 'blurb': blurb, 'source': source, **told, 'post': [px, round(height(px, pz), 2), pz]})

    dest = ROOT / 'public/data/landmarks/landmarks.json'
    dest.write_text(json.dumps({'version': 1, 'landmarks': out}, ensure_ascii=False, indent=1) + '\n')
    for m in out:
        print(f"{m['id']:22} {m['x']:8} {m['z']:8} {m['y']:7}  tag {m['anchor']} clear {m['clear']}")


main()
