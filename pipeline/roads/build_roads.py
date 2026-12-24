#!/usr/bin/env python3
"""Roads pipeline: OSM (+ Overture cross-check) -> public/data/roads/{roads.json, bridges.json, areas.bin.gz}.

  .venv/bin/python pipeline/roads/build_roads.py

roads.json   ARCHITECTURE §6 (every highway way touching the core area, OSM node ids, bridge deck ys)
bridges.json bridge structures (deck stations, piers, arches) + collision decks — used by the renderer
             (src/world/roads/index.js) and the Node-safe colliders (src/world/roads/colliders.js)
areas.bin.gz pedestrian squares / paved areas, triangulated on the terrain (fit_areas.mjs, run at the end)
Report:      reports/roads/pipeline.json
"""
import collections
import gzip
import json
import math
import os
import struct
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import numpy as np  # noqa: E402
import shapely  # noqa: E402
from shapely.geometry import LineString, Polygon, Point, MultiPolygon, box  # noqa: E402
from shapely.ops import unary_union, linemerge  # noqa: E402

from common import (BOUNDS, OUT, RAW_OSM, RAW_OVT, REPORT, Heightfield, r1, r2, to_local,  # noqa: E402
                    write_json)
import bridge_fix
import street  # noqa: E402
import surveyed  # noqa: E402
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'metro'))
import wells as open_wells  # noqa: E402

MARGIN = 10.0  # keep way parts up to this far outside the core area (continuity at the edges)

DEFAULT_WIDTH = {
    'motorway': 12, 'trunk': 11, 'primary': 10, 'secondary': 8.5, 'tertiary': 7, 'unclassified': 5.5,
    'residential': 5.5, 'living_street': 5, 'service': 3.5, 'busway': 6, 'primary_link': 5,
    'secondary_link': 5, 'tertiary_link': 5, 'track': 3, 'pedestrian': 5, 'footway': 2, 'path': 1.5,
    'cycleway': 2, 'steps': 2.2, 'platform': 2.5, 'elevator': 2, 'corridor': 2, 'bus_stop': 2,
    'construction': 5, 'bridleway': 2, 'road': 5,
}
MOTOR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential',
         'living_street', 'service', 'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'road',
         'construction', 'track'}
FOOT = {'footway', 'path', 'pedestrian', 'steps', 'cycleway', 'bridleway', 'platform', 'corridor'}
PAVED_STONE = {'sett', 'paving_stones', 'cobblestone', 'unhewn_cobblestone', 'stone', 'grass_paver'}


def parse_width(v):
    if not v:
        return None
    try:
        s = v.replace(',', '.').replace('m', '').strip().split(';')[0]
        w = float(s)
        return w if 0.3 <= w <= 40 else None
    except ValueError:
        return None


def parse_levels(v):
    out = []
    for p in (v or '').split(';'):
        try:
            out.append(float(p))
        except ValueError:
            pass
    return out


# narrowest believable carriageway per kind: OSM / Overture widths below this are kerb-to-kerb of something
# else (QA w9 stfrancois-14: Rue de l'Ancienne-Douane at 1.8 m drew a kerbed mini-road down the street)
MIN_WIDTH = {'primary': 6.0, 'secondary': 6.0, 'tertiary': 5.0, 'unclassified': 4.0, 'residential': 4.0,
             'living_street': 3.0, 'service': 2.5}


# measured on the aerial photo, where one lane is squeezed between a wall and a sidewalk
WIDTHS = {45838374: 4.2,
          1360832603: 3.0,   # the yellow lane on the ramp at Place de la Riponne
          44986022: 3.8,     # garage ramp below the Montbenon terrace, between its walls
          329763646: 1.1,    # stair below the Avenue Benjamin-Constant, between its walls
          338130936: 2.6, 338130937: 2.4,   # the garage ramps in that avenue's sidewalk
          45780262: 3.8,     # Rue du Rôtillon, 2 to 5 m between the houses and the wall over the Ruelle du Flon
          1077688688: 2.6,   # Plateforme 10, the way along the museum to the foot of the stair
          24597148: 4.2,     # Chemin de Boston, between the wall of the Avenue d'Echallens and the houses
          1223205820: 1.8,   # zigzag stair at the Avenue du Léman, with a wall between its flights
          1493604426: 1.0, 1493604421: 0.9,   # the paths past the open stair at the Rue Pierre-Viret
          # Avenue d'Echallens beside the cutting of the slip road into the Tunnel de Chauderon: one lane up, two lanes down
          24585577: 4.0, 86093403: 6.8, 1364194928: 6.8, 1364194986: 6.8, 33590711: 6.8}


def way_width(kind, t, ovt_width=None):
    w, src = _way_width(kind, t, ovt_width)
    lo = MIN_WIDTH.get(kind)
    if lo and w < lo:
        return lo, src + '+min'
    return w, src


def _way_width(kind, t, ovt_width=None):
    w = parse_width(t.get('width')) or parse_width(t.get('est_width'))
    if w:
        return w, 'osm:width'
    base = DEFAULT_WIDTH.get(kind, 3.0)
    if kind == 'service':
        base = {'driveway': 3.0, 'parking_aisle': 5.0, 'alley': 3.0}.get(t.get('service'), base)
    if kind == 'footway':
        base = {'crossing': 3.5, 'sidewalk': 2.0, 'traffic_island': 1.5}.get(t.get('footway'), base)
    lanes = t.get('lanes')
    if lanes and kind in MOTOR:
        try:
            n = float(lanes.split(';')[0])
            return round(max(n * 3.25, base * 0.8), 2), 'osm:lanes'
        except ValueError:
            pass
    if ovt_width:
        return ovt_width, 'overture:width'
    return base, 'default'


# ----------------------------------------------------------------------------------------------
def load_osm():
    d = json.load(open(RAW_OSM))
    return d['elements']


def load_overture():
    """OSM way id -> merged Overture info (names, class, surface, width, bridge/tunnel flags)."""
    p = os.path.join(RAW_OVT, 'segment.geojson')
    fs = json.load(open(p))['features']
    info = {}
    for f in fs:
        pr = f['properties']
        if pr.get('subtype') != 'road':
            continue
        ids = set()
        for s in pr.get('sources') or []:
            rid = s.get('record_id') or ''
            if rid.startswith('w'):
                try:
                    ids.add(int(rid[1:].split('@')[0]))
                except ValueError:
                    pass
        name = ((pr.get('names') or {}).get('primary'))
        surf = None
        for r in pr.get('road_surface') or []:
            surf = r.get('value') or surf
        width = None
        for r in pr.get('width_rules') or []:
            width = r.get('value') or width
        flags = set()
        for r in pr.get('road_flags') or []:
            flags.update(r.get('values') or [])
        for wid in ids:
            e = info.setdefault(wid, {'names': set(), 'class': pr.get('class'), 'subclass': pr.get('subclass'),
                                      'surface': None, 'width': None, 'flags': set(), 'segments': 0})
            if name:
                e['names'].add(name)
            e['surface'] = e['surface'] or surf
            e['width'] = e['width'] or width
            e['flags'] |= flags
            e['segments'] += 1
    return info, len(fs)


# Mapped centre lines that run through an open underpass stair or along the face of a wall: (after which node, x, z) puts a point in, (node, None,
# x, z) moves that node (nodes of this way only). Position of stair and street: swissALTI3D 0.5 m, SWISSIMAGE (w15).
RESHAPE = {
    # Rue du Petit-Chene: drawn 3 m off its east facade, inside the ramp of the Tunnel Ouest (4.4 m wide); the street
    # is the 4.7 m between the ramp and the west facade
    86932058: [(590382337, -144.1, -590.3), (5318609767, None, -147.6, -582.0)],
    # Placette Nora-Gross: cut the corner of the stair of the Passage des Jumelles; it goes round, along the house
    86046746: [(998516700, -480.6, -981.0)],
    # Esplanade de Montbenon: both mapped on the façade of the car park, so their level was read half way up it (470 m,
    # and the ground stood out in front). One is the terrace's edge, behind its parapet (484 m), the other the
    # sidewalk at the foot (465 m)
    45779956: [(582972925, None, -643.5, -586.0), (5811579248, None, -614.2, -577.0), (582972928, None, -570.0, -562.2)],
    1394931027: [(12912266261, None, -669.9, -588.8), (582972925, None, -645.2, -580.8)],
    # ... and the parking lane in front of it, mapped on the façade too: 3 m out
    44985204: [(10946044123, None, -637.0, -576.3), (564116162, -621.0, -571.2)],
    # Slip road from the Avenue d'Echallens into the Tunnel de Chauderon: mapped 0.4-0.8 m beside the middle of its cutting
    86093511: [(583408353, None, -838.9, -1096.8), (583408353, -847.6, -1103.6), (14019413676, None, -862.8, -1114.9), (14019413676, -885.5, -1133.0)],
    23412989: [(583408353, None, -838.9, -1096.8)],
    # its mouth stands in that façade; the tunnel is mapped leaving it at 38 degrees, so the headwall cut into the terrace
    23407008: [(5754388621, -613.7, -576.9)],
    # Avenue de Morges, the lane beside the ramp into the Tunnel de Chauderon: 1.4 m from the ramp's wall at the mouth
    45838374: [(5268403489, None, -888.9, -1085.8), (14053060319, None, -898.3, -1089.8), (14019377960, None, -908.2, -1093.1)],
    # Place de la Riponne: yellow lane and sidewalk at the foot of the terrace's wall, mapped on the wall's own line
    1360832603: [(566375446, None, -103.5, -1052.0), (566375448, None, -106.7, -1044.4), (14434541370, None, -97.4, -1060.0)],
    1587109090: [(14434541370, None, -97.4, -1060.0), (14434541374, None, -91.9, -1070.3), (14434541371, None, -89.6, -1075.2)],
    1587109093: [(14434541371, None, -89.6, -1075.2)],
    # ... and the path on the terrace, 0.8 m from its edge round the north corner: it runs in the middle of the 3 m lane there
    61178430: [(765037248, None, -66.2, -1131.4), (765037248, -60.6, -1143.5), (765037248, -62.1, -1140.2), (765037248, -63.6, -1136.5),
               (765037245, -71.3, -1120.0)],   # (beside the stair that comes up through the terrace)
    61178428: [(765037248, None, -66.2, -1131.4)],
    # ... and that stair: mapped up to its door, in the wall
    61189065: [(765072629, None, -75.1, -1120.75)], 61189066: [(765072629, None, -75.1, -1120.75)],
    # Chemin du Treyblanc: mapped on the face of the railway's retaining wall, 2 m beside the middle of the street
    275267810: [(10943775351, None, -43.9, -129.6), (10943775352, None, -30.6, -119.0)],
    1178052308: [(10943775351, None, -43.9, -129.6)],
    # stair below the Avenue Benjamin-Constant: mapped 0.5 m off its middle, the path at its foot on the wall that carries it, and
    # the avenue's sidewalk above on the wall that carries that
    329763646: [(3451982200, 224.4, -525.0), (3451982202, None, 232.2, -525.0), (3451982197, None, 232.9, -523.1), (3451982198, None, 239.9, -523.6),
                (3451982199, None, 242.7, -523.6), (3451982205, None, 247.3, -524.5)],
    338130539: [(3451982193, None, 232.6, -520.1), (3451982195, None, 243.9, -520.9), (3451982201, None, 250.6, -523.6), (3451982195, 247.4, -521.1)],
    1148049227: [(10681707981, None, 207.2, -528.9), (10681707984, None, 211.5, -527.6), (10681707985, None, 213.5, -527.4),
                 (10681707986, None, 227.2, -526.9), (10681707987, None, 230.9, -526.9)],
    # garage ramps in that avenue's sidewalk, mapped half under it
    338130936: [(3451995594, None, 250.0, -531.1), (3451995596, None, 266.1, -533.4), (3451995594, 258.0, -532.25)],
    338130937: [(3451994492, None, 227.6, -529.7), (12307871726, None, 222.2, -529.75), (3451995593, None, 212.0, -530.0)],
    # Avenue William-Fraisse, the covered sidewalk beside the tunnel: mapped 1 m off its lower mouth
    1034154437: [(9527103203, None, -578.5, -308.7)], 1034154438: [(9527103203, None, -578.5, -308.7)],
    # a yard lane mapped on into the wall at its end
    46771100: [(597699576, None, -776.0, 103.8)],
    # garage ramp below the Montbenon terrace: mapped 1 m off its middle (pipeline/walls 'montbenon-rampe')
    44986022: [(595258418, None, -599.6, -549.1), (595258448, None, -579.8, -542.8)],
    # Pont Bessières, its sidewalks: mapped 0.5 m from the edge, on the obelisks (w17)
    1086374543: [(9954226020, None, 166.3, -796.2), (9954226021, None, 180.3, -781.1), (9954226022, None, 222.8, -734.8)],
    916821925: [(9954226020, None, 166.3, -796.2)], 1086374544: [(9954226022, None, 222.8, -734.8)],
    919950549: [(8542795315, None, 174.8, -804.0)], 919950620: [(8542795315, None, 174.8, -804.0)],
    # terrace of the church at Rue du Valentin: the path round it was mapped on the face of its wall
    # (and it crossed that wall's end beside the top of the stairs, 1.8 m over them)
    # (and through the corners of three houses in the north)
    375442722: [(3788078157, None, -185.7, -1053.8), (598564419, None, -198.4, -1033.5), (598564419, -209.8, -1039.3), (598564419, -207.2, -1040.2),
                (3788064156, None, -207.6, -1050.4), (3788078158, None, -208.4, -1053.4), (598564416, None, -198.3, -1046.0), (598564417, None, -194.2, -1048.2),
                (598564418, None, -192.6, -1048.0), (598564462, None, -188.2, -1051.6), (3788079564, None, -186.9, -1053.0)],
    # Ruelle du Flon: on the face of the wall under the Rue du Rôtillon; and that street, 1 m over its edge
    298634583: [(3025304791, None, 84.4, -704.5), (3025304792, None, 65.2, -712.7)],
    45780262: [(582976121, 84.6, -699.4)],
    1077688688: [(11752486469, None, -742.4, -507.2)],
    44384495: [(567148190, None, -735.3, -1001.4)], 824827080: [(567148190, None, -735.3, -1001.4)],    # Escaliers de Bel-Air: along the wall of the street above
    995955407: [(9196523494, None, -707.3, -478.3)],                    # Avenue William-Fraisse: its start 1.4 m from the wall
    1083132614: [(9196523494, None, -705.2, -479.6), (9926430779, None, -687.7, -473.9)],   # its stairs, mapped 1 m too far north
    293267941: [(2968464036, None, 47.4, -714.0), (2968464036, 58.5, -714.1)],   # stairs below the wall of Rue du Rôtillon
    # Chemin de Boston, below the wall of the Avenue d'Echallens: mapped 1.8 m from it, in the parked cars
    24597148: [(9140146466, None, -894.7, -1064.3), (563021264, None, -910.6, -1067.9)],
    1077688689: [(9880995983, None, -743.4, -510.0)],                   # Plateforme 10: the stairs start in the middle of their opening
    # the robot's last spots (w17). Avenue d'Echallens: the pavement beside the raised walkway, mapped under it
    1358627124: [(12574048203, None, -1075.9, -1273.0), (12574048205, None, -1068.4, -1265.9), (12574048206, None, -1061.8, -1259.6)],
    1574019245: [(12574048206, None, -1061.8, -1259.6)],
    # ... two paths mapped through the corner of a house: round it
    1264600386: [(288883227, -518.7, -245.0), (288883227, -518.1, -247.1), (288883227, -516.7, -249.3), (288883227, -513.4, -253.1)],
    44787271: [(1769002726, -57.0, 722.0), (1769002726, -55.6, 717.3)],
    # ... Avenue du Léman, a zigzag stair: the upper flight, mapped on the wall between the two
    1223205820: [(11346351476, None, 1035.9, -189.95), (11346351477, None, 1030.1, -190.5)],
    # ... Rue Pierre-Viret: the passage of the Escaliers du Marché, square through the street's wall; the pavement on that wall, and
    # the two paths past the open stair on the other side
    5119059: [(35296885, 20.2, -905.48)],
    916821925: [(11668672108, None, 18.2, -914.7)],
    1493604426: [(13686384537, 26.9, -912.6), (13686384537, 28.3, -915.1)],
    1493604421: [(8515352668, None, 24.1, -916.3), (8515352668, 24.6, -913.3), (8515352668, 24.2, -914.9)],
}
# Mapped as bridges, but on solid ground behind the abutment (w17): the sidewalk at the north end of the Pont Bessières
ON_GROUND = {919950620}
# Mapped ways left out: from the loop at the foot of that wall to the delivery door in it (w15); on the roof of the hospital's
# lower building, 5-10 m over the ground (w17: 592 m in the 2025 survey); inside its connecting wing over the yard; the lift in
# the station Jordils; a covered corner in the pier under the Pont Chauderon; from a garage ramp down a 3 m wall to the Escaliers
# du Grand-Pont; the lift in the stair tower at the Flon
LEFT_OUT = {1587109091, 1580299421, 1178132385, 241359146, 1337996413, 700077600, 1272706947, 706343957, 1063203017}


