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
import fronts  # noqa: E402
import older  # noqa: E402  (places as they were before their building works, w19)
import parks_theatre  # noqa: E402
import pavements  # noqa: E402
import square_tones  # noqa: E402
import street  # noqa: E402
import wedges  # noqa: E402
import surveyed  # noqa: E402
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'metro'))
import wells as open_wells  # noqa: E402
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'shore'))
from basins import basins  # noqa: E402
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'walls'))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'terrain'))
import tops  # noqa: E402  (w19: gardens and car parks on garages and halls, no houses)
from north import LANES, NODES, THROUGH  # noqa: E402  (tagged passages that are tunnels, lanes between walls, w19)
import southeast  # noqa: E402
import northwest  # noqa: E402
import ouchy  # noqa: E402
street.SURVEYED_AT.update(NODES)
import southwest  # noqa: E402
street.SURVEYED_AT.update(southwest.NODES)
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'stairs'))
import widths as stair_widths  # noqa: E402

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


# what lies there where the map names another stone (their tone: PATHS in pavements.py)
SURFACES = {44314699: 'sett',      # the drive up to the terrace of the Tribunal federal (photo of 2023, w20; the terrace itself: DRIVES in yard_paths.py)
            329819569: 'paving_stones', 329819570: 'paving_stones', 329819571: 'paving_stones', 329819572: 'paving_stones',      # to the four basins at the Rue du Bugnon (photo, w19)
            339247313: 'paving_stones', 1024238811: 'paving_stones',      # Olympic park, the terrace of the kiosk and the canal: small pale pavers, no setts (photo, w19)
            614748454: 'asphalt',                                         # Place de la Madeleine: the way round the lawn, old asphalt with grit, no setts (photos of 2020, report 127)
            333458761: 'fine_gravel',                                         # Esplanade de Montbenon, the promenade before the water mirror: pale gravel (laser of 2025, photo of 2023, report 157)
            995955407: 'asphalt'}                                         # Plateforme 10, in front of the arcades: coarse asphalt, no cobbles (photos of 2019 to 2023, w20)
