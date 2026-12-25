#!/usr/bin/env python3
"""How many metres of drawn shop window have a shop? (w19, report 27)

  node tools/ground-fronts.mjs > fronts.json
  .venv/bin/python pipeline/buildings/fronts_audit.py fronts.json [--list N]

A metre of shop window counts as `with` when a panel of the signs layer stands there, or a shop, café, office, craft or the like of
OpenStreetMap or Overture lies within 14 m behind or in front of it and 5 m along it. --list: the N longest fronts without."""
import json
import os
import sys

import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import LineString

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SOME = {'shop', 'office', 'craft', 'healthcare', 'tourism', 'leisure'}
AMENITY = {'restaurant', 'cafe', 'bar', 'fast_food', 'pub', 'pharmacy', 'bank', 'ice_cream', 'post_office', 'cinema', 'theatre', 'nightclub',
           'bureau_de_change', 'library', 'money_transfer', 'dentist', 'doctors', 'clinic', 'veterinary', 'arts_centre', 'driving_school',
           'language_school', 'community_centre', 'kindergarten', 'childcare', 'place_of_worship', 'townhall', 'police'}


def places():
    tr = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)
    ll = []
    for e in json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))['elements']:
        t = e.get('tags', {})
        if SOME & t.keys() or t.get('amenity') in AMENITY:
            if e['type'] == 'node' and 'lat' in e:
                ll.append((e['lon'], e['lat']))
            elif e['type'] == 'way' and e.get('geometry') and 'building' not in t:      # (a whole block tagged as shop says nothing about its fronts)
                ll.append(tuple(np.mean([(g['lon'], g['lat']) for g in e['geometry']], axis=0)))
    p = os.path.join(ROOT, 'data-raw/overture/place.geojson')
    if os.path.exists(p):
        for f in json.load(open(p))['features']:
            pr = f['properties']
            if ((pr.get('taxonomy') or {}).get('hierarchy') or [None])[0] in ('shopping', 'food_and_drink') and (pr.get('confidence') or 0) >= 0.6:
                ll.append(tuple(f['geometry']['coordinates'][:2]))
    e, n = tr.transform(*np.array(ll).T)
    return np.column_stack([e - 2538250.0, 1151750.0 - n])


def audit(fronts):
    P = places()
    tree = shapely.STRtree(shapely.points(P))
    panels = [LineString([(f['x0'], f['z0']), (f['x1'], f['z1'])]) for f in json.load(open(os.path.join(ROOT, 'public/data/signs/shopfronts.json')))['shopfronts']]
    pt = shapely.STRtree(panels)
    total, bare, rows = 0.0, 0.0, []
    for f in fronts:
        if not f[5]:
            continue
        a, b = np.array(f[1:3]), np.array(f[3:5])
        L = float(np.hypot(*(b - a)))
        if L < 0.05:
            continue
        d = (b - a) / L
        s = LineString([a, b])
        ok = np.zeros(max(1, int(round(L))), bool)
        at = (np.arange(len(ok)) + 0.5) * L / len(ok)
        for i in pt.query(s, predicate='dwithin', distance=3.2):
            q = np.asarray(panels[int(i)].coords)
            u = sorted(((q - a) @ d).tolist())
            if abs(float((q[1] - q[0]) @ d)) > 0.94 * panels[int(i)].length:
                ok |= (at > u[0] - 1.5) & (at < u[1] + 1.5)      # (the rest of a bay it covers in part)
        for i in tree.query(s, predicate='dwithin', distance=14.0):
            ok |= np.abs(at - float((P[int(i)] - a) @ d)) < 5.0
        total += L
        bare += L * float((~ok).mean())
        rows.append((L * float((~ok).mean()), int(f[0]), *np.round((a + b) / 2, 1).tolist(), round(L, 1)))
    return total, bare, sorted(rows, reverse=True)


if __name__ == '__main__':
    t, b, rows_ = audit(json.load(open(sys.argv[1])))
    print(f'shop window {t:.0f} m, with a shop {t - b:.0f} m, without {b:.0f} m')
    if '--list' in sys.argv:
        for r in rows_[:int(sys.argv[sys.argv.index('--list') + 1])]:
            print(f'{r[0]:6.1f} of {r[4]:5.1f} m  house {r[1]:4d}  ({r[2]}, {r[3]})')