def reshape(ways):
    for w in ways:
        for k, r in enumerate(RESHAPE.get(w['osm']['id'], [])):
            i = w['nodes'].index(r[0])
            if r[1] is None:
                w['x'][i], w['z'][i] = r[2:]
            else:
                w['nodes'] = w['nodes'][:i + 1] + [9_200_000_000_000 + w['osm']['id'] * 10 + k] + w['nodes'][i + 1:]
                w['x'], w['z'] = np.insert(w['x'], i + 1, r[1]), np.insert(w['z'], i + 1, r[2])
    return ways


# ----------------------------------------------------------------------------------------------
def select_ways(elements):
    """Highway ways touching the core area, trimmed to a contiguous node range near it."""
    ways = []
    xmin, xmax = BOUNDS['xMin'] - MARGIN, BOUNDS['xMax'] + MARGIN
    zmin, zmax = BOUNDS['zMin'] - MARGIN, BOUNDS['zMax'] + MARGIN
    for e in elements:
        if e['type'] != 'way':
            continue
        t = e.get('tags') or {}
        if 'highway' not in t or t['highway'] in ('proposed', 'abandoned', 'razed') or e['id'] in LEFT_OUT:
            continue
        g = e.get('geometry') or []
        if len(g) < 2:
            continue
        x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
        x, z = np.round(x, 1), np.round(z, 1)  # what consumers see (roads.json precision)
        inside = (x >= xmin) & (x <= xmax) & (z >= zmin) & (z <= zmax)
        if not inside.any():
            continue
        idx = np.nonzero(inside)[0]
        a, b = max(0, idx[0] - 1), min(len(g) - 1, idx[-1] + 1)
        closed = e['nodes'][0] == e['nodes'][-1]
        if (a > 0 or b < len(g) - 1):
            closed = False
        ways.append({'osm': e, 'tags': t, 'nodes': e['nodes'][a:b + 1], 'x': x[a:b + 1], 'z': z[a:b + 1],
                     'closed': closed, 'trimmed': a > 0 or b < len(g) - 1})
    return surveyed.geometry(reshape(ways))


# elevated walkways mapped without bridge=* (layer 1 over ground that falls away under them): built as decks
# id: (deck height at the first node, at the last node, why) — fixed heights: the DTM under them is carved
ELEVATED = {
    # walkway round the building beside the Grand-Pont, level with the bridge's sidewalk; the survey had it as a hill (w15)
    934480369: (492.4, 492.4, 'upper walkway over the Ruelle du Grand-Pont'),
    1017422766: (492.4, 492.4, 'link from it to the footbridge 934480371'),
}


# Stretches nobody can ride or walk: through a building's walls, or on the lake. Metres along the way from its first
# node (None = its end); what is left on either side stays, pieces under 2 m go too. Found with the colliders (w15);
# door stubs that end at a façade are fine and stay.
CUTS = {
    956063203: (3.8, None, 'steps on into the lake'),
    1395511242: (80.4, 90.0, 'through building 2019'),
    375442884: (0.0, None, 'steps inside building 569'),
    1265089662: (0.0, 5.5, 'corner of building 1099'),
    988892771: (0.0, None, 'inside building 666'),
    128555670: (0.0, 3.9, 'inside the Parking Saint-François (building 973)'),
    1554168053: (0.0, None, 'through the restaurant Le Lacustre'),
    360123306: (22.0, None, 'over the unfenced roof of building 1012'),
    # stubs of a few metres that only lead to a closed door
    1380320997: (0.0, None, 'door stub'), 1492555163: (0.0, None, 'door stub'),
    1069001049: (0.0, None, 'door stub'), 1381444945: (0.0, None, 'door stub'),
}
CUT_ID = 2_000_000_000      # the part behind a gap gets this + k as its way id, cut ends 9.1e12 + k as node id


def cut_ways(ways, report):
    out, k, log = [], 0, []
    for w in ways:
        c = CUTS.get(w['osm']['id'])
        if not c:
            out.append(w)
            continue
        xs, zs = np.asarray(w['x'], float), np.asarray(w['z'], float)
        cum = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))])
        L = float(cum[-1])
        s0, s1 = c[0], L if c[1] is None else c[1]
        kept = []
        for a, b in ((0.0, s0), (s1, L)):
            if b - a < 2.0:
                continue
            q = dict(w)
            i = [j for j in range(len(cum)) if a - 1e-6 <= cum[j] <= b + 1e-6]
            sx, nodes = [float(cum[j]) for j in i], [w['nodes'][j] for j in i]
            if not sx or sx[0] > a + 1e-6:
                k += 1
                sx, nodes = [a] + sx, [9_100_000_000_000 + k] + nodes
            if sx[-1] < b - 1e-6:
                k += 1
                sx, nodes = sx + [b], nodes + [9_100_000_000_000 + k]
            q['x'], q['z'], q['nodes'], q['closed'] = np.interp(sx, cum, xs), np.interp(sx, cum, zs), nodes, False
            if w.get('ys') is not None:
                q['ys'] = [float(v) for v in np.interp(sx, cum, w['ys'])]
            if kept:
                q['osm'] = {**w['osm'], 'id': CUT_ID + len(log)}
            kept.append(q)
        out += kept
        log.append([w['osm']['id'], round(s0, 1), round(s1, 1), [q['osm']['id'] for q in kept], c[2]])
    report['cutWays'] = log
    print('ways cut:', len(log), 'ids left:', [x for r_ in log for x in r_[3]])
    return out


def deck_parts(ways):
    """DECK_PART: the ends of a bridge way past its deck become ways of their own, on the ground."""
    out, k = [], 0
    for w in ways:
        part = DECK_PART.get(w['osm']['id'])
        if not part:
            out.append(w)
            continue
        xs, zs = np.asarray(w['x'], float), np.asarray(w['z'], float)
        cum = np.concatenate([[0], np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))])
        cuts = [0.0, float(part[0]), float(cum[-1] if part[1] is None else part[1]), float(cum[-1])]
        names = {}
        for n, (a, b) in enumerate(zip(cuts, cuts[1:])):
            if b - a < 0.5:
                continue
            i = [j for j in range(len(cum)) if a + 0.05 < cum[j] < b - 0.05]
            ends = []
            for c in (a, b):
                j = int(np.argmin(np.abs(cum - c)))
                if abs(cum[j] - c) > 0.05 and c not in names:
                    k += 1
                    names[c] = 9_200_000_000_000 + k
                ends.append((c, w['nodes'][j] if abs(cum[j] - c) <= 0.05 else names[c]))
            sx = [ends[0][0], *(float(cum[j]) for j in i), ends[1][0]]
            q = dict(w, x=np.round(np.interp(sx, cum, xs), 1), z=np.round(np.interp(sx, cum, zs), 1), closed=False,
                     nodes=[ends[0][1], *(w['nodes'][j] for j in i), ends[1][1]])
            if n != 1:
                q['tags'] = {t: v for t, v in w['tags'].items() if t not in ('bridge', 'layer', 'bridge:structure')}
                q['osm'] = {**w['osm'], 'id': CUT_ID + 100_000 + len(out), 'tags': q['tags']}
            out.append(q)
    return out


def classify(w):
    t = w['tags']
    kind = t['highway']
    bridge = (t.get('bridge') not in (None, 'no') and w['osm']['id'] not in ON_GROUND) or w['osm']['id'] in ELEVATED or bool(w.get('survey'))
    tunnel = t.get('tunnel') not in (None, 'no', 'building_passage')
    levels = parse_levels(t.get('level'))
    try:
        layer = int(float(t.get('layer', '0').split(';')[0]))
    except ValueError:
        layer = 0
    indoor = (t.get('indoor') not in (None, 'no') or t.get('location') == 'underground'
              or (levels and min(levels) < 0) or (layer < 0 and t.get('covered') not in (None, 'no')))
    area = w['closed'] and t.get('area') == 'yes'
    w.update(kind=kind, bridge=bridge, tunnel=tunnel, layer=layer, indoor=bool(indoor), area=bool(area))
    w['oneway'] = t.get('oneway') in ('yes', '1', '-1', 'true') or (t.get('junction') == 'roundabout')
    w['steps'] = kind == 'steps'
    w['hidden'] = tunnel or w['indoor'] or kind in ('elevator', 'corridor', 'platform', 'bus_stop')


# ----------------------------------------------------------------------------------------------
# Bridge ends pinned to the real street level: way id -> (height at the first node, at the last node).
# See bridge_heights() for the Pont Bessieres sources. bridge_structures() doesn't extend the deck past them.
DECK_ENDS = {5119055: (515.64, None), 1576963663: (None, 515.74),   # (w16) surveyed, see deck_survey.py

             # Pont Marc-Dufour (w14): the avenue climbs at an even 6.6 % from 453.4 m (raw swissALTI3D, 6 m before the
             # south end) to 457.4 m (10 m behind the north end); the end nodes lie on the DTM's abutment cliffs, the
             # deck was 1.1-1.3 m under that line
             # (w17: the 2025 surface survey gives the same line 0.1-0.2 m lower)
             10111876: (453.72, 456.62)}