# measured on the aerial photo, where one lane is squeezed between a wall and a sidewalk
WIDTHS = {**LANES, 329819569: 1.1, 329819570: 1.1, 329819571: 1.1, 329819572: 1.1,   # the ways of rough slabs to the basins at the Rue du Bugnon (photo, w19)
          2140000001: 1.8, 1164427998: 1.2,   # the ledge between two walls over the Chemin des Clochetons (laser, w19)
          1368643494: 1.6,   # Place Liliane-Bergier (photo, w20)
          46784988: 3.0,   # onto the car park over the tracks: 2.9 m between the tower and the wall at the edge of the deck (laser, w19)
          23406794: 3.8,   # Parking Riponne, the ramp between its two walls (laser, w19)
          126813524: 6.8, 61454011: 6.8,   # Rue des Deux-Marchés, the ramp between its two walls (laser, w19)
          45838374: 4.2, 44389946: 4.2,     # (the second between two hedges, laser 2025, w20)
          44780635: 2.2,     # garage ramp between two walls, as wide as before it was cut at the gate (w19)
          1356399202: 1.2,   # Avenue des Alpes, between the parked cars and the edge of the wall over the yards (laser, w19)
          25507652: 1.6,     # the ramp at the Rue des Terreaux, 2.1 m between its walls (w19)
          1360832603: 3.0,   # the yellow lane on the ramp at Place de la Riponne
          44986022: 3.8,     # garage ramp below the Montbenon terrace, between its walls
          329763646: 1.1,    # stair below the Avenue Benjamin-Constant, between its walls
          338130936: 2.6, 338130937: 2.4,   # the garage ramps in that avenue's sidewalk
          45780262: 3.8,     # Rue du Rôtillon, 2 to 5 m between the houses and the wall over the Ruelle du Flon
          1077688688: 2.2,   # Plateforme 10, the way along the museum to the foot of the stair (as wide as the stair)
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
    return older.elements(d['elements'])      # (the Place de la Gare as in 2020)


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
# x, z) moves that node (nodes of this way only); (node, x, z, id) puts in the point `id` of another way, so that the two meet there. Position of stair and street: swissALTI3D 0.5 m, SWISSIMAGE (w15).
RESHAPE = {
    # Chemin de Bellevue below the Avenue Charles-Secrétan: mapped up to 3.3 m beside its middle, on the garden above its wall (laser 2025, photo of 2023, w20)
    465127090: [(1444880279, None, 881.9, -560.8), (155023321, None, 879.35, -544.1), (155023319, 882.1, -575.7), (1444880279, 880.85, -547.85), (1444880279, 881.9, -551.9),
                (155023321, 860.7, -513.3), (155023321, 864.9, -520.1), (155023321, 869.1, -526.9), (155023321, 873.1, -533.9), (155023321, 875.3, -537.2), (155023321, 877.35, -540.6)],
    # reports 127 and 130: the level ends of two flights by hand (pipeline/stairs/by_hand.json); the way goes on from there over the ground
    164244499: [(561177095, -6.69, -958.29)],
    45269833: [(585125030, 137.52, -1142.02)],
    # Montbenon: the steps from the Avenue Jean-Jacques-Mercier up to the esplanade, mapped 10 m too far east and turned round (laser 2025, w19, report 119;
    # pipeline/stairs/by_hand.json). Their foot lies on the pavement below, a point more in its line
    560084448: [(5401239963, None, -502.95, -733.2), (5401239964, None, -500.9, -731.88), (5401239965, None, -498.3, -731.19), (5401239966, None, -495.7, -730.5), (5401239967, None, -495.65, -728.9),
                (5401239968, None, -495.6, -727.3), (5401239969, None, -497.2, -727.25), (5401239970, None, -498.8, -727.2), (5401239971, None, -500.4, -727.15), (5401239962, None, -502.0, -727.1)],
    862069089: [(288883205, -311.7, -213.5)],      # Place des Saugettes: round the end of a bench
    # two paths led through the columns of buried containers: past them on the side one walks (aerial photo of 2023, laser 2025, w28)
    914791085: [(9965552335, -1084.75, -293.3), (9965552335, -1085.1, -289.0)],
    345036308: [(3459235153, None, 239.6, 872.4), (4601334963, 238.4, 876.5)],
    223257474: [(2321769694, None, -656.7, -1367.0)],      # Rue du Petit-Beaulieu: ends 1 m before the doors of the garage it was mapped into (laser 2025, w27)
    # Avenue de la Gare, at the bike station Mirabeau: mapped through its column and the two street trees; people walk behind them, along the shops
    # (photos of 2017 and 2023, both trees in the laser of 2025; w20x, report 150)
    1355621909: [(12546021712, None, 176.4, -307.4), (12546021712, 190.5, -306.45), (12546021712, 186.5, -306.95), (12546021712, 181.5, -307.4), (12546021712, 177.9, -307.5)],
    # avenue west of the station: mapped right through two street trees; people walk between them and the wall of the terrace (photos of 2016, laser 2025, w30)
    1034154455: [(9527106590, None, -492.22, -361.45), (9527106591, None, -517.38, -358.75), (9527106595, None, -537.68, -347.92)],      # (its last point lay on the very face of a wall: see below)
    # pavements on which the gate of a 30 zone or a post stands: the path passes beside it (laser 2025, w20x)
    1087669683: [(9527106526, -730.42, -292.27), (9527106526, -728.72, -291.29), (12574594861, None, -731.98, -292.35)],      # Avenue du Mont-d'Or
    919950546: [(8542784898, 390.13, -789.54), (8542784899, None, 390.42, -788.7)],      # Rue de l'Ancienne-Douane
    713462258: [(6708224050, 931.78, -873.44), (6708224050, 929.91, -874.54), (6708224050, 929.37, -876.26), (6708224050, 930.28, -878.2),      # Avenue de Beaumont
                (12640887610, 912.83, -943.28), (12640887610, 912.06, -944.72), (12640887610, 911.5, -946.43), (12640887610, 911.3, -948.04)],
    1355664230: [(12546401036, -705.09, -275.3), (12546401036, -703.62, -276.07), (12546401036, -701.87, -276.48)],      # Avenue de Milan
    1359071523: [(12579121812, -625.13, -539.14), (12579121812, -626.75, -539.28), (12579121812, -628.49, -539.74), (12579121812, -629.96, -540.43)],      # Chemin de Mornex
    1356397811: [(12553809728, -21.79, -264.14), (12553809728, -23.26, -264.8), (12553809728, -24.84, -265.67), (12553809728, -26.18, -266.54)],      # Avenue de la Rasude
    919950555: [(8542795240, 384.36, -640.0), (8542795240, 383.09, -639.04), (8542795241, None, 385.65, -640.78)],      # Avenue du Tribunal-Fédéral
    1356430451: [(12554075373, 739.1, 564.04), (12554075373, 738.3, 562.8), (12554075374, None, 739.66, 564.77)],      # Chemin de Chamblandes
    541582113: [(5236825175, None, 736.2, 643.2)],      # the cycle lane passes the refuge with the board of the 30 zone on its right, not over it (photo of 2023, laser 2025, w20x)
    48580016: [(617026806, 910.5, -984.0), (3372346309, None, 915.0, -986.0)],      # Avenue de Beaumont: the drive runs north of the planted bed, the map had it over the end of its wall (w20x)
    # Rue Saint-Martin, before the police headquarters: in the middle between the house and the green bollards along the kerb, the map had it on their line (laser 2025, w27)
    1086735509: [(9957377056, 256.35, -1213.2), (9957377056, 257.1, -1210.2), (9957377057, None, 256.15, -1215.5), (9957377057, 255.5, -1219.9), (9957377057, 255.85, -1217.6),
                 (9957377058, None, 255.25, -1221.3), (9957377058, 254.65, -1223.0)],
    # Rue Centrale under the Grand-Pont: a pier stands in the strip between its two lanes (photo of 2023); the map's straight line led through the lane beside it (w20)
    86072783: [(367379238, -186.11, -695.64), (367379238, -196.22, -689.17)],
    # Avenue des Jordils: the narrow lane between the two pale squares, mapped 1.6 m beside its middle (photo of 2023, w19)
    959889220: [(564447976, None, -471.1, 481.2), (564447976, -496.0, 498.0), (564447976, -486.4, 490.1)],
    # Rue du Bugnon, the four basins: round them between the basin and the stone seats in its corners, and straight through the middle of the hedges' openings (laser 2025, w19)
    329819569: [(3367658599, None, 443.2, -964.7), (7179360330, None, 442.9, -962.4), (7179360331, None, 439.8, -962.9), (7179360332, None, 438.9, -956.7), (7179360329, None, 442.0, -956.2), (3367657873, None, 441.7, -954.0)],
    329819570: [(3367657885, None, 480.3, -959.4), (7179360353, None, 480.0, -957.1), (7179360357, None, 476.8, -957.6), (7179360358, None, 475.9, -951.4), (7179360356, None, 479.1, -950.9), (3367657859, None, 478.7, -948.7)],
    329819571: [(3367657892, None, 461.8, -962.1), (7179360347, None, 461.4, -959.8), (7179360350, None, 458.3, -960.3), (7179360349, None, 457.4, -954.1), (7179360348, None, 460.5, -953.6), (3367657866, None, 460.2, -951.4)],
    329819572: [(3367657878, None, 498.7, -956.8), (7179360359, None, 498.4, -954.6), (7179360363, None, 495.3, -955.0), (7179360364, None, 494.4, -948.8), (7179360362, None, 497.5, -948.3), (3367657852, None, 497.1, -946.1)],
    769095947: [(7179360330, None, 442.9, -962.4), (7179360333, None, 446.0, -962.0), (7179360334, None, 445.1, -955.8), (7179360329, None, 442.0, -956.2)],
    769095951: [(7179360347, None, 461.4, -959.8), (7179360351, None, 464.6, -959.4), (7179360352, None, 463.7, -953.2), (7179360348, None, 460.5, -953.6)],
    769095952: [(7179360353, None, 480.0, -957.1), (7179360354, None, 483.1, -956.7), (7179360355, None, 482.2, -950.5), (7179360356, None, 479.1, -950.9)],
    769095953: [(7179360359, None, 498.4, -954.6), (7179360360, None, 501.5, -954.1), (7179360361, None, 500.6, -947.9), (7179360362, None, 497.5, -948.3)],
    102328121: [(1181267499, None, 878.4, 238.5)],   # down to the garage under a court, 3 m below it: as far as its door (laser 2025, w20); it climbed up through the wall
    1086220749: [(5401239962, None, -502.0, -727.1)], 1307019568: [(12104140383, None, -490.6, -730.5)], 1307019566: [(12104140383, None, -490.6, -730.5), (12104140383, -502.95, -733.2, 5401239963),
                 (12104140386, None, -562.15, -753.0), (12104140387, None, -564.6, -752.95), (12104140387, -565.6, -752.35), (12104140388, None, -567.05, -750.75)],      # (round the corner of the terrace: it ran half under its balustrade)
    # Quai de Belgique: the two short flights down to the water beside the platform of the Vierge du Lac, 0.3 to 1 m beside their walls (pipeline/shore/traced.json)
    338980868: [(3461649512, None, -347.72, 837.73), (3461649513, None, -350.0, 836.43)], 338980869: [(3461649510, None, -336.18, 838.86), (3461649511, None, -333.69, 838.01)],
    338980343: [(3461649512, None, -347.72, 837.73), (3461649510, None, -336.18, 838.86)],
    # Two stairs mapped into the walls beside them (laser 2025, w19): pipeline/stairs/by_hand.json has their flights
    411343384: [(4130341396, -874.9, -869.9), (4130341396, -881.6, -869.9), (4130341396, -881.6, -871.4), (5337044719, None, -874.9, -861.1), (5588649635, None, -865.9, -858.6), (5588649635, -862.2, -856.6), (5588649634, None, -858.7, -856.3)], 584711580: [(5588649634, None, -858.7, -856.3)], 342363414: [(3493690280, None, 776.1, -1253.1), (3493690280, 776.55, -1257.4)],
    # Passage de l'Hôtel de Ville: mapped 1.3 m beside the arch on the Place de la Louve (photos, report 99; src/world/hero-palud/hdv-passage.js)
    44386781: [(564137040, None, -102.0, -832.8), (671434153, None, -74.25, -851.55)], 337140170: [(564137040, None, -102.0, -832.8)],
    345026555: [(564137040, None, -102.0, -832.8)], 337139678: [(671434153, None, -74.25, -851.55)],
    # Avenue d'Ouchy under the railway: mapped 1 to 3 m east of its middle (street photos, w19; src/world/underpass)
    274137051: [(14004909566, None, -74.4, -136.5), (311749894, None, -77.0, -130.1), (6799332754, None, -79.5, -124.9)],
    # South end of the Pont Bessières: the path at its foot was mapped into the abutment; the path below the stair at (403, -901) ends at the foot of its
    # wall, 3.6 m under the treads it was joined to (laser 2025, w19)
    352463580: [(3582555500, None, 222.2, -727.6)], 304120824: [(3086425418, None, 401.1, -900.9, 'apart')],
    # Ends drawn up or down a wall (laser 2025, w19): the path below the terrace at (17, -409) and the one above the yard at (-148, 682) stop at that wall
    # (along the foot of its wall there, w19: it turned back on itself, a hook of asphalt)
    # Rue de la Grotte, the steps up to the terrace: four more than the map has, their foot 2 m further out (laser 2025, w19; pipeline/stairs/by_hand.json).
    # The way to them, 4.5 m wide, ends beside their foot and not round it: there stands the wall of the terrace (OWN_LINKS joins the two, w20)
    338117867: [(3451835235, None, 7.1, -413.28)], 338117864: [(3451835235, None, 7.55, -412.05, 'apart')],
    338118413: [(3451835232, None, 17.4, -406.6, 'apart')], 165350341: [(567921443, None, -146.3, 683.7, 'apart')],
    # Terrasse Jean-Monnet: the two ways over the square on the roof of house 800 stay on its open edge towards Bel-Air, level with the pavement. From
    # the lift on they were taken for a ramp through the house and pulled the pavement down. The escalators: the lane beside the court (laser 2025, w19)
    363725083: [(3678651607, None, -344.0, -860.6, 'apart')], 992455337: [(695205943, None, -347.36, -864.59)],
    55346682: [(695205947, None, -355.61, -870.02), (695205943, None, -347.36, -864.59)], 86061101: [(695205947, None, -355.61, -870.02)],
    # The edge of the school yard over the Avenue de Beaulieu was mapped on the street, below its wall; the way past the ramp off the Rue de Genève on the ramp's wall (laser 2025, w19)
    46883203: [(3503622837, None, -811.4, -1493.4), (3503622836, None, -817.6, -1482.65, 'apart'), (598575978, None, -816.6, -1482.1), (567555684, None, -780.5, -1462.0)],
    # Rue des Côtes-de-Montbenon: the pavement on top of the wall stays up there, the crossing ends at its foot; Rue du Pré-du-Marché: beside the wall, not in it (w19)
    # Avenue d'Echallens at (-835, -1104): the sidewalk mapped on the face of the garden wall, and its ground dug two pits behind that; along the foot (laser, w19)
    1359079939: [(12579202686, -838.6, -1105.5), (12579202686, -835.6, -1103.1), (12579202686, -831.8, -1101.0)],
    # Chemin des Tonnelles: the sidewalk round the end of the wall of the court, not through it (w19)
    1368677924: [(12675825980, -1024.2, -1262.5), (12675825980, -1022.5, -1264.9), (12675825980, -1020.3, -1267.5), (12675825980, -1016.9, -1271.4),
                 (12675825979, -983.1, -1312.1), (12675825979, -980.0, -1314.1), (12675825979, -978.2, -1315.2), (12675825979, -976.8, -1316.7), (12675825979, -975.5, -1318.2), (12675825979, -975.0, -1319.0),
                 (12675825979, -974.7, -1320.1), (12675825979, -974.0, -1322.0), (12675825979, -973.3, -1323.6)],
    1330192752: [(12104140397, None, -410.6, -719.2), (12307399338, None, -403.3, -718.0), (12307399339, -396.0, -716.3), (12307399339, -384.0, -713.9)], 1381353394: [(12104140397, None, -410.6, -722.75, 'apart')],
    1333223178: [(12104140397, None, -410.6, -722.75, 'apart')], 1333223179: [(12104140397, None, -410.6, -722.75, 'apart')], 1358521172: [(12573591276, None, -322.7, -1148.7)],
    47435350: [(8437761814, None, -586.3, -879.5)], 908724118: [(8437761814, None, -586.3, -879.5)],
    # the metro station CHUV: the ways into the hall end at its doors, or their slope lifted the yard to the terrace over it; the one on that terrace
    # stays clear of its edge
    1559271783: [(14184618332, None, 590.2, -1381.75), (14184618331, None, 590.3, -1385.4)], 1559273832: [(14184618331, None, 590.3, -1385.4)],   # (that node: the foot of the broad steps)
    1559273834: [(14184660818, None, 601.4, -1380.9)],
    1559271785: [(3473444118, None, 595.1, -1377.2)],
    # Chemin des Délices: mapped in the ramp down to the m2; the path is the 2.5 m between that and the wall in the east (laser, w19)
    24814164: [(3802191739, None, -455.74, 246.67), (3802191739, -454.2, 241.2), (9954203864, None, -447.15, 208.83), (610310930, None, -443.01, 186.86)],
    # the court of the station Jordils: its mapped edge lies in the ramp down to the platform; beside that
    1376875718: [(12748863735, None, -505.99, 450.5), (3218893380, None, -507.9, 459.5), (12748863737, None, -528.03, 510.04), (3218893377, None, -522.48, 484.8), (12748863731, None, -519.13, 469.57), (12748863732, None, -517.38, 461.62), (3218893383, None, -516.59, 458.01), (12748863736, None, -514.59, 448.94), (9954178981, None, -514.59, 448.94)],
    47985639: [(610310930, None, -443.01, 186.86)], 1086906102: [(9954203864, None, -447.15, 208.83)],
    # Palais de Rumine, terrace of the south wing: on to the landing beside the pavilion, inside the column with the sphinx (w19)
    342267476: [(13205447693, None, -33.1, -1034.8), (3492901961, None, -37.0, -1037.3)],
    # Rue du Petit-Chene: drawn 3 m off its east facade, inside the ramp of the Tunnel Ouest (4.4 m wide); the street
    # is the 4.7 m between the ramp and the west facade
    86932058: [(590382337, -144.1, -590.3), (5318609767, None, -147.6, -582.0)],
    # Escaliers du Marché, the street below the covered stairs: mapped 1.2 m too near to the granite wall at their foot (laser, w19)
    5119058: [(564148601, -9.4, -870.4), (13691161944, None, -7.75, -873.4)],
    # Avenue des Alpes, the sidewalk beside the wall over the houses' yards: mapped on its face, and up to 1 m past it (laser, w19)
    # (points put in after the same node: the farthest first)
    1356399202: [(12553825074, None, 527.1, 35.0), (12553825074, 535.4, 34.1), (12553825074, 532.4, 35.2), (12553825075, None, 541.9, 33.15), (12553825075, 554.2, 31.1),
                 (12553825075, 550.4, 31.8), (12553825076, None, 561.7, 29.5), (12553825076, 577.7, 26.5), (12553825076, 571.0, 28.0), (12553825077, None, 582.8, 25.3),
                 (12553825077, 590.2, 22.7)],
    # Chemin du Trabandan: the sidewalk mapped on the foot of the wall, 0.6 m further out
    1355620603: [(12546013420, 784.6, 8.0), (12546013420, 784.4, 4.0), (12546013420, 784.35, -2.0), (12546013432, None, 855.5, 155.7)],
    # Path over the yard at (-228, -41): on the terrace, not on its wall
    333166544: [(3402769458, None, -238.1, -44.6, 'apart'), (3402769455, None, -232.3, -44.8), (3402769455, -226.0, -44.0), (3402769453, None, -218.0, -42.2)], 333166540: [(3402769453, None, -218.0, -42.2)],
    # Court at (278, -206): the lane mapped across the wall between its two levels, 4 m apart; it runs along the foot of the wall (laser, w19)
    46785803: [(597819137, 277.0, -205.4), (597819137, 273.2, -211.3), (597819058, None, 279.4, -201.2)],
    # Lane at (150, -200): mapped on the wall between the court and the garden strip 1.3 to 2.8 m above it, and drawn on the strip.
    # It is the court's: 2.5 m further west, falling evenly from 468.5 to 464.6 (laser, w19). At (136, -166) it stops before the edge of the next yard
    761168017: [(597814746, 140.6, -182.4), (597814746, 157.5, -215.5), (597814746, 161.8, -222.1), (7111564717, None, 137.6, -169.2)],
    # Ramp at (55, -292): its bend mapped on the lower level, 2 m below the wall beside the ramp (laser, w19)
    46785034: [(597811408, None, 48.3, -296.1)],
    # Path behind the low wall over the Avenue de Cour's gardens (-1169, 144): mapped on the wall's edge, the steps off the wall made a zigzag of it.
    # On the terrace a metre behind the edge and on to the head of the steps, as photo and laser have it (w19)
    269607196: [(1735035078, -1169.6, 141.6), (1735035078, -1169.8, 139.5), (1735035070, None, -1168.9, 143.2), (1735035070, -1165.2, 145.6),
                (1735035070, -1167.6, 144.3), (12730408279, None, -1162.4, 147.6)],
    161526551: [(1735035120, None, -1176.6, 140.1), (1735035120, -1172.0, 141.9), (1735035120, -1174.9, 140.4), (1735035070, None, -1168.9, 143.2)],
    1374931939: [(12730408279, None, -1162.4, 147.6), (1735035082, None, -1157.6, 150.7)], 1374864587: [(1735035082, None, -1157.6, 150.7)],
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
    # Avenue William-Fraisse: the edge of the deck at its lower mouth, 3.2 m further in than mapped (laser, w19): the mouths of the street and of both
    # sidewalks. The western one runs in the tunnel beside the carriageway, not in a passage of its own (w20, report 137)
    1034154437: [(9527103203, None, -575.46, -311.3), (9527103202, None, -547.78, -354.06)], 1034154438: [(9527103203, None, -575.46, -311.3)],
    1421314418: [(9527103202, None, -547.78, -354.06)],
    24976122: [(271392336, None, -570.08, -307.9)], 28506685: [(271392336, None, -570.08, -307.9)],
    1034154456: [(9527106598, None, -566.4, -305.8)], 1264600388: [(9527106598, None, -566.4, -305.8)],
    # Parking Riponne, the ramp beside the church of Valentin: its roof starts 4 m before the mapped mouth
    23406794: [(767090327, None, -125.2, -1066.4)], 648051268: [(767090327, None, -125.2, -1066.4)],
    # Promenade de la Solitude, the yard lane: mapped across the vegetable plots, 2 m over the yard; it ends in the strip between their wall and the house
    53181646: [(672939838, None, 284.2, -831.5), (672939848, None, 291.0, -829.8)],
    # a yard lane mapped on into the wall at its end
    46771100: [(597699576, None, -776.0, 103.8)],
    # garage ramp below the Montbenon terrace: mapped 1 m off its middle (pipeline/walls 'montbenon-rampe')
    44986022: [(595258418, None, -599.6, -549.1), (595258448, None, -579.8, -542.8)],
    # sidewalk of a bridge, mapped 2 m shorter than the bridge: as long as that, from abutment to abutment
    1355620605: [(12546013432, None, 855.5, 155.7), (12546013435, None, 858.4, 181.1)], 1355620604: [(12546013435, None, 858.4, 181.1)],
    1485120225: [(13615691875, None, -1080.4, -1056.6)],                # Rue de Genève: its middle was mapped along the corner of a house
    # Pont Bessières, its sidewalks: mapped 0.5 m from the edge, on the obelisks (w17)
    # ... and its north end: mapped 2.2 m short of the joint beside the obelisks (laser 2025, w20)
    1086374543: [(9954226020, None, 164.62, -797.63), (9954226021, None, 180.3, -781.1), (9954226022, None, 223.4, -735.4)],
    916821925: [(9954226020, None, 164.62, -797.63), (11668672108, None, 18.2, -914.7)], 1086374544: [(9954226022, None, 223.4, -735.4)],
    # (the eastern one ran out to 7.4 m from the middle, under the railing that leans in at 7.6 m: along the middle of its pavement, w28)
    919950549: [(8542795315, None, 173.6, -805.89), (8542795585, None, 196.6, -781.04), (8542795584, None, 200.35, -776.99), (8542795583, None, 231.8, -742.97)],
    919950620: [(8542795315, None, 173.6, -805.89)], 919950621: [(8542795583, None, 231.8, -742.97)],
    1576963663: [(35295147, None, 169.04, -801.69)], 5119054: [(35295147, None, 169.04, -801.69)],
    # way along the foot of the 7 m wall north of the Rue du Nord: mapped 1.7 m too far west, on top of the wall (w19)
    1350691615: [(12496102838, None, 203.1, -1089.9), (12496102840, None, 203.5, -1088.6)],
    1350691616: [(12496102840, None, 203.5, -1088.6), (12496102841, None, 206.0, -1079.9)],
    1350691617: [(12496102841, None, 206.0, -1079.9), (12496102842, None, 206.6, -1079.2), (12496102843, None, 205.4, -1078.6)],
    # terrace of the church at Rue du Valentin: the path round it was mapped on the face of its wall
    # (and it crossed that wall's end beside the top of the stairs, 1.8 m over them)
    # (and through the corners of three houses in the north)
    375442722: [(3788078157, None, -185.7, -1053.8), (598564419, None, -198.4, -1033.5), (598564419, -209.8, -1039.3), (598564419, -207.2, -1040.2),
                (3788064156, None, -207.6, -1050.4), (3788078158, None, -208.4, -1053.4), (598564416, None, -198.3, -1046.0), (598564417, None, -194.2, -1048.2),
                (598564418, None, -192.6, -1048.0), (598564462, None, -188.2, -1051.6), (3788079564, None, -186.9, -1053.0)],
    # Ruelle du Flon: on the face of the wall under the Rue du Rôtillon; and that street, 1 m over its edge
    298634583: [(3025304791, None, 84.4, -704.5), (3025304792, None, 65.2, -712.7)],
    45780262: [(582976121, 84.6, -699.4)],
    25507652: [(1041280415, None, -554.8, -986.4), (1041280415, -550.0, -983.95)],     # Rue des Terreaux: the ramp, midway between its walls
    1077688688: [(11752486469, None, -742.4, -507.2)],
    44384495: [(567148190, None, -735.3, -1001.4)], 824827080: [(567148190, None, -735.3, -1001.4)],    # Escaliers de Bel-Air: along the wall of the street above
    995955407: [(9196523494, None, -708.2, -481.0)],                    # Avenue William-Fraisse: its start before the foot of the stairs, clear of the corner of their wall (w30)
    1083132614: [(9926430779, None, -687.63, -473.7), (9926430779, -705.14, -479.91), (9196523494, None, -708.2, -481.0)],   # its stairs, mapped 1 m too far north: down the middle of the last flight, then out between the two walls (w30)
    293267941: [(2968464036, None, 47.4, -714.0), (2968464036, 58.5, -714.1)],   # stairs below the wall of Rue du Rôtillon
    # Chemin de Boston, below the wall of the Avenue d'Echallens: mapped 1.8 m from it, in the parked cars
    24597148: [(9140146466, None, -894.7, -1064.3), (563021264, None, -910.6, -1067.9)],
    1077688689: [(9880995983, None, -743.35, -510.1), (11752486470, None, -761.1, -519.97)],   # Plateforme 10: the stairs start in the middle of their opening
    # the robot's last spots (w17). Avenue d'Echallens: the pavement beside the raised walkway, mapped under it
    1358627124: [(12574048203, None, -1075.9, -1273.0), (12574048205, None, -1068.4, -1265.9), (12574048206, None, -1062.03, -1259.33)],
    1574019245: [(12574048206, None, -1062.03, -1259.33), (598641786, None, -1062.83, -1258.23)],
    # ... and the street 0.35 m off that wall, which stands on its mapped edge (laser)
    24025788: [(598641786, None, -1062.83, -1258.23), (4130339488, None, -1049.03, -1246.63), (4130341389, None, -1047.93, -1245.73)], 411343375: [(4130339488, None, -1049.03, -1246.63)],
    # Rue du Pré-du-Marché: down to the lower yard and along the foot of its wall, not in it (laser, w19)
    545328892: [(12040983381, None, -295.6, -1178.8), (598565687, -293.6, -1181.7), (598565687, -289.9, -1186.3), (598565687, -288.6, -1187.9)],
    1299915686: [(12040983381, None, -295.6, -1178.8)],
    # ... two paths mapped through the corner of a house: round it
    1264600386: [(288883227, -518.7, -245.0), (288883227, -518.1, -247.1), (288883227, -516.7, -249.3), (288883227, -513.4, -253.1)],
    44787271: [(1769002726, -57.0, 722.0), (1769002726, -55.6, 717.3)],
    # ... Avenue du Léman, a zigzag stair: the upper flight, mapped on the wall between the two
    1223205820: [(11346351476, None, 1035.9, -189.95), (11346351477, None, 1030.1, -190.5)],
    # ... Rue Pierre-Viret: the passage of the Escaliers du Marché, square through the street's wall; the pavement on that wall, and
    # the two paths past the open stair on the other side
    5119059: [(35296885, 20.2, -905.48)],
    1493604426: [(13686384537, 27.05, -913.7), (13686384537, 28.35, -916.05), (13686384537, 29.0, -916.6)],
    1493604421: [(8515352668, None, 24.1, -916.3), (8515352668, 24.6, -913.3), (8515352668, 24.2, -914.9)],
    # w19, from the robot's rides. Metro Flon, south door: the sidewalk was mapped through its lift, 3 m square
    938961587: [(12912266270, None, -284.4, -785.9), (3224975670, None, -283.9, -786.5)],
    1394931033: [(12912266270, None, -284.4, -785.9), (12912266270, -287.2, -788.1)],   # (and round its totem)
    1394931032: [(12912266270, None, -284.4, -785.9), (12912266270, -282.6, -784.3)],
    # ... round the corner of a house, where the line cut it
    342145012: [(308756017, 43.2, -848.7), (308756017, 33.5, -854.9)],
    520314382: [(5071556897, None, 1090.4, -844.1), (5071556898, None, 1085.1, -849.4)], 520314379: [(5071556898, None, 1085.1, -849.4)],
    293238336: [(2968120313, None, -875.7, 54.3), (2968120314, None, -882.2, 49.8)],
    1358627125: [(12574048214, None, -1206.9, -1342.6)],
    # ... Chemin de la Vuachère: its first metres ran along the end of a footbridge's railing
    248108292: [(268655378, None, 326.9, 415.6), (2549569545, 327.2, 414.3)],
    # ... Escaliers du Flon: between the lift tower and the house; it ran through the gate that closes the tower's stair
    25869607: [(387423493, None, -649.05, -912.8, 'apart'), (9766624415, None, -649.35, -911.9), (9766624415, -650.4, -909.4)],
    # ... Avenue Jules-Gonin: the pavement where a footbridge comes on, round the abutment's end
    1330382672: [(12309237041, -812.0, -834.5), (12309237041, -814.4, -835.7)],
    # ... Grand-Pont, the path up to its east pavement: along the edge of its abutment into the corner of the deck's railing
    1016917368: [(12104140213, -172.9, -674.9)],
    # ... between the two halves of a house 2.3 m apart: along the middle
    375289922: [(8542795661, 101.2, -727.0), (8542795661, 101.2, -736.6)],
    # ... Rue des Fontenailles: its line brushed the corner of the metro stair Jordils, the street is the 5 m beside it
    25119018: [(12376293246, -501.5, 449.3)],
    # ... Rue du Simplon: under the stair of the footbridge; the street is the 4 m south of it
    1264600416: [(13100595963, None, -430.0, -231.8), (561213755, None, -441.6, -235.2)], 1426391875: [(561213755, None, -441.6, -235.2)],
    1425301688: [(13100595963, None, -430.0, -231.8)],
    # ... Route Hélène-Monastier: along the foot of the wall under the Grand-Pont, 5.4 m wide, 2.3 m beside it: the asphalt climbed it in points
    550906292: [(366997940, None, -268.2, -787.0), (366997940, -258.85, -773.15), (366997955, -235.52, -742.28), (366997955, -247.77, -760.55)], 128555676: [(366997940, None, -268.2, -787.0), (1420431819, None, -267.1, -779.05)],
    # Rue Madeleine: where the way from the metro's lift joins it (OWN_LINKS)
    1425862165: [(13106617897, -70.1, -957.4)],
    # Bumps on ways (w19). Place de l'Europe: the stair on its two measured flights, the path from its last step on
    338958733: [(3461418965, None, -265.45, -765.85), (3461418965, -265.95, -772.2), (1420431819, None, -267.1, -779.05)],
    # ... Voie du Chariot, the round stair: the path ends at the edge, not on the lift inside; the stair ends before the ring that lies 5.4 m over its foot
    1025143299: [(12784120666, None, -395.5, -767.23, 'apart')],
    1380921254: [(12784120637, None, -395.95, -769.95), (12784120626, None, -396.0, -769.4, 'apart')],
    # ... Rue du Maupas, the passage: from the lowest step the laser shows
    1091889202: [(3032679934, None, -505.85, -1105.05)], 299283539: [(3032679934, None, -505.85, -1105.05)],
    # ... the garden path at the foot of a raised bed goes on to the foot of the steps beside it, not to their landing 1 m higher
    45193549: [(573529198, None, -861.3, 53.2, 'apart'), (573529219, -859.0, 56.1), (573529219, -856.6, 56.9)],
    # Beside the walls they were mapped into: the drives along two garages and the way past a sunken yard (laser 2025, w19)
    46958723: [(599269326, None, -885.0, -1374.8), (599269301, None, -908.2, -1340.9)], 46958728: [(599269326, None, -885.0, -1374.8)],
    46882587: [(11763940514, None, -423.45, -1302.35, 'apart'), (598571469, None, -405.85, -1323.75)],
    46882588: [(598571469, None, -405.85, -1323.75)],
    344989690: [(3516984376, None, -242.35, 502.9)], 344989691: [(3516984376, None, -242.35, 502.9)],
    # Mapped on over a sheer wall (photo and laser 2025, w19): they end at it. Three passages at the foot of the terrace over them, a path near the
    # Avenue de Tivoli on its terrace, a way into a sunken yard, two garage ramps at their gates, a path over a third ramp
    86089999: [(1420431240, None, -344.5, -689.0, 'apart')], 86089980: [(1420431191, None, -323.5, -682.5, 'apart')],
    86090027: [(8050552915, None, -300.4, -681.0, 'apart')],
    921511875: [(8555363661, None, -1190.9, -734.4, 'apart')],
    53222018: [(12553408220, None, -264.9, -104.9, 'apart'), (673611263, None, -264.7, -104.6)],
    44779366: [(567877451, None, -852.9, 471.9, 'apart')], 44780635: [(567888596, None, -644.6, 482.4, 'apart')],
    86071738: [(998792648, None, -437.8, -995.4, 'apart')],
    # ... mapped on the edge of one: the stair at the Avenue de Milan meets the pavement on top; the path along a house, not in the bed beside it
    1312306489: [(12146739175, None, -776.35, -274.2)],
    1266301425: [(11762337288, -1139.3, -603.0), (11762337288, -1135.9, -593.9)],
    # ... mapped down the bank, 3 m beside the flat path the laser shows
    194171102: [(2046794630, None, -1039.5, -859.6), (2046794631, None, -1015.2, -855.3), (2046794631, -1007.5, -855.1), (2046794629, None, -999.4, -856.4), (2046794630, -1024.0, -857.2), (2046794630, -1032.0, -858.4)],
    # ... the path round a garden, mapped on the foot of its wall: up in the garden
    333166538: [(3402768455, None, -217.3, 4.0), (3402768456, None, -217.7, 3.8), (3402768457, None, -218.2, 3.9), (3402768453, None, -219.6, 4.0), (3402768453, -234.5, 0.7), (3402768453, -228.0, 2.0),
                (3402768462, None, -237.6, 0.2), (3402768468, None, -238.3, -0.1), (3402768469, None, -238.6, -0.5), (3402768470, None, -238.9, -1.2)],
    # ... a stair that goes on down to the street behind the end of a wall
    411343372: [(598677136, None, -905.83, -1194.71, 'apart')],
    # ... the terrace beside a stair is reached from its top, not from its foot below; the stair of the Jumelles where it lies
    1535650670: [(10829675576, None, -857.8, -1146.7, 'apart'), (13990847925, None, -857.6, -1148.2)],
    86046823: [(998516726, None, -482.3, -935.4, 'apart'), (998516676, None, -480.35, -941.1, 'apart')],
    # Path up from the Chemin des Clochetons: along the ledge between the low wall and the high one, 0.9 m beside the high one, not on its face; the footway
    # below the Avenue du Tunnel: in the middle of the 2.5 m between the wall's foot and the bank (laser 2025, w19)
    1164427998: [(10829603889, None, -1083.6, -1281.2), (10829603889, -1094.8, -1291.0), (10829603889, -1089.2, -1287.4), (10829603889, -1086.8, -1285.2)],
    63873752: [(766910684, -12.3, -1484.0), (766910684, -12.95, -1480.0), (766910684, -13.55, -1476.0), (766910684, -13.95, -1471.5), (766910684, -14.3, -1467.0)],
    # The lane from the ramp onto the car park over the tracks (house 1441), mapped through the north-east corner of the tower: on the 3.5 m of deck round it (laser 2025, w19);
    # further on it was mapped on the deck's wall round the corner over the Avenue d'Ouchy and fell 7 m there: 2.5 m behind the wall
    46784988: [(597811162, None, -74.6, -177.5), (597811164, None, -76.0, -172.9), (597811164, -91.0, -174.2), (597811164, -80.0, -173.1), (597811111, None, -97.9, -175.5)],
    # Ways that ended on the very face of a wall, their last point on the ground above it, 6 to 8 m up: they stop before it (laser 2025, w19, ledges)
    44387757: [(3491832610, None, -113.15, -950.94)], 53644679: [(677500432, None, -974.3, -977.0), (677500434, None, -956.26, -973.91)],
    24813746: [(564181654, None, 1182.1, 74.95)],      # (at the foot of the stair along that wall)
    # Stairs that lie beside their mapped line, up to 4 m (laser 2025, w19, ledges): on their flights in pipeline/stairs/by_hand.json, and the paths to them
    333880803: [(11773920818, None, 380.5, -1352.0, 'apart'), (3409221515, None, 378.9, -1352.8), (3409211506, None, 371.9, -1352.7), (3409211504, None, 369.4, -1350.65), (11773920826, None, 361.9, -1344.5), (3409211503, None, 361.2, -1339.0)],
    435635576: [(564116135, None, -718.6, -1034.3), (564116135, -718.1, -1032.5), (4335355768, None, -717.6, -1030.9), (387423494, None, -717.6, -1027.8)],
    342973172: [(3499089657, None, 821.2, -1428.6), (3499089656, None, 828.1, -1428.5)],
    342145006: [(3491758635, None, 49.25, -843.65)],
    1161451512: [(10802516446, 133.0, -1208.3), (10802516447, None, 136.9, -1207.03)], 1161451511: [(10802516447, None, 138.3, -1209.2), (10802516448, None, 151.5, -1209.6)], 1161451513: [(10802516448, None, 151.5, -1209.6), (10802516448, 154.0, -1208.9)],
    706341384: [(6636992856, None, 238.87, -1045.5), (6636992854, None, 238.87, -1040.5)], 706341382: [(6636992856, None, 238.5, -1040.3)], 706341386: [(6636992854, None, 240.4, -1046.3)],
    329827200: [(3367728801, None, 800.45, -1321.6), (3367728797, None, 800.45, -1316.3)], 329827199: [(3367728797, None, 800.45, -1315.9)],
    1374864811: [(12729935963, None, -1181.4, 184.4), (12729935964, None, -1176.5, 186.4)], 1374864984: [(12729935964, None, -1176.4, 186.7)],
    1374864810: [(12729935963, None, -1181.8, 184.0), (12729884524, -1176.0, 183.6), (12729884524, -1175.0, 182.9)],
    1355620590: [(13115744924, None, 508.2, -153.6), (13115744925, None, 507.9, -155.4)],      # round the corner of a raised bed, not over it (laser 2025, w19, ledges)
    46824929: [(428330453, None, 612.2, -1239.5, 'apart'), (3493602366, None, 612.2, -1230.0)],      # in the middle of its yard, not along the edge
    24967827: [(6636992863, None, 236.2, -1043.7)],      # clear of the front of its terrace
    669988153: [(3499085055, None, 824.6, -1431.3, 'apart'), (6274493384, None, 828.5, -1430.9), (3499089656, None, 829.3, -1428.6, 'apart')],      # over the terrace, not over the stair at its edge
    # the drive between two yards: mapped across the 1.2 m wall between them, the ramp round its end is 2 m further north (laser 2025, w19, ledges)
    36846935: [(428330453, None, 609.5, -1241.0), (428330453, 607.5, -1241.0)],
    # the pavement beside the ramp of the Parking Riponne: half a metre from its edge, which has a railing (w19)
    916821918: [(8515374300, -117.9, -1089.5), (8515374300, -128.5, -1067.2)],
    # Olympic park: on the slabs north of the canal, 2.15 m wide; mapped as one path of 4.7 m with the water in its middle (laser and photo, w19)
    # (w20) the asphalt path from the lawn meets it at the corner of the slabs, not in their middle past the end of the water
    1024238811: [(3464320879, None, -5.2, 734.6), (3464320879, -32.92, 725.83), (3464320879, -7.54, 735.24)],
    339247311: [(3464320880, -1.6, 732.6), (3464320879, None, -5.2, 734.6)],
    # ...and its paths round the clipped yews, not through them (laser and photo, w19)
    339387281: [(567923242, None, -2.9, 725.0), (567923243, None, -2.0, 723.0), (567923244, None, -1.6, 721.3)],
    339247309: [(3464322821, None, 4.8, 698.4), (3464322821, 15.0, 701.6), (3464322821, 8.2, 699.55), (3464322817, None, 16.9, 702.7), (3464322809, None, 17.9, 704.3), (3464322798, None, 25.2, 707.6)],
    # under the Grand-Pont through the middle of an arch, clear of the piers as measured (grandpont.js, w19, report 133); the street before the bar Les Arches beside its tables
    1253965727: [(3461418956, None, -219.48, -723.17), (9812552798, None, -209.15, -730.21)],
    1331979694: [(6708863871, None, -202.05, -693.56), (6708863871, -190.42, -701.36)],
    # Place du Tunnel: the passage beside the Tunnel de la Barre begins at the wall as measured (vaults.py, w19), not 1.2 m behind it: a pit was dug there
    126785734: [(1404552379, None, 120.9, -1254.85)], 303307897: [(1404552379, None, 120.9, -1254.85)],
    # the Tunnel de la Barre is as long as its measured fronts (vaults.py): the streets before it end there, 0.35 m short of the stone, and not inside, where their last metre climbed the hill
    23405137: [(253400024, None, 122.39, -1264.73), (253400025, None, 179.48, -1261.56)], 27336568: [(253400024, None, 122.39, -1264.73)], 544983837: [(253400025, None, 179.48, -1261.56)],
}
# Mapped as bridges, but on solid ground behind the abutment (w17): the sidewalk at the north end of the Pont Bessières
ON_GROUND = {919950620,
             304691295,    # the path through the garden on the roof of the car park Mon-Repos: level with the lawn, no railings (laser 2025, w20)
             241870270,    # over a yard that is level with it (w20)
             1164427999}   # w19: the pavement of the Avenue d'Echallens over the Chemin des Clochetons: solid ground up to the wall's face (laser 2025)
# Parc de Mon-Repos: the path behind the gate fills the room between its two walls (laser 2025, aerial photo; w20, report 139)
RESHAPE[330256802] = [(3372114795, None, 545.31, -526.04), (3372114800, None, 558.3, -532.5), (3372114800, 573.0, -532.7), (3372114800, 566.0, -533.05),
                      (1763035824, 624.0, -527.95), (1763035824, 612.0, -529.4), (1763035824, 600.0, -530.8), (1763035824, 588.0, -531.9)]
RESHAPE[1329922322] = RESHAPE[330256800] = [(3372114795, None, 545.31, -526.04)]    # (they meet in the middle of the gate's opening)
# the path along the north side of the Place Liliane-Bergier: 1.6 m between the lawn and the edge stone of the square (photo of 2023, w20)
RESHAPE[1368643494] = [(12675779415, None, -836.7, -1396.5), (12675779415, -830.3, -1396.5), (12675779416, None, -823.5, -1397.5)]
# round a fountain that stands where the laser of 2025 has it, or past a drinking tap one sees from the air (w28): Rue Saint-Roch (the pavement goes on between its step and the kerb), Place de la Louve,
# Rue Cheneau-de-Bourg, a garden at the Avenue de Cour, Boulevard de Grancy, Avenue du Vingt-Quatre-Janvier
RESHAPE[1267082140] = [(11768708806, None, -363.6, -1124.1), (11768708805, None, -365.2, -1125.1), (11768708800, None, -368.4, -1125.95)]
RESHAPE[337140170] = [(3517263037, -121.5, -823.45)]
RESHAPE[352463578] = [(3582555498, 197.6, -717.1)]
RESHAPE[688001347] = [(6450177992, None, -310.75, 444.2), (6450177996, None, -310.9, 443.3), (6450178008, None, -311.25, 442.55), (6450178006, None, -312.65, 441.8)]
RESHAPE[1264600405] = [(11748748125, -484.0, -197.8), (11748748125, -489.9, -201.05), (11748748125, -495.5, -202.4)]
RESHAPE[1368643488] = [(12675779418, -817.6, -1381.8), (12675779418, -812.45, -1387.7), (12675779418, -807.0, -1395.7)]
RESHAPE[338140490], RESHAPE[338140489] = [(3452064952, None, -1.08, -597.41)], [(3452064950, None, 0.92, -595.61)]      # (the stairs behind the fountain of the Kiosque Saint-François)
RESHAPE[338140492] = RESHAPE[338140490] + RESHAPE[338140489]
RESHAPE.update(parks_theatre.RESHAPE)
# Mapped ways left out: from the loop at the foot of that wall to the delivery door in it (w15); on the roof of the hospital's
# lower building, 5-10 m over the ground (w17: 592 m in the 2025 survey); inside its connecting wing over the yard; the lift in
# the station Jordils; a covered corner in the pier under the Pont Chauderon; from a garage ramp down a 3 m wall to the Escaliers
# du Grand-Pont; the lift in the stair tower at the Flon; a gallery over the forecourt of Portes Saint-François, which made a hill 9 m high there; up
# through the wall beside the lower door of the m2 at Europe, 6 m (w19)
LEFT_OUT = {1016917368, 706343955, 864196555, 1587109091, 1580299421, 1178132385, 241359146, 1337996413, 700077600, 1272706947, 706343957, 1063203017,
             864114864,    # the door of the lift tower at the Flon, both ends inside it (w19)
             340412366,    # stair inside the metro station Bessières, 15 m down on 7 m
             1307019569,   # Montbenon: from the pavement to where the steps were mapped, through their front wall (w19, report 119)
             241359148,    # inside the wing between two buildings of the hospital, over the yard: it lay on the yard with railings (w20)
             46824090,     # the covered passage between two buildings there, over the service road: gone in the laser of 2025; it lay on the road, a ramp with railings (w20)
             929726153,    # through the 3 m wall over a garage ramp, 3 m from the path above to the foot of a stair (w19)
             921511879,    # 3 m long, over a sheer wall of 3.5 m (laser 2025, w19)
             1364446397,   # Rue de la Grotte: 0.7 m to the door of the lift, over the lowest steps beside it (w19)
             1202852487, 1202852488,   # Olympic Museum, its north-west corner: up a 2.7 m wall to the yard behind, no steps in the laser of 2025 (w19)
             339304912,    # Olympic park: between two yews that have grown together, a hedge 9 m long today (laser 2025, photo, w19)
             1202852496,   # Olympic Museum: on the terrace over its entrance, which the model draws and no rider reaches (w19)
             1178132384, 1178134691,   # Chemin des Falaises: the stair goes down behind the parapet and under the court (laser 2025), its line lay over the wall, 11 m; the way in to the lift there (w19)
             339247312,    # park of the Olympic Museum: mapped steps down the lawn; photo of 2023 and laser of 2025 show an even meadow there (w19, report 122)
             1299915685,   # through the 4.5 m wall over the Rue du Pré-du-Marché (w19)
             907360226,    # from the foot of a stair up a 3.7 m wall to the pavement of the Avenue d'Echallens (laser 2025, w19)
             939322913,    # the court between two houses at (-490, 80): not asphalt but sand-coloured ground (photo of 2023, w20); its paving: pipeline/cover/painted.json
             1376875712,   # Rue des Fontenailles: the pale square north of the Avenue des Jordils, mapped as a street of asphalt (photo of 2023, w19); its paving: pipeline/cover/jordils.json
             329819573, 329819574, 329819575, 329819576,   # Rue du Bugnon: asphalt over four stone basins and the hedges round them (photo, laser, w19); their paving: pipeline/cover/basins.json
             1154848150}   # from a stairwell through its back wall on to the terrace 3.5 m over it (laser 2025, w19)
# Stairs under a roof that a hero model draws whole, below the level of the paths beside them (w19, Sentier des Colombes): their line and the
# height at every point of it, [x, z, y, node]. The ground bends to no way that has heights of its own
COLOMBES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'heroes', 'colombes.json')))
LEFT_OUT.add(COLOMBES['area'])   # their platform
# the covered Escaliers du Marché: way -> the middle line of its flight as measured (w19)
COVERED = {i: LineString(np.reshape(q['p'], (-1, 2))) for q in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'heroes', 'escaliers.json')))['flights']
           for i in (q['id'], *q.get('with', []))}


