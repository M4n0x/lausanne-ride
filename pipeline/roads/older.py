"""Places shown as they were before building works that go on now (w19): gare_2020.json has the ways of the Place de la Gare as in spring 2020.

Every step that reads the ways, the bus routes or the stops of OpenStreetMap passes them through here first; nothing else knows about it:
  elements(list)   the map's elements: ways and points that are gone are out, the older ones in their place (as OSM gives them, with lat / lon)
  routes(list)     route relations: their member ways follow the older streets
  nodes(list)      stop positions (moved in place)
  roofed(x, z)     a stop with a roof of its own there (drawn by hand): no shelter of the usual kind
To go back to the map of today, empty TABLES."""
import copy
import json
import os

import numpy as np
from pyproj import Transformer

TABLES = ['gare_2020.json', 'tunnel_2024.json']      # (the second: the Place du Tunnel since 2024, where the map is behind)
E0, N0 = 2538250, 1151750
_back = Transformer.from_crs('EPSG:2056', 'EPSG:4326', always_xy=True)


def _tables():
    for name in TABLES:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), name)) as f:
            yield json.load(f)


def _lonlat(xz):
    p = np.reshape(xz, (-1, 2)).astype(float)
    lon, lat = _back.transform(p[:, 0] + E0, N0 - p[:, 1])
    return [{'lat': float(a), 'lon': float(b)} for a, b in zip(lat, lon)]


def elements(els):
    out = els
    for t in _tables():
        new = {w['id']: {'type': 'way', 'id': w['id'], 'nodes': list(w['nodes']), 'geometry': _lonlat(w['pts']), 'tags': dict(w['tags'])} for w in t['ways']}
        gone, at = set(t['gone']), {e['id'] for e in out if e['type'] == 'way'} & set(new)
        out = [new[e['id']] if e['type'] == 'way' and e['id'] in at else e for e in out if not (e['type'] == 'way' and e['id'] in gone)]
        out += [w for i, w in new.items() if i not in at]
        off = set(t['points']['gone'])
        out = [e for e in out if e['type'] != 'node' or e['id'] not in off]
        out += [{'type': 'node', 'id': i, 'tags': dict(tags), **_lonlat([x, z])[0]} for i, x, z, tags in t['points']['now']]
    return nodes(out)


def routes(rels):
    """the ways of each route in the order driven: a run of ways that is gone (`was`, from its first to its last) becomes `now`"""
    out = []
    for r in rels:
        if r['type'] == 'relation':
            r = copy.deepcopy(r)
            for t in _tables():
                for q in t['routes']:
                    m, n = r['members'], len(q['was'])
                    k = next((i for i in range(len(m) - n + 1) if [e['ref'] for e in m[i:i + n] if e['type'] == 'way'] == q['was']), None)
                    if k is not None:
                        r['members'] = m[:k] + [{'type': 'way', 'ref': i, 'role': ''} for i in q['now']] + m[k + n:]
        out.append(r)
    return out


def nodes(els):
    to = {int(i): xz for t in _tables() for i, xz in t['stops'].items()}
    return [{**e, **_lonlat(to[e['id']])[0]} if e['type'] == 'node' and e['id'] in to else e for e in els]


def roofed(x, z, r=9.0):
    return any((x - a) ** 2 + (z - b) ** 2 < r * r for t in _tables() for a, b in t['roofs'])


def poles():
    """[(place, name of the stop, its lines)]: stops that no named stop of today's map stands at."""
    return [((x, z), name, lines) for t in _tables() for x, z, name, lines in t.get('poles', [])]