# Deck edges (w17) read off the 2025 surface survey: outline id -> (m along the axis, left edge, right edge). The mapped
# outlines of these bridges are turned by about a degree and end askew: the Grand-Pont was 3 m too narrow at its north end, the
# Pont Chauderon 2.6 m, and at the ends the decks shrank to the carriageway with the pavements hanging in the air beside them
DECK_EDGES = {
    934480363: [(0, -5.5, 7.1), (60, -7.1, 7.1), (70, -8.3, 7.1), (144, -8.4, 7.1)],
    # from the pylons on, 205 m, the bridge's street lies on solid ground (OPEN_EDGES)
    934480362: [(0, -9.5, 9.0), (45, -9.3, 9.2), (90, -8.9, 9.6), (170, -8.7, 10.1), (206, -8.5, 10.1), (208, -4.88, 4.88)],
    1265082473: [(0, -7.1, 8.1), (45, -7.1, 8.1)],
}
OPEN_EDGES = {934480362: [(-1, 5.8), (205.5, 230)]}     # m along the axis: no railing, the ground beside the deck is level with it
# A stair that comes up through a deck (w17, aerial picture): way id -> (side: 1 right, -1 left; from, to: m along the way; the deck's
# edge beside the opening, m from its axis). The railing goes round it, and is open where the stair starts
DECK_NOTCH = {44647283: (1, 6.75, 14.0, 0.75)}     # Passerelle Lucy-Dutoit, the stair down to the Flon at its north end
# Mapped as a bridge past the deck's skew end: way id -> the part on the deck, m along the way. The rest lies on the ground
DECK_PART = {1266301414: (0, 42.3), 1528719447: (0, 42.9), 1087530964: (6.3, None)}
# ends with a fixed height whose axis may still grow to the bridge outline (w14)
DECK_END_Y = {**DECK_ENDS,
              # Pont Chauderon, north end: Place Chauderon is at 491.6-491.8 m 6-14 m behind it, the deck was 489.8
              552145167: (491.4, None), 1358631296: (491.4, 487.5),
              # sidewalks and cycleway of the Pont Marc-Dufour, on the same slope
              1266301414: (453.87, 456.62), 1528719447: (453.83, 456.62), 1087530964: (453.72, 456.35),
              # took its end from the baked ground, a little more or less at each bake
              46532123: (467.2, 461.9)}


def bridge_heights(ways, hf, report):
    """Deck heights. Bridge ways are chained end-to-end (same name / same road-vs-foot class, exactly two
    chain ways at the joint). Chains are solved in priority order (main roads first, then by length):
    the deck is linear in arc length between the two chain ends; an end takes the terrain height where it
    joins the street network, or the deck height of an already-solved bridge it lands on (T-junctions
    like Passerelle Lucy-Dutoit on Grand-Pont). Returns {chainIndex: [ways]}."""
    bw = [w for w in ways if w['bridge'] and not w['tunnel']]
    at_node = collections.defaultdict(list)
    for w in bw:
        for n in w['nodes']:
            at_node[n].append(w)

    def cls(w):
        return 'foot' if w['kind'] in FOOT else 'road'

    def make(w):
        """Surveyed decks only chain up with each other, and with decks of the same build."""
        d = surveyed.DECKS.get(w['osm']['id'])
        return d and (d.get('width'), d.get('parapet'), bool(d.get('solid')))

    parent = {id(w): id(w) for w in bw}

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for n, ws in at_node.items():
        ends = [w for w in ws if n in (w['nodes'][0], w['nodes'][-1])]
        if len(ws) == 2 and len(ends) == 2:
            a, b = ends
            if (a['tags'].get('name') or '') == (b['tags'].get('name') or '') and cls(a) == cls(b) and make(a) == make(b):
                parent[find(id(a))] = find(id(b))
    chains = collections.defaultdict(list)
    for w in bw:
        chains[find(id(w))].append(w)

    def order(members):
        """Ordered node list / xz for a chain (walk from an end)."""
        if len(members) == 1:
            w = members[0]
            return list(w['nodes']), list(zip(w['x'], w['z']))
        cnt = collections.Counter(n for w in members for n in (w['nodes'][0], w['nodes'][-1]))
        start = next((n for n, c in cnt.items() if c == 1), members[0]['nodes'][0])
        left = list(members)
        nodes, xz = [start], []
        cur = start
        while left:
            w = next((w for w in left if cur in (w['nodes'][0], w['nodes'][-1])), None)
            if w is None:
                break
            left.remove(w)
            seq = list(range(len(w['nodes'])))
            if w['nodes'][0] != cur:
                seq.reverse()
            if not xz:
                xz.append((w['x'][seq[0]], w['z'][seq[0]]))
            for k in seq[1:]:
                nodes.append(w['nodes'][k])
                xz.append((w['x'][k], w['z'][k]))
            cur = nodes[-1]
        return nodes, xz

    RANK = ['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service']
    clist = []
    for members in chains.values():
        nodes, xz = order(members)
        P = np.array(xz)
        L = float(np.hypot(*np.diff(P, axis=0).T).sum()) if len(P) > 1 else 0
        rank = min((RANK.index(w['kind']) for w in members if w['kind'] in RANK), default=len(RANK))
        clist.append((rank, -L, members, nodes, P))
    clist.sort(key=lambda c: (c[0], c[1]))

    street_at = collections.defaultdict(list)
    for w in ways:
        # (a curated elevated walkway counts as the street its neighbour deck meets: it continues at that level)
        if (not w['bridge'] or w['osm']['id'] in ELEVATED) and not w['hidden'] and not w['area']:
            for k, n in enumerate(w['nodes']):
                street_at[n].append((w, k))
    approaches = []
    pinned = []
    street_lines = [LineString(list(zip(w['x'], w['z']))) for w in ways
                    if not w['bridge'] and not w['hidden'] and not w['area'] and len(w['x']) >= 2]
    street_tree = shapely.STRtree(street_lines)

    def street_end_height(n, x, z, members):
        """Terrain where the chain end joins the streets. The 2 m DTM often has the valley cliff right
        at the OSM end node; then use the street's ground 3 m back from the bridge (and record an
        approach deck spanning the cliff)."""
        h0 = float(hf.h(x, z))
        c = cls(members[0])
        cands = []
        for w, k in street_at.get(n, []):
            for k2 in (k - 1, k + 1):
                if 0 <= k2 < len(w['nodes']):
                    dx, dz = w['x'][k2] - x, w['z'][k2] - z
                    d = math.hypot(dx, dz)
                    if d < 0.3:
                        continue
                    t = min(3.0, d)
                    px, pz = x + dx / d * t, z + dz / d * t
                    pri = (0 if cls(w) == c else 1, -DEFAULT_WIDTH.get(w['kind'], 2))
                    cands.append((pri, float(hf.h(px, pz)), px, pz, w))
        if not cands:
            return (h0, 'terrain')
        cands.sort(key=lambda q: q[0])
        _, h3, px, pz, w = cands[0]
        if abs(h3 - h0) > 0.6:
            approaches.append({'node': n, 'pts': [[r2(x), r2(z), r2(h3)], [r2(px), r2(pz), r2(h3)]],
                               'width': r2(min(w['width'], max(m['width'] for m in members)))})
            return (h3, 'street (cliff at end node)')
        return (h0, 'terrain')

    solved = {}
    for w in ways:
        if w['osm']['id'] in ELEVATED:
            solved[w['nodes'][0]], solved[w['nodes'][-1]] = ELEVATED[w['osm']['id']][:2]
    # Deck end heights fixed by the street they continue (round 6, bridges): the OSM bridge ways of the Pont
    # Charles-Bessières stop on the DTM's valley cliffs, so the 3 m-back street sample gave 510.1 / 509.4 m, the deck
    # sat ~5 m low and the corridor conditioning then carved both approaches down to it. The raw swissALTI3D
    # (data-raw/terrain/height.orig.bin) has the street at ~515.3 m beyond the east abutment (Rue Caroline side)
    # and ~514.8 m beyond the west one (Cité); de.wikipedia: the deck is 23 m above the Rue Saint-Martin (~493.5 m).
    # way id: (height at the first node, at the last node)
    for w in ways:
        fx = DECK_END_Y.get(w['osm']['id'])
        if fx and w['bridge']:
            for k, v in ((0, fx[0]), (-1, fx[1])):
                if v is not None:
                    solved[w['nodes'][k]] = v
    for w in ways:
        if w.get('survey'):
            solved.update(zip(w['nodes'], w['survey']))
    comps, groups = [], {}
    for ci, (rank, negL, members, nodes, P) in enumerate(clist):
        seg = np.hypot(*np.diff(P, axis=0).T) if len(P) > 1 else np.zeros(0)
        s = np.concatenate([[0], np.cumsum(seg)])
        ends = []
        for n, (x, z) in ((nodes[0], P[0]), (nodes[-1], P[-1])):
            if n in solved:
                ends.append((solved[n], 'bridge'))
            else:
                ends.append(street_end_height(n, x, z, members))
        L = s[-1] if s[-1] > 0 else 1
        y = ends[0][0] + (ends[1][0] - ends[0][0]) * s / L
        ground = hf.h(P[:, 0], P[:, 1])
        # low decks: a street/path crossing (or joining) the deck at grade pins the deck to its height
        # (no railing/slab hanging 0.3-2.5 m over a way that cannot pass under it)
        fixed = bool(members[0].get('survey'))
        if fixed:       # the line is measured: nothing pins, clamps or lifts it
            y = np.array([solved[n] for n in nodes])
        pins = [] if fixed else bridge_fix.crossing_pins(P, s, y, ground, street_tree, street_lines, hf)
        if pins:
            y = np.interp(s, [0.0] + [q[0] for q in pins] + [float(s[-1])],
                          [float(y[0])] + [q[1] for q in pins] + [float(y[-1])])
            pinned.append({'ways': [w['osm']['id'] for w in members], 'pins': [[r1(a), r2(b)] for a, b in pins]})
        clamped = int((y < ground - 0.3).sum())
        if not fixed:
            y = np.maximum(y, ground + 0.05 * (np.arange(len(y)) > 0) * (np.arange(len(y)) < len(y) - 1))
        ys = {}
        for n, v in zip(nodes, y):
            ys.setdefault(n, float(v))
        for n, v in ys.items():
            solved.setdefault(n, v)
        for w in members:
            w['ys'] = list(w['survey']) if fixed else [ys.get(n, solved.get(n)) for n in w['nodes']]
            w['group'] = ci
            w['chain'] = (nodes, s)
        groups[ci] = members
        lift = not fixed and s[-1] < 15 and abs(y[-1] - y[0]) / max(s[-1], 0.1) > 0.35
        for w in members:
            w['lift'] = lift
        ss = np.linspace(0, s[-1], max(2, int(s[-1]) + 1))
        clear = np.interp(ss, s, y) - hf.h(np.interp(ss, s, P[:, 0]), np.interp(ss, s, P[:, 1]))
        L = ss[-1] if ss[-1] > 0 else 1
        s = ss
        names = sorted({w['tags'].get('name') or '' for w in members} - {''})
        comps.append({'chain': ci, 'ways': [w['osm']['id'] for w in members], 'names': names,
                      'kinds': sorted({w['kind'] for w in members}), 'length': round(float(s[-1]), 1),
                      'ends': [[r1(P[0][0]), r1(P[0][1]), r2(y[0]), ends[0][1]],
                               [r1(P[-1][0]), r1(P[-1][1]), r2(y[-1]), ends[1][1]]],
                      'maxClearance': round(float(clear.max()), 2), 'midClearance': round(float(np.interp(L / 2, s, clear)), 2),
                      'clampedNodes': clamped, 'lift': bool(lift)})
    report['bridgeChains'] = comps
    report['approaches'] = approaches
    report['pinnedDecks'] = pinned
    return groups, approaches


# ----------------------------------------------------------------------------------------------
def resample(line_xyz, step, keep_all=False):
    """Resample a 3D polyline [(x,z,y)] at ~step spacing; returns arrays s,x,z,y and unit tangents.
    keep_all: every vertex stays a station (surveyed decks: the breaks of their profile)."""
    P = np.array(line_xyz, dtype=float)
    seg = np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]))
    keep = np.concatenate([[True], seg > 1e-3])
    P = P[keep]
    seg = np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]))
    s = np.concatenate([[0], np.cumsum(seg)])
    L = s[-1]
    n = max(2, int(math.ceil(L / step)) + 1)
    ss = np.linspace(0, L, n)
    if keep_all:
        ss = np.concatenate([np.linspace(a, b, max(2, int(math.ceil((b - a) / step)) + 1))[:-1] for a, b in zip(s[:-1], s[1:])] + [[L]])
    x = np.interp(ss, s, P[:, 0])
    z = np.interp(ss, s, P[:, 1])
    y = np.interp(ss, s, P[:, 2])
    tx = np.gradient(x)
    tz = np.gradient(z)
    tl = np.hypot(tx, tz) + 1e-9
    return ss, x, z, y, tx / tl, tz / tl