import ast  # noqa: E402
_twice = [k.value for d in ast.walk(ast.parse(open(__file__).read())) if isinstance(d, ast.Dict) for n, k in enumerate(d.keys) if isinstance(k, ast.Constant) and k.value in {q.value for q in d.keys[:n] if isinstance(q, ast.Constant)}]
assert not _twice, f'listed twice in one table, the first entry would be lost: {_twice}'      # (it was: 1355620603 and 916821925, w19)
STAYS = {164244499, 45269833, 1024238811, 342363414, 411343384, 1368677924, 333166538, 1164427998, 63873752, 342145006, 435635576, 342973172, 706341384, 329827200, 1374864811, 333880803, 1331979694, 1253965727}      # (their points in RESHAPE are final: beside the end of a wall no later step knows its side)


HELD = {1355621909, 1086735509, 1267082140, 1264600405, 1368643488, 688001347}      # (w20: the points RESHAPE gives them are final, the rest of the way is fitted to its pavement: between a station's column and the shops, between bollards and a house)


def reshape(ways):
    for w in ways:
        for k, r in enumerate(RESHAPE.get(w['osm']['id'], [])):
            i = w['nodes'].index(r[0])
            if r[1] is None:
                w['x'][i], w['z'][i] = r[2:4]
                if len(r) > 4:                   # 'apart': no longer the point it shares with the other ways there
                    w['nodes'] = w['nodes'][:i] + [9_200_000_000_000 + w['osm']['id'] * 10 + k] + w['nodes'][i + 1:]
            else:
                w['nodes'] = w['nodes'][:i + 1] + [r[3] if len(r) > 3 else 9_200_000_000_000 + w['osm']['id'] * 10 + k] + w['nodes'][i + 1:]
                w['x'], w['z'] = np.insert(w['x'], i + 1, r[1]), np.insert(w['z'], i + 1, r[2])
        if w['osm']['id'] in STAYS:
            w['laser'] = True
        if w['osm']['id'] in HELD:
            w['held'] = {r[0] for r in RESHAPE[w['osm']['id']] if r[1] is None} | {n for n in w['nodes'] if n // 10 == 920_000_000_000 + w['osm']['id']}
        own = COLOMBES['ways'].get(str(w['osm']['id']))
        if own:
            w['x'], w['z'], w['own_ys'] = (np.array([p[k] for p in own], float) for k in range(3))
            w['nodes'] = [p[3] or 9_200_000_000_000 + w['osm']['id'] * 10 + k for k, p in enumerate(own)]
            w['laser'] = True                    # on its measured line: no later step moves it or adds points
    return ways


def on_flights(ways):
    """(w19) Stairs run where the laser has them (pipeline/stairs/survey.json `p`, by_hand.json): mapped up to 1.9 m beside, people and the robot walked
    into their side walls. The paths that join follow; a street keeps its line, the path gets a point more at the flight's end. (widths.json, `edge` in
    by_hand.json: the treads are narrower than the opening they were measured in, the path keeps to their middle and to their width.)
    (338980869: a stair for bathers, its last steps lie in the lake.)"""
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'stairs')
    lines = {}
    for name, key in (('survey.json', None), ('by_hand.json', 'flights')):
        with open(os.path.join(d, name)) as f:
            q = json.load(f)
        lines.update({int(i): v['p'] for i, v in (q[key] if key else q).items() if v.get('p')})
    wide = {int(i): v['w'] for i, v in q['flights'].items() if v.get('p') and v.get('w')}      # (not the survey's: that is what it saw of the opening, 0.8 m under a roof)
    with open(os.path.join(d, 'widths.json')) as f:             # measured from edge to edge of the treads: the path keeps to them as well,
        edges = {**json.load(f), **{i: m['edge'] for i, m in q['ends'].items() if 'edge' in m}}      # else the walls beside a flight stand in its path
    street = {n for w in ways if w['osm']['tags'].get('highway') not in FOOT for n in w['nodes']}
    to = {}
    for w in ways:                           # the covered ones: each point on their middle line
        for n, x, z in zip(w['nodes'], w['x'], w['z']) if w['osm']['id'] in COVERED else ():
            l = COVERED[w['osm']['id']]; s = l.project(Point(x, z))
            if 0.01 < s < l.length - 0.01 and n not in street:
                to.setdefault(n, []).append(np.array(l.interpolate(s).coords[0]))
        if w['osm']['id'] in COVERED:
            w['laser'] = True
            continue                         # (survey.json has an older line of one of them)
        i = w['osm']['id']; p = np.reshape(lines.get(i, []), (-1, 2))
        flight = {'p': p.ravel(), 'w': wide.get(i)}
        if str(i) in edges:
            assert len(p), f'{i}: narrower than mapped, but without its line in survey.json (pipeline/stairs/widths.py)'
            stair_widths.apply(flight, edges[str(i)])
        w['treads'] = flight['w']
        if i in RESHAPE and str(i) not in edges or i == 338980869 or 'own_ys' in w or len(p) != len(w['x']) or np.hypot(p[:, 0] - w['x'], p[:, 1] - w['z']).max() > 1.9:
            continue
        w['laser'] = True
        p = np.reshape(flight['p'], (-1, 2))
        w['flight'] = p
        for n, q in zip(w['nodes'], p):
            if n not in street:
                to.setdefault(n, []).append(q)
    to = {n: np.mean(q, axis=0) for n, q in to.items()}
    for w in ways:
        if 'own_ys' in w:
            continue
        for k, n in enumerate(w['nodes']):
            if n in to:
                w['x'][k], w['z'][k] = to[n]
        p = w.pop('flight', None)                # its end is off the point it shares, with a street or with another flight beside its line: a point more
        for e, x, z in [(e, *p[e]) for e in (0, -1) if math.hypot(p[e][0] - w['x'][e], p[e][1] - w['z'][e]) > 0.35] if p is not None else []:
            k = 1 if e == 0 else len(w['x']) - 1
            w['nodes'] = w['nodes'][:k] + [9_500_000_000_000 + w['osm']['id'] * 10 - e] + w['nodes'][k:]
            w['x'], w['z'] = np.insert(w['x'], k, x), np.insert(w['z'], k, z)
    return ways


# Short links the map leaves out: a stair or a door that ends in the open beside a street and is joined to nothing, a dead end for people and
# for the robot. (kind, its tags, [(node, x, z), ...] of nodes the ways there have, why); the point on a street comes from RESHAPE.
OWN_ID = 2_140_000_000      # + k: way id
OWN_LINKS = [
    ('footway', {'surface': 'sett'}, [(1433736935, -76.3, -957.5), (9_200_000_000_000 + 1425862165 * 10, -70.1, -957.4)],
     'Riponne: from the foot of the stair 130073010 and the lift of the metro to the Rue Madeleine'),
    ('footway', {'surface': 'concrete'}, [(9_200_000_000_000 + 338117864 * 10, 7.55, -412.05), (3451835235, 7.1, -413.28)],
     'Rue de la Grotte: from the way below to the foot of the stair 338117867, beside the wall'),
    ('footway', {'surface': 'paving_stones'}, [(12748863723, -477.7, 463.0), (8709630861, -473.1, 473.5), (9433247922, -471.7, 476.3), (564447976, -471.1, 481.2)],
     'Rue des Fontenailles: over the square to the Avenue des Jordils (the square itself, 1376875712, is left out: a street in the map)'),
    ('footway', {'surface': 'paving_stones'}, [(12748863723, -477.7, 463.0), (12578960546, -457.5, 470.1)],
     'Rue des Fontenailles: over the square to the crossing of the Avenue d\'Ouchy'),
]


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
                     'closed': closed, 'trimmed': a > 0 or b < len(g) - 1, 'mapped': (x[a:b + 1], z[a:b + 1])})
    for k, (kind, tags, p, _) in enumerate(OWN_LINKS):
        x, z = (np.array([q[c] for q in p], float) for c in (1, 2))
        e = {'type': 'way', 'id': OWN_ID + k, 'nodes': [q[0] for q in p], 'tags': {'highway': kind, **tags}}
        ways.append({'osm': e, 'tags': e['tags'], 'nodes': list(e['nodes']), 'x': x, 'z': z, 'closed': False, 'trimmed': False, 'mapped': (x.copy(), z.copy())})
    ways = on_flights(surveyed.geometry(reshape(ways)))   # (the flights were measured on the lines the street survey gives)
    if '--as-mapped' in sys.argv:       # (for pipeline/buildings/overhangs.py)
        return ways
    return fronts.clear(ways, measured={int(i) for i in street.survey()['ways']} | {w['osm']['id'] for w in ways if w.get('laser')})