def cross_section(poly, cx, cz, nx, nz, default_half):
    ln = LineString([(cx - nx * 80, cz - nz * 80), (cx + nx * 80, cz + nz * 80)])
    inter = poly.intersection(ln)
    segs = []
    if inter.is_empty:
        return None
    for g in getattr(inter, 'geoms', [inter]):
        if g.geom_type == 'LineString' and g.length > 0.5:
            c = np.array(g.coords)
            u = (c[:, 0] - cx) * nx + (c[:, 1] - cz) * nz
            segs.append((u.min(), u.max()))
    if not segs:
        return None
    # interval containing (or nearest to) the axis
    segs.sort(key=lambda ab: 0 if ab[0] <= 0 <= ab[1] else min(abs(ab[0]), abs(ab[1])))
    a, b = segs[0]
    a, b = min(a, -default_half), max(b, default_half)
    return a, b


def axis_ids(axis, members):
    return {w['osm']['id'] for w in members if LineString(list(zip(w['x'], w['z']))).distance(axis) < 0.3
            and LineString(list(zip(w['x'], w['z']))).length > 0 and
            LineString(list(zip(w['x'], w['z']))).hausdorff_distance(LineString([(c[0], c[1]) for c in axis.coords])) < 30}


def bridge_structures(ways, groups, elements, hf, report):
    """Visual/physical bridge structures: deck stations, parapets, piers, arches + collision decks."""
    outlines = []
    for e in elements:
        t = e.get('tags') or {}
        if e['type'] == 'way' and t.get('man_made') == 'bridge' and len(e.get('geometry') or []) >= 4:
            x, z = to_local([p['lon'] for p in e['geometry']], [p['lat'] for p in e['geometry']])
            P = Polygon(list(zip(x, z))).buffer(0)
            if P.area > 20:
                outlines.append({'id': e['id'], 'name': t.get('name'), 'poly': P, 'members': []})

    # obstacles under bridges (for pier placement): ground-level streets and railways
    under = []
    for w in ways:
        if w['bridge'] or w['hidden'] or w['area']:
            continue
        wt = 6.0 if w['kind'] in MOTOR and w['kind'] != 'track' else 1.0
        under.append((LineString(list(zip(w['x'], w['z']))), w['width'] / 2, wt))
    for e in elements:
        t = e.get('tags') or {}
        if e['type'] == 'way' and t.get('railway') in ('rail', 'light_rail', 'narrow_gauge', 'subway', 'tram') \
                and t.get('tunnel') in (None, 'no') and t.get('bridge') in (None, 'no') and len(e.get('geometry') or []) >= 2:
            x, z = to_local([p['lon'] for p in e['geometry']], [p['lat'] for p in e['geometry']])
            if (np.abs(x) < 1400).any() and (np.abs(z) < 1650).any():
                under.append((LineString(list(zip(x, z))), 2.2, 8.0))
    tree = shapely.STRtree([u[0] for u in under])

    # assign bridge groups to outlines
    group_lines = {}
    for gi, members in groups.items():
        lines = []
        for w in members:
            lines.append(LineString([(w['x'][k], w['z'][k], w['ys'][k]) for k in range(len(w['nodes']))]))
        group_lines[gi] = (members, lines)
        tot = sum(l.length for l in lines)
        best, bestf = None, 0
        for o in outlines:
            f = sum(l.intersection(o['poly'].buffer(1.5)).length for l in lines) / max(tot, 1e-6)
            if f > bestf:
                best, bestf = o, f
        if best is not None and bestf >= 0.5:
            best['members'].append(gi)
            for w in members:
                w['outline'] = best['id']

    structures, decks, solids = [], [], []

    def foot_like(members):
        return all(w['kind'] in FOOT for w in members)

    def build(sid, name, axis_xyz, poly, width, style, members, outline_id, ends=None):
        deck = surveyed.DECKS.get(members[0]['osm']['id']) if poly is None else None
        s, x, z, y, tx, tz = resample(axis_xyz, 2.5, keep_all=bool(deck))
        nx, nz = -tz, tx  # left normal (x,z): rotate tangent +90deg
        uL, uR = np.full(len(s), -width / 2), np.full(len(s), width / 2)
        if poly is not None:
            for k in range(len(s)):
                cs = cross_section(poly, x[k], z[k], nx[k], nz[k], 1.5)
                if cs:
                    uL[k], uR[k] = cs
            # smooth widths a bit (outline vertices are sparse)
            uL = np.convolve(np.pad(uL, 2, mode='edge'), np.ones(5) / 5, mode='valid')
            uR = np.convolve(np.pad(uR, 2, mode='edge'), np.ones(5) / 5, mode='valid')
            if outline_id in DECK_EDGES:
                at, l, r = zip(*DECK_EDGES[outline_id])
                uL, uR = np.interp(s, at, l), np.interp(s, at, r)
        notch = next((DECK_NOTCH[w['osm']['id']] for w in members if w['osm']['id'] in DECK_NOTCH), None)
        if notch:
            side, na, nb_, nu = notch
            s0 = s
            s = np.unique(np.r_[s0, na, na + 0.02, nb_ - 0.02, nb_])
            x, z, y, tx, tz, uL, uR = (np.interp(s, s0, v) for v in (x, z, y, tx, tz, uL, uR))
            tl = np.hypot(tx, tz)
            tx, tz = tx / tl, tz / tl
            nx, nz = -tz, tx
            (uR if side > 0 else uL)[(s > na + 0.01) & (s < nb_ - 0.01)] = nu
        ground = hf.h(x, z)
        clear = y - ground
        maxc = float(clear.max())
        if maxc < 2.2:
            style = 'low'
        thick = {'arch': 1.0, 'beam': 1.3, 'foot': 0.55, 'low': 0.45}[style]
        parapet = 'stone' if style in ('arch', 'beam') else 'rail'
        if deck and deck.get('parapet'):
            parapet = deck['parapet']
        L = float(s[-1])
        # ---- piers
        piers, arches = [], []
        if style != 'low' and L > 14:
            nominal = {'arch': 11.5, 'beam': 24.0, 'foot': 16.0}[style]
            pthick = {'arch': 2.4, 'beam': 1.6, 'foot': 0.7}[style]
            need = {'arch': 4.0, 'beam': 3.2, 'foot': 3.0}[style]

            def pier_cost(sp):
                cx, cz = np.interp(sp, s, x), np.interp(sp, s, z)
                k = int(np.clip(np.searchsorted(s, sp), 0, len(s) - 1))
                a, b = uL[k], uR[k]
                seg = LineString([(cx + nx[k] * a, cz + nz[k] * a), (cx + nx[k] * b, cz + nz[k] * b)])
                c = 0.0
                for qi in tree.query(seg.buffer(8)):
                    g, hw, wt = under[qi]
                    d = g.distance(seg)
                    if d < hw + pthick / 2 + 0.6:
                        c += wt
                return c

            best = None
            for spacing in np.linspace(nominal * 0.8, nominal * 1.25, 10):
                for phase in np.linspace(0, spacing, 12, endpoint=False):
                    pos = np.arange(phase, L, spacing)
                    pos = [p for p in pos if 3 < p < L - 3 and np.interp(p, s, clear) > need]
                    if not pos:
                        continue
                    cost = sum(pier_cost(p) for p in pos) + 0.05 * abs(spacing - nominal)
                    if best is None or cost < best[0] - 1e-9:
                        best = (cost, list(pos), spacing)
            if deck and deck.get('piers'):
                best = (0.0, deck['piers'])
            if best:
                for p in best[1]:
                    k = int(np.clip(np.searchsorted(s, p), 0, len(s) - 1))
                    cx, cz = float(np.interp(p, s, x)), float(np.interp(p, s, z))
                    a, b = float(uL[k]), float(uR[k])
                    if style == 'foot':
                        a, b = a + 0.2, b - 0.2
                    # footprint ground: lowest terrain under the pier
                    xs = [cx + nx[k] * u + tx[k] * v for u in (a, (a + b) / 2, b) for v in (-pthick / 2, pthick / 2)]
                    zs = [cz + nz[k] * u + tz[k] * v for u in (a, (a + b) / 2, b) for v in (-pthick / 2, pthick / 2)]
                    gmin = float(hf.h(xs, zs).min())
                    ytop = float(np.interp(p, s, y)) - thick
                    if ytop - gmin < 1.5:
                        continue
                    piers.append({'s': r2(p), 'x': r2(cx), 'z': r2(cz), 'tx': round(float(tx[k]), 4),
                                  'tz': round(float(tz[k]), 4), 'u0': r2(a), 'u1': r2(b), 't': pthick,
                                  'y0': r2(gmin - 0.8), 'y1': r2(ytop), 'cost': round(best[0], 1)})
                if style == 'arch' and piers:
                    # arches between consecutive piers + from the abutments (where clearance ~ need)
                    above = [float(p) for p in s if np.interp(p, s, clear) > need * 0.8]
                    s_ab0, s_ab1 = (above[0], above[-1]) if above else (0, L)
                    stops = [s_ab0] + [p['s'] for p in piers] + [s_ab1]
                    half = pthick / 2
                    for i in range(len(stops) - 1):
                        a0 = stops[i] + (half if i > 0 else 0)
                        a1 = stops[i + 1] - (half if i + 1 < len(stops) - 1 else 0)
                        if a1 - a0 > 3:
                            arches.append([r2(a0), r2(a1)])
        st = []
        for k in range(len(s)):
            st += [r2(x[k]), r2(z[k]), r2(y[k]), r2(uL[k]), r2(uR[k])]
        structures.append({'id': sid, 'name': name, 'style': style, 'parapet': parapet, 'thick': thick,
                           'outline': outline_id, 'ways': [w['osm']['id'] for w in members],
                           'stations': st, 'piers': piers, 'arches': arches})
        if outline_id in OPEN_EDGES:
            structures[-1]['open'] = OPEN_EDGES[outline_id]
        if notch:
            structures[-1]['notch'] = list(notch)
        if deck:
            structures[-1]['exact'] = True          # surveyed: later passes leave its line alone
            if deck.get('solid'):
                structures[-1]['closed'] = True     # nobody rides here: no railing opens onto it
            if ends and any(ends):
                structures[-1]['ends'] = ends       # what closes it: 'door' of a house, 'gate' (railing across), ''
                if deck.get('back'):
                    structures[-1]['back'] = deck['back']
        report['bridges'].append({'id': sid, 'name': name, 'style': style, 'length': round(L, 1),
                                  'maxClearance': round(maxc, 1), 'piers': len(piers), 'arches': len(arches),
                                  'ways': [w['osm']['id'] for w in members]})
        # collision deck for the whole structure (outer railings); per-segment widths
        dpts = []
        for k in range(len(s)):
            c = (uL[k] + uR[k]) / 2
            dpts.append([r2(x[k] + nx[k] * c), r2(z[k] + nz[k] * c), r2(y[k] - 0.02), r2(uR[k] - uL[k])])
        decks.append({'id': sid, 'name': name, 'railings': True, 'pts': dpts})

    def surveyed_structures(members, merged):
        """One structure per straight leg: a stair that turns on its landings (or winds round a tower) would cross itself.
        A leg reaches half a width past the corner, so the landing is whole and its railings meet; bridge_fix opens the railings between legs."""
        ways_ = {w['osm']['id']: w for w in members}
        dk = [surveyed.DECKS[i] for i in ways_]
        close = {}
        for w, d in zip(members, dk):
            for k in (0, -1):
                if d['ends'][k]:
                    close[r2(w['x'][k]), r2(w['z'][k])] = d['ends'][k]
        stone = dk[0].get('parapet') == 'stone'
        clear = max(w['width'] for w in members)
        width = clear + (0.8 if stone else 0.6)
        n = 0
        for ln in getattr(merged, 'geoms', [merged]):
            C = np.array(ln.coords)
            d = np.diff(C[:, :2], axis=0)
            d = d / np.hypot(*d.T)[:, None]
            cut = [0] + [i for i in range(1, len(C) - 1) if float(d[i - 1] @ d[i]) < 0.75] + [len(C) - 1]
            # (the first leg of a stair round a tower lies on the end of the deck it leaves)
            for a, b in list(zip(cut[:-1], cut[1:]))[1 if dk[0].get('solid') else 0:]:
                P = C[a:b + 1].copy()
                if a > 0:
                    P[0, :2] -= d[a] * width / 2
                if b < len(C) - 1:
                    P[-1, :2] += d[b - 1] * width / 2
                leg = LineString(P[:, :2])
                ms = [w for w in members if LineString(list(zip(w['x'], w['z']))).intersection(leg.buffer(0.1)).length > 0.4] or members
                nm = next((w['tags'].get('name') for w in ms if w['tags'].get('name')), None)
                ends = [close.get((r2(C[k][0]), r2(C[k][1])), '') if k in (0, len(C) - 1) else '' for k in (a, b)]
                build(f"chain/{members[0]['osm']['id']}" + (f'-{n}' if n else ''), nm, [tuple(q) for q in P], None, width,
                      'foot' if foot_like(ms) else 'beam', ms, None, ends)
                n += 1

    def follow_arch(w, st):
        """A sidewalk mapped with a node at each end only would cut straight through an arched deck: give it vertices."""
        x, z = np.asarray(w['x'], float), np.asarray(w['z'], float)
        nx_, nz_, nn = [x[0]], [z[0]], [w['nodes'][0]]
        yst = lambda px, pz: float(st[int(np.argmin((st[:, 0] - px) ** 2 + (st[:, 1] - pz) ** 2)), 2])
        for i in range(1, len(x)):
            L = math.hypot(x[i] - x[i - 1], z[i] - z[i - 1])
            m = int(L // 6)
            f = np.arange(1, m + 1) / (m + 1)
            px, pz = x[i - 1] + (x[i] - x[i - 1]) * f, z[i - 1] + (z[i] - z[i - 1]) * f
            ya, yb = yst(x[i - 1], z[i - 1]), yst(x[i], z[i])
            if m and max(abs(yst(a, b) - (ya + (yb - ya) * q)) for a, b, q in zip(px, pz, f)) > 0.1:
                nx_ += list(px); nz_ += list(pz)
                nn += [surveyed.NODE + w['osm']['id'] * 100 + 50 + len(nn) + k for k in range(m)]
            nx_.append(x[i]); nz_.append(z[i]); nn.append(w['nodes'][i])
        if len(nn) > len(x):
            w['ys'] = [float(v) for v in np.interp(np.arange(len(nn)), [nn.index(n) for n in w['nodes']], w['ys'])]
            w['x'], w['z'], w['nodes'] = np.array(nx_), np.array(nz_), nn

    report['bridges'] = []
    used = set()
    # Chains hanging off an already built structure deck: when an end node was snapped to that deck,
    # shift the chain (linear ramp of the difference) so the two decks meet without a step.
    snapped = {}
    report['chainsReattached'] = []

    def reattach(gi):
        members, lines = group_lines[gi]
        if members[0].get('survey'):
            return
        nodes, s_ = members[0]['chain']
        yn = {}
        for w in members:
            for n, y in zip(w['nodes'], w['ys']):
                yn.setdefault(n, y)
        L = float(s_[-1]) or 1.0
        d0 = snapped[nodes[0]] - yn[nodes[0]] if nodes[0] in snapped else 0.0
        d1 = snapped[nodes[-1]] - yn[nodes[-1]] if nodes[-1] in snapped else 0.0
        if abs(d0) < 0.05 and abs(d1) < 0.05:
            return
        sn = dict(zip(nodes, s_))
        for w in members:
            w['ys'] = [y + d0 + (d1 - d0) * sn.get(n, 0.0) / L for n, y in zip(w['nodes'], w['ys'])]
        group_lines[gi] = (members, [LineString([(w['x'][k], w['z'][k], w['ys'][k]) for k in range(len(w['nodes']))])
                                     for w in members])
        report['chainsReattached'].append({'ways': [w['osm']['id'] for w in members], 'd0': r2(d0), 'd1': r2(d1)})

    def remember(gis):
        for gi in gis:
            for w in group_lines[gi][0]:
                for n, y in zip(w['nodes'], w['ys']):
                    snapped[n] = y

    # 1) outline-based structures (Grand-Pont, Chauderon, Bessières, Marc-Dufour, ...); main roads first
    KR = ['footway', 'path', 'steps', 'cycleway', 'pedestrian', 'service', 'living_street', 'residential',
          'unclassified', 'tertiary', 'secondary', 'primary']
    outlines.sort(key=lambda o: -max((KR.index(w['kind']) if w['kind'] in KR else 0)
                                     for gi in o['members'] for w in group_lines[gi][0]) if o['members'] else 0)
    for o in outlines:
        if not o['members']:
            continue
        for gi in o['members']:
            reattach(gi)
        cand = []
        for gi in o['members']:
            members, lines = group_lines[gi]
            merged = linemerge(lines) if len(lines) > 1 else lines[0]
            for ln in getattr(merged, 'geoms', [merged]):
                inside = ln.intersection(o['poly'].buffer(1.5)).length
                rank = max((['footway', 'path', 'steps', 'cycleway', 'pedestrian', 'service', 'living_street',
                              'residential', 'unclassified', 'tertiary', 'secondary', 'primary'].index(w['kind'])
                            if w['kind'] in ('footway', 'path', 'steps', 'cycleway', 'pedestrian', 'service',
                                             'living_street', 'residential', 'unclassified', 'tertiary',
                                             'secondary', 'primary') else 0) for w in members)
                cand.append((rank, inside, ln, members))
        cand.sort(key=lambda c: (c[0], c[1]), reverse=True)
        rank, _, axis, members = cand[0]
        allm = [w for gi in o['members'] for w in group_lines[gi][0]]
        coords = list(axis.coords)
        # extend the axis to the outline ends (keep end height), but never past an end pinned in DECK_ENDS: with
        # the street now flush with the deck there, the axis would grow and shift the centred span and piers
        pinned = [(w['x'][k], w['z'][k]) for w in allm for k, v in zip((0, -1), DECK_ENDS.get(w['osm']['id'], (None, None)))
                  if v is not None]
        for end in (0, -1):
            p = np.array(coords[end])
            if any(np.hypot(p[0] - px, p[1] - pz) < 1.0 for px, pz in pinned):
                continue
            q = np.array(coords[1] if end == 0 else coords[-2])
            d = (p[:2] - q[:2])
            d = d / (np.linalg.norm(d) + 1e-9)
            ext = 0.0
            while ext < 25 and o['poly'].contains(Point(p[0] + d[0] * (ext + 1), p[1] + d[1] * (ext + 1))) \
                    and abs(float(hf.h(p[0] + d[0] * (ext + 1), p[1] + d[1] * (ext + 1))) - p[2]) < 0.6:
                ext += 1
            if ext > 0.5:
                np_ = (p[0] + d[0] * ext, p[1] + d[1] * ext, p[2])
                if end == 0:
                    coords.insert(0, np_)
                else:
                    coords.append(np_)
        name = o['name'] or next((w['tags'].get('name') for w in members if w['tags'].get('name')), None)
        style = 'arch' if name and 'Grand-Pont' in name else ('foot' if foot_like(allm) else 'beam')
        width = max(w['width'] for w in allm)
        build(f"outline/{o['id']}", name, coords, o['poly'], width, style, allm, o['id'])
        used.update(o['members'])
        # ways riding on this structure get the structure's deck height (projected on its axis)
        st = np.array(structures[-1]['stations'], dtype=float).reshape(-1, 5)
        # (the edge sidewalks run on the outline's edge: a node 0.3 m inside it was left on its own chain's
        # cliff-to-cliff line, 5 m under the Bessières deck; nodes on the outline's rim snap too)
        inner = o['poly'].buffer(0.5)
        moved = 0
        for w in allm:
            if w['osm']['id'] in axis_ids(axis, members) or w.get('survey'):
                continue
            follow_arch(w, st)
            for k in range(len(w['nodes'])):
                # nodes on the structure, and the end nodes just past it (OSM bridge ways often stop a few
                # metres short of / beyond the outline, where the 2 m DTM has the valley cliff): the deck
                # stays at the structure height, bridge_fix.fix_ends ramps it onto the street
                pk = Point(w['x'][k], w['z'][k])
                end = k in (0, len(w['nodes']) - 1)
                if inner.contains(pk) or (end and o['poly'].distance(pk) < 10):
                    j = int(np.argmin((st[:, 0] - w['x'][k]) ** 2 + (st[:, 1] - w['z'][k]) ** 2))
                    if abs(w['ys'][k] - st[j, 2]) > 0.05:
                        moved += 1
                    w['ys'][k] = float(st[j, 2])
        report['bridges'][-1]['nodesSnappedToDeck'] = moved
        remember(o['members'])
    # 2) other bridge groups: one structure per merged chain
    for gi in list(group_lines):
        if gi in used:
            continue
        reattach(gi)
        members, lines = group_lines[gi]
        if any(w.get('lift') for w in members):
            continue
        merged = linemerge(lines) if len(lines) > 1 else lines[0]
        if members[0].get('survey'):
            surveyed_structures(members, merged)
            continue
        for ci, ln in enumerate(getattr(merged, 'geoms', [merged])):
            if ln.length < 1.0:
                continue
            ms = [w for w in members if LineString(list(zip(w['x'], w['z']))).distance(ln) < 0.5]
            ms = ms or members
            name = next((w['tags'].get('name') for w in ms if w['tags'].get('name')), None)
            width = max(w['width'] for w in ms) + 0.6
            style = 'foot' if foot_like(ms) else 'beam'
            build(f"chain/{ms[0]['osm']['id']}" + (f"-{ci}" if ci else ''), name, list(ln.coords), None, width, style, ms, None)

    # lift and stair towers beside a deck are solid
    for w in ways:
        d = surveyed.DECKS[w['osm']['id']] if w.get('survey') else {}
        ring = d.get('solid') or d.get('tower')
        if ring:
            solids.append({'id': f"way/{w['osm']['id']}", 'ring': ring[0], 'y0': ring[1], 'y1': ring[2]})

    # 3) per-way decks (the actual riding surfaces); railings only where no outer structure deck covers them
    for w in ways:
        if not w['bridge'] or w['tunnel']:
            continue
        pts = [[r2(w['x'][k]), r2(w['z'][k]), r2(w['ys'][k])] for k in range(len(w['nodes']))]
        decks.append({'id': f"way/{w['osm']['id']}", 'name': w['tags'].get('name'), 'railings': False,
                      'width': r2(w['width']), 'pts': pts})
        if w.get('survey') and w['kind'] in FOOT:   # as wide as its slab, not the 3.5 m the colliders give a bare footbridge
            decks[-1]['exact'] = True
            decks[-1]['width'] = r2(w['width'] + 0.6)
    return structures, decks, solids


# ----------------------------------------------------------------------------------------------
SETT_SURF = {'sett', 'cobblestone', 'unhewn_cobblestone', 'stone', 'pebblestone'}
SLAB_SURF = {'paving_stones', 'paving_stones:30', 'concrete:plates', 'concrete', 'paved'}
GRAVEL_SURF = {'gravel', 'fine_gravel', 'compacted', 'dirt', 'ground', 'earth'}
AREA_MATS = ['pavers', 'slabs', 'gravel', 'asphalt']   # priority where they overlap ('pavers' = setts)


def surface_material(s):
    if s in SETT_SURF:
        return 'pavers'
    if s in SLAB_SURF:
        return 'slabs'
    if s in GRAVEL_SURF:
        return 'gravel'
    if s == 'asphalt':
        return 'asphalt'
    if s in ('grass', 'grass_paver', 'wood'):
        return None
    return ''


def paver_material(w):
    """Area material from the OSM surface: setts ('pavers'), slabs, gravel, asphalt, or None (not paved).
    Pedestrian areas without a surface are slabs (the usual Swiss square: granite or concrete slabs)."""
    if w['kind'] == 'service':
        return 'asphalt'
    m = surface_material(w['tags'].get('surface'))
    if m != '':
        return m
    if w['kind'] in ('pedestrian', 'living_street', 'footway', 'platform', 'steps'):
        return 'slabs'
    return 'asphalt'


# Squares OSM doesn't outline (orthophoto-traced, local x/z in m) and their material.
CURATED_SQUARES = {
    # slabs run from the lawn strips down to the quay edge (the lawns are cut out again by lawns.py)
    'Place de la Navigation': ('slabs', [(-707, 764), (-690, 766), (-648, 800), (-645, 817), (-652, 838),
                                         (-660, 846), (-731, 794), (-719, 782)]),
    # the sloping square beside the covered stairs, from Rue Pierre-Viret down between the houses
    'Escaliers du Marché': ('pavers', [(-21.5, -862.4), (-20.1, -884.2), (12.5, -911), (18, -907.6), (3.6, -893.4),
                                       (1.5, -889.6), (-5.4, -880.6), (-5.6, -873.7), (-11.0, -865.5)]),
}
STEEP_SQUARES = ['Escaliers du Marché']   # really paved on a slope: fit_areas.mjs drops other pieces above 25 degrees
CURATED_MAT = {24695210: 'slabs', 1307019522: 'asphalt'}   # Place de la Riponne: grey slabs over the car park; the bus stop at the Grand-Chêne


def slab_angle(P):
    """Direction of the slab courses: the long side of the minimum rotated rectangle, in [0, pi)."""
    r = P.minimum_rotated_rectangle
    c = np.array(r.exterior.coords)[:3]
    e0, e1 = c[1] - c[0], c[2] - c[1]
    e = e0 if np.hypot(*e0) >= np.hypot(*e1) else e1
    return float(math.atan2(e[1], e[0]) % math.pi)


def build_areas(ways, elements, hf, report):
    """Paved squares: OSM area=yes highways, place=square outlines, curated squares, and 'canyon fills'
    (wall-to-wall paving of pedestrian streets between buildings). Triangulated on the terrain grid."""
    polys = {m: [] for m in AREA_MATS}
    parking = {m: [] for m in AREA_MATS}   # surface car parks: drawn even where a lawn is mapped over them
    src = collections.Counter()
    for w in ways:
        if w['area'] and not w['hidden'] and not w['bridge'] and len(w['nodes']) >= 4:
            try:
                raised = float(str(w['tags'].get('layer', '0')).split(';')[0]) > 0
            except ValueError:
                raised = False
            if raised:
                # a terrace on a roof (Terrasse Jean-Monnet, layer 1): draped on the ground it ran through the
                # shops below (QA w9 flon-04); the buildings layer draws the roof
                src['highway area=yes skipped (layer > 0)'] += 1
                continue
            P = Polygon(list(zip(w['x'], w['z']))).buffer(0)
            m = paver_material(w)
            if P.area > 4 and m:
                polys[m].append(P)
                src['highway area=yes ' + m] += 1
    buildings = []
    solid = []
    CURATED = {24695210: 'Place de la Riponne (outline of the square = roof of the Riponne car park)'}
    for name, (m, pts) in CURATED_SQUARES.items():
        polys[m].append(Polygon(pts).buffer(0))
        src['curated ' + name] += 1
    lines = [(LineString(list(zip(w['x'], w['z']))), paver_material(w)) for w in ways
             if w['kind'] in ('pedestrian', 'footway', 'living_street') and not w['hidden'] and len(w['nodes']) >= 2
             and w['tags'].get('surface')]
    ltree = shapely.STRtree([l for l, _ in lines])
    for e in elements:
        t = e.get('tags') or {}
        if e['type'] != 'way' or len(e.get('geometry') or []) < 4:
            continue
        g = e['geometry']
        if (t.get('place') == 'square' and t.get('layer', '0') in ('0',)) or e['id'] in CURATED:
            x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
            if np.abs(x).max() < 1300 and np.abs(z).max() < 1550:
                P = Polygon(list(zip(x, z))).buffer(0)
                if P.area > 10:
                    m = CURATED_MAT.get(e['id']) or surface_material(t.get('surface'))
                    if m == '':
                        # untagged square: what the paths across it are made of (by length), else slabs
                        votes = collections.Counter()
                        for i in ltree.query(P):
                            l, lm = lines[i]
                            if lm:
                                votes[lm] += l.intersection(P).length
                        m = votes.most_common(1)[0][0] if votes else 'slabs'
                    if m:
                        polys[m].append(P)
                        src[('place=square ' if e['id'] not in CURATED else 'curated ') + m] += 1
        elif t.get('amenity') == 'parking' and t.get('parking', 'surface') in ('surface', 'lane', 'street_side') \
                and t.get('layer', '0') in ('0',) and 'building' not in t:
            # surface car parks (QA w11 flon-15: cars on grass beside the Brasserie de Montbenon)
            x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
            if np.abs(x).max() < 1300 and np.abs(z).max() < 1550:
                P = Polygon(list(zip(x, z))).buffer(0)
                m = surface_material(t.get('surface'))
                m = 'asphalt' if m == '' else m
                if P.area > 20 and m:
                    parking[m].append(P)
                    src['amenity=parking ' + m] += 1
        elif 'building' in t and t.get('building') != 'roof' and t.get('layer', '0')[:1] != '-':
            x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
            if np.abs(x).min() < 1350 and np.abs(z).min() < 1600:
                P = Polygon(list(zip(x, z))).buffer(0)
                if P.area > 2:
                    buildings.append(P)
                    # ground-standing buildings (not on pillars over the square): paved areas stop at their walls
                    if t.get('layer', '0') in ('0',) and not any(k in t for k in ('min_level', 'building:min_level', 'min_height')):
                        solid.append(P)
    btree = shapely.STRtree(buildings)
    # foot ways ending inside a building (an entrance mapped to a node indoors, no passage tagged): the paint
    # stops at the façade, not through the wall (QA w11 ouchy-03, slopes-07, flon-11, oldtown-05, gare-14).
    # render.json trim: {way: [metres off the start, metres off the end]}
    FOOT = ('footway', 'path', 'pedestrian', 'cycleway', 'steps', 'bridleway', 'track', 'service', 'living_street')
    trim = {}
    for w in ways:
        if w['kind'] not in FOOT or w['bridge'] or w['hidden'] or w['area'] or w['layer'] != 0 or len(w['x']) < 2:
            continue
        t = w['tags']
        if t.get('tunnel') == 'building_passage' or t.get('covered') not in (None, 'no'):
            continue
        ln = LineString(list(zip(w['x'], w['z'])))
        cuts = [0.0, 0.0]
        for end, (ex, ez) in ((0, (w['x'][0], w['z'][0])), (1, (w['x'][-1], w['z'][-1]))):
            pt = Point(ex, ez)
            for bi in btree.query(pt.buffer(0.01)):
                B = buildings[bi]
                if not B.buffer(-0.2).contains(pt):
                    continue
                # outside part of the way nearest this end: distance along the way to the façade
                inside = ln.intersection(B)
                pieces = [g for g in getattr(inside, 'geoms', [inside]) if g.geom_type == 'LineString' and not g.is_empty]
                if end == 0:
                    d = max((ln.project(Point(g.coords[-1])) for g in pieces if ln.project(Point(g.coords[0])) < 0.05), default=0.0)
                else:
                    d = max((ln.length - ln.project(Point(g.coords[0])) for g in pieces
                             if ln.length - ln.project(Point(g.coords[-1])) < 0.05), default=0.0)
                cuts[end] = max(cuts[end], d)
        # ...and not out into the lake past a quay face (steps at the Beau-Rivage quay tip, way 338980868)
        L_ = ln.length
        for end in (0, 1):
            d = 0.0
            while d < L_ - 0.5:
                px, pz = ln.interpolate(d if end == 0 else L_ - d).coords[0]
                if float(hf.h(px, pz)) > hf.lake + (0.6 if w['kind'] == 'steps' else 0.25):   # (DTM rounds the quay edge)
                    break
                d += 0.25
            if d > 0:
                cuts[end] = max(cuts[end], d)
        if (cuts[0] or cuts[1]) and cuts[0] + cuts[1] < ln.length - 0.5:
            trim[w['osm']['id']] = [round(cuts[0], 2), round(cuts[1], 2)]
    report['trim'] = trim
    src['foot ways stopped at a facade'] = len(trim)
    # canyon fills stay clear of carriageways (+ 2.5 m: the sidewalk ribbons are the surface there; QA w10
    # oldtown-04 / stfrancois-05: setts and slabs filled medians and lane edges between carriageways)
    # (not of cobbled streets: there the setts go from wall to wall, Rue Marterey: w13 stfrancois-24)
    motor = [(LineString(list(zip(w['x'], w['z']))), w['width'] / 2, w) for w in ways
             if w['kind'] in MOTOR - {'living_street', 'service', 'track', 'construction'} and w['surface'] not in PAVED_STONE and not w['hidden'] and not w['bridge'] and not w['tunnel'] and not w['area']
             and len(w['nodes']) >= 2]
    mtree = shapely.STRtree([m[0] for m in motor])

    def clear_of(w):
        c = street.Section(list(zip(w['x'], w['z'])), w['width'], w['e'])
        return c.band(lambda q: -c.kerb(q, -1) - c.pavement(q, -1), lambda q: c.kerb(q, 1) + c.pavement(q, 1))
    fills = 0
    for w in ways:
        t = w['tags']
        if w['hidden'] or w['bridge'] or w['area']:
            continue
        cobbled = t.get('surface') in PAVED_STONE
        if not (w['kind'] == 'pedestrian' or (w['kind'] in ('living_street', 'footway', 'residential') and cobbled)):
            continue
        line = LineString(list(zip(w['x'], w['z'])))
        if line.length < 2:
            continue
        R = 14.0 if w['kind'] == 'pedestrian' else 9.0
        buf = line.buffer(R)
        near = [buildings[i] for i in btree.query(buf)]
        if not near:
            continue
        bunion = unary_union(near).buffer(0.15)
        built = buf.intersection(bunion).area / buf.area
        # (a cobbled street is paved up to its pavements even where it is wide: Rue Marterey)
        if built < (0.1 if w['kind'] in ('residential', 'living_street') else 0.22):
            continue
        free = buf.difference(bunion)
        # (surveyed streets: up to the end of their own pavement, or right to the kerb)
        mc = [clear_of(motor[i][2]) if motor[i][2].get('e') else motor[i][0].buffer(motor[i][1] + 2.5) for i in mtree.query(buf)]
        if mc:
            free = free.difference(unary_union(mc)).buffer(0)
        keep = [g for g in getattr(free, 'geoms', [free]) if g.distance(line) < 0.5 and g.area > 4]
        m = paver_material(w)
        if keep and m:
            polys[m].append(unary_union(keep))
            fills += 1
    src['canyon fills (pedestrian streets between buildings)'] = fills
    report['areaSources'] = dict(src)

    # lawns the orthophoto shows inside these squares (pipeline/roads/lawns.py): leave them to the grass
    lawns = None
    lp = os.path.join(os.path.dirname(OUT), '..', '..', 'data-raw', 'roads-real', 'lawns.json')
    if os.path.exists(lp):
        with open(lp) as f:
            rings = json.load(f)['lawns']
        lawns = unary_union([Polygon(list(zip(r[0::2], r[1::2]))).buffer(0) for r in rings])
        report['lawnsCut'] = {'polygons': len(rings), 'm2': round(lawns.area)}

    # one surface per spot (QA w9 flon-06, oldtown-06, ouchy-05): the ribbons are draped at their own
    # vertices (± a few cm), the squares exactly on the 2 m grid, so wherever both are drawn one pokes
    # through the other in jagged patches. Carriageways, stairs and footpaths that only skirt a square are
    # cut out of it (their ribbon is the surface there, 0.1 m overlap under its edge); footpaths mostly
    # inside a square are not drawn at all (render.json inSlabs / inArea: the square is the surface).
    ribbons = []
    for w in ways:
        if w['hidden'] or w['bridge'] or w['area'] or w['tunnel'] or len(w['nodes']) < 2:
            continue
        if w['tags'].get('footway') == 'crossing':
            continue
        ln = LineString(list(zip(w['x'], w['z'])))
        if ln.length < 0.5:
            continue
        ribbons.append((w, ln))
    rtree = shapely.STRtree([ln for _, ln in ribbons])
    # carriageway junction discs (QA w10 oldtown-04, stfrancois-05: the renderer draws an asphalt disc of
    # the widest carriageway's half width at each junction): squares and canyon fills stop at them too
    deg, nhw, npos = collections.Counter(), {}, {}
    for w, ln in ribbons:
        if w['kind'] not in MOTOR:
            continue
        for k, n in enumerate(w['nodes']):
            deg[n] += 1 if 0 < k < len(w['nodes']) - 1 else 0.5
            half = w['width'] / 2
            if w.get('e'):       # (the renderer's disc stays inside both kerbs)
                c = street.Section(list(zip(w['x'], w['z'])), w['width'], w['e'])
                half = float(min(c.at(c.cum[k])[:2]))
            nhw[n] = max(nhw.get(n, 0), half)
            npos[n] = (w['x'][k], w['z'][k])
    discs = [Point(npos[n]).buffer(max(0.3, nhw[n] - 0.1)) for n, d in deg.items() if d >= 1.5]
    junctions = unary_union(discs) if discs else None

    out = {}
    taken = None
    Us = {}
    inside_all = set()
    well_ways = {i for w in open_wells.UNDERPASSES for i in w.get('ways', [])}
    solid_u = unary_union(solid).buffer(0) if solid else None
    for mat in AREA_MATS:                      # setts > slabs > gravel > asphalt where they overlap
        ps = polys[mat]
        if not ps and not parking[mat]:
            continue
        U = unary_union(ps).buffer(0.2).buffer(-0.2).simplify(0.25) if ps else Polygon()
        if lawns is not None:
            U = U.difference(lawns).buffer(0)
        if parking[mat]:
            U = unary_union([U] + parking[mat]).buffer(0)
        if taken is not None:
            U = U.difference(taken).buffer(0)
        taken = U if taken is None else unary_union([taken, U])
        shapely.prepare(U)
        Us[mat] = U
        for i in rtree.query(U):
            w, ln = ribbons[i]
            if w['kind'] not in MOTOR and w['kind'] != 'steps' and ln.intersection(U).length / ln.length >= 0.5:
                inside_all.add(w['osm']['id'])
    # a path not drawn because it lies in one square is not cut out of another either (QA w11
    # stfrancois-03: Place Saint-François, in the setts, left a bare band with round ends through the
    # neighbouring paving)
    for mat in AREA_MATS:
        if mat not in Us:
            continue
        U = Us[mat]
        cut, inside_ids = [], []
        for i in rtree.query(U):
            w, ln = ribbons[i]
            if w['osm']['id'] in well_ways:
                continue                                    # drawn by the metro layer, with its own cut below
            # (steps are always drawn, as treads: the square is cut around them, or its triangles z-fight
            # through the treads: QA w12 oldtown-07, Place Marc-Louis-Arlaud)
            if w['osm']['id'] in inside_all and w['kind'] != 'steps':
                if ln.intersection(U).length / ln.length >= 0.5:
                    inside_ids.append(w['osm']['id'])          # not drawn: the square is the surface
                continue
            if ln.intersection(U).length > 0:
                cut.append(street.Section(list(zip(w['x'], w['z'])), w['width'], w['e']).carriageway(-0.1) if w.get('e') else
                           ln.buffer(max(0.3, w['width'] / 2 - 0.1), cap_style='flat' if w['kind'] == 'steps' else 'round'))
        if cut:
            U = U.difference(unary_union(cut)).buffer(0)
        if junctions is not None and mat != 'asphalt':
            U = U.difference(junctions).buffer(0)
        # (w15) no paving over the open stairs of the underpasses; over their covered end it goes on. The skylight
        # of the Passage des Jumelles stands on its own plinth.
        U = U.difference(unary_union([Polygon(open_wells.footprint(w, covered=False)) for w in open_wells.UNDERPASSES])).buffer(0)
        # not through ground-standing buildings (QA w11 ouchy-03, flon-11: a pedestrian-area outline ran 8-12 m
        # into a school / the Ansermet block, the paint and the rider went through the wall)
        if solid_u is not None:
            near = U.intersection(solid_u)
            if not near.is_empty:
                report.setdefault('areaInBuildings', {})[mat] = round(near.area)
                U = U.difference(solid_u).buffer(0)
        report.setdefault('areaCuts', {})[mat] = {'ribbonsCut': len(cut), 'pathsInside': len(inside_ids)}
        report.setdefault('inArea', []).extend(inside_ids)
        clipped = U.intersection(box(-1248, -1498, 1248, 1498))
        if mat == 'slabs':
            # one triangulation per square, each with its slab direction (per-vertex angle)
            verts, idx, ang = [], [], []
            for part in getattr(clipped, 'geoms', [clipped]):
                if part.is_empty or part.geom_type != 'Polygon' or part.area < 1:
                    continue
                v, ix = triangulate_draped(part, hf)
                base = len(verts) // 2
                verts += v
                idx += [i + base for i in ix]
                ang += [slab_angle(part)] * (len(v) // 2)
            out[mat] = (verts, idx, ang)
        else:
            out[mat] = triangulate_draped(clipped, hf)
        if mat in ('pavers', 'slabs'):
            shapely.prepare(clipped)
            report.setdefault('_squares', []).append(clipped)
            sq = []
            for w in ways:
                if w['kind'] in ('footway', 'path', 'cycleway', 'pedestrian', 'living_street') and not w['bridge'] \
                        and not w['area'] and len(w['nodes']) >= 2:
                    ln = LineString(list(zip(w['x'], w['z'])))
                    if ln.length > 0 and ln.intersection(clipped).length / ln.length >= 0.6:
                        sq.append(w['osm']['id'])
            report['inSquare' if mat == 'pavers' else 'inSlabs'] = sq
        report.setdefault('areas', {})[mat] = {'m2': round(clipped.area), 'verts': len(out[mat][0]) // 2,
                                                'tris': len(out[mat][1]) // 3}
    return out


def triangulate_draped(geom, hf):
    """Intersect a (multi)polygon with the terrain grid triangles (A,C,B)/(B,C,D) -> planar pieces
    that lie exactly on the terrain surface. Returns (xz float list, index list)."""
    import mapbox_earcut as earcut
    verts, vindex, idx = [], {}, []

    def vid(x, z):
        k = (round(x * 20), round(z * 20))
        if k not in vindex:
            vindex[k] = len(verts) // 2
            verts.extend([k[0] / 20, k[1] / 20])
        return vindex[k]

    def emit(a, b, c):
        (ax, az), (bx, bz), (cx, cz) = a, b, c
        cr = (bz - az) * (cx - ax) - (bx - ax) * (cz - az)
        if abs(cr) < 1e-6:
            return
        ia, ib, ic = vid(ax, az), vid(bx, bz), vid(cx, cz)
        if len({ia, ib, ic}) < 3:
            return
        idx.extend([ia, ib, ic] if cr > 0 else [ia, ic, ib])

    res = hf.res
    for part in getattr(geom, 'geoms', [geom]):
        if part.is_empty or part.geom_type != 'Polygon':
            continue
        shapely.prepare(part)
        minx, minz, maxx, maxz = part.bounds
        i0 = int(math.floor((minx - hf.x0) / res))
        i1 = int(math.ceil((maxx - hf.x0) / res))
        j0 = int(math.floor((minz - hf.z0) / res))
        j1 = int(math.ceil((maxz - hf.z0) / res))
        I, J = np.meshgrid(np.arange(i0, i1), np.arange(j0, j1))
        I, J = I.ravel(), J.ravel()
        X0 = hf.x0 + I * res
        Z0 = hf.z0 + J * res
        cells = shapely.box(X0, Z0, X0 + res, Z0 + res)
        inside = shapely.contains_properly(part, cells)
        touch = shapely.intersects(part, cells) & ~inside
        for k in np.nonzero(inside)[0]:
            x0, z0 = X0[k], Z0[k]
            A, B, C, D = (x0, z0), (x0 + res, z0), (x0, z0 + res), (x0 + res, z0 + res)
            emit(A, C, B)
            emit(B, C, D)
        for k in np.nonzero(touch)[0]:
            x0, z0 = X0[k], Z0[k]
            A, B, C, D = (x0, z0), (x0 + res, z0), (x0, z0 + res), (x0 + res, z0 + res)
            for tri in (Polygon([A, C, B]), Polygon([B, C, D])):
                g = part.intersection(tri)
                for pg in getattr(g, 'geoms', [g]):
                    if pg.geom_type != 'Polygon' or pg.area < 1e-4:
                        continue
                    rings = [np.array(pg.exterior.coords)[:-1]] + [np.array(r.coords)[:-1] for r in pg.interiors]
                    allv = np.concatenate(rings)
                    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
                    tris = earcut.triangulate_float64(allv, ends)
                    for t in range(0, len(tris), 3):
                        emit(tuple(allv[tris[t]]), tuple(allv[tris[t + 1]]), tuple(allv[tris[t + 2]]))
    return verts, idx


def write_areas(path, areas):
    """int32 nGroups, (mat, nVerts, nTris) per group, then per group int16 x,z x20 (padded to 4 B) + uint32
    indices. Trailer (readers that stop after the groups ignore it): b'ANG1' + uint16 slab angle per
    'slabs' vertex (0..65535 = 0..pi)."""
    order = ['pavers', 'asphalt', 'slabs', 'gravel']
    head = [len(order)]
    body = b''
    for i, mat in enumerate(order):
        a = areas.get(mat, ([], []))
        v, ix = a[0], a[1]
        head += [i, len(v) // 2, len(ix) // 3]
        q = np.round(np.array(v, dtype=np.float64) * 20).astype('<i2') if v else np.zeros(0, '<i2')
        b = q.tobytes()
        if len(b) % 4:
            b += b'\0' * (4 - len(b) % 4)
        body += b + np.array(ix, dtype='<u4').tobytes()
    ang = areas.get('slabs', ([], [], []))[2] if 'slabs' in areas else []
    body += b'ANG1' + np.round(np.array(ang, dtype=np.float64) / math.pi * 65535).clip(0, 65535).astype('<u2').tobytes()
    data = struct.pack(f'<{len(head)}i', *head) + body
    with open(path, 'wb') as f:
        f.write(gzip.compress(data, 9, mtime=0))
    return os.path.getsize(path)


# ----------------------------------------------------------------------------------------------
MOUTH_RUN = 6.0   # m outside a tunnel mouth over which the draped road eases from the portal level to the ground


def drawn_walls():
    """the retaining walls, tunnel mouths and barrels as drawn (public/data/walls, from the last run of pipeline/walls), or []"""
    try:
        return json.loads(gzip.open(os.path.join(OUT, '..', 'walls', 'walls.json.gz')).read())['walls']
    except (OSError, KeyError, ValueError):
        return []


def drawn_houses(hf):
    """the footprints of the houses as drawn where they stand on the ground (public/data/buildings, from the last run of pipeline/buildings), or []"""
    try:
        raw = gzip.open(os.path.join(OUT, '..', 'buildings', 'footprints.bin.gz')).read()
    except OSError:
        return []
    out, o = [], 8
    for _ in range(struct.unpack_from('<I', raw, 4)[0]):
        _, y0, _, n = struct.unpack_from('<IffI', raw, o)
        ring = np.frombuffer(raw, '<f4', 2 * n, o + 16).reshape(-1, 2).astype(float)
        o += 16 + 8 * n
        if n > 2 and y0 < float(hf.h(*ring[0])) + 2:        # (not a floor over a passage)
            out.append(Polygon(ring).buffer(0))
    return out


def tunnel_grades(ways, hf, report):
    """Open tunnels (QA w12 oldtown-01: Barre, Fraisse, Avenue d'Ouchy; w15: Chauderon, Montbenon): a tunnel way that runs
    along a walls barrel (public/data/walls, `k: barrel`, behind `thru` portals) lies on its floor (straight between the two
    mouths' road levels, `y0`; a tunnel may be several ways), not over the hill above it: it gets `ys` and is drawn like a
    deck. Each mouth, open or closed, also gets a zone (render.json `mouths`)
    where the draped surfaces outside it ease from y0 to the ground over MOUTH_RUN m instead of climbing the
    headwall's heightfield cell."""
    walls = drawn_walls()
    if not walls:
        return []
    portals = [((p[0] + p[4]) / 2, (p[1] + p[5]) / 2, float(e['y0']), math.hypot(p[4] - p[0], p[5] - p[1]) / 2)
               for e in walls if e.get('k') == 'portal' and e.get('thru') for p in [e['p']]]
    near = lambda x, z: min(((math.hypot(q[0] - x, q[1] - z), q) for q in portals), default=(math.inf, None))
    tunnels = []
    for e in walls:
        if e.get('k') == 'barrel':
            P = np.array(e['p'], float).reshape(-1, 4)
            # how far beside its axis a way may run: in a wide one a pavement does (w16, Fraisse)
            reach = 2.2 if e['open'][0] < 10 else e['open'][0] / 2 - 1.0
            tunnels.append((LineString(P[:, :2]), np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]), P[:, 2], reach))
    mouths, done = [], []
    stairs = [w for w in ways if w['kind'] == 'steps' and len(w['x']) > 1]
    for w in ways:
        if not w['tunnel'] or len(w['x']) < 2:
            continue
        x, z = np.array(w['x'], float), np.array(w['z'], float)
        # (the way has sharp corners, the barrel round ones)
        t = next((t for t in tunnels if all(t[0].distance(Point(px, pz)) < t[3] for px, pz in zip(x, z))), None)
        if t is None:
            continue
        w['ys'] = [float(np.interp(t[0].project(Point(px, pz)), t[1], t[2])) for px, pz in zip(x, z)]
        w['grade'] = True
        w['indoor'] = False   # (a covered sidewalk one can ride through: Fraisse)
        for k, k2 in ((0, 1), (len(x) - 1, len(x) - 2)):
            d, end = near(x[k], z[k])
            if d >= 4.0:
                continue  # it goes on underground
            if any(math.hypot(x[k] - q['x'][e], z[k] - q['z'][e]) < 0.5 for q in stairs for e in (0, -1)):
                continue  # a flight of steps begins there (w17, Escaliers du Marche): it has its own shape, no street eases down to it
            mx, mz, y0, half = end
            ux, uz = x[k] - x[k2], z[k] - z[k2]
            ul = math.hypot(ux, uz) or 1.0
            ux, uz = ux / ul, uz / ul
            yB = float(hf.h(mx + ux * MOUTH_RUN, mz + uz * MOUTH_RUN))
            mouths.append([r2(mx), r2(mz), round(ux, 4), round(uz, 4), r2(half), r2(MOUTH_RUN), r2(y0), r2(yB)])
        done.append({'id': w['osm']['id'], 'name': w['name'], 'y0': [r2(w['ys'][0]), r2(w['ys'][-1])], 'length': r1(np.hypot(np.diff(x), np.diff(z)).sum())})
    # a mouth that stays closed (w15): the street in front of it ends at its headwall just the same (Riponne car park: the
    # asphalt at the end of the entrance climbed the hill behind it and stood in the opening)
    for e in walls:
        if e.get('k') == 'portal' and not e.get('thru') and e['open'][0] > 3:
            ax, az, bx, bz = e['p'][0], e['p'][1], e['p'][4], e['p'][5]
            L = math.hypot(bx - ax, bz - az) * e['s']
            mx, mz, ux, uz = (ax + bx) / 2, (az + bz) / 2, -(bz - az) / L, (bx - ax) / L   # towards the low side: out of the hill
            yB = float(hf.h(mx + ux * MOUTH_RUN, mz + uz * MOUTH_RUN))
            mouths.append([r2(mx), r2(mz), round(ux, 4), round(uz, 4), r2(abs(L) / 2), r2(MOUTH_RUN), r2(e['y0']), r2(yB)])
    # A passage beside a road tunnel comes out at the foot of the wall that holds the hill, and what lies straight before it is
    # that hill: the street in front rises like the one next to it (w16, Fraisse: its pavement climbed 3 m in front of the mouth)
    for m in mouths:
        big = [o for o in mouths if o[4] > 2 * m[4] and math.dist(o[:2], m[:2]) < o[4] + m[4] + 2 and o[2] * m[2] + o[3] * m[3] > 0.98]
        if big:
            m[7] = r2(m[6] + big[0][7] - big[0][6])
    report['tunnelGrades'] = done
    print('tunnel grades:', done)
    return mouths


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(REPORT, exist_ok=True)
    report = {}
    hf = Heightfield()
    elements = load_osm()
    ovt, n_ovt = load_overture()
    ways = deck_parts(select_ways(elements))
    for w in ways:
        classify(w)
    # Overture enrichment / cross-check
    oc = collections.Counter()
    for w in ways:
        t = w['tags']
        fixed = (WIDTHS[w['osm']['id']], 'photo') if w['osm']['id'] in WIDTHS else None
        o = ovt.get(w['osm']['id'])
        if not o:
            oc['osm ways without an Overture segment'] += 1
            w['width'], w['wsrc'] = fixed or way_width(w['kind'], t)
            w['name'], w['surface'] = t.get('name'), t.get('surface')
            continue
        oc['osm ways matched to Overture'] += 1
        w['name'] = t.get('name')
        if not w['name'] and len(o['names']) == 1:
            w['name'] = next(iter(o['names']))
            oc['names filled from Overture'] += 1
        w['surface'] = t.get('surface')
        if not w['surface'] and o['surface'] and o['surface'] != 'unknown':
            w['surface'] = o['surface']
            oc['surfaces filled from Overture'] += 1
        w['width'], w['wsrc'] = fixed or way_width(w['kind'], t, o['width'])
        if w['wsrc'] == 'overture:width':
            oc['widths filled from Overture'] += 1
        if ('is_bridge' in o['flags']) != w['bridge']:
            oc['bridge flag disagreements'] += 1
        if ('is_tunnel' in o['flags']) != w['tunnel'] and t.get('tunnel') != 'building_passage':
            oc['tunnel flag disagreements'] += 1
        if o['class'] and o['class'] != w['kind'] and not (o['class'] == 'unknown'):
            oc['class differs (osm vs overture)'] += 1
    for w in ways:
        if w.get('survey') and surveyed.DECKS[w['osm']['id']].get('width'):
            w['width'], w['wsrc'] = float(surveyed.DECKS[w['osm']['id']]['width']), 'survey'
    street.widths(ways, report)                    # kerb to kerb as surveyed
    street.fit_sidewalks(ways, report, drawn_walls(), drawn_houses(hf))
    wids = {w['osm']['id'] for w in ways}
    oc['overture road segments (whole extract)'] = n_ovt
    oc['overture-referenced OSM ways absent from our OSM core set'] = 0
    report['overture'] = dict(oc)
    report['widthSources'] = dict(collections.Counter(w['wsrc'] for w in ways))

    surveyed.separate(ways, hf, report)
    groups, approaches = bridge_heights(ways, hf, report)
    structures, decks, solids = bridge_structures(ways, groups, elements, hf, report)
    approaches = bridge_fix.fix_ends(ways, approaches, hf, report)
    # an approach must start at its deck's end height: where the deck was levelled elsewhere (Bessières
    # north sidewalk 919950620 at 509.4, its street 5 m up at 514.7: QA w10 oldtown-11, the terrain
    # pinned a 5 m spike to the stray approach) the street meets the deck at another level: no approach
    end_y = {}
    for w in ways:
        if w['bridge'] and w.get('ys') is not None:
            for k in (0, -1):
                end_y.setdefault(w['nodes'][k], []).append(w['ys'][k])
    keep_ap = []
    for ap in approaches:
        ys_ = end_y.get(ap['node'])
        if ys_ and min(abs(y - ap['pts'][0][2]) for y in ys_) > 0.6:
            report.setdefault('approachesDropped', []).append(ap['node'])
            continue
        keep_ap.append(ap)
    approaches = keep_ap
    for ap in approaches:
        decks.append({'id': f"approach/{ap['node']}", 'name': None, 'railings': False, 'width': ap['width'],
                      'pts': ap['pts'], 'approach': True})
    bridge_fix.join_hanging(structures, decks, report)
    bridge_fix.clamp_decks(structures, decks, hf, report)
    bridge_fix.flare_joints(structures, decks, report)
    bridge_fix.postprocess(structures, ways, hf, report)
    bridge_fix.split_notched(structures, decks)
    bridge_fix.end_seams(ways, hf, report, approaches)
    # outline bridges (OSM man_made=bridge area) whose deck ends above / below the street beyond it: the DTM
    # has the abutment cliff right at the end (Grand-Pont west end: deck 492.4, Rue du Grand-Pont 491.3:
    # a 1.1 m step under the trolleybuses, QA w12 flon-02). Ramp deck at <= 8 % from the end down / up to
    # the ground along the axis.
    report['outlineRamps'] = []
    for st_ in structures:
        if not st_.get('outline'):
            continue
        S = st_['stations']
        n = len(S) // 5
        if n < 2:
            continue
        for end in (0, n - 1):
            o = 1 if end == 0 else n - 2
            x0, z0, y0, uL0, uR0 = S[5 * end:5 * end + 5]
            dx, dz = x0 - S[5 * o], z0 - S[5 * o + 1]
            dl = math.hypot(dx, dz) or 1.0
            dx, dz = dx / dl, dz / dl
            g3 = float(hf.h(x0 + dx * 3, z0 + dz * 3))
            if not 0.4 < abs(y0 - g3) < 3.0:
                continue
            T = None
            for t in np.arange(2.0, 30.01, 0.5):
                if abs(y0 - float(hf.h(x0 + dx * t, z0 + dz * t))) <= 0.08 * t:
                    T = float(t)
                    break
            if T is None:
                continue
            gT = float(hf.h(x0 + dx * T, z0 + dz * T))
            pts = []
            for t in np.linspace(0.0, T, max(2, int(T / 2) + 1)):
                f = t / T
                pts.append([r2(x0 + dx * t), r2(z0 + dz * t), r2(y0 + (gT - y0) * f * f * (3 - 2 * f) - 0.02)])
            decks.append({'id': f"approach/{st_['id']}/{end}", 'name': None, 'railings': False,
                          'width': r2(min(14.0, uR0 - uL0)), 'pts': pts, 'approach': True})
            report['outlineRamps'].append({'id': st_['id'], 'end': end, 'deck': r2(y0), 'ground3': r2(g3), 'length': T})

    # a ground way passing through a node of a deck way far above or below it (OSM: Ruelle du Grand-Pont under
    # the Grand-Pont sidewalks, node 9812552798): the ground way gets its own node id there (9e12 + id) so
    # the network does not connect two levels; the shared position stays
    deck_y = {}
    for w in ways:
        if w['bridge'] and w.get('ys') is not None:
            for n, y in zip(w['nodes'], w['ys']):
                deck_y.setdefault(n, y)
    split = []
    for w in ways:
        if w['bridge'] and w.get('ys') is not None:
            continue
        for k, n in enumerate(w['nodes']):
            # (interior nodes only: a way ending on a deck is an approach, kept connected)
            if 0 < k < len(w['nodes']) - 1 and n in deck_y and abs(hf.h(w['x'][k], w['z'][k]) - deck_y[n]) > 2.5:
                w['nodes'] = list(w['nodes'])
                w['nodes'][k] = 9_000_000_000_000 + n
                split.append([w['osm']['id'], n])
    report['levelSplitNodes'] = split
    print(f'level-split nodes: {len(split)}', split[:10])
    mouths = tunnel_grades(ways, hf, report)
    ways = cut_ways(ways, report)
    areas = None if '--bridges-only' in sys.argv else build_areas(ways, elements, hf, report)
    street.clear_squares(ways, report.pop('_squares', []), report)

    # roads.json
    out_ways = []
    zebras = {q[0] for q in street.survey()['zebras']}
    dropped_indoor, tags_of = 0, {}
    # (the station passages the gare hero layer keeps open: hero-gare colliders.corridors, ways it needs)
    try:
        keep_ids = set(json.load(open(os.path.join(OUT, '..', 'hero-gare', 'gare.json')))['colliders']['corridors'])
    except (OSError, KeyError, ValueError):
        keep_ids = set()
    for w in ways:
        # indoor corridors (indoor=yes, or a level other than 0 off a bridge) are not streets: not in the data
        # at all, so the crowd / traffic / robot never route through a building (QA w12 oldtown-06, Rumine)
        lv = parse_levels(w['tags'].get('level'))
        if w['osm']['id'] in keep_ids:
            pass
        elif w['tags'].get('indoor') not in (None, 'no') or (w['indoor'] and not w['tunnel']) or \
                (lv and any(v != 0 for v in lv) and not w['bridge'] and not w['tunnel']):
            dropped_indoor += 1
            continue
        rec = {'id': w['osm']['id'], 'name': w['name'], 'kind': w['kind'], 'width': r2(w['width']),
               'bridge': w['bridge'], 'tunnel': w['tunnel'], 'layer': w['layer'], 'steps': w['steps'],
               'oneway': w['oneway'], 'surface': w['surface'], 'nodes': w['nodes'],
               'pts': [v for k in range(len(w['nodes'])) for v in (r1(w['x'][k]), r1(w['z'][k]))]}
        if (w['bridge'] or w.get('grade')) and 'ys' in w:
            rec['ys'] = [r2(y) for y in w['ys']]
        if w.get('e') and abs(w['e'][-5] / 10 - LineString(list(zip(w['x'], w['z']))).length) < 0.6:
            rec['e'] = w['e']
        if w['area']:
            rec['area'] = True
        if w['indoor']:
            rec['indoor'] = True
        t = w['tags']
        if t.get('footway') in ('sidewalk', 'crossing', 'traffic_island'):
            rec['footway'] = t['footway']
            if t['footway'] == 'crossing':
                rec['marked'] = w['osm']['id'] in zebras
        if t.get('lanes'):
            rec['lanes'] = t['lanes']
        if t.get('step_count'):
            try:
                rec['stepCount'] = int(t['step_count'])
            except ValueError:
                pass
        if t.get('lane_markings') == 'no':
            rec['laneMarkings'] = False
        tags_of[rec['id']] = t
        out_ways.append(rec)
    lanes = street.Lanes(out_ways)
    for rec in out_ways:                # lane centres, cm right of the line: [against it, along it]; 1 where the outermost one is a bus lane
        if rec.get('e') and rec['kind'] not in street.NO_LANES:
            rec['lc'], bus = lanes.of(rec, tags_of[rec['id']])
            if any(bus):
                rec['bus'] = bus
    lips = bridge_fix.end_lips(out_ways, decks, hf, MOTOR, report)
    report['deckLips'] = len(lips)
    sizes = {}
    sizes['roads.json'] = write_json(os.path.join(OUT, 'roads.json'), {
        'version': 1, 'source': 'OpenStreetMap contributors (ODbL), Overture Maps (names/surfaces fill-in)',
        'bounds': BOUNDS, 'ways': out_ways})
    report['indoorDropped'] = dropped_indoor
    sizes['bridges.json'] = write_json(os.path.join(OUT, 'bridges.json'), {
        'version': 1, 'structures': structures, 'decks': decks, 'solids': solids})
    if '--bridges-only' in sys.argv:  # bridges.json + roads.json (ys) only; keep areas/render as they are
        report['sizes'] = sizes
        with open(os.path.join(REPORT, 'pipeline.json'), 'w') as f:
            json.dump(report, f, indent=1, ensure_ascii=False)
        print(json.dumps(report['bridgeFix'] | {'byStructure': len(report['bridgeFix']['byStructure'])}),
              'endSeams', len(report['endSeams']))
        return
    write_areas(os.path.join(OUT, 'areas.bin.gz'), areas)
    sizes['render.json'] = write_json(os.path.join(OUT, 'render.json'), {
        'version': 1, 'inSquare': report.get('inSquare', []), 'inSlabs': report.get('inSlabs', []),
        'inArea': sorted(set(report.get('inArea', []))), 'lift': [w['osm']['id'] for w in ways if w.get('lift')], 'trim': report.get('trim', {}),
        'steep': [[round(c, 1) for p in CURATED_SQUARES[k][1] for c in p] for k in STEEP_SQUARES],
        'mouths': mouths, 'lips': lips, 'corners': street.corners(out_ways),
        'islands': [q[1:] for q in street.survey()['islands'] if q[0] not in {w['osm']['id'] for w in ways if w['bridge']}]})
    # squares off the steep banks, and only the triangles the ground needs
    subprocess.run(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fit_areas.mjs')], check=True)
    sizes['areas.bin.gz'] = os.path.getsize(os.path.join(OUT, 'areas.bin.gz'))

    report['ways'] = len(out_ways)
    report['kinds'] = dict(collections.Counter(w['kind'] for w in ways).most_common())
    report['bridgeWays'] = sum(1 for w in ways if w['bridge'])
    report['tunnelWays'] = sum(1 for w in ways if w['tunnel'])
    report['hiddenWays'] = sum(1 for w in ways if w['hidden'])
    report['areaWays'] = sum(1 for w in ways if w['area'])
    report['lengthKm'] = round(sum(LineString(list(zip(w['x'], w['z']))).length for w in ways) / 1000, 1)
    report['sizes'] = sizes
    with open(os.path.join(REPORT, 'pipeline.json'), 'w') as f:
        json.dump(report, f, indent=1, ensure_ascii=False)
    print(json.dumps({k: report[k] for k in ('ways', 'lengthKm', 'bridgeWays', 'tunnelWays', 'hiddenWays', 'areaWays',
                                             'sizes', 'overture', 'widthSources', 'areaSources', 'areas')},
                     indent=1, ensure_ascii=False))
    for b in report['bridges']:
        print(f"  bridge {b['id']:<24} {str(b['name'])[:28]:<28} {b['style']:<5} L={b['length']:6.1f} "
              f"clear={b['maxClearance']:5.1f} piers={b['piers']} arches={b['arches']}")


if __name__ == '__main__':
    main()