# elevated walkways mapped without bridge=* (layer 1 over ground that falls away under them): built as decks
# id: (deck height at the first node, at the last node, why) — fixed heights: the DTM under them is carved
ELEVATED = {
    # walkway round the building beside the Grand-Pont, level with the bridge's sidewalk; the survey had it as a hill (w15)
    934480369: (492.4, 492.4, 'upper walkway over the Ruelle du Grand-Pont'),
    1017422766: (492.4, 492.4, 'link from it to the footbridge 934480371'),
    # the walk along the edge of the garden on the car park Mon-Repos, 7 m over the avenue (w19; 2025 survey)
    360123305: (512.0, 511.0, 'edge of the garden on the car park Mon-Repos'),
    # the wooden walk from the houses of the Rue Louis-Auguste-Curtat over the garden, 2-3 m under it (w19; 2025 survey)
    347619286: (517.55, 516.4, 'wooden walk over the garden'),
}


# Stretches nobody can ride or walk: through a building's walls, or on the lake. Metres along the way from its first
# node (None = its end); what is left on either side stays, pieces under 2 m go too. Found with the colliders (w15);
# door stubs that end at a façade are fine and stay.
CUTS = {
    303295273: (0.0, 136.3, 'Avenue de Beaumont, east side: there is no pavement, a wall and parked cars stand at the edge of the roadway from the bend on (street photos of 2024, laser of 2025; w20x)'),
    128555678: (0.0, 5.0, 'on under the house to the metro: it drew the ground there up to the house, 6 m'),
    956063203: (3.8, None, 'steps on into the lake'),
    650010741: (0.0, 3.6, 'through the wall under the stair 126785736, 10 m up'),
    360123305: (122.0, None, 'off the roof of building 1012, 2.7 m down to the path behind it'),
    1395511242: (80.4, 90.0, 'through building 2019'),
    375442884: (0.0, None, 'steps inside building 569'),
    1265089662: (0.0, 5.5, 'corner of building 1099'),
    988892771: (0.0, None, 'inside building 666'),
    128555670: (0.0, 3.9, 'inside the Parking Saint-François (building 973)'),
    1554168053: (0.0, None, 'through the restaurant Le Lacustre'),
    360123306: (22.0, None, 'over the unfenced roof of building 1012'),
    46910667: (13.0, None, 'from the car park down a 2.4 m wall into the yard below (laser 2025, w19)'),
    46910981: (44.5, 50.0, 'from the car park down a 7 m wall to the lane that ends below it (laser 2025, w19)'),
    # down or up a sheer wall, no steps there (laser 2025, w19, ledges)
    862069089: (29.6, None, 'on under the platforms to their stairs; it came out on the tracks, 7.8 m up'),
    304120824: (5.1, 6.3, 'from the landing of a stair down a 3.7 m wall into the yard'),
    977422047: (0.0, None, 'from the square down a 2.2 m wall into the lane below'),
    304688830: (18.4, None, 'from the pavement up a 3.5 m wall into the shrubs'),
    1265063709: (0.0, None, 'from the yard down a 1.9 m wall into the building pit beside it (laser 2025, w20)'),
    375436471: (53.0, None, 'its last metre stood on the wall at the end of the yard, 1.9 m high (laser 2025, w20)'),
    1365317228: (79.0, None, 'its end hung over the edge of the wall above the garage yard (laser 2025, w20)'),
    643719039: (37.0, 41.6, 'from the yard up a 3.5 m wall to the terrace'),
    672536643: (0.0, 5.2, 'from the ramp down a 3 m wall into the garden'),
    46824929: (9.4, None, 'off the edge of the yard, 2.6 m down to the path beside it'),
    653899523: (6.9, None, 'the passage goes on under the terrace; it climbed through the slab, 3 m'),
    1119472506: (2.1, 12.2, 'covered flight under the terrace; it climbed up its front wall, 5.9 m'),
    706343959: (0.0, 10.2, 'over the escalators of the station hall, two floors'),
    # stubs of a few metres that only lead to a closed door
    1380320997: (0.0, None, 'door stub'), 1492555163: (0.0, None, 'door stub'),
    1069001049: (0.0, None, 'door stub'), 1381444945: (0.0, None, 'door stub'),
    342145012: (57.0, None, 'into the covered stair 342145006, 5.5 m up'),
    1492555160: (0.0, 7.4, 'ramp to a closed door under the roof of building 686'),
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
    tunnel = t.get('tunnel') not in (None, 'no', 'building_passage') or w['osm']['id'] in THROUGH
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
HOUSE_DECKS = {360123305}    # (w19, report 145) the path on the roof of the car park Mon-Repos: its piers would stand in the open hall below (hero-palud/parking-repos.js)
DECK_ENDS = {5119055: (515.64, None), 1576963663: (None, 515.66),   # (w16) surveyed, see deck_survey.py

             # Pont Marc-Dufour (w14): the avenue climbs at an even 6.6 % from 453.4 m (raw swissALTI3D, 6 m before the
             # south end) to 457.4 m (10 m behind the north end); the end nodes lie on the DTM's abutment cliffs, the
             # deck was 1.1-1.3 m under that line
             # (w17: the 2025 surface survey gives the same line 0.1-0.2 m lower)
             10111876: (453.72, 456.62)}
# Deck edges (w17) read off the 2025 surface survey: outline id -> (m along the axis, left edge, right edge). The mapped
# outlines of these bridges are turned by about a degree and end askew: the Grand-Pont was 3 m too narrow at its north end, the
# Pont Chauderon 2.6 m, and at the ends the decks shrank to the carriageway with the pavements hanging in the air beside them
DECK_EDGES = {
    # (w20: along the house at its south end the pavement ends at the wall, 6.3 m; where the house ends the bridge widens at once, not over 50 m)
    934480363: [(0, -5.5, 6.75), (28, -6.3, 6.75), (45.5, -6.3, 6.75), (47.5, -6.3, 7.1), (66.8, -6.3, 7.1), (67.6, -8.45, 7.1), (144, -8.45, 7.1)],
    # from the pylons on, 205 m, the bridge's street lies on solid ground (OPEN_EDGES)
    934480362: [(0, -9.55, 9.0), (11, -9.5, 9.05), (33, -9.35, 9.25), (55, -9.1, 9.5), (78, -8.9, 9.65), (103, -8.85, 9.75), (128, -8.75, 9.85), (153, -8.65, 9.95), (178, -8.6, 10.05), (206, -8.6, 10.05), (208, -4.88, 4.88)],
    1265082473: [(0, -7.4, 8.4), (45, -7.4, 8.4)],
    1265082474: [(0, -8.0, 8.15), (84, -8.0, 8.15)],      # Pont Charles-Bessieres (w20, report 154): the outline lies 1.1 m too far to the north-east
    # bridges without an outline (way ids), from railing to railing: the pavements lie on the same deck (ONE_DECK)
    25748535: [(0, -9.0, 9.65), (42, -9.0, 9.65)],        # Avenue Juste-Olivier over the railway
    24811789: [(0, -3.7, 3.75), (35, -3.7, 3.75)],        # Chemin du Chateau-Sec
    281308703: [(0, -2.9, 4.35), (8, -2.9, 4.35), (25, -2.75, 4.2)],     # Chemin du Trabandan (way id: it has no outline; laser 2025)
    # Passerelle du Grand-Pont (way id): beside the shop it lies between the wall of the house and the parapet under the outer beam of the eaves (laser 2025, report 156)
    44613019: [(0, -2.1, 2.1), (7.0, -2.1, 2.1), (7.6, -2.2, 2.35), (20.4, -1.8, 2.55), (21.1, -2.1, 2.1), (108, -2.1, 2.1)],
}
# Pavements mapped as bridges of their own beside a street on the same deck (w20): street -> pavements. Built one by one they crossed the railway side by side,
# each between railings of its own (Avenue Juste-Olivier: three bridges, 2.6 m, 10.7 m and 2.6 m wide, for one of 18.6 m)
ONE_DECK = {25748535: (1356397820, 1356399201), 281308703: (1355620605,), 24811789: (1245913104,)}
# Walls that stand on a deck (laser 2025, aerial picture 2023): way id -> (from, to: m along the axis; left and right edge, m from it; height at each)
DECK_BEAMS = {25748535: [(3.0, 41.8, 4.0, 5.7, 1.0, 0.7),      # the girder between the lanes and the west pavement, its top slopes to that
                         (4.5, 33.0, -4.2, -3.75, 0.75, 0.75)]}   # the low wall along the cycle lane
DECK_RAIL = {25748535: 'rail'}      # railings where the style would give it stone parapets
# How a footbridge is made where the photos show it (src/world/roads/build.js): 'galv' = a slim deck of boards between light steel
# beams, galvanised railing with flat posts and wires; 'pale' = solid light parapets
FINISH = {347619286: 'galv', 24717832: 'galv', 24717834: 'galv', 24717836: 'galv', 24717830: 'pale'}       # over the basin of the Place de la Navigation
# m along the axis: no railing, the ground beside the deck is level with it; 1: on its right side only, -1: on its left. By outline or way id
OPEN_EDGES = {934480362: [(-1, 5.8), (205.5, 230)],
              44613019: [(7.0, 21.0, -1)],    # Passerelle du Grand-Pont along the wall of the shop
              24811789: [(-1, 5.3, 1)],       # Chemin du Château-Sec, north end: the parapet swings round there, a wall of its own (pipeline/walls/yards.json chateau-sec-nw)
              360123305: [(-1, 140, 1)]}    # the walk along the edge of that garden, 7 m over the avenue: a railing on the avenue's side (w20)
# A stair that comes up through a deck (w17, aerial picture): way id -> (side: 1 right, -1 left; from, to: m along the way; the deck's
# edge beside the opening, m from its axis). The railing goes round it, and is open where the stair starts
DECK_NOTCH = {44647283: (1, 6.75, 14.0, 0.75)}     # Passerelle Lucy-Dutoit, the stair down to the Flon at its north end
# Mapped as a bridge past the deck's skew end: way id -> the part on the deck, m along the way. The rest lies on the ground
DECK_PART = {1266301414: (0, 42.3), 1528719447: (0, 42.9), 1087530964: (6.3, None), 347619286: (4.6, 17.4)}
# ends with a fixed height whose axis may still grow to the bridge outline (w14)
DECK_END_Y = {**DECK_ENDS,
              46829069: (None, 551.7),     # (w19) 2025 survey: its upper end was put on the ground beside it, 2.7 m lower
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
    houses = drawn_houses(hf)
    house_tree = shapely.STRtree(houses) if houses else None
    in_house = lambda q: house_tree is not None and any(houses[int(h)].intersection(q).area > 0.05 for h in house_tree.query(q, predicate='intersects'))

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
        edge_id = outline_id or members[0]['osm']['id']
        if edge_id in DECK_EDGES:
            at, l, r = zip(*DECK_EDGES[edge_id])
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
        finish = FINISH.get(edge_id)
        if finish == 'galv':                                    # the boards reach the beams
            uL, uR = uL + 0.2, uR - 0.2
        thick = 0.26 if finish == 'galv' else {'arch': 1.0, 'beam': 1.3, 'foot': 0.55, 'low': 0.45}[style]
        parapet = 'stone' if style in ('arch', 'beam') else 'rail'
        parapet = DECK_RAIL.get(edge_id, parapet)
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
                return c + (8.0 if in_house(seg.buffer(pthick / 2, cap_style='flat')) else 0.0)        # (w19) not in front of a door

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
            if deck and deck.get('piers') is not None:      # (`piers` []: a house carries it)
                best = (0.0, deck['piers'])
            if best:
                for p in best[1]:
                    k = int(np.clip(np.searchsorted(s, p), 0, len(s) - 1))
                    cx, cz = float(np.interp(p, s, x)), float(np.interp(p, s, z))
                    a, b = float(uL[k]), float(uR[k])
                    if HOUSE_DECKS & {w['osm']['id'] for w in members}:
                        continue
                    if not (deck and deck.get('piers') is not None) and style == 'foot' and in_house(
                            LineString([(cx + nx[k] * u, cz + nz[k] * u) for u in (a + 0.2, b - 0.2)]).buffer(pthick / 2, cap_style='flat')):
                        continue            # the house carries the deck there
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
        if finish:
            structures[-1]['finish'] = finish
        if edge_id in DECK_BEAMS:
            structures[-1]['beams'] = [list(b) for b in DECK_BEAMS[edge_id]]
        level = next((OPEN_EDGES[i] for i in (outline_id, *(w['osm']['id'] for w in members)) if i in OPEN_EDGES), None)
        if level:
            structures[-1]['open'] = level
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
    beside = {p for ps in ONE_DECK.values() for p in ps}
    by_id = {w['osm']['id']: w for w in ways if w['bridge']}
    for gi in list(group_lines):
        if gi in used or group_lines[gi][0][0]['osm']['id'] in beside:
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
            # its pavements ride on it: at its height, nodes past its ends too
            st = np.array(structures[-1]['stations'], dtype=float).reshape(-1, 5)
            for w in (by_id[p] for m in ms for p in ONE_DECK.get(m['osm']['id'], ()) if p in by_id):
                structures[-1]['ways'].append(w['osm']['id'])
                w['ys'] = [float(st[int(np.argmin((st[:, 0] - x) ** 2 + (st[:, 1] - z) ** 2)), 2]) for x, z in zip(w['x'], w['z'])]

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
    # slabs between the long basin and the parking places on the quay (aerial photo, w19)
    'Place de la Navigation': ('slabs', [(-702.7, 762.9), (-643.5, 815.3), (-664.0, 838.5), (-723.3, 786.1)]),
    # the sloping square beside the covered stairs, from Rue Pierre-Viret down between the houses
    'Escaliers du Marché': ('pavers', [(-21.5, -862.4), (-20.1, -884.2), (12.5, -911), (18, -907.6), (3.6, -893.4),
                                       (1.5, -889.6), (-5.4, -880.6), (-5.6, -873.7), (-11.0, -865.5)]),
    # one surface from the kerb to the retaining wall and the bicycle stands
    'Rue Centrale, forecourt of the Portes Saint-François': ('asphalt', [(-160, -701), (-145, -706), (-125, -713.5), (-123.1, -711), (-128.9, -705),
                                       (-130.8, -702.5), (-135, -693.5), (-135.5, -690.1), (-144.1, -694.9), (-160, -685.4)]),
    # setts from the pavement to the walls of the covered stairs and the hedge (aerial photo, w19)
    'Sentier des Colombes': ('pavers', [(11.0, -976.0), (10.9, -968.0), (14.0, -955.0), (16.5, -945.1), (17.2, -940.5), (19.4, -935.8), (24.9, -925.0),
                                        (26.5, -923.6), (29.7, -921.4), (31.2, -922.4), (33.0, -927.0), (33.0, -930.8), (18.9, -945.3), (19.6, -946.0),
                                        (20.4, -951.6), (18.6, -951.8), (15.6, -959.3), (14.8, -960.6), (12.0, -966.9), (13.8, -969.4), (13.0, -973.7), (12.6, -976.0)]),
}
CURATED_SQUARES['Promenade de la Solitude, landing'] = ('asphalt', [(379.7, -831.7), (379.4, -828.1), (376.9, -826.6), (374.9, -822.6), (376.4, -817.5), (380.0, -816.0), (379.9, -827.0),
                                                                    (382.0, -830.0), (381.9, -833.6), (377.6, -837.2), (374.6, -835.2)])   # one asphalt surface at the head of the stairs (aerial photo, w19)
# asphalt all round the lift of the metro, from the pavement to the hotel and the gallery along it (laser 2025, aerial photo; w19, report 116)
CURATED_SQUARES['Pont Bessières, round the lift'] = ('asphalt', [(225.2, -730.4), (226.1, -729.2), (225.9, -728.42), (222.6, -725.3), (232.6, -714.8), (234.7, -717.4), (235.3, -719.3), (233.4, -724.3),
                                                                (230.6, -727.3), (230.0, -727.9), (228.8, -730.2), (226.5, -731.5)])
FILL_STEP = 1.2      # m: see level_with
# w19 (report 40): the terrace in front of Notre-Dame du Valentin, slabs from the portico to the wall over the Rue du Valentin
CURATED_SQUARES['Terrasse du Valentin'] = ('slabs', [(-216.6, -1034.0), (-213.6, -1031.6), (-207.2, -1038.8), (-198.3, -1029.6), (-196.2, -1032.6), (-182.4, -1054.6),
                                                     (-188.0, -1055.5), (-192.9, -1051.3), (-194.5, -1052.6), (-197.6, -1048.9), (-206.3, -1056.2), (-211.4, -1050.2),
                                                     (-207.5, -1046.7), (-210.5, -1043.6)])
# the way in before the gate of the Parc de Mon-Repos: setts across the pavement, and its square up to the walls (aerial photo 2023; w20, report 139)
CURATED_SQUARES['Parc de Mon-Repos, before the gate'] = ('pavers', [(541.4, -527.9), (546.6, -524.7), (542.9, -518.6), (535.2, -523.0), (536.7, -526.1)])
CURATED_SQUARES['Parc de Mon-Repos, pavement left of the gate'] = ('asphalt', [(541.4, -527.9), (537.7, -530.3), (536.7, -529.9), (534.8, -527.7), (533.6, -527.9), (524.1, -533.1), (521.6, -531.2), (531.0, -526.2), (535.2, -523.0), (536.7, -526.1)])
CURATED_SQUARES['Parc de Mon-Repos, pavement right of the gate'] = ('asphalt', [(546.6, -524.7), (552.9, -521.3), (552.7, -519.6), (551.3, -517.3), (549.2, -514.7), (547.4, -515.8), (542.9, -518.6)])
CURATED_SQUARES['Parc de Mon-Repos, square of the gate'] = ('pavers', [(537.9, -530.4), (541.6, -536.1), (543.5, -538.3), (548.3, -539.4), (551.6, -537.7), (555.6, -535.3), (558.0, -534.7), (558.1, -530.3), (556.6, -528.4),
                                                                      (554.9, -525.6), (552.9, -521.6), (545.1, -525.9)])
CURATED_SQUARES['Placette du Valentin'] = ('pavers', [(-220.5, -1037.6), (-213.1, -1031.6), (-204.1, -1023.2), (-203.4, -1020.7), (-206.9, -1019.1), (-213.4, -1020.0), (-220.6, -1021.6), (-225.3, -1023.0), (-227.6, -1029.6), (-224.1, -1033.3)])   # up to the shop front under it
# the court before the Fnac, from the foot of the stairs of Bel-Air to the escalators: one floor from the glass front to the wall of the pavement
CURATED_SQUARES['Cour de la Fnac'] = ('slabs', [(-353.1, -862.3), (-368.0, -867.6), (-368.9, -870.2), (-367.6, -873.5), (-366.9, -875.8), (-364.6, -879.1), (-356.0, -872.9), (-356.3, -869.3), (-352.5, -866.9)])
# the pavement runs on under the bays of the house to its front, which the survey draws as a box down to the ground; one surface with the corner (aerial photo, laser, w19)
CURATED_SQUARES['Rue Etraz 2, before the shops'] = ('asphalt', [(320.90, -569.17), (304.69, -573.18), (303.69, -573.73), (301.48, -574.38), (301.94, -576.22), (305.67, -576.74), (312.30, -574.38), (313.16, -573.71), (315.33, -572.05), (317.30, -571.71), (319.15, -570.84), (320.74, -569.77)])
# the setts of the Place Saint-François run on between the tower, the choir and the kiosks; what was filled in along the mapped way ended in a straight
# line at the tower (photos, aerial photo, w19). One outline for all of it, from the houses in the north to the church
CURATED_SQUARES['Place Saint-François, north and east of the church'] = ('pavers', [
    (-113.0, -626.0), (-92.0, -636.0), (-86.5, -634.8), (-70.0, -641.9), (-50.0, -650.7), (-43.0, -652.7), (-28.0, -654.5), (-19.0, -654.6), (-5.5, -656.5), (-4.2, -650.6), (-8.0, -647.0),
    (-8.9, -638.0), (-8.9, -624.5), (0.8, -624.0), (0.8, -621.5), (-6.5, -621.2), (-6.4, -617.5), (-4.4, -612.0), (-0.5, -606.8), (-4.0, -601.4), (-27.0, -601.0), (-27.5, -613.0),
    (-72.0, -614.0), (-76.0, -612.0), (-80.0, -611.5), (-85.0, -612.5), (-91.0, -616.5), (-97.5, -613.2)])
# asphalt under the long roof over the bicycles east of the roundabout (aerial photo of 2020; a building site since)
CURATED_SQUARES['Rue du Petit-Chêne, crossing with the Chemin de Mornex'] = ('pavers', [(-308.5, -466.6), (-290.2, -473.0), (-290.4, -461.4), (-294.4, -461.9), (-296.6, -457.6), (-303.5, -458.2), (-309.0, -460.1)])     # setts from house to house, the asphalt of the Avenue Sainte-Luce and of the Chemin de Mornex begins behind them (photo of 2023, w19)
CURATED_SQUARES['Place de la Gare, bicycles'] = ('asphalt', [(-263.9, -329.3), (-260.1, -330.9), (-252.7, -332.2), (-237.3, -329.8), (-239.8, -313.8), (-250.4, -314.6), (-259.1, -317.0), (-265.0, -322.0)])
ON_ROOFS = ['Terrasse du Valentin', 'Rue Etraz 2, before the shops']   # squares on top of a building, or under its bays: paved over its footprint too
STEEP_SQUARES = ['Escaliers du Marché']   # really paved on a slope: fit_areas.mjs drops other pieces above 25 degrees
# (w19) Its paving goes on south of the car park, to the asphalt of the lane before the Rue Madeleine, the kiosk and the foot of the stairs (aerial photo 2023, street photos 2026)
RIPONNE_SOUTH = Polygon([(-104.0, -996.5), (-91.0, -990.2), (-74.0, -981.2), (-66.5, -978.0), (-64.4, -983.0), (-63.2, -986.6), (-58.6, -986.9), (-58.4, -989.0), (-55.6, -993.4), (-50.0, -994.8), (-52.0, -1003.0), (-92.0, -1014.0)])
CURATED_MAT = {24695210: 'slabs', 1307019522: 'asphalt'}   # Place de la Riponne: grey slabs over the car park; the bus stop at the Grand-Chêne

# Place de la Riponne: a point on it and the direction of its paving, fitted to the aerial photo (w19). It is not laid in slabs but in small
# light pavers, in fields between darker bands: src/world/roads/build.js knows the square by this angle (GRID_PAVING, same numbers)
LAID = [((-56.0, -1056.83), 2.0215)]
# (w19, report 88) Pedestrian streets paved as they are, not as the setts of the next street (setts win where the wall-to-wall fills overlap, and those reach 14 m).
# Map and aerial photo agree on these; the other fills end half way to them.
OWN_PAVING = {130522931, 83377767,                        # paving stones: Rue Adrien-Pichard, Place Grand-Saint-Jean
              954326688, 109811846, 83377762, 131422449}  # asphalt: Rue Haldimand in the west, Rue de la Louve, Rue de la Tour
# the Place du 14-Juin (first number, the map has no paving for it) and the crossing there: large pale granite slabs (photos, aerial photo 2023); the map calls them setts
AS_SEEN = {52783739: 'slabs', 83377774: 'slabs', 954326687: 'slabs', 83377780: 'slabs', 83377777: 'slabs',
           46911514: 'gravel', 221349973: 'gravel'}      # (w20) a car park at (-868, -1444) and a yard for skips at (-993, -924): gravel on the photo, no surface in the map
# small pale granite pavers in rows across the street, up to 4.5 m from its line; beside them the slabs of the square. src/world/roads/build.js knows
# them by this direction (ROW_PAVING, same numbers)
ROWS = {130522931: 2.927}
ROWS_HALF = 4.5
# Place Grand-Saint-Jean: the mapped line is the seam (aerial photo): paving stones from there to the houses in the north, setts in the south
SEAM = {83377767: 7.0}      # m to the left of the line
# Place du Château: the mapped esplanade reaches up to 0.5 m past its parapet south of the great stair (chateau-cour-s in walls/corners.py) and came through the wall (report 130)
BESIDE_CHATEAU = [(120.8, -1129.2), (121.75, -1131.85), (122.45, -1133.7), (123.23, -1135.55), (124.25, -1138.1), (126.0, -1137.6), (123.0, -1128.5)]
NO_FILL = {614748454}   # Place de la Madeleine: gravel, lawn and a planted bank round it, no paving from wall to wall (cover/madeleine.json, report 127)
LAID_IN = []   # [outline of the whole square, direction]: pieces that the garden cuts off it are laid the same way


def nearer(line, others, area):
    """The part of an area that lies nearer to `line` than to any of the others."""
    at = lambda l: [l.interpolate(s) for s in np.arange(0.0, l.length + 0.5, 1.0)]    # noqa: E731
    own = at(line); rest = [p for l in others for p in at(l) if p.distance(line) > 0.4]
    if not rest or area.is_empty:
        return area
    cells = shapely.voronoi_polygons(shapely.MultiPoint(sorted({(round(p.x, 1), round(p.y, 1)) for p in own + rest})), extend_to=area.envelope.buffer(5))
    tree = shapely.STRtree([shapely.Point(round(p.x, 1), round(p.y, 1)) for p in own])
    mine = [c for c in cells.geoms if len(tree.query(c, predicate='contains'))]
    return unary_union([c.buffer(0.01) for c in mine]).simplify(0.3).intersection(area.buffer(0)).buffer(0)


def slab_angle(P):
    """Direction of the slab courses: as measured, else the long side of the minimum rotated rectangle, in [0, pi)."""
    for at, a in LAID:
        if P.contains(Point(at)):
            return a
    for whole, a in LAID_IN:
        if whole.contains(P.representative_point()):
            return a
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
    src, pale = collections.Counter(), []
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
        if (t.get('place') == 'square' and t.get('layer', '0') in ('0',) and e['id'] not in parks_theatre.GARDENS) or e['id'] in CURATED:
            x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
            if np.abs(x).max() < 1300 and np.abs(z).max() < 1550:
                P = Polygon(list(zip(x, z))).buffer(0)
                if e['id'] == 24695210:
                    P = P.union(RIPONNE_SOUTH).buffer(0)
                    LAID_IN.append((P, LAID[0][1]))
                if P.area > 10:
                    m = CURATED_MAT.get(e['id']) or AS_SEEN.get(e['id']) or surface_material(t.get('surface'))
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
                        if e['id'] in AS_SEEN:
                            pale.append(P)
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
    # (w19, finds 50) mapped houses stand up to 3 m further out in the street than the drawn ones, and the setts ended there with bare asphalt up
    # to the shops (Rue de Bourg, 96 cobbled streets): a mapped house that is drawn ends where the drawn one does
    STEPS_OF_RUMINE = Point(-35.0, -1050.0)      # (the map counts the great stair as house: its model draws it, no slabs under it)
    houses = drawn_houses(hf)
    htree = shapely.STRtree(houses)

    def as_drawn(P):
        cut = P.intersection(unary_union([houses[i] for i in htree.query(P, predicate='intersects')])) if houses else P
        return cut if cut.area > 0.5 * P.area and not P.dwithin(STEPS_OF_RUMINE, 6) else P
    buildings, solid = [as_drawn(P) for P in buildings], [as_drawn(P) for P in solid]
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
    drawn = unary_union([Polygon(pts).buffer(0) for _, pts in CURATED_SQUARES.values()])
    by_hand = drawn.buffer(0.3)

    def level_with(free, line):
        """without the ground a wall separates from the street: over FILL_STEP m (and 20 % of the way there) higher or lower (w19: the setts of
        the Rue Pépinet ran on below its retaining wall, over the forecourt on the Rue Centrale)"""
        if free.is_empty:
            return free
        x0, z0, x1, z1 = free.bounds
        X, Z = np.meshgrid(np.arange(x0 + 0.5, x1 + 0.5), np.arange(z0 + 0.5, z1 + 0.5))
        P = shapely.points(X.ravel(), Z.ravel())
        P = P[shapely.intersects(free, P)]
        if not len(P):
            return free
        foot = shapely.line_interpolate_point(line, shapely.line_locate_point(line, P))
        x, z = shapely.get_x(P), shapely.get_y(P)
        off = np.abs(hf.h(x, z) - hf.h(shapely.get_x(foot), shapely.get_y(foot))) > FILL_STEP + 0.2 * shapely.distance(P, foot)
        if off.sum() < 4:
            return free
        gone = unary_union(shapely.box(x[off] - 0.7, z[off] - 0.7, x[off] + 0.7, z[off] + 0.7)).buffer(-0.2).simplify(0.4)
        report['fillsOffLevel'] = report.get('fillsOffLevel', 0) + int(off.sum())
        return free.difference(gone).buffer(-0.3).buffer(0.3)
    fills, filled, own = 0, [], []      # own: (area, direction)
    for w in ways:
        t = w['tags']
        if w['hidden'] or w['bridge'] or w['area'] or w['osm']['id'] in NO_FILL:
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
        free = level_with(free, line).difference(drawn)      # (a square drawn by hand is what it is)
        keep = [g for g in getattr(free, 'geoms', [free]) if g.distance(line) < 0.5 and g.area > 4]
        m = AS_SEEN.get(w['osm']['id']) or paver_material(w)
        if keep and m:
            filled.append([w['osm']['id'], line, m, unary_union(keep)])
            fills += 1
    for i, line, m, P in filled:
        others = [q for q in filled if q[2] != m and q[3].intersects(P)] if i in OWN_PAVING or i in AS_SEEN else []
        if others:
            mine = nearer(line, [q[1] for q in others], P)
            for q in others:
                q[3] = q[3].difference(mine).buffer(-0.05).buffer(0.05)
        if i in SEAM:
            strip = line.buffer(SEAM[i], single_sided=True).union(line.buffer(0.3)).intersection(P)
            polys['pavers'] = [q.difference(strip) for q in polys['pavers']]
        if i in ROWS:
            own.append((line.buffer(ROWS_HALF, cap_style='flat').intersection(P), ROWS[i]))
    # (pieces of their own among the slabs: each has its direction, and a tone of its own in square_tones.json)
    own.append((unary_union(pale + [P for i, _, m, P in filled if m == 'slabs' and (i in OWN_PAVING or i in AS_SEEN)]), None))
    for _, _, m, P in filled:
        polys[m].append(P)
    src['canyon fills (pedestrian streets between buildings)'] = fills
    isles = json.load(open(street.SURVEY))['islands']
    gaps = wedges.wedges(ways, MOTOR, [(r[1], r[2], max(r[5:7])) for r in isles])
    polys['asphalt'] += gaps
    src['gaps between carriageways that meet'] = len(gaps)
    # (w19) and the bare patches shut in between pavements, paths and streets, one by one off the aerial photo: grass stood in the paving there
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scraps.json')) as f:
        scraps = [Polygon(list(zip(r[0::2], r[1::2]))).buffer(0) for r in json.load(f)['rings']]
    polys['asphalt'] += scraps
    # (w20) a roundabout whose island is only painted: asphalt right across; and the crossing through a long one
    polys['asphalt'] += [Point(q['at']).buffer(q['r'] + .3) for q in street.roundabouts() if 'paint' in q] + \
        [Polygon(q['asphalt']).buffer(.3).difference(unary_union(street.island_shapes(q))) for q in street.roundabouts() if 'asphalt' in q]
    src['bare patches in the paving'] = len(scraps)
    report['areaSources'] = dict(src)

    # lawns and beds inside these squares, as measured (pipeline/cover/trace.py; outline, then holes): leave them to the ground
    lawns = garden = None
    lp = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'cover', 'lawns.json')
    if os.path.exists(lp):
        with open(lp) as f:
            cut = json.load(f)
            rings = cut['lawns'] + cut.get('beds', [])
        ring = lambda r: list(zip(r[0::2], r[1::2]))
        lawns = unary_union([Polygon(ring(g[0]), [ring(h) for h in g[1:]]).buffer(0) for g in rings])
        # (w19) Place de la Riponne since 2025: gravel and garden along the palace, the raised lawn of 2023 is gone (cover/riponne.json; its first piece is the square)
        with open(os.path.join(os.path.dirname(lp), 'riponne.json')) as f:
            rip = json.load(f)['pieces']
        lawns = lawns.difference(Polygon(rip[0]['p'])).union(unary_union([Polygon(p['p']) for p in rip if p['k'] in ('loose', 'bed')])).buffer(0)
        with open(os.path.join(os.path.dirname(lp), 'tunnel.json')) as f:      # (w19) and the Place du Tunnel since 2024: gravel, chips and planters lie in its asphalt
            lawns = lawns.union(unary_union([Polygon(p['p']) for p in json.load(f)['pieces'] if p['k'] in ('loose', 'bed')])).buffer(0)
        for name in ('vallon.json', 'bergier.json', 'greens.json'):      # (w20t: and the lawns and hedges that car parks and squares of the map reach over) (w20) Place du Vallon: beds and the pale concrete round them; Place Liliane-Bergier: treads of the steps and the earth between them
            with open(os.path.join(os.path.dirname(lp), name)) as f:
                lawns = lawns.union(unary_union([Polygon(p['p']) for p in json.load(f)['pieces'] if not p.get('under')])).buffer(0)
        with open(os.path.join(os.path.dirname(lp), 'cite.json')) as f:      # (w20) a kitchen garden in the Cité: the car park of the map reaches over it (`cut`)
            garden = unary_union([Polygon(p['p']) for p in json.load(f)['pieces'] if p.get('cut')])
        lawns = lawns.union(unary_union([Polygon(list(zip(r[0::2], r[1::2]))).buffer(-.1) for r in street.kerb_rings()]))      # (w20) the islands of the roundabouts, those in a square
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
    well_ways = {i for w in open_wells.OPEN for i in w.get('ways', [])}
    solid_u = unary_union(solid).difference(unary_union([Polygon(CURATED_SQUARES[k][1]).buffer(0) for k in ON_ROOFS])).buffer(0) if solid else None
    for mat in AREA_MATS:                      # setts > slabs > gravel > asphalt where they overlap
        ps = polys[mat]
        if not ps and not parking[mat]:
            continue
        U = unary_union(ps).buffer(0.2).buffer(-0.2).simplify(0.25) if ps else Polygon()
        if lawns is not None:
            U = U.difference(lawns).buffer(0)
        if parking[mat]:
            U = unary_union([U] + parking[mat]).buffer(0)
        if garden is not None:
            U = U.difference(garden).buffer(0)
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
        f = os.path.join(os.path.dirname(OUT), 'stairs', 'stairs.json')
        opened = {q['id'] for q in json.load(open(f))['flights']} if os.path.exists(f) else set()
        for i in rtree.query(U):
            w, ln = ribbons[i]
            if w['osm']['id'] in well_ways:
                continue                                    # drawn by the metro layer, with its own cut below
            if w['kind'] == 'steps' and w['osm']['id'] in opened:
                continue                                    # (w19) its opening is cut out when drawn, as wide as it is (src/world/stairs)
            # (steps are always drawn, as treads: the square is cut around them, or its triangles z-fight
            # through the treads: QA w12 oldtown-07, Place Marc-Louis-Arlaud)
            if w['osm']['id'] in inside_all and w['kind'] != 'steps':
                if ln.intersection(U).length / ln.length >= 0.5:
                    inside_ids.append(w['osm']['id'])          # not drawn: the square is the surface
                continue
            inner = ln.intersection(U)
            # a path that crosses a square shows no strip of its own there, unless it is mapped as stone or gravel on asphalt (w19)
            if inner.length > 0 and (w['kind'] in ('footway', 'path', 'cycleway') or w['kind'] == 'pedestrian' and inner.within(by_hand)) and not (
                    not inner.within(by_hand) and
                    mat == 'asphalt' and surface_material(w['tags'].get('surface')) in ('pavers', 'slabs', 'gravel', None)):
                for g in getattr(inner, 'geoms', [inner]):
                    if g.length > 1:
                        d = sorted((ln.project(Point(g.coords[0])), ln.project(Point(g.coords[-1]))))
                        report.setdefault('inPart', {}).setdefault(w['osm']['id'], []).append([round(d[0], 1), round(d[1], 1)])
                continue
            if inner.length > 0:
                cut.append(street.Section(list(zip(w['x'], w['z'])), w['width'], w['e']).carriageway(-0.1) if w.get('e') else
                           ln.buffer(max(0.3, w['width'] / 2 - 0.1), cap_style='flat' if w['kind'] == 'steps' else 'round'))
        if mat == 'asphalt':                                  # (w19) nor under the pavement of a street along it: it came through in dark shards (150 places)
            gap_u = unary_union(gaps + scraps)
            for w in ways:
                if w.get('e') and not w['bridge'] and not w['tunnel'] and not w.get('hidden') and w['osm']['id'] not in inside_all and len(w['nodes']) > 1:
                    cut += [g.buffer(-0.1).difference(gap_u) for g in wedges.pavements(street.Section(list(zip(w['x'], w['z'])), w['width'], w['e']))]
        if cut:
            U = U.difference(unary_union(cut)).buffer(0)
        if junctions is not None and mat != 'asphalt':
            U = U.difference(junctions).buffer(0)
        # (w15) no paving over the open stairs of the underpasses; over their covered end it goes on. The skylight
        # of the Passage des Jumelles stands on its own plinth.
        U = U.difference(unary_union([Polygon(open_wells.footprint(w, covered=False)) for w in open_wells.OPEN])).buffer(0)
        # none under the water of the basins (w19: it showed through from above)
        U = U.difference(unary_union(basins())).buffer(0)
        U = U.difference(Polygon(BESIDE_CHATEAU)).buffer(0)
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
            pieces, rest = [], clipped
            for P, a in own:
                part, rest = rest.intersection(P), rest.difference(P)
                pieces += [(p, a) for p in getattr(part, 'geoms', [part])]
            pieces += [(p, None) for p in getattr(rest, 'geoms', [rest])]
            for part, a in pieces:
                if part.is_empty or part.geom_type != 'Polygon' or part.area < 1:
                    continue
                v, ix = triangulate_draped(part, hf)
                base = len(verts) // 2
                verts += v
                idx += [i + base for i in ix]
                ang += [slab_angle(part) if a is None else a] * (len(v) // 2)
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
    'slabs' vertex (0..65535 = 0..pi), then b'TON1' + uint8 r, g, b per 'slabs' vertex (the stone's albedo x 255, 0 = not
    measured: square_tones.py)."""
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
    v, ix = areas.get('slabs', ([], []))[:2]
    body += square_tones.trailer(np.round(np.array(v, dtype=np.float64).reshape(-1, 2) * 20) / 20, np.array(ix, dtype=np.int64).reshape(-1, 3))
    data = struct.pack(f'<{len(head)}i', *head) + body
    with open(path, 'wb') as f:
        f.write(gzip.compress(data, 9, mtime=0))
    return os.path.getsize(path)


# ----------------------------------------------------------------------------------------------
UNDER_ARCH = {1034154437: 0.11, 1034154456: 0.11}   # m: pavements beside the street in one tunnel, over its asphalt (src/world/roads/arched.js draws them)
MOUTH_RUN = 6.0   # m outside a tunnel mouth over which the draped road eases from the portal level to the ground


# walls placed by hand and measured on the laser points (pipeline/walls/southeast.py, northwest.py): there from the first build on, also where a sidewalk mapped on one had cut it
PLACED = [{'k': 'osm', 's': 1, 'id': name, 'p': [v for q in pts for v in q]} for name, pts in {**southeast.WALLS, **southeast.FACES, **northwest.FACES}.items()]


def drawn_walls():
    """the retaining walls, tunnel mouths and barrels as drawn (public/data/walls, from the last run of pipeline/walls), or []"""
    try:
        return json.loads(gzip.open(os.path.join(OUT, '..', 'walls', 'walls.json.gz')).read())['walls'] + PLACED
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
    return [p for p, _ in tops.open_ground([(p, 0.0) for p in out])]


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
            # how far beside its axis a way may run: in a wide one the pavements along its walls do (w16, w20: Fraisse)
            reach = 2.2 if e['open'][0] < 10 else e['open'][0] / 2 - 0.6
            tunnels.append((LineString(P[:, :2]), np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]), P[:, 2], reach))
    mouths, done = [], []
    stairs = [w for w in ways if (w['kind'] == 'steps' or w['osm']['id'] in COVERED) and len(w['x']) > 1]
    for w in ways:
        if not w['tunnel'] or len(w['x']) < 2:
            continue
        if w['osm']['id'] in ouchy.YS:   # w19: under the arch, drawn whole by src/world/underpass: its floor as measured, no mouths
            w['ys'], w['grade'], w['indoor'] = list(ouchy.YS[w['osm']['id']]), True, False
            done.append({'id': w['osm']['id'], 'name': w['name'], 'y0': [w['ys'][0], w['ys'][-1]]})
            continue
        x, z = np.array(w['x'], float), np.array(w['z'], float)
        # (the way has sharp corners, the barrel round ones)
        t = next((t for t in tunnels if all(t[0].distance(Point(px, pz)) < t[3] for px, pz in zip(x, z))), None)
        if t is None:
            continue
        w['ys'] = [float(np.interp(t[0].project(Point(px, pz)), t[1], t[2])) for px, pz in zip(x, z)]
        up = UNDER_ARCH.get(w['osm']['id'], 0.0)
        w['ys'] = [y + up for y in w['ys']]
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
            # (w20, Fraisse: a way that ends before the front lies there on the grade the street outside has, not on the floor drawn out level)
            w['ys'][k] = up + y0 + (yB - y0) * min(1.0, max(0.0, (x[k] - mx) * ux + (z[k] - mz) * uz) / MOUTH_RUN)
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
        if w['osm']['id'] in SURFACES:
            t['surface'] = SURFACES[w['osm']['id']]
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
    for w in ways:                                 # a stair's path is no wider than its treads
        if w['kind'] == 'steps' and w.get('treads'):
            w['width'] = min(w['width'], w['treads'])
    street.behind_teeth(ways, report)              # no kerb on a row of give-way teeth
    street.at_walls(ways, report, drawn_walls())   # a pavement ends at the wall beside it
    street.fit_sidewalks(ways, report, drawn_walls(), drawn_houses(hf) + ([] if '--as-mapped' in sys.argv else fronts.houses()))
    street.off_walls(ways, report, drawn_walls(), drawn_houses(hf))
    street.unjog(ways, report, drawn_walls(), drawn_houses(hf))
    street.landings(ways, report, drawn_walls())
    street.stop_at_walls(ways, report, drawn_walls())
    street.bend_paths(ways, report)                # and beside the hedges, not through them (path_bends.json)
    street.thin(ways, report)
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
    for w in ways:
        if 'own_ys' in w and len(w['own_ys']) == len(w['x']):
            w['ys'], w['grade'] = [float(y) for y in w['own_ys']], True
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
    unsaid = pavements.surfaces()        # (w19: read off the photo where the map is silent)
    seen = {275198128: 'asphalt'}        # (Chemin de Villard: paving stones in the map, asphalt on the photo of 2023)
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
               'oneway': w['oneway'], 'surface': seen.get(w['osm']['id']) or w['surface'] or unsaid.get(w['osm']['id']), 'nodes': w['nodes'],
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
        if t.get('ramp:bicycle') == 'yes' and rec['kind'] == 'steps':
            rec['ramp'] = 1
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
        elif rec['id'] in ouchy.LANES:
            rec['lc'] = ouchy.LANES[rec['id']]
        elif rec['tunnel'] and str(rec['id']) in lanes.fixed:
            rec['lc'] = lanes.fixed[str(rec['id'])]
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
    ids = {str(w['osm']['id']) for w in ways}
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'yard_paths.json')) as f:         # (yard_paths.py)
        far = {str(w['osm']['id']): round(float(np.hypot(np.diff(w['x']), np.diff(w['z'])).sum()), 1) for w in ways}      # (a path may have become shorter since the photo was read: straightened, or cut at a wall)
        # (what is left of a run must be longer than 2 m; a way that is a line from end to end stays one, however short it is: w30)
        yards = {k: [[a, min(b, far[k] + 0.5)] for a, b in v if min(b, far[k]) - a > 2 or (a == 0 and b >= far[k])] for k, v in json.load(f).items() if k in ids}      # (a row given past the way's end takes the round end of its strip along)
        yards = {k: v for k, v in yards.items() if v}
    for w, runs in street.on_strips(ways):      # (a walking strip painted on the roadway is no surface of its own)
        k = str(w['osm']['id'])
        yards[k] = [list(r) for r in street.joined(yards.get(k, []) + runs)]
    yards.update({str(w['osm']['id']): [[0.0, math.ceil(10 * float(np.hypot(np.diff(w['x']), np.diff(w['z'])).sum())) / 10]] for w in ways if w['osm']['id'] in NO_FILL})     # (the ground round it is drawn piece by piece: its own asphalt lies there already)
    sizes['render.json'] = write_json(os.path.join(OUT, 'render.json'), {
        'version': 1, 'inSquare': report.get('inSquare', []), 'inSlabs': report.get('inSlabs', []),
        'inArea': sorted(set(report.get('inArea', []))), 'lift': [w['osm']['id'] for w in ways if w.get('lift')], 'trim': report.get('trim', {}),
        'inPart': report.get('inPart', {}),
        'yards': yards,
        'steep': [[round(c, 1) for p in CURATED_SQUARES[k][1] for c in p] for k in STEEP_SQUARES],
        'mouths': mouths, 'lips': lips, 'corners': street.corners(out_ways),
        'carried': [[w, side, a / 10, b / 10] for w, side, a, b, _ in street.survey().get('carried', [])],
        'flush': [[w, side, a / 10, b / 10] for w, side, a, b in street.survey().get('flush', [])],
        'islands': [q[1:] for q in street.survey()['islands'] if q[0] not in {w['osm']['id'] for w in ways if w['bridge']}]
                   + [[*q['at'], 1, 0, 2 * q['r'], 2 * q['r'], 1] for q in street.roundabouts() if 'paved' in q],
        'rings': street.kerb_rings(),
        'domes': [[*q['at'], q['dome'], q['bands']] for q in street.domes()],
        'pavements': pavements.packed(out_ways)})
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
