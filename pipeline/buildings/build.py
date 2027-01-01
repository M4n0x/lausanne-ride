"""Buildings pipeline, step 1 (geometry + colours + footprints).

swissBUILDINGS3D 3.0 (LOD2, 2020 sheets) -> clipped, local-frame, classified triangles merged per
250 m chunk (written raw to data-raw/buildings/build/ for step 2, encode.mjs), plus collider
footprints (public/data/buildings/footprints.bin.gz) and meta.json.

Usage (from the repo root):
    .venv/bin/python -I pipeline/buildings/fetch.py
    .venv/bin/python -I pipeline/buildings/build.py
    node pipeline/buildings/encode.mjs
"""
import colorsys
import glob
import gzip
import hashlib
import json
import math
import os
import struct
import sys
import time
from collections import defaultdict

import numpy as np
import pyogrio._geometry as _pg
import pyogrio.raw as ogr
import shapely
from scipy import ndimage
import tifffile
from pyproj import Transformer
from shapely.geometry import LineString, MultiPolygon, Polygon, box
from shapely.ops import split

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wkb  # noqa: E402
sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'metro'))
from wells import beside_wells  # noqa: E402
import churches
import civic
import entrances  # noqa: E402
import ground_floors  # noqa: E402
import see_through  # noqa: E402
import passages  # noqa: E402
import looks as street_looks  # noqa: E402
import podiums  # noqa: E402
import seen_roofs  # noqa: E402
import slits  # noqa: E402
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'walls'))
import north  # noqa: E402  (two passages on a level of their own, a gallery without a source: w19)
sys.path.insert(2, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'terrain'))
from surface import surface  # noqa: E402
import tops as gardens  # noqa: E402

# pyogrio does not know GDAL's "Unknown | 25D" / TIN layer types used by multipatch layers.
for _k in (2147483648, -2147483648, 15, 16, 17, 1015, 1016, 1017, 2147483663, 2147483664, 2147483665):
    _pg.GEOMETRY_TYPES.setdefault(_k, 'Unknown')

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'buildings')
OUT_RAW = os.path.join(RAW, 'build')
OUT = os.path.join(ROOT, 'public', 'data', 'buildings')

ORIGIN_E, ORIGIN_N = 2538250, 1151750
XMIN, XMAX, ZMIN, ZMAX = -1250, 1250, -1500, 1500
MARGIN = 30
CHUNK = 250
CCOLS, CROWS = 10, 12

FOOT_CLEAR = 2.5      # wall foot vertices closer than this to the terrain are extended underground
BURY = 1.5            # ... down to (lowest terrain under the footprint) - BURY
PASSAGE_CLEAR = 2.6   # floor parts at least this high above the terrain are open underneath

SKIP_KINDS = {'Unterirdisches Gebaeude'}
NO_COLLIDER_KINDS = {'Offenes Gebaeude', 'Flugdach', 'Treibhaus', 'Bruecke gedeckt'}
# Walls that stand somewhere else than swissBUILDINGS3D has them, measured in the 2025 laser points (w19). `back`: the wall on the
# line `a` stands on the line `b` instead (point for point, up to `y`), with a side wall at its last point; the flat roof between the
# two goes (a deck of pipeline/roads lies there). `under`: ground floor set back under the upper ones: ring, height of the soffit
# (whatever the ground map says there: inside a house it climbs); a third number: the level from which up it is open (over a deck).
WALLS_BY_HAND = {
    # reports 17, 18: the Passerelle du Grand-Pont runs along this house. West: no wall at the edge of the deck, ground seen 3 m in under
    # it, the front is that of the storey above; east: a wall from 484.2 m up, ground seen 3.5 m in under that
    974: dict(back=dict(a=[(-237.2, -670.0), (-225.0, -667.7), (-212.7, -665.4)], b=[(-238.0, -665.4), (-225.6, -663.3), (-213.2, -661.2)], y=493.0),
              under=[([(-212.75, -665.5), (-199.7, -665.9), (-192.5, -669.5), (-191.2, -666.7), (-199.0, -662.9), (-212.9, -662.4)], 484.2),   # (its last 5 m: the ground map climbs there)
                     # its west corner over the deck: the front of the storey above begins at 495.9 m
                     ([(-213.4, -663.6), (-207.7, -663.6), (-207.7, -661.0), (-213.4, -661.0)], 495.75, 492.5)]),
    # report 19: the entry to the metro in the low wing of the car park Saint-François (stair and escalators: pipeline/metro/wells.py; as
    # deep as the stair, which goes down under the back of it)
    973: dict(under=[([(-256.96, -656.43), (-253.71, -671.79), (-249.8, -670.96), (-252.04, -660.35), (-251.21, -660.43), (-253.24, -655.64)], 481.95)]),
}
# Ways through a house that OSM does not tag, though only their line says so (they come out on the side they went in)
THROUGH_WAYS = {55419808, 550923080}        # house 590: between two houses of OSM, under one roof

# ---- ground colliders (see README "Colliders")
RASTER = 0.5          # m, grid of the per-building roof / floor rasters
ROOF_WALK = 1.2       # roof surfaces less than this above the DTM are ridden over (buried buildings, roof plazas)
CLEAR = 2.4           # an underside more than this above the DTM leaves the ground open (building bridges, arcades)
TINY = 20.0           # m², structures this small never block a way that runs through them
CANOPY_WALL_CLR = 6.0  # roof-only structures get extruded walls (and a collider) only above this clearance + in OSM
SITE_WALL_CLR = 3.0    # ... those that were building sites in 2020 ('Im Bau') are houses: also above lower ground (w19: one at (-826, -513) turned
#                        into a canopy when the ground there rose, and every number after it in laser_2025.json meant another house)
WAY_SKIP = {'elevator', 'corridor', 'bus_stop', 'platform'}

# kind codes in the colour attribute's 4th byte (kind << 6 | seed)
K_ROOF, K_WALL_WIN, K_WALL, K_STONE = 0, 1, 2, 3

# plaster tints, hashed per building (art direction §9 + a warm ochre; weights by repetition)
WALL_PALETTE = ['#e9e8e5', '#dddcda', '#d3d2cf', '#cac9c7', '#c1c0be', '#d6c8b0', '#dfddd8']
STONE = ['#ad9f83', '#a29579', '#b0a182']
OLD_STONE = ['#cfc4aa', '#c6b99c', '#d4c9b0']  # historic castles (Château d'Ouchy, ...): keep the light stone
MOLASSE = ['#b5b2a5', '#afada0', '#bab6a8']    # grey-green Lausanne molasse: old-town churches / civic landmarks
# old-town landmarks in molasse that keep their windows (matched on the OSM name)
MOLASSE_NAMES = ('Hôtel de Ville', 'Palais de Rumine', 'Parlement vaudois', 'Ancien évêché', 'Pyxis',
                 'Hôpital de la Mercerie', 'Ancien Église de la Mercerie', "Tour de l'Ale", 'Espace Arlaud')

# ---- facade shader attributes (second vertex stream "ext": u16 v, u16 flags; see README "Facades")
EXT_V_OFF = 100.0          # v stored as (v + 100 m) * 100
F_SHOP, F_SHED, F_FACADE = 1 << 10, 1 << 11, 1 << 12   # flags; bits 0-9 = bay width in cm
BLIND_BRICK = {'Musée Cantonal des Beaux-Arts': '#6f6b66',   # QA w10 gare-01: the MCBA is a blind grey-brick volume
               'Escaliers du Grand-Pont': '#b9b6ae'}         # the head of the stairs: plain concrete
SHED_KINDS = ('Flugdach',)   # swisstopo 'canopy roof' (the Gare platform roofs, ...)
SHED_MIN_AREA = 400.0
F_BALC = 1 << 14           # facade with balconies (pattern code in ext.w): the shader turns those bays into doors
F_STONE = 1 << 15          # molasse / ashlar wall material (old-town landmarks, châteaux) instead of plaster
F_TALL = 1 << 13           # tall (neo-Gothic) windows + stone courses: the châteaux (Ouchy, ...)
# OSM building=roof ways over the Escaliers du Marché: the heroes layer models that timber roof itself, so the
# swisstopo roofs (and canopy posts) under these outlines are dropped from render and colliders
F_LINING = 1                  # (no F_FACADE) passage lining: ceiling lamps + dado
DROP_ROOF_WAYS = ('way/44389807', 'way/44389808', 'way/342140385', 'way/44176015')
# thin roof strips (LOD2 parapet / retaining-wall copings): no 2D point is 0.75 m from the outline
THIN_HALF = 0.75
# copper-clad spires (green patina): OSM name -> minimum height above the footprint's lowest ground (m)
COPPER_SPIRES = {'Église Saint-François': 24.0}


def facade_dims(s6, tall=False, era=0, school=False):
    """Per-building floor pitch, ground-floor (plinth) height and window module (m), by construction era
    (ERA_*). The shader (src/world/buildings/facade.js, bDims) derives the same pitch and plinth from the
    6-bit seed, F_TALL and the era in ext.z. school: class rooms are high (ext.w = 1)"""
    if school:
        return (*((3.5, 3.8) if era > ERA_INTER else (4.0, 4.4)), facade_dims(s6, tall, era)[2])
    if tall:
        return 3.8, 4.4, 2.9
    if era == ERA_OLD:        # narrow old-town houses, low floors
        return 2.7 + 0.05 * (s6 % 5), 3.0 + 0.1 * ((s6 >> 3) % 5), 2.3 + 0.08 * ((s6 >> 1) % 6)
    if era == ERA_BELLE:      # tall ground floor, generous floors
        return 3.25 + 0.05 * (s6 % 6), 4.3 + 0.1 * ((s6 >> 3) % 5), 2.6 + 0.1 * ((s6 >> 1) % 5)
    if era == ERA_POST:       # low floors, wide bays (ribbon windows)
        return 2.75 + 0.03 * (s6 % 5), 3.0 + 0.1 * ((s6 >> 3) % 4), 2.8 + 0.1 * ((s6 >> 1) % 6)
    if era == ERA_MOD:
        return 3.1 + 0.05 * (s6 % 5), 3.6 + 0.1 * ((s6 >> 3) % 5), 2.7 + 0.1 * ((s6 >> 1) % 5)
    if era in (ERA_SMALL, ERA_GARAGE):
        return 3.0, 3.0, 2.6
    pitch = 2.95 + 0.05 * (s6 % 7)
    plinth = 3.4 + 0.1 * ((s6 >> 3) % 6)
    module = 2.6 + 0.08 * ((s6 >> 1) % 6)
    return pitch, plinth, module


# ---- construction era (Wave 6): federal building register (GWR / RegBL, BFS open data extract
# https://public.madd.bfs.admin.ch/vd.zip -> data-raw/gwr/gebaeude_batiment_edificio.csv), joined by
# point-in-footprint; district fallback for the old town. Stored in ext.z bits 13-15 (see README).
ERA_UNK, ERA_OLD, ERA_BELLE, ERA_INTER, ERA_POST, ERA_MOD, ERA_SMALL, ERA_GARAGE = range(8)
ERA_NAMES = ['unknown', 'old', 'belle', 'interwar', 'postwar', 'modern', 'small', 'garage']
GWR_CSV = os.path.join(ROOT, 'data-raw', 'gwr', 'gebaeude_batiment_edificio.csv')
# GBAUP period code -> representative year (when GBAUJ is missing)
GBAUP_YEAR = {8011: 1890, 8012: 1930, 8013: 1953, 8014: 1965, 8015: 1975, 8016: 1983, 8017: 1988, 8018: 1993,
              8019: 1998, 8020: 2003, 8021: 2008, 8022: 2013, 8023: 2018}
# Lausanne old town (Cité, Palud, Escaliers, Saint-Laurent, Rue de l'Ale, Bourg, Saint-François), local x/z
OLD_TOWN = Polygon([(-520, -1135), (-330, -1065), (-200, -1125), (40, -1265), (225, -1245), (265, -1000),
                    (235, -820), (225, -700), (135, -640), (40, -570), (-110, -555), (-150, -665), (-165, -780),
                    (-265, -825), (-520, -1040)])
# plaster / stone palettes per era (sRGB), sampled from the reality-check photos (reports/realism/ref,
# escaliers-1, palud-1, av-ouchy-1, st-francois-1, gare-2) and kept in the §9 albedo range
ERA_PALETTE = {
    # Lausanne plaster: off-white, light grey, pale beige and grey stone, with some pink, salmon, ochre and pale yellow
    # houses between them, most of them in the old town. Wave 15: measured against 20 photos, the cream and greenish
    # yellow of the earlier list left the whole picture too yellow
    ERA_OLD: ['#e8e7e5', '#dcdbd9', '#cfcfce', '#c2c2c1', '#dcd9d3', '#d4cfc9', '#bbb9b6', '#e3e2e0',
              '#dcb5a6', '#d2a794', '#d5bd92', '#e2d6b6'],
    # Belle Époque to today: the walls that street photos show, one colour per house, as many of each as there are (w25, looks.json `mixture`).
    # The old town has no photos that a record could come from: its list stays
    ERA_BELLE: street_looks.mixture('belle'),
    ERA_INTER: street_looks.mixture('interwar'),
    ERA_POST: street_looks.mixture('postwar'),
    ERA_MOD: street_looks.mixture('modern'),
    ERA_SMALL: ['#8a7056', '#7b6956', '#6f6257', '#92806a'],
    ERA_GARAGE: ['#cfcac0', '#bdb8ae', '#d6d0c4'],
}
# single houses with a known look (street photos): the facade planes whose middle lies on `line` (local x/z) take these
# instead of the block's own style. ground = colour of the ground floor band
HOUSE_LOOKS = [
    # Place de la Palud, west side (reports/realism/ref/palud-1): salmon house with iron balconies over a dark red shop front
    dict(line=((-64.3, -835.5), (-55.7, -826.2)), wall='#cfae99', ground='#9a5f56', era=ERA_BELLE, balcony=(2, 'ends')),
    dict(line=((-54.2, -825.8), (-52.7, -807.4)), wall='#cfae99', ground='#9a5f56', era=ERA_BELLE, balcony=(1, 'ends')),
    # Escaliers du Marché (escaliers-1): the salmon house at the foot of the stairs
    dict(line=((-13.1, -889.7), (-19.8, -884.5)), wall='#dba287', ground=None, era=ERA_OLD, balcony=None),
    # Place de l'Europe: car park Saint-François (street photo): concrete, two rows of ribbon windows over a glazed ground floor, no awnings
    dict(line=((-280.1, -688.4), (-246.9, -681.4)), wall='#bdb9b0', ground='#a5a199', era=ERA_POST, balcony=None),
    # the villa in the park of the Olympic Museum (photos of 2011 and 2015): coral plaster, all round (`at`: a place in the house)
    dict(at=(25.0, 688.0), wall='#dc9480', ground=None, era=ERA_BELLE, balcony=None),
]
# Belle Époque ashlar only for public / commercial classes (hotels, offices, shops, station, culture, schools);
# the apartment blocks (and mixed 'other' classes) are plastered
ASHLAR_GKLAS = (1211, 1212, 1220, 1230, 1241, 1261, 1262, 1263, 1264, 1265)
BELLE_STONE = ['#d2cdc3', '#cac4b8', '#d8d3ca', '#c7c1b5']   # ashlar of Belle Époque public buildings (Gare, banks)


def gwr_points():
    """Existing buildings of the GWR inside the model area: (xz (n,2), year, gklas, area)."""
    cache = GWR_CSV + '.npz'
    if os.path.exists(cache) and os.path.getmtime(cache) > os.path.getmtime(GWR_CSV):
        d = np.load(cache)
        return d['xz'], d['year'], d['gklas'], d['area']
    import csv
    xz, year, gklas, area = [], [], [], []
    with open(GWR_CSV, encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter='\t'):
            if r['GSTAT'] != '1004':          # existing buildings only
                continue
            try:
                x = float(r['GKODE']) - ORIGIN_E
                z = ORIGIN_N - float(r['GKODN'])
            except ValueError:
                continue
            if not (XMIN - 300 < x < XMAX + 300 and ZMIN - 300 < z < ZMAX + 300):
                continue
            y = int(r['GBAUJ']) if r['GBAUJ'].isdigit() else GBAUP_YEAR.get(int(r['GBAUP']) if r['GBAUP'].isdigit() else 0, 0)
            xz.append((x, z))
            year.append(y)
            gklas.append(int(r['GKLAS']) if r['GKLAS'].isdigit() else 0)
            area.append(float(r['GAREA']) if r['GAREA'] else 0.0)
    out = (np.array(xz, float).reshape(-1, 2), np.array(year, np.int32), np.array(gklas, np.int32), np.array(area, float))
    np.savez(cache, xz=out[0], year=out[1], gklas=out[2], area=out[3])
    return out


def era_of_year(y, old_town):
    if y <= 0:
        return ERA_OLD if old_town else ERA_UNK
    if y < 1850 or (old_town and y < 1880):
        return ERA_OLD
    if y < 1919:
        return ERA_BELLE
    if y < 1946:
        return ERA_INTER
    if y < 1976:
        return ERA_POST
    return ERA_MOD


def era_for(y, old_town, area):
    era = era_of_year(y, old_town)
    # old town: houses rebuilt / re-fronted in the 19th century keep the old-town look (GWR often dates
    # them 1880-1900); only large Belle Époque blocks (Rue Centrale, Saint-François banks) read as such
    if old_town and era == ERA_BELLE and not (area > 250 and y >= 1895):
        era = ERA_OLD
    return era


def building_era(b, fp, gmin, top, gwr, gwr_tree, rim=None):
    """(era, year, gklas, hits) for one building: the GWR entry inside the footprint (largest when several),
    else the old-town district; small low structures become kiosks / pavilions or garages. `hits` = all
    GWR entries inside (swissBUILDINGS3D merges row houses into one block: facades take their nearest)."""
    xz, year, gklas, area = gwr
    y, k, a = 0, 0, 0.0
    hits = np.zeros(0, np.int64)
    if gwr_tree is not None:
        hits = np.asarray(gwr_tree.query(fp.buffer(1.5), predicate='contains'), np.int64)
        if len(hits):
            h = int(hits[np.argmax(area[hits])])
            y, k, a = int(year[h]), int(gklas[h]), float(area[h])
    old_town = OLD_TOWN.contains(fp.centroid)
    era = era_for(y, old_town, a)
    # (on a slope the lowest ground says nothing about a garage dug into it: half of its rim is higher, w19)
    height = top - (gmin if rim is None else max(gmin, rim))
    home = k in (1110, 1121, 1122)
    if k == 1242 or str(b.get('kind', '')).startswith('osm:garage'):
        if fp.area < 400 and height < 6.0:
            era = ERA_GARAGE
    elif fp.area < 70 and height < 6.5 and not home or fp.area < 40 and height < 4.0 or fp.area < 120 and height < 4.0 and not home and k not in USED_GKLAS:
        era = ERA_SMALL
    return era, y, k, hits, old_town


def shop_points():
    """Shops / cafés / restaurants: OSM amenity nodes + Overture places (shopping, food & drink, ...), local x/z."""
    tr = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)
    lon, lat = [], []
    amen = {'restaurant', 'cafe', 'bar', 'fast_food', 'pub', 'pharmacy', 'bank', 'ice_cream', 'post_office',
            'cinema', 'theatre', 'nightclub', 'marketplace', 'bureau_de_change', 'library'}
    for el in json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))['elements']:
        t = el.get('tags', {})
        if el['type'] == 'node' and 'lat' in el and ('shop' in t or t.get('amenity') in amen):
            lon.append(el['lon'])
            lat.append(el['lat'])
    p = os.path.join(ROOT, 'data-raw/overture/place.geojson')
    if os.path.exists(p):
        for f in json.load(open(p))['features']:
            pr = f['properties']
            h = ((pr.get('taxonomy') or {}).get('hierarchy') or [None])[0]
            if h in ('shopping', 'food_and_drink') and (pr.get('confidence') or 0) >= 0.6 \
                    and pr.get('operating_status', 'open') == 'open' and f['geometry']['type'] == 'Point':
                lon.append(f['geometry']['coordinates'][0])
                lat.append(f['geometry']['coordinates'][1])
    e, n = tr.transform(np.array(lon), np.array(lat))
    pts = np.column_stack([e - ORIGIN_E, ORIGIN_N - n])
    # ground floors with a sign (signs layer, public/data/signs/shopfronts.json): segment midpoints, so the facade
    # shader's shop ground floor matches the shopfront panels (src/world/buildings/shopfronts.js)
    sp = os.path.join(ROOT, 'public/data/signs/shopfronts.json')
    if os.path.exists(sp):
        sf = json.load(open(sp))['shopfronts']
        if sf:
            pts = np.vstack([pts, np.array([[(f['x0'] + f['x1']) / 2, (f['z0'] + f['z1']) / 2] for f in sf])])
    return pts
ROOF_PALETTE = ['#9c5a3c', '#7d4b35', '#5b5f66', '#8e8b85', '#a7a39a', '#6e6a64', '#74805a', '#8a6a52']


def log(*a):
    print(f'[{time.strftime("%H:%M:%S")}]', *a, flush=True)


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)


def h32(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)


# ----------------------------------------------------------------------------- terrain
class Terrain:
    def __init__(self):
        meta = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
        raw = np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), dtype='<u2')
        self.cols, self.rows, self.res = meta['cols'], meta['rows'], meta['res']
        self.x0, self.z0 = meta['x0'], meta['z0']
        self.h = (meta['offset'] + raw.astype(np.float64) * meta['scale']).reshape(self.rows, self.cols)

    def height(self, x, z):
        """Vectorised copy of Heightfield.getHeight (NE-SW diagonal triangles)."""
        x = np.asarray(x, dtype=np.float64)
        z = np.asarray(z, dtype=np.float64)
        gx = np.clip((x - self.x0) / self.res, 0, self.cols - 1)
        gz = np.clip((z - self.z0) / self.res, 0, self.rows - 1)
        i = np.minimum(np.floor(gx).astype(np.int64), self.cols - 2)
        j = np.minimum(np.floor(gz).astype(np.int64), self.rows - 2)
        fx, fz = gx - i, gz - j
        hA = self.h[j, i]
        hB = self.h[j, i + 1]
        hC = self.h[j + 1, i]
        hD = self.h[j + 1, i + 1]
        up = hA + (hB - hA) * fx + (hC - hA) * fz
        dn = hD + (hC - hD) * (1 - fx) + (hB - hD) * (1 - fz)
        return np.where(fx + fz <= 1, up, dn)

    def min_under(self, poly):
        """Lowest terrain under a footprint polygon (grid vertices inside + densified boundary)."""
        minx, minz, maxx, maxz = poly.bounds
        pts = []
        i0 = int(math.floor((minx - self.x0) / self.res))
        i1 = int(math.ceil((maxx - self.x0) / self.res))
        j0 = int(math.floor((minz - self.z0) / self.res))
        j1 = int(math.ceil((maxz - self.z0) / self.res))
        gx = self.x0 + self.res * np.arange(i0, i1 + 1)
        gz = self.z0 + self.res * np.arange(j0, j1 + 1)
        GX, GZ = np.meshgrid(gx, gz)
        inside = shapely.contains_xy(poly, GX.ravel(), GZ.ravel())
        if inside.any():
            pts.append(np.column_stack([GX.ravel()[inside], GZ.ravel()[inside]]))
        b = shapely.segmentize(poly.boundary, 1.0)
        pts.append(shapely.get_coordinates(b))
        p = np.vstack(pts)
        return float(self.height(p[:, 0], p[:, 1]).min())


# ----------------------------------------------------------------------------- aerial photo
class Aerial:
    """2 m SWISSIMAGE mosaic for roof colour sampling."""

    def __init__(self):
        files = sorted(glob.glob(os.path.join(RAW, 'swissimage', '*_2_2056.tif')))
        self.e0, self.n1 = 2536000, 1154000
        self.res = 2.0
        size = 2000
        self.img = np.zeros((size, size, 3), dtype=np.uint8)
        self.valid = np.zeros((size, size), dtype=bool)
        for f in files:
            tif = tifffile.TiffFile(f)
            page = tif.pages[0]
            tie = page.tags['ModelTiepointTag'].value
            e0, n_top = tie[3], tie[4]
            a = page.asarray()[:, :, :3]
            c0 = int(round((e0 - self.e0) / self.res))
            r0 = int(round((self.n1 - n_top) / self.res))
            h, w = a.shape[:2]
            if c0 < 0 or r0 < 0 or c0 + w > size or r0 + h > size:
                continue
            self.img[r0:r0 + h, c0:c0 + w] = a
            self.valid[r0:r0 + h, c0:c0 + w] = a.sum(axis=2) > 0
        log('aerial tiles', len(files))

    def sample(self, poly_local):
        """Robust median RGB of pixels inside a local-frame polygon; None if no pixel."""
        # local -> LV95: E = x + OE, N = ON - z
        for erode in (1.0, 0.0):
            p = poly_local.buffer(-erode) if erode else poly_local
            if p.is_empty:
                continue
            minx, minz, maxx, maxz = p.bounds
            e_min, e_max = minx + ORIGIN_E, maxx + ORIGIN_E
            n_min, n_max = ORIGIN_N - maxz, ORIGIN_N - minz
            c0 = max(0, int((e_min - self.e0) / self.res))
            c1 = min(self.img.shape[1] - 1, int((e_max - self.e0) / self.res) + 1)
            r0 = max(0, int((self.n1 - n_max) / self.res))
            r1 = min(self.img.shape[0] - 1, int((self.n1 - n_min) / self.res) + 1)
            if c1 < c0 or r1 < r0:
                continue
            cc, rr = np.meshgrid(np.arange(c0, c1 + 1), np.arange(r0, r1 + 1))
            cc, rr = cc.ravel(), rr.ravel()
            pe = self.e0 + (cc + 0.5) * self.res
            pn = self.n1 - (rr + 0.5) * self.res
            inside = shapely.contains_xy(p, pe - ORIGIN_E, ORIGIN_N - pn) & self.valid[rr, cc]
            if inside.sum() >= 3:
                px = self.img[rr[inside], cc[inside]].astype(np.float64)
                lum = px @ np.array([0.299, 0.587, 0.114])
                lo, hi = np.percentile(lum, [20, 92])
                keep = (lum >= lo) & (lum <= hi)
                if keep.sum() >= 2:
                    px = px[keep]
                return np.median(px, axis=0)
        return None


def tasteful_roof(sample, flatness, seed):
    """Pull a sampled roof colour toward the art-direction roof palette."""
    # The 2 m SWISSIMAGE is hazy and very desaturated (median roof saturation ~0.05), so we read it as
    # a classifier (warm tile vs grey vs green, light vs dark) and map onto the art-direction palette.
    terracotta, brown, slate = hex_rgb('#9c5a3c'), hex_rgb('#7d4b35'), hex_rgb('#5b5f66')
    grey, gravel, green = hex_rgb('#8b8882'), hex_rgb('#a6a299'), hex_rgb('#74805a')
    r01 = ((seed * 2654435761) & 0xFFFF) / 0xFFFF
    if sample is None:
        sample = np.array([120, 108, 98]) if flatness < 0.9 else np.array([140, 138, 132])
    h, l, sat = colorsys.rgb_to_hls(*(np.asarray(sample) / 255))
    warm_hue = 1.0 if (h <= 0.12 or h >= 0.95) else (1.0 - min(1.0, (h - 0.12) / 0.04) if h < 0.16 else 0.0)
    w_tile = warm_hue * float(np.clip((sat - 0.03) / 0.06, 0, 1))
    if flatness > 0.97:
        w_tile *= 0.4  # flat roofs are rarely tiled
    w_green = float(np.clip((sat - 0.07) / 0.06, 0, 1)) * (1.0 if 0.17 <= h <= 0.45 else 0.0)
    # tile: lighter/redder -> terracotta, darker -> brown
    tl = float(np.clip((l - 0.36) / 0.2 + (r01 - 0.5) * 0.5, 0, 1))
    tile = brown * (1 - tl) + terracotta * tl
    # grey family by lightness
    if l > 0.52:
        g = gravel * min(1, (l - 0.52) / 0.1) + grey * (1 - min(1, (l - 0.52) / 0.1))
    elif l > 0.38:
        g = grey
    else:
        k = min(1, (0.38 - l) / 0.08)
        g = slate * k + grey * (1 - k)
    target = g * (1 - w_tile) + tile * w_tile
    target = target * (1 - w_green) + green * w_green
    # keep a little of the photo's own brightness variation
    c = target * 0.8 + np.asarray(sample) * 0.2
    c = c * (0.94 + 0.12 * r01)
    hh, ll, ss = colorsys.rgb_to_hls(*np.clip(c / 255, 0, 1))
    ll = min(max(ll, 0.24), 0.64)
    ss = min(ss, 0.40)
    return np.array(colorsys.hls_to_rgb(hh, ll, ss)) * 255


def jitter(rgb, seed, amount=0.035):
    r = ((seed * 2654435761) & 0xFFFFFFFF) / 0xFFFFFFFF
    g = ((seed * 40503 + 12345) & 0xFFFF) / 0xFFFF
    h, l, s = colorsys.rgb_to_hls(*(np.asarray(rgb) / 255))
    l = min(1, max(0, l + (r - 0.5) * 2 * amount))
    h = (h + (g - 0.5) * 0.02) % 1
    return np.array(colorsys.hls_to_rgb(h, l, s)) * 255


# ----------------------------------------------------------------------------- geometry helpers
def to_local(a):
    """(n,3) LV95/LN02 -> local (x, y, z)."""
    return np.column_stack([a[:, 0] - ORIGIN_E, a[:, 2], ORIGIN_N - a[:, 1]])


def triangulate(rings):
    """Polygon rings (local x,y,z) -> (t,3,3) triangles. Triangles pass through."""
    outer = rings[0]
    if len(rings) == 1 and len(outer) == 3:
        return outer[None, :, :]
    import mapbox_earcut as earcut
    pts = np.vstack(rings)
    n = np.zeros(3)
    for r in rings[:1]:
        for i in range(len(r)):
            a, b = r[i], r[(i + 1) % len(r)]
            n += np.cross(a, b)
    ax = int(np.argmax(np.abs(n)))
    keep = [k for k in range(3) if k != ax]
    p2 = pts[:, keep]
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    idx = earcut.triangulate_float64(p2, ends)
    if len(idx) == 0:
        return np.zeros((0, 3, 3))
    return pts[np.asarray(idx).reshape(-1, 3)]


def planar_groups(T, n, cos_tol=0.9985):
    """Group edge-connected, (nearly) coplanar triangles -> group id per triangle (one id per facade)."""
    m = len(T)
    parent = np.arange(m)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    _, vid = np.unique(np.round(T * 100).astype(np.int64).reshape(-1, 3), axis=0, return_inverse=True)
    vid = vid.reshape(m, 3)
    edges = np.concatenate([np.sort(vid[:, [0, 1]], axis=1), np.sort(vid[:, [1, 2]], axis=1), np.sort(vid[:, [2, 0]], axis=1)])
    tri = np.tile(np.arange(m), 3)
    order = np.lexsort((edges[:, 1], edges[:, 0]))
    e, t = edges[order], tri[order]
    same = np.where(np.all(e[1:] == e[:-1], axis=1))[0]
    ok = np.einsum('ij,ij->i', n[t[same]], n[t[same + 1]]) > cos_tol
    for i in same[ok]:
        ra, rb = find(t[i]), find(t[i + 1])
        if ra != rb:
            parent[ra] = rb
    roots = np.array([find(i) for i in range(m)])
    _, inv = np.unique(roots, return_inverse=True)
    inv = inv.ravel()
    # merge groups lying in the same plane but not edge-connected (T-junctions after passage cuts,
    # facades interrupted by a bay): normal sign-canonicalised, offsets within 15 cm (LOD2 facades are not
    # quite planar: 896's west wall wanders 30 cm in x; a fan piece left by a passage cut sat 6 cm off the
    # rest, became its own facade with its own window grid and flags and read as a white wedge, QA
    # stfrancois-w11-04)
    G = inv.max() + 1
    if G > 1:
        a2 = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
        nn = np.zeros((G, 3))
        np.add.at(nn, inv, n * a2[:, None] * np.where(n[:, 0] + 1e-3 * n[:, 2] < 0, -1, 1)[:, None])
        nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-12)[:, None]
        cen = np.zeros((G, 3))
        np.add.at(cen, inv, T.mean(axis=1) * a2[:, None])
        aw = np.bincount(inv, weights=a2, minlength=G)
        cen /= np.maximum(aw, 1e-12)[:, None]
        gp = np.arange(G)

        def gfind(a):
            while gp[a] != a:
                gp[a] = gp[gp[a]]
                a = gp[a]
            return a
        # (the offset is measured between the two groups, at their centroids: taken from the world origin, 0.1 deg
        # between two pieces of one wall were 1 m at 600 m, they never merged, and every piece had its own window
        # grid and blank triangles: QA w13 slopes-14, gare-12, oldtown-31)
        dots = nn @ nn.T
        pc = nn @ cen.T                                         # [i, j]: centroid j along normal i
        gap = np.abs(pc - np.diag(pc)[:, None])
        near = np.maximum(gap, gap.T) < 0.2
        for i, j in zip(*np.where(np.triu((dots > 0.9995) & near, 1))):
            ri, rj = gfind(i), gfind(j)
            if ri != rj:
                gp[ri] = rj
        groots = np.array([gfind(i) for i in range(G)])
        _, ginv = np.unique(groots, return_inverse=True)
        inv = ginv.ravel()[inv]
    return inv


def orient_outward(T, C, fp):
    """Consistent winding (three.js: counter-clockwise = front = outside): roofs face up, walls face out
    of the footprint. Lets the renderer use shadowSide = BackSide (no self-shadow acne). Returns flip mask."""
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    l = np.linalg.norm(n, axis=1)
    n = n / np.maximum(l, 1e-12)[:, None]
    kind = (np.asarray(C[:, 3]).astype(np.int64) >> 6)
    flip = (kind == K_ROOF) & (n[:, 1] < -0.05)
    vert = np.abs(n[:, 1]) < 0.7
    if vert.any():
        cen = T[vert].mean(axis=1)
        nxz = n[vert][:, [0, 2]]
        nxz = nxz / np.maximum(np.linalg.norm(nxz, axis=1), 1e-9)[:, None]
        fpb = fp.buffer(0.05)
        out_p = shapely.contains_xy(fpb, cen[:, 0] + 0.3 * nxz[:, 0], cen[:, 2] + 0.3 * nxz[:, 1])
        out_m = shapely.contains_xy(fpb, cen[:, 0] - 0.3 * nxz[:, 0], cen[:, 2] - 0.3 * nxz[:, 1])
        f = np.zeros(len(T), dtype=bool)
        f[np.where(vert)[0]] = out_p & ~out_m   # normal points into the building -> flip
        flip |= f
    return flip


def tri_normals(T):
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    area2 = np.linalg.norm(n, axis=1)
    return n / np.maximum(area2, 1e-12)[:, None], area2 * 0.5


def read_layer(path, layer, fields):
    E0, E1 = ORIGIN_E + XMIN - MARGIN - 200, ORIGIN_E + XMAX + MARGIN + 200
    N0, N1 = ORIGIN_N - ZMAX - MARGIN - 200, ORIGIN_N - ZMIN + MARGIN + 200
    res = ogr.read(path, layer=layer, bbox=(E0, N0, E1, N1), columns=fields)
    meta, geoms, cols = res[0], res[-2], res[-1]
    d = dict(zip(list(meta['fields']), cols))
    out = []
    for i, g in enumerate(geoms):
        polys = wkb.polygons(g)
        if not polys:
            continue
        tris = [triangulate([to_local(r) for r in p]) for p in polys]
        tris = [t for t in tris if len(t)]
        if not tris:
            continue
        out.append(({k: d[k][i] for k in d}, np.concatenate(tris)))
    return out


def in_core(x, z, m=MARGIN):
    return XMIN - m <= x <= XMAX + m and ZMIN - m <= z <= ZMAX + m


def chunk_of(x, z):
    cx = int(math.floor((x - XMIN) / CHUNK))
    cz = int(math.floor((z - ZMIN) / CHUNK))
    return min(CCOLS - 1, max(0, cx)), min(CROWS - 1, max(0, cz))


def poly2d(T):
    """Union of the 2D (x, z) projections of triangles."""
    tri = shapely.polygons(T[:, :, [0, 2]])
    a = shapely.area(tri)
    tri = tri[a > 1e-4]
    if len(tri) == 0:
        return None
    u = shapely.union_all(shapely.buffer(tri, 0.02, join_style='mitre'))
    u = u.buffer(-0.02, join_style='mitre')
    return shapely.make_valid(u) if not u.is_valid else u


def polys_of(g):
    if g is None or g.is_empty:
        return []
    if isinstance(g, Polygon):
        return [g]
    if isinstance(g, MultiPolygon):
        return list(g.geoms)
    # (an outline can come as a collection of a stray line and a MultiPolygon: look into its parts too)
    return [p for q in getattr(g, 'geoms', []) for p in polys_of(q)]


def split_holes(p):
    """Polygon with holes -> hole-free polygons (cut vertically through each hole)."""
    if not p.interiors:
        return [p]
    h = p.interiors[0]
    cx = shapely.centroid(Polygon(h)).x
    minx, minz, maxx, maxz = p.bounds
    line = LineString([(cx, minz - 1), (cx, maxz + 1)])
    try:
        parts = split(p, line)
    except Exception:
        return [Polygon(p.exterior)]
    out = []
    for q in parts.geoms:
        if q.area > 0.05 and isinstance(q, Polygon):
            out.extend(split_holes(q))
    return out


# ----------------------------------------------------------------------------- OSM
def osm_schools():
    """[(tags, polygon)]: houses and grounds of schools (civic.schools)"""
    tr, out = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True), []
    for el in json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))['elements']:
        t, g = el.get('tags', {}), el.get('geometry') or []
        if el['type'] == 'relation' and t.get('building') in civic.SCHOOL:
            g = next((m['geometry'] for m in el.get('members', []) if m.get('role') == 'outer' and m.get('geometry')), [])
        if len(g) >= 4 and (t.get('building') in civic.SCHOOL or t.get('amenity') in civic.SCHOOL):
            e, n = tr.transform([p['lon'] for p in g], [p['lat'] for p in g])
            out.append((t, Polygon(np.column_stack([np.array(e) - ORIGIN_E, ORIGIN_N - np.array(n)])).buffer(0)))
    return out


def osm_data():
    d = json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))
    tr = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)

    def line(geom):
        lon = np.array([p['lon'] for p in geom])
        lat = np.array([p['lat'] for p in geom])
        e, n = tr.transform(lon, lat)
        return np.column_stack([e - ORIGIN_E, ORIGIN_N - n])

    buildings, passages = [], []
    for el in d['elements']:
        t = el.get('tags', {})
        if el['type'] == 'way' and 'geometry' in el:
            hw = t.get('highway')
            if hw and (t.get('tunnel') == 'building_passage' or t.get('covered') in ('yes', 'arcade', 'colonnade')) \
                    and hw not in ('construction', 'proposed', 'elevator', 'platform'):
                passages.append({'id': el['id'], 'kind': hw, 'tags': t, 'pts': line(el['geometry'])})
            if 'building' in t and len(el['geometry']) >= 4:
                pts = line(el['geometry'])
                pg = Polygon(pts)
                if not pg.is_valid:
                    pg = pg.buffer(0)
                buildings.append({'id': f"way/{el['id']}", 'tags': t, 'poly': pg})
        elif el['type'] == 'relation' and 'building' in t:
            outers = [line(m['geometry']) for m in el.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
            inners = [line(m['geometry']) for m in el.get('members', []) if m.get('role') == 'inner' and m.get('geometry')]
            try:
                pg = shapely.union_all([Polygon(o) for o in outers if len(o) >= 4])
                for i in inners:
                    if len(i) >= 4:
                        pg = pg.difference(Polygon(i))
                buildings.append({'id': f"relation/{el['id']}", 'tags': t, 'poly': pg.buffer(0)})
            except Exception:
                pass
    return buildings, passages


PASSAGE_WIDTH = {'footway': 2.5, 'path': 2.0, 'steps': 2.5, 'cycleway': 2.5, 'pedestrian': 4.0, 'service': 4.0,
                 'residential': 6.0, 'living_street': 5.0, 'tertiary': 7.0, 'secondary': 8.0, 'primary': 9.0,
                 'unclassified': 5.0, 'track': 3.0, 'corridor': 2.5}


def headroom_of(cut):
    """m from the ground to the ceiling of a 'local' cut: 2.9 over a mapped foot passage ('foot'), 3.4 over the others."""
    return {'foot': passages.HEAD, 'roof': 99.0}.get(cut[2], 3.4)      # ('roof': up to the roof, open_roofs())


def cut_walls(T, cuts, terrain=None):
    """Open building passages in the render mesh: remove the part of every vertical wall triangle that
    lies inside a passage corridor (2D polygon) below the passage ceiling. cuts: [(poly2d, top_y)] or
    [(poly2d, roof_cap, 'local')]: then the ceiling follows the terrain under each wall piece
    (min(ground + 3.4, roof_cap)), so passages climbing steps open too; pieces with < 2 m headroom stay."""
    import mapbox_earcut as earcut
    terrain = north.Floor(terrain)
    n, _ = tri_normals(T)
    keep = np.ones(len(T), dtype=bool)
    new = []
    for k in np.where(np.abs(n[:, 1]) < 0.3)[0]:
        tri = T[k]
        nxz = n[k, [0, 2]]
        nl = np.linalg.norm(nxz)
        if nl < 1e-6:
            continue
        nxz = nxz / nl
        tx, tz = -nxz[1], nxz[0]
        sv = tri[:, 0] * tx + tri[:, 2] * tz
        dv = float(np.mean(tri[:, 0] * nxz[0] + tri[:, 2] * nxz[1]))
        ymin = tri[:, 1].min()
        # the wall plane's line well past this triangle: the corridor crossing (and so the local ceiling, from
        # the terrain under the whole crossing) is the same for every triangle of a fanned plane; clipped to the
        # triangle's own extent the fan pieces got different ceilings and left wedges (QA stfrancois-w11-04)
        line = LineString([((sv.min() - 40) * tx + dv * nxz[0], (sv.min() - 40) * tz + dv * nxz[1]),
                           ((sv.max() + 40) * tx + dv * nxz[0], (sv.max() + 40) * tz + dv * nxz[1])])
        holes = []
        for cut in cuts:
            poly, top, low = cut[0], cut[1], cut[4] if len(cut) > 4 else None
            local = len(cut) > 2 and cut[2] != 'fixed'
            if ymin >= top:
                continue
            seg = line.intersection(poly.buffer(0.05))
            for gseg in getattr(seg, 'geoms', [seg]):
                if gseg.is_empty or gseg.length < 0.05:
                    continue
                c = np.asarray(gseg.coords)
                ss = c[:, 0] * tx + c[:, 1] * tz
                t_ = top
                if local:
                    sp = shapely.get_coordinates(shapely.segmentize(gseg, 0.5))
                    gmx = float(terrain.height(sp[:, 0], sp[:, 1]).max())
                    t_ = min(gmx + headroom_of(cut), top)
                    if t_ < gmx + 2.0 or ymin >= t_:
                        continue
                holes.append(box(ss.min(), ymin - 10 if low is None else low, ss.max(), t_))
        if not holes:
            continue
        tp = Polygon(np.column_stack([sv, tri[:, 1]]))
        if not tp.is_valid or tp.area < 1e-6:
            continue
        rest = tp.difference(shapely.union_all(holes))
        if abs(rest.area - tp.area) < 1e-6:
            continue
        keep[k] = False
        for q in polys_of(rest):
            if q.area < 1e-4:
                continue
            rings = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
            v2 = np.vstack(rings)
            idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings]).astype(np.uint32))
            if len(idx) == 0:
                continue
            P = np.column_stack([v2[:, 0] * tx + dv * nxz[0], v2[:, 1], v2[:, 0] * tz + dv * nxz[1]])
            new.append(P[np.asarray(idx).reshape(-1, 3)])
    out = T[keep]
    if new:
        out = np.concatenate([out] + new)
    return out, int((~keep).sum())


DECK_MAX = 60.0       # m2


def survey(x, z):
    """Surface survey of 2025 (roofs, trees, open ground), NaN where there is none."""
    import sys
    if os.path.join(ROOT, 'pipeline', 'terrain') not in sys.path:
        sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'terrain'))
    from surface import surface
    return surface(x, z)


def hanging_decks(cuts, fp, roofT, terrain):
    """Low roofs over a gap that OSM leaves in the ground outline (cut[3] < 0): the walls under them are opened for the way,
    and a parking deck hung on over the street as a sheet, with the passage's ceiling above it (Rue du Petit-Chêne, w17).
    Returns the area where the roof goes and no ceiling is drawn, or None."""
    out = []
    n, a = tri_normals(roofT)
    T = roofT[(np.abs(n[:, 1]) > 0.2) & (a > 1e-3)]
    for c in cuts:
        q = fp.intersection(c[0]) if c[3] < 0 and c[2] != 'roof' else shapely.Point()
        if q.area < 1 or not len(T):
            continue
        sp = shapely.get_coordinates(shapely.segmentize(q.boundary, 0.5))
        low = T[:, :, 1].max(axis=1) < float(terrain.height(sp[:, 0], sp[:, 1]).max()) + 3.4
        if low.any():
            p, high = poly2d(T[low]), poly2d(T[~low]) if (~low).any() else None
            p = p.intersection(q) if high is None else p.intersection(q).difference(high.buffer(0.05))
            for z in polys_of(p):
                if z.area < 1:
                    continue
                c = np.array([z.representative_point().coords[0]] + [e for e in shapely.get_coordinates(z.buffer(-0.5))])
                y, g = roof_at(T[low], c), terrain.height(c[:, 0], c[:, 1])
                if np.nanmedian(y - g) < 1.5:       # (nobody gets under it)
                    continue
                # a large one is a low house that OSM does not have, unless the survey shows open ground there
                if z.area > DECK_MAX and not np.nanmean(survey(c[:, 0], c[:, 1]) - g < 1.5) > 0.7:
                    continue
                out.append(z.buffer(0.05, join_style='mitre'))
    return shapely.union_all(out) if out else None


def walls_by_hand(all_b):
    """WALLS_BY_HAND `back`: moves the walls, the roof and the outline of those houses."""
    for i, h in WALLS_BY_HAND.items():
        b, k = all_b[i], h.get('back')
        if not k:
            continue
        A, B, y = np.array(k['a'], float), np.array(k['b'], float), k['y']
        at = lambda V: np.hypot(V[..., 0, None] - A[:, 0], V[..., 2, None] - A[:, 1])        # each vertex to each point of `a`
        strip = Polygon([*A, *B[::-1]])

        def move(T):
            d = at(T); on = (d.min(axis=-1) < 0.35) & (T[..., 1] < y)
            T = T.copy()
            T[on, 0], T[on, 2] = B[d.argmin(axis=-1)[on]].T
            return T
        W = b['walls']
        d = at(W)
        line = (np.where(d < 0.35, 1, 0).any(axis=-1) & (W[..., 1] < y))
        front = line.all(axis=1)
        side = line.any(axis=1) & ~front & (d.argmin(axis=-1) == 0).any(axis=1) & (shapely.distance(shapely.points(W.mean(axis=1)[:, [0, 2]]), LineString([A[0], B[0]])) < 2.5)
        W = np.concatenate([W[~front & ~side], move(W[front | side])])
        y0 = float(W[..., 1].min())
        p, q = A[-1], B[-1]
        W = np.concatenate([W, [[[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y - 0.1, q[1]]], [[p[0], y0, p[1]], [q[0], y - 0.1, q[1]], [p[0], y - 0.1, p[1]]]]])
        area = lambda T: np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2
        b['walls'] = W[area(W) > 0.02]
        inside = strip.buffer(0.3, join_style='mitre')
        lid = lambda T: ~(shapely.contains_xy(inside, T[..., 0], T[..., 2]).all(axis=1) & (np.abs(T[..., 1] - y) < 0.3).all(axis=1))
        b['roofs'] = [(u, T[lid(T)], *r) for (u, T, *r) in b['roofs']]
        b['fp'] = b['fp'].difference(strip.buffer(0.05, join_style='mitre'))
        corner = np.array([[*q_[:1], y0, q_[1]] for q_ in (*B, A[-1])])
        b['floor'] = np.concatenate([b['floor'], [corner[[0, 1, 2]], corner[[1, 2, 3]]]])


def outline_near(fp, q):
    """The outline of the house beside `q`, as point lists (for the log lines `OVERHANG`, read by overhangs.py)."""
    e = MultiPolygon(polys_of(fp)).boundary.intersection(q.buffer(1.0, join_style='mitre'))
    e = shapely.line_merge(e) if e.geom_type == 'MultiLineString' else e
    return [np.round(np.asarray(g.coords), 2).tolist() for g in getattr(e, 'geoms', [e]) if g.geom_type == 'LineString']


def log_overhangs(bi, fp, cuts, terrain, ways, others):
    """One line `OVERHANG {...}` per strip that a way without a tag would open in the ground floor (for overhangs.py):
    ground and ceiling, the strip, the house and its neighbours round it, the ways [id, how it lies to the house]."""
    ring = lambda q: np.round(np.asarray(q.exterior.coords)[:-1], 2).tolist()
    for c_ in cuts:
        for q in polys_of(fp.intersection(c_[0]).simplify(0.05)) if c_[3] < 0 else ():
            if q.area < 0.3:
                continue
            gq = terrain.height(*shapely.get_coordinates(shapely.segmentize(q.exterior, 0.5)).T)
            by, near = [], q.buffer(2.0)
            for h in ways.tree.query(q, predicate='dwithin', distance=1.6):
                ln = ways.lines[int(h)]
                pc = ln.intersection(near)
                w = ways.ways[int(h)]
                by.append([w['id'], 'over' if w.get('bridge') else 'area' if w.get('area') else
                           'along' if w['id'] not in THROUGH_WAYS and all(along_front(ln, p_, fp) for p_ in getattr(pc, 'geoms', [pc])) else 'through'])
            around = q.buffer(6.0, join_style='mitre')
            log('OVERHANG', json.dumps({'b': bi, 'y': [round(float(gq.min()), 1), round(float(gq.max()), 1), round(min(float(gq.max()) + 3.4, c_[1]), 1)],
                                        'ring': ring(q), 'fp': outline_near(fp, q), 'ways': by,
                                        'house': [ring(p_.simplify(0.05)) for p_ in polys_of(fp.intersection(around)) if p_.intersects(q)],
                                        'near': [ring(p_.simplify(0.05)) for o_ in others for p_ in polys_of(o_.intersection(q.buffer(2.5)))]}))


def passage_shell(fp, cuts, bottom, terrain=None, sky=None):
    """Side walls + ceiling of the passages through a footprint (the tunnel lining). Returns (lining, front):
    front = the side walls of the gaps along the street (cut[3] < 0: LOD2 roof outline beyond the ground-floor
    outline): that is the building's real, recessed ground-floor facade, not a tunnel wall. A side wall lying in
    another corridor is left out: two adjoining corridors are one opening (QA w13 gare-04, a wall in the middle).
    Third: the corridors with headroom, i.e. what is open."""
    import mapbox_earcut as earcut
    terrain = north.Floor(terrain)
    tris, front = [], []
    fp = MultiPolygon(polys_of(fp))

    def headroom(cut):
        q = fp.intersection(cut[0])
        if q.is_empty or len(cut) <= 2 or cut[2] in (None, 'fixed'):
            return True
        sp = shapely.get_coordinates(shapely.segmentize(q.boundary, 0.5))
        gq = terrain.height(sp[:, 0], sp[:, 1])
        return min(float(gq.max()) + headroom_of(cut), cut[1]) >= float(gq.min()) + 2.2
    is_open = [headroom(c_) for c_ in cuts]
    corridors = shapely.union_all([c_[0] for c_, o_ in zip(cuts, is_open) if o_]).buffer(0.06)
    solid = fp.difference(corridors)          # what stays of the building on the ground

    def faces_street(a, b, q, reach=12.0):
        """The way runs along the facade, under the upper floors (an arcade), or nibbles a corner of the block:
        looking out from the middle of the side wall there is no other side wall, only the street."""
        m, d = (a + b) / 2, (b - a) / max(np.hypot(*(b - a)), 1e-9)
        nrm = np.array([-d[1], d[0]])
        if not q.contains(shapely.Point(*(m + nrm * 0.3))):
            nrm = -nrm
            if not q.contains(shapely.Point(*(m + nrm * 0.3))):
                return False
        ray = LineString([m + nrm * 0.25, m + nrm * reach])
        return not ray.intersects(solid)
    for ci, cut in enumerate(cuts):
        poly, top0 = cut[0], cut[1]
        inter = fp.intersection(poly).simplify(0.04)
        # (two ways side by side share a wall: the first one draws it; each left it to the other, Rue Centrale 4 m without walls)
        oth = [c_[0].buffer(0.06 if k_ < ci else -0.06) for k_, c_ in enumerate(cuts) if k_ != ci and is_open[k_]]
        oth = shapely.union_all(oth) if oth else None
        for q in polys_of(inter):
            top = top0
            if len(cut) > 2 and cut[2] != 'fixed':
                sp = shapely.get_coordinates(shapely.segmentize(q.exterior, 0.5))
                gq = terrain.height(sp[:, 0], sp[:, 1])
                top = min(float(gq.max()) + headroom_of(cut), top0)
                if top < float(gq.min()) + 2.2:
                    continue
            # side walls: corridor edges inside the footprint (not on its outline)
            inner = q.boundary.difference(fp.boundary.buffer(0.14))
            if oth is not None:
                inner = inner.difference(oth)
            for ln in getattr(inner, 'geoms', [inner]):
                if ln.is_empty or ln.geom_type != 'LineString':
                    continue
                c = np.array(ln.simplify(0.04).coords)   # (0.3 m let a wall leave the edge of its corridor: 13 cm short of the next opening's wall, w20)
                if not ln.is_closed:      # up to the facade (the 0.14 m left a slit of sky at both jambs, QA w13 gare-04)
                    for e_, f_ in ((0, 1), (-1, -2)):
                        d_ = c[e_] - c[f_]
                        far = c[e_] + d_ / max(np.hypot(*d_), 1e-9) * 0.2
                        if fp.buffer(0.09).contains(shapely.Point(*far)):
                            c[e_] = far
                for i in range(len(c) - 1):
                    a, b2 = c[i], c[i + 1]
                    if np.hypot(*(b2 - a)) < 0.05:
                        continue
                    low = cut[4] if len(cut) > 4 else bottom
                    A0, B0, A1, B1 = [a[0], low, a[1]], [b2[0], low, b2[1]], [a[0], top, a[1]], [b2[0], top, b2[1]]
                    # (w19: a gap that leads through the house has the house on both sides: a passage, no facade)
                    is_f = faces_street(a, b2, q, 9.0 if len(cut) > 3 and cut[3] < 0 else 12.0)
                    # facing the corridor (orient_outward cannot tell inside a footprint): the shader looks up the
                    # street in front of a wall, doors and awnings hang on that side
                    m_, d_ = (a + b2) / 2, (b2 - a) / np.hypot(*(b2 - a))
                    n_ = np.array([-d_[1], d_[0]])            # normal of the winding A0 B0 B1
                    if min(q.distance(shapely.Point(*(m_ - n_ * t_))) - q.distance(shapely.Point(*(m_ + n_ * t_))) for t_ in (0.1, 0.35)) < -1e-3:
                        A0, B0, A1, B1 = B0, A0, B1, A1
                    (front if is_f else tris).extend([[A0, B0, B1], [A0, B1, A1]])
            for q in polys_of(q if sky is None else q.difference(sky)):
                rings = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
                v2 = np.vstack(rings)
                idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings]).astype(np.uint32))
                if len(idx):
                    P = np.column_stack([v2[:, 0], np.full(len(v2), top), v2[:, 1]])
                    tris += P[np.asarray(idx).reshape(-1, 3)].tolist()
    return np.asarray(tris, dtype=np.float64).reshape(-1, 3, 3), np.asarray(front, dtype=np.float64).reshape(-1, 3, 3), corridors


def cut_records(bi, fp, cuts, trimmed, ids, terrain, W, paths):
    """The openings that passage_shell() lined, for the steps after this one (as passages.record): mapped passages, and the gaps between
    OSM's houses that lead through this one. Not the gaps along a street, whose walls are facades."""
    out = []
    for cut in trimmed:
        way = ids[cut[3]] if cut[3] >= 0 else 0
        for q in polys_of(fp.intersection(cut[0])):
            if q.area < 1.0:
                continue
            g = terrain.height(*shapely.get_coordinates(shapely.segmentize(q.boundary, 0.5)).T)
            top = min(float(g.max()) + headroom_of(cut), cut[1])
            if top < float(g.min()) + 2.2:
                continue
            m = passages.mouths(fp, q, W, paths, lambda c, cut=cut: np.full(len(c), min(float(terrain.height(c[:, 0], c[:, 1]).max()) + headroom_of(cut), cut[1])))
            m = [] if cut[2] == 'roof' else m
            if not way and len(m) < 2 and cut[2] != 'roof':
                continue
            o = {'b': bi, 'way': way, 'do': 'passage', 'y': [round(float(g.min()), 1), round(top, 1)],
                 'p': [round(float(v), 2) for c in list(q.exterior.coords)[:-1] for v in c]}
            out.append({**o, 'm': m} if m else o)
    return out


def open_roofs(all_b, osm_b, osm_ground, osm_tree, canopy_ids, skip, stats):
    """Roofs on posts that swissBUILDINGS3D has as houses (w19): OSM says building=roof and has no house there. One that fills the footprint
    loses its walls and stands on posts like the other canopies; under one that is a part of a house (a covered yard, a porch) the
    house is open up to that roof (b['open_under']). `skip`: houses that models name; not the roofs that a model only takes away (`hide`: it brings its own
    shell). Those were left alone as well, and the dome on the Montriond had walls in every second run (the model finds a roof only where there are none)."""
    roofs = [o['poly'] for o in osm_b if o['tags'].get('building') == 'roof' and o['id'] not in DROP_ROOF_WAYS and o['poly'].area >= 10
             and not str(o['tags'].get('layer', '0')).startswith('-') and o['tags'].get('location') != 'underground']
    tree = shapely.STRtree(roofs)
    for bi, b in enumerate(all_b):
        if b['walls'] is None or id(b) in canopy_ids or bi in skip or b['kind'] in NO_COLLIDER_KINDS or not b['roofs']:
            continue
        own = [int(h) for h in tree.query(b['fp'], predicate='intersects')]
        if not own:
            continue
        house = [osm_ground[int(h)] for h in osm_tree.query(b['fp'], predicate='intersects')]
        house = shapely.union_all(house) if house else Polygon()
        under = b['fp'].intersection(shapely.union_all([roofs[h] for h in own])).difference(house.buffer(0.3, join_style='mitre'))
        if under.area > 0.8 * b['fp'].area:
            b['walls'], b['floor'], b['open_roof'] = None, None, True
            canopy_ids.add(id(b))
            stats['open_roofs'] += 1
            log('open roof', bi, round(b['fp'].area), round(b['fp'].centroid.x), round(b['fp'].centroid.y))
            continue
        parts = [q for h in own for q in polys_of(b['fp'].intersection(roofs[h]).difference(house.buffer(0.3, join_style='mitre')).buffer(-0.5).buffer(0.5, join_style='mitre'))
                 if q.area >= 10 and q.area > 0.5 * roofs[h].area]
        if parts:
            # a strip under 1.2 m left between the mapped roof and the outline would stand there as a wall
            rest = b['fp'].difference(shapely.union_all([house.buffer(0.3, join_style='mitre')] + parts))
            thin = [z for z in polys_of(rest.difference(rest.buffer(-0.6, join_style='mitre').buffer(0.65, join_style='mitre'))
                                             .intersection(shapely.union_all(parts).buffer(1.2, join_style='mitre'))) if z.area > 0.05]
            parts = polys_of(shapely.union_all([q.buffer(0.02, join_style='mitre') for q in parts + [z for z in thin if any(z.distance(q) < 0.05 for q in parts)]]))
            b['open_under'] = parts
            stats['open_under_roofs'] += len(parts)
            log('open under a roof', bi, [round(q.area) for q in parts], round(parts[0].centroid.x), round(parts[0].centroid.y))


def crossed_by_way(z, fp, ways):
    """A way goes through the sliver `z` from one long side to the other (a passage's mouth, a stair through a
    corner), as opposed to along it: closing it would put a wall across the way (robot rider, wave 15)."""
    c = np.asarray(z.minimum_rotated_rectangle.exterior.coords) if z.area > 1e-4 else None
    if c is None or len(c) < 4:
        return False
    e = [c[1] - c[0], c[2] - c[1]]
    s = min(e, key=lambda v: np.hypot(*v))
    w = max(float(np.hypot(*s)), 1e-6)
    for h in ways.tree.query(z, predicate='intersects'):
        pc = ways.lines[int(h)].intersection(z)
        for q in getattr(pc, 'geoms', [pc]):
            if q.geom_type != 'LineString' or q.length < 0.15:
                continue
            d = np.asarray(q.coords[-1]) - np.asarray(q.coords[0])
            a = abs(float(d @ s)) / w
            if a > 0.7 * w and a > 0.35 * np.hypot(*d):
                return True
            # ... or it runs along the wall well inside the outline
            if q.length > 1.5 and fp.boundary.distance(q.interpolate(0.5, normalized=True)) > 0.12:
                return True
    return False


def deep_cut(fp, cut, stats, ways, bi=-1):
    """The cut without the stretches where the corridor only grazes the facade (less than 0.8 m deep): there the whole
    ground-floor wall was removed and one looked through the house at the inside of its back wall (QA w13
    stfrancois-10, a way drawn a few centimetres inside the outline). The log lists them: the shipped colliders are
    open there and get an `add` patch (collider_patches.json)."""
    q = fp.intersection(cut[0])
    if q.is_empty or len(cut) > 3 and cut[3] < 0 and q.area > 1.5:     # a real gap
        return cut
    deep = q.buffer(-0.4, join_style='mitre').buffer(0.55, join_style='mitre')
    if len(cut) > 3 and cut[3] < 0:
        deep = shapely.Point()
    slivers = [z for z in polys_of(q.difference(deep)) if z.area > 0.02]
    mouths = [z for z in slivers if crossed_by_way(z, fp, ways)]
    stats['passage_mouths_kept'] += len(mouths)
    if mouths:
        deep = shapely.union_all([deep] + [z.buffer(0.1, join_style='mitre') for z in mouths])
    graze = shapely.union_all([z for z in slivers if z not in mouths] or [shapely.Point()])
    # ... nor a corridor whose edge runs along the wall just outside the outline
    keep = shapely.union_all([graze.buffer(0.35, join_style='mitre'), MultiPolygon(polys_of(fp)).boundary.buffer(0.2)]).difference(deep.buffer(0.05))
    if not graze.is_empty:
        stats['grazing_cuts'] += 1
    for z in polys_of(graze):
        if not z.buffer(-0.1).is_empty:
            log('GRAZE', json.dumps({'building': bi, 'ring': np.round(np.asarray(z.simplify(0.05).exterior.coords)[:-1], 2).tolist()}))
    stats['grazing_cut_m'] += graze.length / 2
    return (cut[0].difference(keep),) + tuple(cut[1:])


def passage_corridor(p, drawn=None):
    """The opening of a mapped passage, as wide as the way in it (drawn = its width in roads.json; w19): stairs from wall to wall, a path
    with a hand's breadth beside it, a driveway with half a car door. An arcade is open to the street and keeps its room."""
    pts = p['pts']
    if len(pts) < 2:
        return None
    try:
        w = float(str(p['tags'].get('width', '')).replace('m', '').strip())
    except ValueError:
        w = drawn or PASSAGE_WIDTH.get(p['kind'], 3.0)
    if p['tags'].get('covered') in ('arcade', 'colonnade'):
        w = max(w, 2.0) + 1.0
    elif p['kind'] == 'steps':
        w = max(w, 1.6) + 0.1
    else:
        w = max(w, 3.0) + 0.6 if p['kind'] in passages.MOTOR else max(w, 1.6) + 0.4
    # extend both ends by 2 m so the corridor exits the footprint cleanly
    a = pts.copy()
    for (i, j) in ((0, 1), (-1, -2)):
        d = a[i] - a[j]
        l = np.hypot(*d)
        if l > 1e-6:
            a[i] = a[i] + d / l * 2.0
    return LineString(a).buffer(w / 2, cap_style='flat', join_style='round')


# ----------------------------------------------------------------------------- ground colliders
def raster_surface(T, x0, z0, W, H, mode):
    """Rasterise triangles (local x,y,z) on a RASTER grid at (x0, z0): per cell centre the max ('max') or
    min ('min') height of the triangles covering it, interpolated on each triangle's plane (near-vertical
    triangles count with their max / min height along their 2D trace). Empty cells: -1e9 / +1e9."""
    init = -1e9 if mode == 'max' else 1e9
    out = np.full((H, W), init)
    if T is None or not len(T):
        return out
    better = np.maximum if mode == 'max' else np.minimum
    P = (T[:, :, [0, 2]] - np.array([x0, z0])) / RASTER - 0.5   # cell-centre coordinates
    Y = T[:, :, 1]
    lo = np.floor(P.min(axis=1)).astype(np.int64)
    hi = np.ceil(P.max(axis=1)).astype(np.int64)
    for k in range(len(T)):
        i0, j0 = max(lo[k, 0], 0), max(lo[k, 1], 0)
        i1, j1 = min(hi[k, 0], W - 1), min(hi[k, 1], H - 1)
        if i1 < i0 or j1 < j0:
            continue
        (ax, az), (bx, bz), (cx, cz) = P[k]
        det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
        if abs(det) < 1e-3:
            # (near) vertical: its trace counts with its extreme height
            v = Y[k].max() if mode == 'max' else Y[k].min()
            ii = np.clip(np.round(P[k, :, 0]).astype(np.int64), 0, W - 1)
            jj = np.clip(np.round(P[k, :, 1]).astype(np.int64), 0, H - 1)
            out[jj, ii] = better(out[jj, ii], v)
            continue
        gi, gj = np.meshgrid(np.arange(i0, i1 + 1), np.arange(j0, j1 + 1))
        u = ((gi - ax) * (cz - az) - (cx - ax) * (gj - az)) / det
        v = ((bx - ax) * (gj - az) - (gi - ax) * (bz - az)) / det
        m = (u >= -0.02) & (v >= -0.02) & (u + v <= 1.02)
        if not m.any():
            continue
        y = Y[k, 0] + u * (Y[k, 1] - Y[k, 0]) + v * (Y[k, 2] - Y[k, 0])
        sub = out[j0:j1 + 1, i0:i1 + 1]
        out[j0:j1 + 1, i0:i1 + 1] = np.where(m, better(sub, y), sub)
    return out


def cells_to_poly(mask, x0, z0):
    """Boolean raster -> union of its cells (row runs merged first)."""
    boxes = []
    for j in range(mask.shape[0]):
        row = mask[j]
        if not row.any():
            continue
        d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
        for a, e in zip(np.where(d == 1)[0], np.where(d == -1)[0]):
            boxes.append(box(x0 + a * RASTER, z0 + j * RASTER, x0 + e * RASTER, z0 + (j + 1) * RASTER))
    return shapely.union_all(boxes) if boxes else None


def ground_wall_strips(W, terrain, region):
    """LOD2 wall pieces that stand in the rider's band (bottom < ground + CLEAR, top > ground + 0.8), as thin
    2D strips, restricted to `region`. These keep the collider closed where a wall really meets the ground."""
    if W is None or not len(W) or region is None or region.is_empty:
        return None
    n, area = tri_normals(W)
    vert = (np.abs(n[:, 1]) < 0.3) & (area > 1e-3)
    segs = []
    reg = region.buffer(0.6)
    for t in W[vert]:
        xz = t[:, [0, 2]]
        d01, d12, d20 = np.hypot(*(xz[0] - xz[1])), np.hypot(*(xz[1] - xz[2])), np.hypot(*(xz[2] - xz[0]))
        i, j = [(0, 1), (1, 2), (2, 0)][int(np.argmax([d01, d12, d20]))]
        if max(d01, d12, d20) < 0.05:
            continue
        a, b2 = xz[i], xz[j]
        if not reg.intersects(LineString([a, b2])):
            continue
        # sample along the piece: the wall blocks where its vertical extent overlaps the rider band
        L = np.hypot(*(b2 - a))
        k = max(2, int(L / 0.5) + 1)
        f = np.linspace(0, 1, k)
        P = a[None, :] + f[:, None] * (b2 - a)[None, :]
        g = terrain.height(P[:, 0], P[:, 1])
        # the triangle's y-range above each sample point: project onto the edge direction
        u = (b2 - a) / L
        s = (xz - a) @ u
        ys = []
        for p_, q_ in ((0, 1), (1, 2), (2, 0)):
            s0, s1 = s[p_], s[q_]
            y0, y1 = t[p_, 1], t[q_, 1]
            sp = f * L
            if abs(s1 - s0) < 1e-6:
                hit = np.abs(sp - s0) < 0.05
                ys.append(np.where(hit, y0, np.nan))
                ys.append(np.where(hit, y1, np.nan))
                continue
            w = (sp - s0) / (s1 - s0)
            ys.append(np.where((w >= -1e-3) & (w <= 1 + 1e-3), y0 + np.clip(w, 0, 1) * (y1 - y0), np.nan))
        Y = np.vstack(ys)
        lo, hi = np.nanmin(Y, axis=0), np.nanmax(Y, axis=0)
        ok = (lo - g < 1.9) & (hi - g > 0.6)   # overlaps the rider (feet + 0.15 .. 1.8) above a step
        if not ok.any():
            continue
        # contiguous runs of blocking samples
        idx = np.where(ok)[0]
        runs = np.split(idx, np.where(np.diff(idx) > 1)[0] + 1)
        for r in runs:
            half = 0.5 / (k - 1)
            fa, fb = max(0.0, f[r[0]] - half), min(1.0, f[r[-1]] + half)
            pa, pb = a + fa * (b2 - a), a + fb * (b2 - a)
            if np.hypot(*(pb - pa)) > 0.05:
                segs.append(LineString([pa, pb]))
    if not segs:
        return None
    return shapely.union_all([s.buffer(0.25, cap_style='flat') for s in segs])


def open_ground(b, fp, terrain, roofT, floorT):
    """Parts of the footprint where the building does not occupy the rider's band: no roof above or a
    roof less than ROOF_WALK above the DTM (courtyards, roof plazas, buried buildings), or a floor more
    than CLEAR above it (building bridges, lifted ground floors). Returns a polygon or None."""
    minx, minz, maxx, maxz = fp.bounds
    x0, z0 = math.floor(minx) - 1, math.floor(minz) - 1
    W = int(math.ceil((maxx - x0 + 1) / RASTER))
    H = int(math.ceil((maxz - z0 + 1) / RASTER))
    if W * H > 4e6:
        return None
    xs = x0 + (np.arange(W) + 0.5) * RASTER
    zs = z0 + (np.arange(H) + 0.5) * RASTER
    GX, GZ = np.meshgrid(xs, zs)
    inside = shapely.contains_xy(fp, GX.ravel(), GZ.ravel()).reshape(H, W)
    if not inside.any():
        return None
    g = terrain.height(GX.ravel(), GZ.ravel()).reshape(H, W)
    roof = raster_surface(roofT, x0, z0, W, H, 'max') if roofT is not None else None
    floor = raster_surface(floorT, x0, z0, W, H, 'min')
    open_ = floor - g > CLEAR
    if roof is not None:
        low = roof - g < ROOF_WALK
        # a roof the laser saw is no open ground (the shops below the Avenue Jean-Jacques-Mercier, w19), if it is this one and not a canopy over it; 3 m
        # wide, or it is the eaves
        shut = low & inside & seen_roofs.seen(GX, GZ)
        if shut.any():
            shut[shut] = surface(GX[shut], GZ[shut]) - roof[shut] < 1.0
        broad = ndimage.binary_dilation(ndimage.binary_opening(shut, np.ones((6, 6))), np.ones((3, 3)), iterations=3)
        open_ |= low & ~(shut & broad)
    open_ &= inside
    if not open_.any():
        return None
    poly = cells_to_poly(open_, x0, z0)
    if poly is None:
        return None
    poly = poly.buffer(-0.45, join_style='mitre').buffer(0.45, join_style='mitre')
    parts = [p for p in polys_of(poly) if p.area >= 3.0]
    return shapely.union_all(parts) if parts else None


class Ways:
    """Rideable ways (public/data/roads/roads.json, as the robot sees them) for collider decisions."""

    def __init__(self):
        d = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))
        self.ways = [w for w in d['ways'] if not w.get('tunnel') and w['kind'] not in WAY_SKIP and len(w['pts']) >= 4]
        deg = defaultdict(int)
        for w in self.ways:
            for nd in set(w['nodes']):
                deg[nd] += 1
        self.lines = [LineString(np.asarray(w['pts']).reshape(-1, 2)) for w in self.ways]
        # a way's end continues onward when its end node is shared with another way
        self.open_end = [(deg[w['nodes'][0]] >= 2, deg[w['nodes'][-1]] >= 2) for w in self.ways]
        self.deg = deg
        self.tree = shapely.STRtree(self.lines)
        # a door by hand in passages.json: the wall there is whole, no strip is cut out of it first (w19, the car park beside the station)
        self.shut = {(p['way'], p['building']) for p in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'passages.json')))['passages']
                     if p['do'] == 'door'}

    def through(self, region, min_len=1.5, tails=False):
        """Way pieces that run through `region`: the part of each way between its 'anchors' there, i.e. the
        points where it crosses the region's outline and its junctions with other ways inside. A dead-end
        tail (to a door, a stair head) is not part of it, and a way that only pokes in has < 2 anchors.
        tails=True keeps dead-end tails too (for ground OSM says is not a building).
        Returns [(way index, piece)] with pieces longer than min_len."""
        from shapely.ops import substring
        out = []
        bd = region.boundary
        for h in self.tree.query(region, predicate='intersects'):
            h = int(h)
            ln = self.lines[h]
            inter = ln.intersection(region)
            for pc in getattr(inter, 'geoms', [inter]):
                if pc.is_empty or pc.geom_type != 'LineString' or pc.length < min_len:
                    continue
                anchors = []
                for end in (pc.coords[0], pc.coords[-1]):
                    pt = shapely.Point(end)
                    if pt.distance(bd) < 0.05:
                        anchors.append(ln.project(pt))
                pcb = pc.buffer(0.05)
                for k, nd in enumerate(self.ways[h]['nodes']):
                    if self.deg[nd] >= 2:
                        pt = shapely.Point(self.ways[h]['pts'][2 * k], self.ways[h]['pts'][2 * k + 1])
                        if pcb.contains(pt):
                            anchors.append(ln.project(pt))
                if tails and anchors:
                    anchors += [ln.project(shapely.Point(pc.coords[0])), ln.project(shapely.Point(pc.coords[-1]))]
                if len(anchors) < 2:
                    continue
                a, e = min(anchors), max(anchors)
                if e - a < min_len:
                    continue
                out.append((h, substring(ln, a, e)))
        return out

    def opens(self, h, pc, fp, bi):
        """The part of `pc` where way `h` may open the ground floor of house `bi` without a tag that says so, or None. Not a deck over
        it, and not the outline of a square or a line along the front, except on the stretch where the laser saw open ground under
        the house (the outline of the Terrasse Jean-Monnet touches one such stretch of house 800 and opened all its fronts)."""
        w = self.ways[h]
        along = w['id'] not in THROUGH_WAYS and along_front(self.lines[h], pc, fp)
        if w.get('bridge') or (w['id'], bi) in self.shut:
            return None
        return open_front(bi, pc) if w.get('area') or along else pc

    def corridor(self, h, pc, half=None, cap='flat'):
        w = self.ways[h]
        if half is None:
            half = max(float(w.get('width') or 2.0) / 2, 1.0) + 0.6
        return pc.buffer(half, cap_style=cap, join_style='round')


_OVERHANGS = None


def open_front(bi, q):
    """The part of `q` where the 2025 laser saw open ground under the edge of house `bi`, or None (overhangs.json, from overhangs.py)."""
    global _OVERHANGS
    if _OVERHANGS is None:
        _OVERHANGS = defaultdict(list)
        for r in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'overhangs.json')))['open']:
            q_ = Polygon(r['ring']).buffer(0).difference(shapely.union_all([Polygon(k).buffer(0.1) for k in r.get('sky', [])]))
            if q_.area > 2:          # (what lies under the sky is no part of the house: under_the_sky())
                _OVERHANGS[r['b']].append(q_.buffer(0.5))
    part = q.intersection(shapely.union_all(_OVERHANGS.get(bi, [Polygon()])))
    return None if part.is_empty else part


def along_front(ln, pc, fp):
    """Way `ln` (its piece `pc`) only runs along the wall of the house: beside it, or drawn a little inside the outline and out again
    on the same side. Then the line is off, not the house (w19, reports 17, 18, 22, 24, 25: ground floors cut back 1 to 4 m under
    the upper ones for 300 such lines). A way through the house goes deep, or comes out on another side."""
    rim = MultiPolygon(polys_of(fp)).boundary
    inside = ln.intersection(fp)
    for g in getattr(inside, 'geoms', [inside]):
        if g.geom_type != 'LineString' or g.length < 0.05 or g.distance(pc) > 0.1:
            continue
        deep = max(rim.distance(shapely.Point(p_)) for p_ in shapely.get_coordinates(shapely.segmentize(g, 0.5)))
        if deep > 2.6 or deep > 1.2 and g.length < 6 * deep:
            return False
        a, b = shapely.Point(g.coords[0]), shapely.Point(g.coords[-1])
        if a.distance(rim) < 0.05 and b.distance(rim) < 0.05:
            r = min(getattr(rim, 'geoms', [rim]), key=a.distance)
            arc = abs(r.project(a) - r.project(b))
            if b.distance(r) > 0.05 or min(arc, r.length - arc) > 1.6 * g.length + 1.5:
                return False
    return True


def osm_gap_cuts(fp, osm_polys, osm_tree, ways, skip=(), bi=-1, every=False):
    """Where swisstopo's footprint (roof outline) reaches beyond OSM's ground-level outline and a way runs
    through that strip (pavement under eaves, a passage between two OSM buildings, an arcade), cut a
    corridor along the way. Also where OSM (2026) has no building at all over a 2020 swisstopo footprint
    and a way runs through it (demolished / rebuilt since). skip: ways (indices) on the roof, not under it.
    Which of them may do so: Ways.opens (every=True: all, for overhangs.py). Returns a polygon or None."""
    if osm_tree is None or fp.area < 1:
        return None
    hits = osm_tree.query(fp, predicate='intersects')
    if not len(hits):
        osm_u = None
    else:
        osm_u = shapely.union_all([osm_polys[int(h)] for h in hits])
    # OSM outlines are trusted to about half a metre: a way whose centreline runs less than 0.5 m inside an
    # OSM outline (squeezed along a facade / between two buildings) still gets a rider-wide corridor
    strict = fp if osm_u is None else fp.difference(osm_u.buffer(0.05, join_style='mitre'))
    loose = fp if osm_u is None else fp.difference(osm_u.buffer(-0.5, join_style='mitre'))
    cuts = []
    for comp in polys_of(loose):
        if comp.area < 1.0:
            continue
        reg = comp.buffer(0.5, join_style='mitre')
        for h, pc in ways.through(reg, min_len=0.3, tails=True):
            if h in skip:
                continue
            pc = pc if every else ways.opens(h, pc, fp, bi)
            if pc is None:
                continue
            # round ends: where two ways meet at a junction a flat-capped corridor leaves a notch
            cuts.append(ways.corridor(h, pc, cap='round').intersection(strict.buffer(0.1, join_style='mitre')))
            cuts.append(ways.corridor(h, pc, 0.8).intersection(comp))
    cuts = [c for c in cuts if not c.is_empty and c.area > 0.3]
    if not cuts:
        return None
    # two ways beside each other through one gap: no pier thinner than 1.2 m between them (w19, Voie du Chariot)
    u = shapely.union_all(cuts)
    return u.union(u.buffer(0.6, join_style='mitre').buffer(-0.6, join_style='mitre').intersection(loose))


def elevated_parts(b, terrain):
    """Fraction of a building's floor area that is lifted (>= PASSAGE_CLEAR above the DTM)."""
    F = b['floor']
    if F is None or not len(F):
        return 0.0
    cen = F.mean(axis=1)
    _, area = tri_normals(F)
    el = cen[:, 1] - terrain.height(cen[:, 0], cen[:, 2]) >= PASSAGE_CLEAR
    return float(area[el].sum() / max(area.sum(), 1e-9))


def wall_crossings(W, line, terrain):
    """Clearance (lowest wall point - ground) at every crossing of `line` with a vertical LOD2 wall."""
    out = []
    if W is None or not len(W):
        return out
    n, area = tri_normals(W)
    vert = (np.abs(n[:, 1]) < 0.3) & (area > 1e-3)
    lb = line.bounds
    for t in W[vert]:
        xz = t[:, [0, 2]]
        if xz[:, 0].max() < lb[0] - 0.1 or xz[:, 0].min() > lb[2] + 0.1 or xz[:, 1].max() < lb[1] - 0.1 or xz[:, 1].min() > lb[3] + 0.1:
            continue
        d = [np.hypot(*(xz[0] - xz[1])), np.hypot(*(xz[1] - xz[2])), np.hypot(*(xz[2] - xz[0]))]
        i, j = [(0, 1), (1, 2), (2, 0)][int(np.argmax(d))]
        if max(d) < 0.05:
            continue
        a, b2 = xz[i], xz[j]
        x = line.intersection(LineString([a, b2]))
        if x.is_empty:
            continue
        for pt in getattr(x, 'geoms', [x]):
            if pt.geom_type != 'Point':
                continue
            u = (b2 - a) / max(np.hypot(*(b2 - a)), 1e-9)
            sp = (np.array(pt.coords[0]) - a) @ u
            sv = (xz - a) @ u
            ys = []
            for p_, q_ in ((0, 1), (1, 2), (2, 0)):
                s0, s1 = sv[p_], sv[q_]
                if abs(s1 - s0) < 1e-6:
                    if abs(sp - s0) < 0.05:
                        ys += [t[p_, 1], t[q_, 1]]
                    continue
                w = (sp - s0) / (s1 - s0)
                if -1e-3 <= w <= 1 + 1e-3:
                    ys.append(t[p_, 1] + min(max(w, 0), 1) * (t[q_, 1] - t[p_, 1]))
            if ys:
                out.append(float(min(ys) - terrain.height(pt.x, pt.y)))
    return out


def lifted_passages(b, g, terrain, ways, roofT):
    """Ways through a footprint where LOD2 shows the building lifted over them: every wall the way crosses
    has its lowest point more than CLEAR above the ground (building bridges, arcades, passages modelled in
    LOD2), and no floor / low roof slab sits in the rider's band along it. Returns a polygon or None."""
    cuts = []
    for h, pc in ways.through(g.buffer(0.3, join_style='mitre'), min_len=1.5):
        cr = wall_crossings(b['walls'], pc, terrain)
        if not cr or min(cr) <= CLEAR:
            continue
        n = max(2, int(math.ceil(pc.length / 0.7)) + 1)
        Q = np.array([pc.interpolate(i / (n - 1), normalized=True).coords[0] for i in range(n)])
        G = terrain.height(Q[:, 0], Q[:, 1])
        ok = True
        for T_ in (b['floor'], roofT):
            if T_ is None:
                continue
            # lowest slab above the ground along the way (slabs below the ground are basements)
            nn = np.cross(T_[:, 1] - T_[:, 0], T_[:, 2] - T_[:, 0])
            H = T_[np.abs(nn[:, 1]) > 0.05 * np.maximum(np.linalg.norm(nn, axis=1), 1e-9)]
            for (qx, qz), gq in zip(Q, G):
                x0, z0 = H[:, 0, 0], H[:, 0, 2]
                e1x, e1z = H[:, 1, 0] - x0, H[:, 1, 2] - z0
                e2x, e2z = H[:, 2, 0] - x0, H[:, 2, 2] - z0
                det = e1x * e2z - e2x * e1z
                det = np.where(np.abs(det) < 1e-12, 1e-12, det)
                u = ((qx - x0) * e2z - e2x * (qz - z0)) / det
                v = (e1x * (qz - z0) - (qx - x0) * e1z) / det
                m = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
                if m.any():
                    y = H[m, 0, 1] + u[m] * (H[m, 1, 1] - H[m, 0, 1]) + v[m] * (H[m, 2, 1] - H[m, 0, 1])
                    rel = y - gq
                    if np.any((rel > 0.3) & (rel < CLEAR)):
                        ok = False
                        break
            if not ok:
                break
        if ok:
            cuts.append(ways.corridor(h, pc, max(float(ways.ways[h].get('width') or 2.0) / 2 + 0.4, 1.4)))
    return shapely.union_all(cuts) if cuts else None


def make_solid_probes(all_b, ids, fp_tree, terrain, ways, openings, n=500, seed=7):
    rng = np.random.default_rng(seed)
    opened = defaultdict(list)            # (a tunnel through a house is no way of `ways`: the path under the Riponne, w19)
    for o in openings:
        opened[o['b']].append(shapely.Polygon(np.reshape(o['p'], (-1, 2))))
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'collider_patches.json')) as f:      # (cut out by hand after this step: a
        for q in json.load(f)['patches']:                                                                   # terrace that a model carries, w19)
            if q['op'] == 'cut' and q.get('ring'):
                opened[q['building']].append(shapely.Polygon(q['ring']))
    ids = [i for i in ids if all_b[i]['kind'] in ('Gebaeude Einzelhaus', 'Hochhaus') and all_b[i]['fp'].area >= 80]
    rng.shuffle(ids)
    out = []
    for bi in ids:
        if len(out) >= n:
            break
        b = all_b[bi]
        core = b['fp'].buffer(-3.0)
        if core.is_empty:
            continue
        x0, z0, x1, z1 = core.bounds
        for _ in range(8):
            x, z = rng.uniform(x0, x1), rng.uniform(z0, z1)
            if not core.contains(shapely.Point(x, z)):
                continue
            pt = shapely.Point(x, z)
            if len(ways.tree.query(pt.buffer(3.0), predicate='intersects')) or any(o.distance(pt) < 1.0 for o in opened[bi]):
                break
            nb = [rT for h in fp_tree.query(pt) for (_, rT, _) in all_b[int(h)]['roofs']]
            gq = float(terrain.height(x, z))
            r = roof_at(np.concatenate(nb), np.array([[x, z]]))[0] if nb else np.nan
            fl = None
            if b['floor'] is not None:
                F = b['floor']
                fl = roof_at(F, np.array([[x, z]]))[0]
            if np.isnan(r) or r - gq < 3.0 or fl is None or np.isnan(fl) or fl - gq > 0.5:
                break
            out.append([round(x, 2), round(z, 2), bi])
            break
    return out


def roof_at(T, Q, lowest=False):
    """Highest (lowest=True: lowest) roof surface above each xz point of Q (np.nan where none)."""
    out = np.full(len(Q), np.nan)
    if T is None or not len(T):
        return out
    nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    H = T[np.abs(nn[:, 1]) > 0.05 * np.maximum(np.linalg.norm(nn, axis=1), 1e-9)]
    if not len(H):
        return out
    x0, z0 = H[:, 0, 0], H[:, 0, 2]
    e1x, e1z = H[:, 1, 0] - x0, H[:, 1, 2] - z0
    e2x, e2z = H[:, 2, 0] - x0, H[:, 2, 2] - z0
    det = e1x * e2z - e2x * e1z
    for qi, (qx, qz) in enumerate(Q):
        px, pz = qx - x0, qz - z0
        u = (px * e2z - e2x * pz) / det
        v = (e1x * pz - px * e1z) / det
        m = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
        if m.any():
            y = H[m, 0, 1] + u[m] * (H[m, 1, 1] - H[m, 0, 1]) + v[m] * (H[m, 2, 1] - H[m, 0, 1])
            out[qi] = y.min() if lowest else y.max()
    return out


POST_HALF = 0.15      # m, half width of the posts under roof-only structures
POST_SPACING = 8.0    # m, post grid along the structure's main axes
POST_MIN_CLR = 1.0    # m, no post where the roof is lower than this above the ground


POST_WAYS = []        # [passages.Paths] while process() runs


RAMP_OVER, RAMP_SHUT = 3.0, 0.5     # m: a ramp less than this above the ground at a post meets the post; nearer to its middle than this a post stops a rider


def beside_paths(P, fp, terrain=None):
    """Canopy posts off the ways: a post nearer to a way than its half width moves sideways out of it, or goes when the roof
    ends there or another post is near (w15: a post in the middle of the Escaliers du Marché). At least one stays.
    Off the middle of a ramp under the canopy as well (w31)."""
    if not POST_WAYS or not len(P):
        return P
    paths, inner, out, lost = POST_WAYS[0], fp.buffer(-POST_HALF - 0.05), [], []

    def meets(h, q):
        w = paths.ways[h]
        if w.get('tunnel') or not w.get('ys'):
            return not w.get('tunnel')
        return terrain is not None and paths.lines[h].distance(q) < RAMP_SHUT and float(paths.surface(h, terrain)(paths.lines[h].project(q))) - float(terrain.height(np.array([q.x]), np.array([q.y]))[0]) < RAMP_OVER
    for x, z in P:
        p = np.array([x, z], float)
        for _ in range(3):
            q = shapely.Point(*p)
            near = [(paths.lines[int(h)].distance(q) - float(paths.ways[int(h)].get('width') or 2) / 2 - POST_HALF - 0.1, int(h))
                    for h in paths.tree.query(q.buffer(8)) if meets(int(h), q)]
            d, h = min(near, default=(1.0, None))
            if d >= -1e-3:
                break
            c = np.asarray(paths.lines[h].interpolate(paths.lines[h].project(q)).coords[0])
            v = p - c
            if np.hypot(*v) < 0.05:
                t = np.asarray(paths.lines[h].interpolate(paths.lines[h].project(q) + 0.5).coords[0]) - c
                v = np.array([-t[1], t[0]])
            v = v / max(np.hypot(*v), 1e-9)
            w = np.hypot(*(p - c)) - d
            p = min((c + v * w, c - v * w), key=lambda e: (not inner.contains(shapely.Point(*e)), np.hypot(*(e - p))))
        ok = d >= -1e-3 and inner.contains(shapely.Point(*p)) and all(np.hypot(*(p - o)) > 1.0 for o in out)
        (out if ok else lost).append(p if ok else np.array([x, z]))
    return np.array(out or lost[:1])


def canopy_posts(fp, T, terrain):
    """Posts carrying a roof-only structure (canopy, open shelter): a grid aligned with the roof's minimum
    rotated rectangle, inset from its edge, from the roof's underside down into the current terrain.
    Render only (no collider: they are thin and often stand on paths). Returns (N, 3, 3) triangles."""
    inner = fp.buffer(-0.4)
    if inner.is_empty:
        inner = fp.buffer(-0.1)
    if inner.is_empty:
        return np.zeros((0, 3, 3))
    rr = np.asarray(fp.minimum_rotated_rectangle.exterior.coords)[:4]
    o, a, b = rr[0], rr[1] - rr[0], rr[3] - rr[0]
    la, lb = float(np.hypot(*a)), float(np.hypot(*b))
    if la < 0.5 or lb < 0.5:
        return np.zeros((0, 3, 3))
    ua, ub = a / la, b / lb

    def ticks(L):
        if L < 1.5:     # (was 3 m: small shelters stood on one central pillar like an umbrella, QA w10 gare-08)
            return [L / 2]
        # inset 0.7 m: at 0.4 m the corner posts sat exactly on the corner of `inner` (fp buffered -0.4 with round
        # joins) and were all rejected, leaving one fallback post, so 27 real shelters were dropped as unsupported
        n = max(2, int(math.ceil((L - 1.4) / POST_SPACING)) + 1)
        return list(np.linspace(0.7, L - 0.7, n)) if L > 1.6 else [L / 2]
    P = np.array([o + ua * s_ + ub * t_ for s_ in ticks(la) for t_ in ticks(lb)])
    P = P[shapely.contains_xy(inner, P[:, 0], P[:, 1])]
    if fp.area < 0.7 * la * lb:      # an L or a wedge: the grid of its rectangle misses the arms, so posts along the edge
        P = [np.asarray(c, float) for q in polys_of(fp.buffer(-0.7)) for c in shapely.segmentize(q.exterior.simplify(0.5), POST_SPACING).coords[:-1]]
        P = np.array([c for k, c in enumerate(P) if all(np.hypot(*(c - d)) > 2.5 for d in P[:k])]).reshape(-1, 2)
    if not len(P):
        P = np.array([inner.representative_point().coords[0]])
    P = beside_paths(P, fp, terrain)
    P = np.array([beside_wells(*p) for p in P])     # not in the open stairs of an underpass (Chauderon)
    top = roof_at(T, P, lowest=True)
    G = terrain.height(P[:, 0], P[:, 1])
    keep = ~np.isnan(top) & (top - G > POST_MIN_CLR)
    tris = []
    for (px, pz), y1, g in zip(P[keep], top[keep] - 0.02, G[keep]):
        y0 = g - 0.3
        for d in (ua, ub, -ua, -ub):
            side = np.array([-d[1], d[0]])
            c = np.array([px, pz]) + d * POST_HALF
            p0, p1 = c - side * POST_HALF, c + side * POST_HALF
            q = [(p0[0], y0, p0[1]), (p1[0], y0, p1[1]), (p1[0], y1, p1[1]), (p0[0], y1, p0[1])]
            for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3])):
                t = np.array(t)
                n = np.cross(t[1] - t[0], t[2] - t[0])
                if n[0] * d[0] + n[2] * d[1] < 0:
                    t = t[[0, 2, 1]]
                tris.append(t)
    return np.array(tris) if tris else np.zeros((0, 3, 3))


ROOFWAY_MAX = 10.0    # walkways on roofs up to this high above the DTM become decks
ROOFWAY_GRADE = 0.3   # max grade between deck samples (1 m apart)
# The asphalt path along the street sides of the park on the Mon-Repos car park (footways 360123305, 304691295):
# there the roof is the floor, the lawn ends at a straight line 5.6 / 3.6 m behind the facade (ROOF_PARK_EDGES in
# pipeline/terrain/condition_corridors.py). roof_walkways() does not find it: its west end meets no ground.
ROOF_STRIPS = [
    {'building': 1012, 'way': 360123305, 'width': 5.6, 'pts': [[430.3, 511.6, -607.6], [434.56, 511.6, -604.98], [518.6, 511.6, -553.4]]},     # (the game lets a deck reach 2 % of its first piece past its end: a short one, or it covers the ramp)
    {'building': 1012, 'way': 360123305, 'width': 4.2, 'pts': [[516.7, 511.6, -552.5], [528.7, 511.6, -572.0]]},
    # the ramp of concrete up to it from the path at the school yard, over the garden (its body and parapets: `monrepos-*` in pipeline/stairs/by_hand.json; laser of 2025, aerial photo; w31)
    {'building': 1012, 'way': 360123309, 'width': 1.8, 'pts': [[420.52, 510.36, -614.36], [421.36, 510.36, -613.83], [430.5, 511.58, -608.06], [431.09, 511.6, -607.69]]},
    # the garden on the car park of the Rue du Valentin block: the way comes in level from the street, the ground under it is the cellar
    {'building': 772, 'way': 347619285, 'width': 3.0, 'pts': [[169.9, 515.5, -809.5], [174.0, 516.0, -813.3], [176, 516.2, -815.2], [187.9, 516.2, -835], [191.3, 516.2, -840.6], [192.5, 516.2, -842.6], [195.4, 516.2, -847.5], [196.4, 516.2, -849.3], [195.6, 516.2, -853.6], [203.4, 516.2, -867.7], [210.4, 516.2, -880.2], [202.3, 516.2, -884.7], [216.4, 516.2, -910.1], [224.3, 516.2, -924.1]]},
]


def roof_walkways(g, roofT, terrain, ways, walls=None):
    """Ways that run across a roof which is the real walking surface (plazas / terraces on buildings dug
    into Lausanne's slopes): the way reaches the roof edge at ground level, the roof is smooth along it.
    A roof closer than ROOF_WALK to the ground, and a way that ends on the roof (a terrace), count when the
    2025 surface survey is level with the roof. Not where one of the drawn `walls` stands across the way on the roof.
    Returns [(way index, deck points [(x, y, z)], width, corridor polygon)]."""
    out = []
    if roofT is None or g.is_empty:
        return out
    for h, pc in ways.through(g.buffer(0.3, join_style='mitre'), min_len=3.0, tails=True):
        n = max(2, int(math.ceil(pc.length / 1.0)) + 1)
        Q = np.array([pc.interpolate(i / (n - 1), normalized=True).coords[0] for i in range(n)])
        R = roof_at(roofT, Q)
        G = terrain.height(Q[:, 0], Q[:, 1])
        inside = shapely.contains_xy(g, Q[:, 0], Q[:, 1])
        if not inside.any():
            continue
        Rk = np.where(np.isnan(R), G, R)           # no roof: ground
        rel = Rk - G
        if np.any(rel[inside] > ROOFWAY_MAX) or np.all(rel[inside] < 0.3):
            continue
        if np.any(np.abs(np.diff(Rk)) > max(0.6, ROOFWAY_GRADE * pc.length / (n - 1))):
            continue
        # both ends must meet the ground (or the roof) smoothly
        d0 = (Q[1] - Q[0]) / max(np.hypot(*(Q[1] - Q[0])), 1e-6)
        d1 = (Q[-1] - Q[-2]) / max(np.hypot(*(Q[-1] - Q[-2])), 1e-6)
        e0, e1 = Q[0] - d0 * 1.5, Q[-1] + d1 * 1.5
        g0, g1 = float(terrain.height(e0[0], e0[1])), float(terrain.height(e1[0], e1[1]))
        # ... or be the end of the way, on the roof
        ln = ways.lines[h]
        dead = [any(not o_ and shapely.Point(ln.coords[k_]).distance(shapely.Point(*q_)) < 0.6 for k_, o_ in zip((0, -1), ways.open_end[h]))
                for q_ in (Q[0], Q[-1])]
        meets = [abs(Rk[0] - g0) <= 1.2, abs(Rk[-1] - g1) <= 1.2]
        if not (meets[0] or meets[1]) or not all(m_ or d_ for m_, d_ in zip(meets, dead)):
            continue
        if not all(meets) or np.all(rel[inside] < ROOF_WALK):
            srf = surface(Q[inside, 0], Q[inside, 1])
            if not np.median(np.abs(srf - Rk[inside])) < 0.35 or np.median(srf - G[inside]) < 0.3:
                continue
        if walls is not None and len(walls) and passages.hits(walls, np.column_stack([Q[:, 0], Rk + passages.EYE, Q[:, 1]])):
            continue
        pts = [(float(q[0]), float(y) + 0.03, float(q[1])) for q, y in zip(Q, Rk)]
        if meets[0]:
            pts.insert(0, (float(e0[0]), g0, float(e0[1])))
        if meets[1]:
            pts.append((float(e1[0]), g1, float(e1[1])))
        w = min(max(float(ways.ways[h].get('width') or 2.0), 2.0), 4.0)
        corr = LineString([(p_[0], p_[2]) for p_ in pts]).buffer(w / 2 + 0.2, cap_style='flat', join_style='round')
        out.append((h, pts, w, corr))
    return out


DEFAULT_HEIGHT = {'house': 7.5, 'detached': 7.5, 'semidetached_house': 7.5, 'terrace': 9, 'garage': 3, 'garages': 3,
                  'shed': 3, 'kiosk': 3.5, 'hut': 3, 'carport': 3, 'service': 4, 'industrial': 8, 'warehouse': 8,
                  'apartments': 14, 'residential': 12, 'commercial': 12, 'office': 15, 'retail': 8, 'hotel': 15,
                  'hospital': 18, 'school': 12, 'university': 14, 'civic': 10, 'public': 10, 'train_station': 10,
                  'church': 15, 'transportation': 6, 'container': 3}
SKIP_OSM = {'roof', 'construction', 'no', 'ruins', 'proposed', 'demolished', 'carport', 'bridge', 'canopy'}


def _num(v):
    try:
        return float(str(v).split(';')[0].replace('m', '').strip())
    except (TypeError, ValueError):
        return None


def walls_from_roof(fp, R, gmin):
    """Vertical walls from a roof's 2D outline down to gmin (top follows the roof's lowest edge height)."""
    import mapbox_earcut as earcut
    V = R.reshape(-1, 3)
    walls = []
    floors = []
    for q in polys_of(fp):
        q = q.simplify(0.05, preserve_topology=True)
        for ring in [q.exterior] + list(q.interiors):
            pts = np.asarray(ring.coords)[:-1]
            tops = []
            for p in pts:
                d = (V[:, 0] - p[0]) ** 2 + (V[:, 2] - p[1]) ** 2
                near = d <= d.min() + 0.01
                tops.append(float(V[near, 1].min()))
            for i in range(len(pts)):
                j = (i + 1) % len(pts)
                a, b2 = pts[i], pts[j]
                A0, B0 = [a[0], gmin, a[1]], [b2[0], gmin, b2[1]]
                A1, B1 = [a[0], tops[i], a[1]], [b2[0], tops[j], b2[1]]
                walls += [[A0, B0, B1], [A0, B1, A1]]
        rings2 = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
        v2 = np.vstack(rings2)
        idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings2]).astype(np.uint32))
        if len(idx):
            floors.append(np.column_stack([v2[:, 0], np.full(len(v2), gmin), v2[:, 1]])[np.asarray(idx).reshape(-1, 3)])
    return np.asarray(walls, dtype=np.float64).reshape(-1, 3, 3), (np.concatenate(floors) if floors else None)


def roof_walls(line, R, y0, inset):
    """Upright faces from the roof `R` down to y0 along an outline: the top follows the roof 0.1 m inside it (`inset`: the
    area to look in), so a gable is closed to its ridge."""
    out = []
    c = np.asarray(line.coords)
    for a, b in zip(c[:-1], c[1:]):
        L = float(np.hypot(*(b - a)))
        if L < 0.05:
            continue
        s = np.linspace(0, L, max(2, int(L / 0.5) + 1))
        q = a + (b - a) * np.clip(s, min(0.05, L / 4), L - min(0.05, L / 4))[:, None] / L
        n = np.array([-(b - a)[1], (b - a)[0]]) / L * 0.1
        if not shapely.contains_xy(inset, *((a + b) / 2 + n)):
            n = -n
        y = roof_at(R, q + n)
        ok = ~np.isnan(y)
        if not ok.any():
            continue
        t = np.asarray(LineString(np.column_stack([s, np.interp(s, s[ok], y[ok])])).simplify(0.05).coords)
        for (s0, h0), (s1, h1) in zip(t[:-1], t[1:]):
            A, B = a + (b - a) * s0 / L, a + (b - a) * s1 / L
            if max(h0, h1) > y0 + 0.1:
                A0, B0, A1, B1 = [A[0], y0, A[1]], [B[0], y0, B[1]], [A[0], max(h0, y0), A[1]], [B[0], max(h1, y0), B[1]]
                out += [[A0, B0, B1], [A0, B1, A1]]
    return np.asarray(out, dtype=np.float64).reshape(-1, 3, 3)


def drawn_roofs(b):
    """The source roofs and those only drawn (`shown`): the colliders keep judging by the source roofs."""
    return b['roofs'] + b.get('shown', [])


def join_orphan_roofs(canopies, buildings, stats):
    """A block's roof under a UUID of its own, whose middle is over a court, belonged to nobody: it became a canopy of
    4700 m2 on posts and its walls stood open above (Rue Saint-Laurent, w17)."""
    tree = shapely.STRtree([b['fp'] for b in buildings])
    for c in canopies:
        if c['walls'] is not None or c['kind'] in NO_COLLIDER_KINDS:
            continue
        hits = [(buildings[int(h)]['fp'].intersection(c['fp']).area / buildings[int(h)]['fp'].area, int(h)) for h in tree.query(c['fp'], predicate='intersects')
                if buildings[int(h)]['walls'] is not None and not buildings[int(h)]['roofs'] and buildings[int(h)]['kind'] not in NO_COLLIDER_KINDS]
        share, h = max(hits, default=(0, 0))
        if share > 0.9:
            buildings[h]['roofs'].extend(c['roofs'])
            c['source'] = c['roofs']      # (what the colliders of the neighbours are judged by)
            c['roofs'] = []
            stats['roofs_joined'] += 1


def solid_roofs(sheets, all_b, stats):
    """The `Roof` layer has no (or only half a) roof for one building in fourteen: from above and from the hills one looked
    into an empty shell. `Building_solid` of the same sheets is closed: its upper faces close the holes (w17)."""
    plan = [p for b in all_b if drawn_roofs(b) and (p := poly2d(np.concatenate([T for _, T, _ in drawn_roofs(b)]))) is not None]
    tree = shapely.STRtree(plan)        # (a roof can lie over the walls of a neighbour: the Parlement's)
    todo = {}
    for i, b in enumerate(all_b):
        if b['walls'] is None or not len(b['walls']):
            continue
        over = [plan[int(h)] for h in tree.query(b['fp'], predicate='intersects')]
        over = shapely.union_all(over) if over else shapely.Polygon()
        bare = b['fp'].difference(over).buffer(-0.5).buffer(0.5)
        if bare.area > 6:
            todo[b['uuid']] = (i, over)
    for p in sheets:
        for a, T in read_layer(p, 'Building_solid', ['UUID']):
            if a['UUID'] not in todo:
                continue
            i, over = todo[a['UUID']]
            b = all_b[i]
            n, ar = tri_normals(T)
            # (a wall whose foot and top run a little askew leans: a face that starts at the foot of the solid is a wall, however it
            # leans. Drawn as a roof it was a white plank across three storeys, Avenue de Béthusy, w19)
            wall_ = (np.abs(n[:, 1]) < 0.5) & (T[:, :, 1].min(axis=1) < T[:, :, 1].min() + 1.0) & (np.ptp(T[:, :, 1], axis=1) > 2.0)
            stats['solid_walls_left_out'] += int((wall_ & (np.abs(n[:, 1]) > 0.15)).sum())
            T = T[(np.abs(n[:, 1]) > 0.15) & (ar > 1e-3) & ~wall_]
            c = T.mean(axis=1)
            if b['floor'] is not None and len(T):
                lo, hi = (roof_at(b['floor'], c[:, [0, 2]], lowest=k) for k in (True, False))
                T = T[~((np.abs(c[:, 1] - lo) < 0.15) | (np.abs(c[:, 1] - hi) < 0.15))]
            new = clip_tris(T, over.buffer(0.02)) if not over.is_empty else [T]
            T = np.concatenate(new) if new else np.zeros((0, 3, 3))
            p2 = poly2d(T) if len(T) else None
            if p2 is None or p2.is_empty:
                continue
            b.setdefault('shown', []).append((a['UUID'], T, p2))
            del todo[a['UUID']]
            stats['roofs_from_solids'] += 1
            stats['roofs_from_solids_m2'] += p2.area
    stats['roofs_still_open'] = len(todo)


def site_walls(b, W, R, terrain):
    """A building recorded under construction (`Im Bau`) has the walls of its base and the finished roof 9 m higher (the
    Parlement, w17): walls from the open roof edges that no wall reaches down to the ground. (Edges above every wall of the
    building get theirs from roof_skirts.)"""
    cnt = defaultdict(int)
    for t in np.round(R * 20).astype(np.int64):
        for k in range(3):
            cnt[tuple(sorted((tuple(t[k]), tuple(t[(k + 1) % 3]))))] += 1
    tree, near = shapely.STRtree(shapely.linestrings(W[:, [0, 1, 2, 0]][:, :, [0, 2]])), b['fp'].buffer(1.5)
    tops, y0, out, seen = W[:, :, 1].max(axis=1), terrain.min_under(b['fp']) - BURY, [], []
    for (p, q), k in cnt.items():
        A, B = np.array(p) / 20, np.array(q) / 20
        L, m = float(np.hypot(*(B - A)[[0, 2]])), (A + B) / 2
        if k > 1 or L < 1 or m[1] > tops.max() + 0.5 or not near.contains(shapely.Point(m[0], m[2])):
            continue
        h = tree.query(shapely.Point(m[0], m[2]), predicate='dwithin', distance=1.5)
        if len(h) and tops[h].max() > m[1] - GAP_STOREY or any(np.hypot(*(m - o)[[0, 2]]) < 0.5 for o in seen):
            continue
        d = np.array([-(B - A)[2], (B - A)[0]]) / L * 0.4
        ya, yb = roof_at(R, np.array([m[[0, 2]] + d, m[[0, 2]] - d]))
        if not np.isnan([ya, yb]).any() and max(abs(ya - m[1]), abs(yb - m[1])) < 1.5:      # (the roof goes on on both sides)
            continue
        seen.append(m)
        if np.isnan(yb) or not np.isnan(ya) and abs(ya - m[1]) < abs(yb - m[1]):       # the roof is on side a: face the other
            A, B = B, A
        A0, B0 = [A[0], y0, A[2]], [B[0], y0, B[2]]
        out += [[A0, B0, B], [A0, B, A]]
    return np.asarray(out, dtype=np.float64).reshape(-1, 3, 3)


def close_outline(all_b, terrain, stats):
    """Facades that no layer has (Rue du Lion-d'Or: 47 m, 20 m high): along the outline under a roof, away from other
    buildings, not one wall at any height. They are drawn from the roof down."""
    tree = shapely.STRtree([b['fp'] for b in all_b])
    for i, b in enumerate(all_b):
        W, roofs = b['walls'], drawn_roofs(b)
        if W is None or not len(W) or not roofs or b['kind'] in NO_COLLIDER_KINDS:
            continue
        n, a = tri_normals(W)
        W = W[(np.abs(n[:, 1]) < 0.3) & (a > 0.05)]
        if not len(W):
            continue
        fp, R = b['fp'], np.concatenate([T for _, T, _ in roofs])
        edges, near, bare = shapely.STRtree(shapely.linestrings(W[:, [0, 1, 2, 0]][:, :, [0, 2]])), None, []
        for q in polys_of(fp):
            for r in (q.exterior, *q.interiors):      # sampled every 0.5 m
                r = LineString(r.coords)
                s = np.arange(0.25, r.length, 0.5)
                pts = shapely.line_interpolate_point(r, s)
                free = np.ones(len(s), bool)
                free[edges.query(pts, predicate='dwithin', distance=0.4)[0]] = False
                if free.sum() < 4:
                    continue
                near = near or shapely.union_all([all_b[int(h)]['fp'] for h in tree.query(fp.buffer(1), predicate='intersects') if h != i] or [shapely.Point()])
                free &= ~(shapely.distance(pts, near) <= 0.5)     # (NaN: no neighbour)
                for run in np.split(np.flatnonzero(free), np.flatnonzero(np.diff(np.flatnonzero(free)) > 1) + 1):
                    if len(run) >= 4:
                        bare.append(shapely.ops.substring(r, s[run[0]] - 0.25, s[run[-1]] + 0.25))
        new = [w for w in (site_walls(b, W, R, terrain),) if len(w)] if b['kind'] == 'Im Bau' else []
        stats['site_walls'] += len(new)
        for g in bare:
            m = np.asarray(g.interpolate(0.5, normalized=True).coords[0])
            # up to the walls beside it (they are 0.4 m away from the end of the bare stretch)
            c = np.asarray(g.coords).copy()
            for e, f in ((0, 1), (-1, -2)):
                d = c[e] - c[f]
                c[e] = c[e] + d / max(np.hypot(*d), 1e-9) * 0.4
            w = roof_walls(LineString(c), R, terrain.min_under(fp) - BURY, fp)
            if len(w) and w[:, :, 1].max() - terrain.height(m[:1], m[1:])[0] > 2.5:
                new.append(w)
                stats['outline_walls_m'] += g.length
        if new:
            b['walls'] = np.concatenate([b['walls']] + new)
            stats['outline_wall_buildings'] += 1


def under_the_sky(all_b, terrain, stats, records=None, down=()):
    """Drives and yards that the outline of 2020 counts to a house, with nothing over them (`sky` in overhangs.json): they go out of its outline, its
    roof and its walls, and the house gets an ordinary wall along them, from its roof to the ground. They were drawn as covered passages, with
    a ceiling and pieces of brown wall (Rue du Simplon, w19, report 75). The same for the ends of long blocks that were pulled down since (`down`)"""
    if records is None:
        records = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'overhangs.json')))['open']
    by = defaultdict(list)
    for r in records:
        by[r['b']] += [Polygon(k).buffer(0) for k in r.get('sky', [])]
    for r in down:
        if all_b[r['b']]['fp'].distance(shapely.Point(r['at'])) > 3:
            raise SystemExit(f"laser_hand.json, down: house {r['b']} does not stand at {r['at']} any more")
        by[r['b']].append(Polygon(r['ring']).buffer(0))
    for i, rings in by.items():
        if not rings:
            continue
        b, sky = all_b[i], shapely.union_all(rings)
        left = b['fp'].difference(sky.buffer(0.02, join_style='mitre')).buffer(-0.3, join_style='mitre').buffer(0.3, join_style='mitre')
        left = shapely.union_all([q for q in polys_of(left) if q.area > 4.0])
        gone = shapely.union_all([q for q in polys_of(b['fp'].difference(left)) if q.distance(sky) < 0.05])      # with the slivers beside the strip
        left = b['fp'].difference(gone.buffer(0.001, join_style='mitre'))
        left = shapely.union_all([q for q in polys_of(left) if q.area > 4.0])
        if left.is_empty or gone.is_empty:
            continue
        stats['sky_m2'] += gone.area
        stats['sky_houses'] += 1
        out = gone.buffer(0.3, join_style='mitre').difference(left)
        for k in ('roofs', 'shown', 'source'):
            new = []
            for u, T, rp in b.get(k) or []:
                T = clip_tris(T, out) if len(T) else []
                if len(T):
                    new.append((u, np.concatenate(T), rp.buffer(0).difference(out)))
            if k in b:
                b[k] = new
        if b['floor'] is not None and len(b['floor']):
            F = clip_tris(b['floor'], out)
            b['floor'] = np.concatenate(F) if F else np.zeros((0, 3, 3))
        b['fp'] = left
        if b['walls'] is None or not len(b['walls']):
            continue
        b['walls'] = cut_walls(b['walls'], [(out, 1e4)])[0]
        roofs = [T for _, T, _ in drawn_roofs(b)]
        if roofs:
            R, y0 = np.concatenate(roofs), terrain.min_under(left) - BURY
            for q in polys_of(left):
                for r in (q.exterior, *q.interiors):
                    e = shapely.line_merge(LineString(r.coords).intersection(gone.buffer(0.15, join_style='mitre')))
                    for g in getattr(e, 'geoms', [e]):
                        if g.geom_type == 'LineString' and g.length > 0.5:
                            w = roof_walls(g, R, y0, left)
                            if len(w):
                                b['walls'] = np.concatenate([b['walls'], w])
                                stats['sky_walls_m'] += g.length


def slit_walls(T, ids, terrain, ways, stats, skip=()):
    """Walls for the holes in the outline of the triangles T that show the hollow inside (slits.py), from the walls beside
    them up to the roof there: {building id: [triangle, ...]}. Not where a way goes through: that is a passage."""
    new, tree = defaultdict(list), None
    for o in slits.holes(T, ids, terrain.height, skip):
        line = LineString([o['X'], o['G']])
        if o['h0'] < 4 and len(ways.tree.query(line, predicate='intersects')):
            stats['slits_passage'] += 1
            continue
        tree = tree or shapely.STRtree(shapely.polygons(T[:, :, [0, 2]]))
        y0 = float(terrain.height(*line.xy).min()) - BURY if o['h0'] < 2 else o['y0'] - 0.6
        R = T[tree.query(line.buffer(0.5), predicate='intersects')]
        y = roof_at(R[np.abs(tri_normals(R)[0][:, 1]) >= 0.3], np.linspace(o['X'], o['G'], 5) + o['inside'] * 0.15)
        top = min(np.nanmax(y) if (~np.isnan(y)).any() else o['y1'] + 0.6, o['y1'] + slits.STEP)
        (ax, az), (bx, bz) = o['X'], o['G']
        A0, B0, A1, B1 = [ax, y0, az], [bx, y0, bz], [ax, top, az], [bx, top, bz]
        out = np.cross(np.subtract(B0, A0), np.subtract(B1, A0))[[0, 2]] @ o['inside'] < 0
        new[o['id']] += [[A0, B0, B1], [A0, B1, A1]] if out else [[A0, B1, B0], [A0, A1, B1]]
        stats['slits_closed'] += 1
        stats['slits_m2'] += o['gap'] * (top - y0)
    return new


def close_slits(all_b, terrain, stats):
    ways, skip = Ways(), hero_ids() | {i for i, b in enumerate(all_b) if b['kind'] in NO_COLLIDER_KINDS or b['fp'].is_empty}
    for i, b in enumerate(all_b):       # walls with a triangle missing
        if i not in skip and b['walls'] is not None and len(b['walls']):
            w = [t for t in slits.wedges(b['walls'], b['fp']) if not len(ways.tree.query(LineString(t[:, [0, 2]]), predicate='intersects'))]
            if w:
                b['walls'], b['wedges'] = np.concatenate([b['walls'], w]), np.asarray(w)
                stats['wedges_closed'] += len(w)
                stats['wedges_m2'] += float(tri_normals(np.asarray(w))[1].sum())
    closed = set()
    for _ in range(2):      # (a wall that closes one hole can be the end of the next)
        T, ids = [], []
        for i, b in enumerate(all_b):
            for t in ([b['walls']] if b['walls'] is not None and len(b['walls']) else []) + [r for _, r, _ in drawn_roofs(b)]:
                T.append(t)
                ids.append(np.full(len(t), i))
        for i, w in slit_walls(np.concatenate(T), np.concatenate(ids), terrain, ways, stats, skip).items():
            all_b[i]['walls'] = np.concatenate([all_b[i]['walls'], np.asarray(w, dtype=np.float64)])
            closed.add(i)
    stats['slit_buildings'] = len(closed)


WING_MIN = 8.0          # m2
WING_HIGH = 6.0         # m over the ground, from here on a large roof is a building and not a canopy


def roof_wings(all_b, osm_b, terrain, stats):
    """Roofs far past the walls of their building, with no other building under them (149 in the city, w17). OSM and the
    surface survey of 2025 tell them apart:
      - a building there in OSM, or a large roof at building height that the survey confirms: LOD2 left its walls out (the
        Parlement's roof hung over a black pit). It becomes a building of its own, with walls and a collider;
      - open ground in the survey and nothing in OSM (a court with parked vans): the roof goes;
      - the rest are canopies: they stay, on posts (process()).
    Returns the new buildings; they go to the end of the list, so that the ids of the others stay the same."""
    heroes, ways = hero_ids(), Ways()
    tree = shapely.STRtree([b['fp'] for b in all_b])
    osm = [o for o in osm_b if not o['poly'].is_empty and o['tags'].get('building') not in SKIP_OSM
           and o['tags'].get('location') not in ('underground', 'roof') and not str(o['tags'].get('layer', '0')).startswith('-')]
    otree = shapely.STRtree([o['poly'] for o in osm])
    out = []
    for i, b in enumerate(all_b):
        if b['walls'] is None or not len(b['walls']) or not drawn_roofs(b) or i in heroes or b['kind'] in SHED_KINDS + ('Treibhaus',):
            continue
        fp, R = b['fp'], np.concatenate([T for _, T, _ in drawn_roofs(b)])
        plan = poly2d(R)
        if plan is None or plan.difference(fp).area < WING_MIN:
            continue
        near = [all_b[int(h)]['fp'] for h in tree.query(plan, predicate='intersects') if h != i and (all_b[int(h)]['walls'] is not None or drawn_roofs(all_b[int(h)]))]
        past = plan.difference(shapely.union_all([fp] + near))
        for q in polys_of(past.difference(fp.buffer(EAVE_MAX, join_style='mitre', mitre_limit=1.6)).buffer(-0.6).buffer(0.6)):
            if q.area < WING_MIN:
                continue
            s = max(0.5, math.sqrt(q.area / 100))
            x0, z0, x1, z1 = q.bounds
            X, Z = (v.ravel() for v in np.meshgrid(np.arange(x0 + s / 2, x1, s), np.arange(z0 + s / 2, z1, s)))
            m = shapely.contains_xy(q, X, Z)
            X, Z = X[m], Z[m]
            y = roof_at(R, np.column_stack([X, Z]))
            m = ~np.isnan(y)
            if m.sum() < 3:
                continue
            g = terrain.height(X[m], Z[m])
            top, y = np.nan_to_num(survey(X[m], Z[m]), nan=-1e3), y[m]
            high, agree, bare = float(np.median(y - g)), float(np.mean(np.abs(top - y) < 2)), float(np.mean(top - g < 1.5))
            over = [osm[int(h)]['poly'] for h in otree.query(q, predicate='intersects')]
            mapped = shapely.union_all(over).intersection(q).area / q.area if over else 0.0
            if high < 2.2:
                continue
            is_open = bare > 0.85 and mapped < 0.2
            closed = mapped >= 0.5 or (agree >= 0.6 and high >= WING_HIGH and q.area >= 60)
            if not is_open and (not closed or any(ways.lines[int(h)].intersection(q.buffer(-0.8)).length > 2 for h in ways.tree.query(q, predicate='intersects'))):
                stats['wings_on_posts'] += 1
                continue
            piece = max(polys_of(past.intersection(q.buffer(EAVE_MAX + 0.2, join_style='mitre', mitre_limit=1.6)).buffer(-0.2, join_style='mitre').buffer(0.2, join_style='mitre')),
                        key=lambda p: p.area, default=None)
            if piece is None or piece.area < WING_MIN:
                continue
            cut, rest = piece.buffer(0.01, join_style='mitre'), plan.buffer(5).difference(piece)
            b.setdefault('source', b['roofs'])
            for k in ('roofs', 'shown'):
                b[k] = [(u, np.concatenate(t), rp) for u, T, rp in b.get(k, []) if (t := clip_tris(T, cut))]
            if is_open:
                stats['wings_dropped'] += 1
                stats['wings_dropped_m2'] += piece.area
                continue
            T = np.concatenate(clip_tris(R, rest))
            y0 = terrain.min_under(piece)
            walls = [roof_walls(LineString(r.coords), T, y0 - BURY, piece) for r in (piece.exterior, *piece.interiors)]
            floor = T[np.abs(tri_normals(T)[0][:, 1]) > 0.05].copy()
            floor[:, :, 1] = y0
            out.append({'uuid': b['uuid'], 'kind': b['kind'] if b['kind'] not in NO_COLLIDER_KINDS else 'Gebaeude Einzelhaus', 'fp': piece, 'walls': np.concatenate(walls),
                        'floor': floor, 'roofs': [(b['uuid'], T, piece)], 'name': b['name'], 'style': b['style'], 'wing': i})
            stats['wings_walled'] += 1
            stats['wings_walled_m2'] += piece.area
    return out


def in_their_places(wings, known):
    """The wings in the order of wings.json: (one per known place, with nothing behind it where the wing is no longer found, new ones).
    What counts as a wing depends on the ground under it, the numbers after them must not (w19: the ground of the Place Chauderon rose,
    and the 300 houses of laser_2025.json behind it had each other's numbers)."""
    left, out = list(wings), []
    for parent, x, z in known:
        near = [w for w in left if w['wing'] == parent and w['fp'].centroid.distance(shapely.Point(x, z)) < 12]
        w = min(near, key=lambda q: q['fp'].centroid.distance(shapely.Point(x, z)), default=None)
        if w is None:
            log('wing no longer there', parent, x, z)
            w = {'uuid': f'wing:{parent}:{x},{z}', 'kind': 'Gebaeude Einzelhaus', 'fp': Polygon(), 'walls': None, 'floor': None, 'roofs': [],
                 'name': None, 'style': 'plain', 'gone': 'no wing any more'}
        else:
            left = [q for q in left if q is not w]
        out.append(w)
    for w in left:
        log('new wing', w['wing'], round(w['fp'].centroid.x), round(w['fp'].centroid.y))
    return out, left


def fill_from_osm(osm_b, all_b, terrain):
    fps = [b['fp'] for b in all_b]
    tree = shapely.STRtree(fps)
    out = []
    for o in osm_b:
        t = o['tags']
        p = o['poly']
        if p.is_empty or p.area < 25 or t.get('building') in SKIP_OSM:
            continue
        if t.get('location') in ('underground', 'roof') or str(t.get('layer', '0')).startswith('-') \
                or t.get('building:part') or t.get('disused:building') or t.get('demolished:building'):
            continue
        c = p.centroid
        if not in_core(c.x, c.y):
            continue
        hits = tree.query(p, predicate='intersects')
        cov = sum(fps[h].intersection(p).area for h in hits) if len(hits) else 0.0
        if cov > 0.2 * p.area:
            continue
        g = p
        for h in hits:
            g = g.difference(fps[h].buffer(0.3))
        for q in polys_of(g):
            if q.area < 25 or q.minimum_rotated_rectangle.length < 4:
                continue
            q = q.simplify(0.2, preserve_topology=True)
            h = _num(t.get('height'))
            if h is None:
                lv = _num(t.get('building:levels'))
                h = lv * 3.1 + 1.0 if lv else DEFAULT_HEIGHT.get(t.get('building'), 9.0)
            h = float(min(max(h, 2.5), 80))
            gmin = terrain.min_under(q)
            ring_pts = shapely.get_coordinates(shapely.segmentize(q.exterior, 3.0))
            gmean = float(np.mean(terrain.height(ring_pts[:, 0], ring_pts[:, 1])))
            top = gmean + h
            walls = []
            for ring in [q.exterior] + list(q.interiors):
                pts = np.asarray(ring.coords)[:-1]
                for i in range(len(pts)):
                    a, b2 = pts[i], pts[(i + 1) % len(pts)]
                    A0, B0 = [a[0], gmin, a[1]], [b2[0], gmin, b2[1]]
                    A1, B1 = [a[0], top, a[1]], [b2[0], top, b2[1]]
                    walls += [[A0, B0, B1], [A0, B1, A1]]
            import mapbox_earcut as earcut
            rings2 = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
            v2 = np.vstack(rings2)
            idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings2]).astype(np.uint32))
            roof = np.column_stack([v2[:, 0], np.full(len(v2), top), v2[:, 1]])[np.asarray(idx).reshape(-1, 3)]
            floor = roof.copy()
            floor[:, :, 1] = gmin
            uid = f"osm:{o['id']}:{len(out)}"
            out.append({'uuid': uid, 'kind': f"osm:{t.get('building')}", 'fp': q, 'walls': np.asarray(walls, dtype=np.float64),
                        'floor': floor, 'roofs': [(uid, roof, q)], 'name': t.get('name'), 'style': 'plain', 'osm': o['id']})
    return out


# ---- the laser of 2025 (laser.py -> laser_2025.json, w19)
LASER_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'laser_2025.json')


def plane_shell(parts, at, terrain):
    """Roof, walls and floor of a building given as roof parts {y (height at `at`), sx, sz (slopes), p (outline), holes}. Walls stand
    where a part is higher than what lies beside it: down to the next part's roof, or to the ground."""
    import mapbox_earcut as earcut
    G = [(Polygon(np.array(q['p']).reshape(-1, 2), [np.array(h).reshape(-1, 2) for h in q.get('holes', [])]), q) for q in parts]
    G = [(g if g.is_valid else g.buffer(0), q) for g, q in G]
    G = [(g_, q) for g, q in G for g_ in polys_of(g) if g_.area > 0.05]

    def at_y(k, x, z):
        q = G[k][1]
        return q['y'] + q['sx'] * (x - at[0]) + q['sz'] * (z - at[1])
    fp = shapely.union_all([g.buffer(0.02, join_style='mitre') for g, _ in G]).buffer(-0.02, join_style='mitre')
    y0 = terrain.min_under(fp)
    tree, ends = shapely.STRtree([g for g, _ in G]), np.concatenate([shapely.get_coordinates(g) for g, _ in G])
    roof, walls = [], []
    for k, (g, _) in enumerate(G):
        rings = [np.asarray(r.coords)[:-1] for r in (g.exterior, *g.interiors)]
        v = np.vstack(rings)
        idx = np.asarray(earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32)))
        if len(idx):
            roof.append(np.column_stack([v[:, 0], at_y(k, v[:, 0], v[:, 1]), v[:, 1]])[idx.reshape(-1, 3)])
        for r in rings:
            for a, b in zip(r, np.roll(r, -1, axis=0)):
                L = float(np.hypot(*(b - a)))
                if L < 0.02:
                    continue
                d = (b - a) / L
                o = np.array([-d[1], d[0]])
                if g.contains(shapely.Point((a + b) / 2 + 0.03 * o)):
                    o = -o
                t = (ends - a) @ d
                t = t[(np.abs((ends - a) @ o) < 0.08) & (t > 0.05) & (t < L - 0.05)]
                t = np.unique(np.round(np.concatenate([[0, L], t]), 2))
                for s0, s1 in zip(t[:-1], t[1:]):
                    if s1 - s0 < 0.04:
                        continue
                    e = a + d * [[s0], [s1]]
                    m = e.mean(axis=0) + 0.12 * o
                    side = [int(j) for j in tree.query(shapely.Point(m), predicate='within') if j != k]
                    top = at_y(k, e[:, 0], e[:, 1])
                    low = at_y(side[0], e[:, 0], e[:, 1]) - 0.03 if side else np.full(2, y0)
                    h = top - low
                    if h.max() < 0.1:
                        continue
                    if h.min() < 0:                      # the two roofs cross on this edge
                        c = e[0] + (e[1] - e[0]) * h[0] / (h[0] - h[1])
                        i = int(h[0] > 0)
                        e[i], top[i] = c, at_y(k, *c)
                        low[i] = top[i]
                    i, j = (0, 1) if np.dot([-d[1], d[0]], o) > 0 else (1, 0)          # (counter-clockwise from outside)
                    A0, B0, A1, B1 = ([e[n_][0], y_[n_], e[n_][1]] for n_, y_ in ((i, low), (j, low), (i, top), (j, top)))
                    walls += [[A0, B0, B1], [A0, B1, A1]]
    roof = np.concatenate(roof)
    floor = np.concatenate([roof])
    floor[:, :, 1] = y0
    return fp, roof, np.asarray(walls, dtype=np.float64).reshape(-1, 3, 3), floor


def new_houses(records, terrain, stats):
    """The houses of `new` in laser_2025.json, laser_hand.json and laser_parts.json."""
    out = []
    for r in records:
        if r.get('gone'):                          # (no house after all: its number stays, with nothing behind it)
            out.append({'uuid': 'laser:gone', 'kind': 'gone', 'fp': Polygon(), 'walls': None, 'floor': None, 'roofs': [], 'name': None, 'style': 'plain', 'laser': True, 'gone': r['gone']})
            stats['laser_new_gone'] += 1
            continue
        fp, roof, walls, floor = plane_shell(r['parts'], r['at'], terrain)
        shut = not r.get('open')
        if r.get('box') and not shut:              # (what stands on an open roof has sides; the walls from its edges to the ground do not exist)
            roof = np.concatenate([roof, walls[walls[:, :, 1].min(axis=1) > floor[0, 0, 1] + 1]])
        uid = f"laser:{r.get('osm') or '%.0f,%.0f' % tuple(r['at'])}"
        out.append({'uuid': uid, 'kind': f"osm:{r['kind']}" if shut else 'Offenes Gebaeude', 'fp': fp, 'walls': walls if shut else None,
                    'floor': floor if shut else None, 'roofs': [(uid, roof, fp)], 'name': r.get('name'), 'style': 'plain', 'laser': True, 'hung': r.get('hung', False),
                    **{k: r[k] for k in ('edge', 'rgb') if k in r}})
        stats['laser_new' if shut else 'laser_new_open'] += 1
    return out


def apply_laser(all_b, canopies, terrain, stats):
    """The changes of laser_2025.json: houses pulled down or never built go (their number stays, with nothing behind it), wrong
    heights and shapes are corrected, missing houses are appended. Returns the new ones."""
    J = json.load(open(LASER_FILE))
    cleared = []
    areas = np.array([b['fp'].area for b in all_b])
    tree = shapely.STRtree([b['fp'] for b in all_b])

    def number(r):
        """The building an entry means: the one of its size beside its point. Its number is the one it had when laser.py ran; a canopy
        or a filled-in house more or fewer before this step moves all later ones."""
        i, at = r['id'], shapely.Point(r['at'])
        same = [int(k) for k in tree.query(at, predicate='dwithin', distance=8.0) if abs(areas[k] - r['area']) < 1 + 0.01 * r['area']]
        if same:
            return i if i in same else min(same, key=lambda k: all_b[k]['fp'].distance(at))
        if i < len(all_b) and not all_b[i]['fp'].is_empty and all_b[i]['fp'].distance(at) < 3 and 0.6 < areas[i] / r['area'] < 1.6:
            return i                       # (redrawn by another step)
        raise SystemExit(f"laser_2025.json: no building of {r['area']} m2 at {r['at']} (was number {i}): run laser.py again")

    for r in J['buildings']:
        if r['do'] not in ('gone', 'lift', 'model'):
            continue
        i = number(r)
        b = all_b[i]
        was = b['fp']
        stats['laser_moved_numbers'] += i != r['id']
        stats['laser_' + r['do']] += 1
        if r['do'] == 'gone':
            b.update(fp=Polygon(), walls=None, floor=None, roofs=[], gone=r['why'])
            b.pop('shown', None), b.pop('source', None)
            cleared.append((i, was))
        elif r['do'] == 'lift':
            dy = r['dy']
            for k in ('roofs', 'shown', 'source'):
                if k in b:
                    b[k] = [(u, T + [0.0, dy, 0.0], rp) for u, T, rp in b[k]]
            if b['walls'] is not None and len(b['walls']):
                V = b['walls'].reshape(-1, 3).copy()
                keys = set(map(tuple, np.round(b['floor'].reshape(-1, 3) * 20).astype(np.int64))) if b['floor'] is not None else set()
                up = np.array([tuple(q) not in keys for q in np.round(V * 20).astype(np.int64)])
                V[up, 1] += dy
                b['walls'] = V.reshape(-1, 3, 3)
        else:
            fp, roof, walls, floor = plane_shell(r['parts'], r['at'], terrain)
            b.update(fp=fp, walls=walls, floor=floor, roofs=[(b['uuid'], roof, fp)], laser=True)
            b.pop('shown', None), b.pop('source', None)
            if b['kind'] in NO_COLLIDER_KINDS or b['kind'] == 'Im Bau':
                b['kind'] = 'Gebaeude Einzelhaus'
            b['kind'] = r.get('kind', b['kind'])         # (by hand: garages get doors)
            canopies[:] = [q for q in canopies if q is not b]
            cleared.append((i, shapely.union_all([was, fp])))
    # a block's roof can lie over a building beside it: it goes where that one has its own now, or is gone
    tree = shapely.STRtree([b['fp'] for b in all_b])
    zones = []
    for i, g in cleared:
        g = g.difference(shapely.union_all([all_b[int(h)]['fp'] for h in tree.query(g, predicate='intersects') if h != i] or [Polygon()]).buffer(0.3))
        zones += [(i, q) for q in polys_of(g) if q.area > 2]
    ztree = shapely.STRtree([q for _, q in zones])
    heroes = hero_ids()
    for i, b in enumerate(all_b):
        if i in heroes or b.get('laser'):
            continue
        for k in ('roofs', 'shown', 'source'):
            for n, (u, T, rp) in enumerate(b.get(k, [])):
                cut = [zones[int(h)][1] for h in ztree.query(rp, predicate='intersects') if zones[int(h)][0] != i]
                cut = shapely.union_all(cut).buffer(0.02) if cut else Polygon()
                rp = rp if rp.is_valid else rp.buffer(0)
                if sum(cut.intersection(q).area for q in polys_of(rp)) > 1:
                    T = clip_tris(T, cut)
                    T = np.concatenate(T) if T else np.zeros((0, 3, 3))
                    b[k][n] = (u, T, shapely.union_all([q.difference(cut) for q in polys_of(rp)]))
                    stats['laser_roofs_cut'] += 1
            if k in b:
                b[k] = [q for q in b[k] if len(q[1])]
    out = new_houses(J['new'] + json.load(open(os.path.join(os.path.dirname(LASER_FILE), 'laser_hand.json'))).get('new', []), terrain, stats)      # (those by hand last: no number moves)
    canopies.extend(b for b in out if b['walls'] is None and not b.get('gone'))
    return out


SEEN_SLABS = {2770}      # low roofs on a slope with one post or none that the laser of 2025 has where they are drawn (shed at (787, -520))
PARTS_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'laser_parts.json')


def roofs_of_their_own(all_b, stats):
    """A block's roof goes with the house that owns it. Where a model made by hand takes that house's place, the house beside it lost its
    roof too (the Haute école de musique under the roof of the old post office: 2262 m2 open to the sky, w19): it gets its share."""
    heroes = hero_ids()
    tree = shapely.STRtree([b['fp'] for b in all_b])
    for i in sorted(heroes & set(range(len(all_b)))):
        for k in ('roofs', 'shown'):
            for n, (u, T, rp) in enumerate(list(all_b[i].get(k, []))):
                for h in tree.query(rp, predicate='intersects'):
                    b = all_b[int(h)]
                    if int(h) in heroes or b['walls'] is None or b['roofs'] or b.get('shown') or rp.buffer(0).intersection(b['fp']).area < 0.9 * b['fp'].area:
                        continue
                    own = clip_tris(T, box(*rp.buffer(5).bounds).difference(b['fp'].buffer(0.4, join_style='mitre')))
                    rest = clip_tris(all_b[i][k][n][1], b['fp'].buffer(0.4, join_style='mitre'))
                    all_b[i].setdefault('source', list(all_b[i]['roofs']))      # (what the colliders of the neighbours are judged by)
                    all_b[i][k][n] = (u, np.concatenate(rest) if rest else np.zeros((0, 3, 3)), rp.buffer(0).difference(b['fp']))
                    b['roofs'].append((b['uuid'], np.concatenate(own), b['fp']))
                    stats['roofs_given_back'] += 1
            if k in all_b[i]:
                all_b[i][k] = [q for q in all_b[i][k] if len(q[1])]


def fewer(T):
    """The same faces with fewer triangles: cut one by one they fall into slivers, so what lies in one plane is joined and divided anew."""
    import mapbox_earcut as earcut
    if len(T) < 3:
        return T
    n, area = tri_normals(T)
    T, n = T[area > 1e-6], n[area > 1e-6]
    if len(T) < 3:
        return T
    # by plane: direction, and place along it seen from the middle of the house. (Not planar_groups: its matrix product before the workers are forked
    # makes theirs crash on macOS)
    o = T.reshape(-1, 3).mean(axis=0)
    key = np.column_stack([np.round(n * 500), np.round(((T[:, 0] - o) * n).sum(axis=1) * 50)]).astype(np.int64)
    g, out = np.unique(key, axis=0, return_inverse=True)[1].ravel(), []
    for k in np.unique(g):
        t, m = T[g == k], n[g == k][0]
        out.append(t)
        if len(t) < 3:
            continue
        a = int(np.abs(m).argmax())                 # seen along the axis the plane faces most
        u, v = [c for c in range(3) if c != a]
        d = float((t[0, 0] * m).sum())
        if np.abs((t * m).sum(axis=2) - d).max() > 0.01:
            continue
        P = shapely.polygons(t[:, :, [u, v]])
        if not shapely.is_valid(P).all():
            continue
        q = shapely.union_all(P)
        if abs(q.area - shapely.area(P).sum()) > 1e-3 + 1e-4 * q.area:
            continue
        new = []
        for w in polys_of(q):
            rings = [np.asarray(r.coords)[:-1] for r in (w.exterior, *w.interiors)]
            v2 = np.vstack(rings)
            idx = np.asarray(earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings]).astype(np.uint32)))
            f = np.zeros((len(v2), 3))
            f[:, u], f[:, v] = v2[:, 0], v2[:, 1]
            f[:, a] = (d - f[:, u] * m[u] - f[:, v] * m[v]) / m[a]
            new.append(f[idx.reshape(-1, 3)])
        new = np.concatenate(new)
        turn = np.einsum('ij,j->i', np.cross(new[:, 1] - new[:, 0], new[:, 2] - new[:, 0]), m) < 0
        new[turn] = new[turn][:, [0, 2, 1]]
        if len(new) < len(t):
            out[-1] = new
    return np.concatenate(out)


def fewer_faces(all_b, stats):
    """swisstopo's faces come in more triangles than they need: 558,000 became 456,000, the surfaces are the same (w19). Not where a model by hand
    takes a part away: that goes by the middle of each triangle; nor where a missing triangle was put in by name (`wedges`)."""
    heroes = hero_ids()
    for i, b in enumerate(all_b):
        if i in heroes or b.get('wedges') is not None:
            continue
        if b['walls'] is not None and len(b['walls']):
            n = len(b['walls'])
            b['walls'] = fewer(b['walls'])
            stats['faces_joined'] += n - len(b['walls'])
        for k in ('roofs', 'shown'):
            if k in b:
                stats['faces_joined'] += sum(len(T) for _, T, _ in b[k])
                b[k] = [(u, fewer(T), rp) for u, T, rp in b[k]]
                stats['faces_joined'] -= sum(len(T) for _, T, _ in b[k])


def redraw_part(all_b, i, r, terrain, boxes):
    """One house of a block as the laser of 2025 has it: within `ring` the block gets the roof `parts` (as in plane_shell), with walls down to the
    roof beside it or to the ground, and loses what it had there. What no part covers is open ground."""
    b, at = all_b[i], r['at']
    Z = Polygon(np.array(r['ring']).reshape(-1, 2), [np.array(h).reshape(-1, 2) for h in r.get('holes', [])]).buffer(0)
    Z = Z if r.get('yard') else Z.intersection(b['fp'])          # (`yard`: a court that is no part of the outline, with a roof of the model over it)
    rest = b['fp'].difference(Z.buffer(0.02, join_style='mitre'))
    rest = shapely.union_all([q for q in polys_of(rest) if q.buffer(-0.15).area > 0.5] or [Polygon()])
    x0, z0, x1, z1 = Z.buffer(1).bounds                      # (only the houses whose outline or roof comes near)
    near = [int(k) for k in np.nonzero((boxes[:, 0] < x1) & (boxes[:, 2] > x0) & (boxes[:, 1] < z1) & (boxes[:, 3] > z0))[0]]
    others = shapely.union_all([all_b[k]['fp'] for k in near if k != i] or [Polygon()])
    over = Z.buffer(0.7, join_style='mitre').difference(shapely.union_all([rest, others]))      # (with the old eaves)
    old = np.concatenate([T for k in near for _, T, rp in drawn_roofs(all_b[k]) if len(T) and rp.intersects(Z.buffer(1))] or [np.zeros((0, 3, 3))])

    def beside(T):                                 # (a block has thousands of triangles, its house a few)
        lo, hi = T.min(axis=1), T.max(axis=1)
        return (lo[:, 0] < x1) & (hi[:, 0] > x0) & (lo[:, 2] < z1) & (hi[:, 2] > z0)
    fp, roof, walls, floor = (Polygon(), None, None, None) if not r['parts'] else plane_shell(r['parts'], at, terrain)
    edges = []                                     # the seams between it and the rest of the block
    for q in polys_of(Z):
        for c in (q.exterior, *q.interiors):
            e = shapely.line_merge(LineString(c.coords).intersection(rest.buffer(0.06, join_style='mitre')))
            for g in getattr(e, 'geoms', [e]):
                if g.geom_type == 'LineString':
                    v = np.asarray(shapely.segmentize(g.simplify(0.05), 12.0).coords)
                    edges += [(v[k], v[k + 1]) for k in range(len(v) - 1) if np.hypot(*(v[k + 1] - v[k])) > 0.3]
    ground = terrain.min_under(Z) - BURY
    inside = [(Z.buffer(0.12, join_style='mitre').difference(shapely.union_all([LineString(e).buffer(0.2, cap_style='flat') for e in edges] or [Polygon()])), 1e4)]
    seams, floors, up = [], [], []
    for a, c in edges:
        d = (c - a) / np.hypot(*(c - a))
        o, m = np.array([-d[1], d[0]]), a + (c - a) * np.array([[0.1], [0.5], [0.9]])
        o = o if not Z.contains(shapely.Point(m[1] + 0.3 * o)) else -o
        new = roof_at(roof, m - 0.3 * o) if roof is not None else np.full(3, np.nan)
        new = np.where(np.isnan(new), ground, new)
        was, by = roof_at(old, m - 0.3 * o), roof_at(old, m + 0.3 * o)
        strip = LineString([a, c]).buffer(0.2, cap_style='flat')
        seams.append((strip, float(new.min()) - 0.02))                          # the old wall below the new roof
        if not np.isnan(by).all():
            floors.append((strip, float(np.nanmin(by)) - 0.3, 'fixed'))         # the new wall below the roof beside it
            if np.nanmin(np.where(np.isnan(was), 1e4, was)) > new.min() + 0.3 and np.nanmax(by) > new.min() + 0.3:
                seams[-1] = (strip, 1e4)                                        # (one wall, not two)
                up.append(roof_walls(LineString([a + 0.01 * o, c + 0.01 * o]), old, float(new.min()) - 0.1, rest))       # the neighbour's wall above it
    for b2 in (all_b[k] for k in near):
        for k in ('roofs', 'shown', 'source'):
            for n, (u, T, rp) in enumerate(b2.get(k, [])):
                if len(T) and rp.intersects(Z) and rp.buffer(0).intersection(Z).area > 0.05:
                    m = beside(T)
                    T = [T[~m]] + clip_tris(T[m], over)
                    b2[k][n] = (u, fewer(np.concatenate(T)), rp.buffer(0).difference(over))
            if k in b2:
                b2[k] = [q for q in b2[k] if len(q[1])]
    W = b['walls'] if b['walls'] is not None else np.zeros((0, 3, 3))
    m = beside(W)
    W = np.concatenate([W[~m], cut_walls(W[m], inside + seams)[0]])
    if walls is not None:
        walls = cut_walls(walls, floors)[0] if floors else walls
        out = [roof]
        if r.get('eave'):                          # the roof goes on past the walls, each plane before its own edge
            free = fp.buffer(r['eave'], join_style='mitre').difference(shapely.union_all([rest, others, fp]).buffer(0.02))
            for q in r['parts']:
                g = Polygon(np.array(q['p']).reshape(-1, 2)).buffer(0)
                g = g.buffer(r['eave'], join_style='mitre').intersection(free).buffer(-0.05, join_style='mitre').buffer(0.05, join_style='mitre')
                free = free.difference(g)
                out += [plane_shell([dict(q, p=[v for c in v_.exterior.coords[:-1] for v in c], holes=[[v for c in h.coords[:-1] for v in c] for h in v_.interiors])], at, terrain)[1]
                        for v_ in polys_of(g) if v_.area > 0.3]
        roof = np.concatenate(out)
        b['roofs'].append((b['uuid'], roof, poly2d(roof) or fp))
        W = np.concatenate([W, walls])
    b['walls'] = np.concatenate([W] + [q for q in up if len(q)])
    m = beside(b['walls'])
    b['walls'] = np.concatenate([b['walls'][~m], fewer(b['walls'][m])])
    sky = Z.difference(fp.buffer(0.3, join_style='mitre')) if walls is not None else Z
    if sky.area > 4:
        b['fp'] = shapely.union_all([q for q in polys_of(b['fp'].difference(sky)) if q.area > 4.0])
        if b['floor'] is not None and len(b['floor']):
            F = clip_tris(b['floor'], sky)
            b['floor'] = np.concatenate(F) if F else np.zeros((0, 3, 3))


def apply_parts(all_b, terrain, stats, canopies=()):
    """laser_parts.json: houses of a block raised, rebuilt or pulled down since 2020 (laser_parts.py)."""
    heroes = hero_ids()
    boxes = np.array([shapely.total_bounds([b['fp']] + [rp for k in ('roofs', 'shown', 'source') for _, _, rp in b.get(k) or []]) for b in all_b])
    for r in json.load(open(PARTS_FILE))['parts']:
        at = shapely.Point(r['at'])
        i = r['b'] if r['b'] < len(all_b) and all_b[r['b']]['fp'].distance(at) < 3 else None
        if i is None or i in heroes:
            raise SystemExit(f"laser_parts.json: house {r['b']} does not stand at {r['at']} any more: run laser_parts.py again")
        redraw_part(all_b, i, r, terrain, boxes)
        if r.get('kind'):                          # (by hand: a house that the survey files as a canopy was drawn as a glass shed)
            all_b[i]['kind'] = r['kind']
            if canopies:
                canopies[:] = [q for q in canopies if q is not all_b[i]]
        stats['laser_parts'] += 1
        stats['laser_parts_m2'] += r['area']


def closed_shells(all_b, canopies, terrain, skip, stats):
    """swisstopo files a house with a porch, a loggia or a car deck as 'Offenes Gebaeude' (the eye hospital, schools, a hotel above Ouchy:
    34 houses). They had no collider: one rode in through walls that are drawn. With walls all round a house is solid like the others,
    a greenhouse too (w19). Ways through one stay open (process(): b['shell'])."""
    roofs = {id(c) for c in canopies}
    for bi, b in enumerate(all_b):
        if b['kind'] not in ('Offenes Gebaeude', 'Treibhaus') or b['walls'] is None or id(b) in roofs or bi in skip or b['fp'].area < TINY:
            continue
        rim = b['fp'].boundary
        strips = ground_wall_strips(b['walls'], terrain, b['fp'])
        if strips is None or rim.intersection(strips.buffer(0.4)).length < 0.8 * rim.length:
            continue
        b['shell'] = True
        if b['kind'] == 'Offenes Gebaeude':
            b['kind'] = 'Gebaeude Einzelhaus'
        stats['closed_shells'] += 1
        log('closed shell', bi, round(b['fp'].area), round(b['fp'].centroid.x), round(b['fp'].centroid.y))


LEFTOVER_MAX = 12.0   # m², collider islands smaller than this left inside a mostly opened footprint are dropped


CONCRETE_WALL = '#aaa69c'     # walls of garages under a garden
HERO_PARTS = {742, 767, 800, 814, 2667}   # blocks that stay drawn: a hero replaces a part (ctx.hiddenBuildingParts) or stands beside


def hero_ids(keys=('ids', 'id', 'hidden', 'hiddenIds', 'hide', 'building', 'buildings', 'footprint')):
    """Footprint ids hidden or referenced by hero / landmark layers (never dropped or changed here)."""
    import re
    ids = set()

    def walk(o, key=None):
        if isinstance(o, dict):
            for k, v in o.items():
                walk(v, k)
        elif isinstance(o, list):
            for v in o:
                walk(v, key)
        elif isinstance(o, int) and key in keys:
            ids.add(o)
    for f in glob.glob(os.path.join(ROOT, 'public/data/hero-*/*.json')) + glob.glob(os.path.join(ROOT, 'public/data/heroes/*.json')) \
            + glob.glob(os.path.join(ROOT, 'public/data/landmarks/*.json')):
        try:
            walk(json.load(open(f)))
        except Exception:
            pass
    metro = os.path.join(ROOT, 'public/data/metro/metro.json')      # stations drawn by the metro layer
    if os.path.exists(metro):
        m_ = json.load(open(metro))
        ids.update(int(i) for e in m_.get('entrances', []) + m_.get('stairwells', []) for i in e.get('hide') or [])
    for f in glob.glob(os.path.join(ROOT, 'src/world/hero-*/*.js')):
        for m in re.finditer(r'(?:HIDDEN_IDS|IDS)\s*=\s*\[([0-9,\s]+)\]', open(f).read()):
            ids.update(int(x) for x in m.group(1).split(',') if x.strip())
    return ids


# ----------------------------------------------------------------------------- main
def main():
    t0 = time.time()
    os.makedirs(OUT_RAW, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    terrain = Terrain()
    aerial = Aerial()
    S = prepare_cached(terrain)
    buildings, canopies, notable, all_b = S['buildings'], S['canopies'], S['notable'], S['all_b']
    osm_pass, filled, osm_b = S['osm_pass'], S['filled'], S['osm_b']
    walls_by_hand(all_b)
    process(terrain, aerial, buildings, canopies, notable, all_b, osm_b, osm_pass, filled, t0)


def as_surveyed(want):
    """{house: [the triangles of its closed solid, of its walls]} as swisstopo has them, for the houses of {uuid: house}"""
    out = {}
    for p in sorted(glob.glob(os.path.join(RAW, 'gdb', '*', '*.gdb'))) if want else ():
        for k, layer in enumerate(('Building_solid', 'Wall')):
            for a, T in read_layer(p, layer, ['UUID']):
                if a['UUID'] in want:
                    q = out.setdefault(want[a['UUID']], [None, None])
                    q[k] = T if q[k] is None else q[k]          # (the same house on two sheets)
    return out


def prepare_cached(terrain):
    """prepare() with an optional pickle cache (BLD_CACHE=1, for collider iteration only)."""
    path = os.path.join(OUT_RAW, 'prepare.pkl')
    if os.environ.get('BLD_CACHE') and os.path.exists(path):
        import pickle
        log('using cache', path)
        with open(path, 'rb') as f:
            return pickle.load(f)
    S = prepare(terrain)
    if os.environ.get('BLD_CACHE'):
        import pickle
        with open(path, 'wb') as f:
            pickle.dump(S, f, protocol=pickle.HIGHEST_PROTOCOL)
    return S


def audit_inputs(terrain):
    """What audit.py needs of a build: the footprints with their styles, the churches inside merged blocks, passages, ways."""
    S = prepare_cached(terrain)
    parts = split_styles(S['all_b'], S['notable'], S['osm_b'], defaultdict(int))
    return S['all_b'], parts, S['osm_pass'], Ways()


def prepare(terrain, laser=True, parts=True):
    """Read swissBUILDINGS3D, group walls/roofs/floors per building, attach OSM names, OSM fill."""
    sheets = sorted(glob.glob(os.path.join(RAW, 'gdb', '*', '*.gdb')))
    walls, roofs, floors = {}, {}, {}
    attrs = {}
    for p in sheets:
        for layer, store in (('Wall', walls), ('Roof', roofs), ('Floor', floors)):
            fields = ['UUID', 'OBJEKTART'] + (['DACH_MAX', 'DACH_MIN'] if layer == 'Roof' else [])
            for a, T in read_layer(p, layer, fields):
                u = a['UUID']
                if a['OBJEKTART'] in SKIP_KINDS:
                    continue
                if u in store:
                    continue  # duplicate across sheets
                store[u] = T
                attrs.setdefault(u, a)
        log('read', os.path.basename(p), len(walls), len(roofs), len(floors))

    # ---- buildings = Wall/Floor UUIDs; clip by footprint centroid
    buildings = []
    for u in set(walls) | set(floors):
        F = floors.get(u)
        W = walls.get(u)
        fp = poly2d(F) if F is not None else None
        if fp is None or fp.is_empty:
            src = roofs.get(u)
            fp = poly2d(src) if src is not None else None
        if fp is None or fp.is_empty:
            continue
        c = fp.centroid
        if not in_core(c.x, c.y):
            continue
        buildings.append({'uuid': u, 'kind': attrs[u]['OBJEKTART'], 'fp': fp, 'walls': W, 'floor': F, 'roofs': []})
    buildings.sort(key=lambda b: (round(b['fp'].centroid.y), round(b['fp'].centroid.x)))
    by_uuid = {b['uuid']: i for i, b in enumerate(buildings)}
    log('buildings in core', len(buildings))

    # ---- roofs: by UUID, else the building containing the roof centroid, else standalone canopy
    tree = shapely.STRtree([b['fp'] for b in buildings])
    canopies = []
    for u, T in roofs.items():
        rp = poly2d(T)
        if rp is None or rp.is_empty:
            continue
        c = rp.representative_point()
        if u in by_uuid:
            buildings[by_uuid[u]]['roofs'].append((u, T, rp))
            continue
        if not in_core(c.x, c.y):
            continue
        hits = tree.query(c, predicate='within')
        if len(hits):
            buildings[int(hits[0])]['roofs'].append((u, T, rp))
        else:
            canopies.append({'uuid': u, 'kind': attrs[u]['OBJEKTART'], 'fp': rp, 'roofs': [(u, T, rp)], 'walls': None, 'floor': None})
    # roofs without walls that sit high above the ground (buildings under construction, wall features
    # outside the clip) get walls extruded from the roof outline down into the terrain
    walled, roof_stats = 0, defaultdict(int)
    for whole in canopies:
        cnp = dict(whole)
        if laser and cnp['fp'].area > 400:       # (a tower filed as one roof with the lawn beside it: its own height counts, not the lawn's, w19)
            gardens.clear([cnp], clip_tris, defaultdict(int), parts=True)
        T_ = cnp['roofs'][0][1]
        c_ = cnp['fp'].centroid
        clr = float(T_[:, :, 1].min() - terrain.height(c_.x, c_.y))
        if clr > (SITE_WALL_CLR if cnp['kind'] == 'Im Bau' else CANOPY_WALL_CLR) and cnp['kind'] not in ('Flugdach', 'Offenes Gebaeude', 'Treibhaus'):
            W_, F_ = walls_from_roof(cnp['fp'], T_, terrain.min_under(cnp['fp']))
            # (their tops follow the nearest corner of the roof: along a roof with a high and a low part that was a slanted cut
            # through nine storeys at the CHUV, w19. They follow the roof itself)
            W_ = np.concatenate([roof_walls(LineString(r_.coords), T_, terrain.min_under(cnp['fp']), q_) for q_ in polys_of(cnp['fp'])
                                 for r_ in (q_.exterior, *q_.interiors)])
            if len(W_):
                whole['walls'], whole['floor'] = W_, F_
                walled += 1
    log('canopies', len(canopies), 'given walls', walled)
    join_orphan_roofs(canopies, buildings, roof_stats)
    solid_roofs(sheets, buildings + canopies, roof_stats)
    close_outline(buildings, terrain, roof_stats)

    # ---- OSM: landmarks / names / passages
    osm_b, osm_pass = osm_data()
    osm_tree = shapely.STRtree([o['poly'] for o in osm_b])
    landmark_ids = {}
    notable = []
    for b in buildings + canopies:
        b['name'] = None
        b['style'] = 'plain'
    all_b = buildings + canopies
    fps = [b['fp'] for b in all_b]
    fp_tree = shapely.STRtree(fps)
    for o in osm_b:
        t = o['tags']
        name = t.get('name')
        if not name or o['poly'].is_empty:
            continue
        hist = t.get('historic') or t.get('heritage') or t.get('amenity') == 'place_of_worship' or t.get('tourism') == 'attraction' \
            or t.get('building') in ('church', 'cathedral', 'castle', 'chapel', 'public', 'civic', 'museum', 'government')
        if not hist and not t.get('wikidata'):
            continue
        hits = fp_tree.query(o['poly'], predicate='intersects')
        best = None
        for h in hits:
            inter = fps[h].intersection(o['poly']).area
            if inter > 0.4 * min(fps[h].area, o['poly'].area) and (best is None or inter > best[1]):
                best = (h, inter)
        matched = [int(h) for h in hits if fps[h].intersection(o['poly']).area > 0.5 * fps[h].area]
        if best is not None and int(best[0]) not in matched:
            matched.append(int(best[0]))
        if not matched:
            continue
        is_star = ('Cathédrale' in name) or ('Saint-Maire' in name)
        for h in matched:
            b = all_b[h]
            b['name'] = b['name'] or name
            if is_star:
                b['style'] = 'stone'
            elif hist and b['style'] == 'plain' and (t.get('historic') or t.get('building') in ('church', 'castle', 'chapel', 'cathedral')):
                b['style'] = 'oldstone'
        c = o['poly'].centroid
        notable.append({'name': name, 'osm': o['id'], 'x': round(c.x, 1), 'z': round(c.y, 1), 'ids': matched,
                        'landmark': is_star})
    log('notable', len(notable), 'stone', sum(b['style'] == 'stone' for b in all_b))

    # ---- fill: OSM buildings missing from the 2020 swisstopo data (mostly built since), extruded
    filled = fill_from_osm(osm_b, all_b, terrain)
    all_b.extend(filled)
    log('osm fill buildings', len(filled), 'area', round(sum(b['fp'].area for b in filled)))
    for f in sorted(filled, key=lambda b: -b['fp'].area)[:25]:
        c = f['fp'].centroid
        log('   fill', f['osm'], f['kind'], f['name'], round(f['fp'].area), round(c.x), round(c.y))
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wings.json')) as f:
        wings, more = in_their_places(roof_wings(all_b, osm_b, terrain, roof_stats), json.load(f)['wings'])
    all_b.extend(wings)
    if laser and os.path.exists(LASER_FILE):
        all_b.extend(apply_laser(all_b, canopies, terrain, roof_stats))
    all_b.extend(more)
    closed_shells(all_b, canopies, terrain, hero_ids() - HERO_PARTS, roof_stats)
    if laser:
        under_the_sky(all_b, terrain, roof_stats, down=json.load(open(os.path.join(os.path.dirname(LASER_FILE), 'laser_hand.json')))['down'])
        gardens.clear(all_b, clip_tris, roof_stats)       # (w19: gardens, courts and car parks on garages and halls are ground)
        roofs_of_their_own(all_b, roof_stats)
        if parts:
            apply_parts(all_b, terrain, roof_stats, canopies)
        close_slits(all_b, terrain, roof_stats)
        if parts:
            fewer_faces(all_b, roof_stats)
    for u, (ring, _, top) in north.GALLERIES.items():       # (last: laser_2025.json and the lists by hand go by the numbers before)
        T = north.sheet(ring, top)
        canopies.append({'uuid': u, 'kind': 'Offenes Gebaeude', 'fp': Polygon(ring), 'roofs': [(u, T, Polygon(ring))], 'walls': None, 'floor': None,
                         'name': None, 'style': 'plain'})
        all_b.append(canopies[-1])
    if laser and parts:                                      # (behind everything: no number moves)
        low = new_houses(json.load(open(PARTS_FILE))['new'], terrain, roof_stats)
        canopies.extend(b for b in low if b['walls'] is None and not b.get('gone'))
        all_b.extend(low)
    log('roofs', {k: round(v) for k, v in roof_stats.items()})
    return {'buildings': buildings, 'canopies': canopies, 'notable': notable, 'all_b': all_b,
            'osm_b': osm_b, 'osm_pass': osm_pass, 'filled': filled}


def dug_in(b, fp, terrain):
    """A flat-topped structure whose top is level with the ground (< 1.2 m over it) along a fifth of its rim or more."""
    if b['walls'] is None or not len(b['walls']):
        return False
    if b['roofs']:
        n, a = tri_normals(np.concatenate([rT for (_, rT, _) in b['roofs']]))
        if (np.abs(n[:, 1]) * a).sum() < 0.985 * a.sum():
            return False
    rim = fp.buffer(1.5)
    rim = shapely.get_coordinates((rim if rim.geom_type == 'Polygon' else fp.convex_hull).exterior.segmentize(2.0))
    h = float(b['walls'][:, :, 1].max()) - terrain.height(rim[:, 0], rim[:, 1])
    return float((h < 1.2).mean()) >= 0.2 and 0.0 < float(np.median(h)) < 5.0


def street_storey(base, pitch, ground):
    """Top (m a.s.l.) of the storey that stands on the street where a facade's street lies below its ground floor by a
    storey or more, else None (= facade.js nS, "lower storeys")."""
    n = math.floor((base - ground + 0.7) / pitch)
    return base - (n - 1) * pitch if n >= 1 else None


def low_storeys(T, pid, vertical, plane_area, plane_h, terrain):
    """Planes of a single storey above the ground (set-back attics, building bridges: 2.55-3.5 m tall, >= 6 m long,
    rectangular): too low for the window rule, they stayed blank boxes (QA w13 gare-13: the bridge over Avenue de
    la Gare). -> bool per plane"""
    nP = len(plane_area)
    out = np.zeros(nP, bool)
    for p_ in np.nonzero((plane_h >= 2.0) & (plane_area >= 15))[0]:
        V = T[(pid == p_) & vertical].reshape(-1, 3)
        if not len(V):
            continue
        h = float(np.ptp(V[:, 1]))
        L = float(np.hypot(np.ptp(V[:, 0]), np.ptp(V[:, 2])))
        out[p_] = 2.55 <= h < 3.5 and L >= 6 and plane_area[p_] > 0.85 * L * h and \
            float((V[:, 1] - terrain.height(V[:, 0], V[:, 2])).min()) > 2.6
    return out


def curved_facets(T, U, pid, vertical, cand, nP):
    """Of the narrow planes `cand`: those that are facets of a curved / polygonal facade (a neighbour at 4-46 deg
    meets them at a vertical edge). -> list of plane ids"""
    if not len(cand):
        return []
    ends = {}
    for p_ in np.unique(pid[vertical]):
        m = (pid == p_) & vertical
        V, u = T[m].reshape(-1, 3), U[m].ravel()
        a, b = V[np.argmin(u)][[0, 2]], V[np.argmax(u)][[0, 2]]
        if np.hypot(*(b - a)) > 0.3:
            ends[int(p_)] = (a, b)
    out = []
    for p_ in cand:
        if int(p_) not in ends:
            continue
        a, b = ends[int(p_)]
        t = (b - a) / np.hypot(*(b - a))
        for q_, (c, d) in ends.items():
            if q_ == p_:
                continue
            w = (d - c) / np.hypot(*(d - c))
            if 0.69 < abs(float(t @ w)) < 0.9976 and min(np.hypot(*(x - y)) for x in (a, b) for y in (c, d)) < 0.2:
                out.append(int(p_))
                break
    return out


def faces_way(s, fp, ways, terrain):
    """Is the ground-floor segment s on a street: a way within 9 m, or (squares, wide pavements) within 20 m with no bank
    of more than 0.8 m in front. Same rule as shopfronts.mjs."""
    if len(ways.tree.query(s, predicate='dwithin', distance=9.0)):
        return True
    if not len(ways.tree.query(s, predicate='dwithin', distance=20.0)):
        return False
    a, b = np.array(s.coords[0]), np.array(s.coords[-1])
    m, d = (a + b) / 2, (b - a) / max(np.hypot(*(b - a)), 1e-9)
    # ... and the way is on the level of the wall, not at the foot of a terrace (Parc Olympique, w15 ouchy-07)
    w = shapely.get_coordinates(shapely.ops.nearest_points(s, ways.tree.geometries[ways.tree.nearest(s)])[1])[0]
    if abs(float(terrain.height(w[:1], w[1:])[0]) - float(terrain.height(m[:1], m[1:])[0])) > 1.2:
        return False
    n = np.array([-d[1], d[0]])
    if fp.contains(shapely.Point(*(m + n * 0.6))):
        n = -n
    p = m + n * np.array([1.0, 3.0, 5.0, 7.0])[:, None]
    g = terrain.height(p[:, 0], p[:, 1])
    return bool(g[1:].max() - g[0] <= 0.8)


def facade_attrs(T, U, pid, vertical, kinds, nP, s6, gmin, terrain, kind_win, fp, shop_tree, shops, stats, tall=False,
                 era=ERA_UNK, base_over=None, ways=None, module_k=1.0, school=False, photo=None):
    """Facade shader attributes for one building's walls.

    Returns (U, E, kinds): U in *bay units* on windowed facades (integer bays per wall: no cut windows at
    corners), E[..., 0] = v (m above the facade's street level, floor lines aligned across the building's
    facades), E[..., 1] = flags (bay width cm | F_SHOP | F_FACADE). Facades too short for one bay lose
    their windows."""
    era = np.broadcast_to(np.asarray(era), (nP,))
    dims = np.array([facade_dims(s6, tall, int(e_), school) for e_ in era]).reshape(nP, 3)
    pitch, plinth, module = dims[:, 0], dims[:, 1], dims[:, 2] * module_k
    E = np.zeros((len(T), 3, 4))
    if not vertical.any():
        return U, E, kinds, None
    L = np.zeros(nP)
    np.maximum.at(L, pid, U.max(axis=1))
    for p_, (sd_, h_) in (photo or {}).items():              # a front after a street photo (looks.py): storeys and bays as counted
        pitch[p_], plinth[p_] = street_looks.pitch(sd_), street_looks.PLINTH[int(era[p_])]
        module[p_] = street_looks.bays(L[p_], h_.get('bays') or int(L[p_] / module[p_]))
    tv = terrain.height(T[:, :, 0], T[:, :, 2])
    tmin = np.full(nP, np.inf)
    np.minimum.at(tmin, pid[vertical], tv[vertical].min(axis=1))
    ylo = np.full(nP, np.inf)
    np.minimum.at(ylo, pid[vertical], T[vertical][:, :, 1].min(axis=1))
    ground = np.isfinite(tmin) & (ylo < tmin + 1.0)          # the facade reaches the street
    b0 = float(tmin[ground].min()) if ground.any() else gmin
    tm = np.where(np.isfinite(tmin), tmin, b0)
    base = b0 + np.round((tm - b0) / pitch) * pitch          # floor lines stay aligned across facades
    # a facade along a sloping street (> 1 m of fall): the ground floor starts at its highest street point, so
    # no shop window / arch / fascia sinks under the uphill pavement (QA oldtown-w11-17); downhill the plinth
    # grows (a raised ground floor, as real buildings on Lausanne's slopes). The raised base stays on the
    # building's floor grid (the first grid line at most 0.8 m under the uphill point): unsnapped, window rows
    # stepped at the corners between a sloped facade and its neighbours (round-4 side effect)
    tmax = np.full(nP, -np.inf)
    np.maximum.at(tmax, pid[vertical], tv[vertical].max(axis=1))
    sloped = ground & np.isfinite(tmax) & (tmax - tm > 1.0)
    base_up = b0 + np.ceil((np.where(np.isfinite(tmax), tmax, b0) - 0.8 - b0) / pitch) * pitch
    base = np.where(sloped, np.maximum(base, base_up), base)
    stats['sloped_facades_raised'] += int(sloped.sum())
    if base_over is not None:
        base = np.where(np.isfinite(base_over), base_over, base)
    flags = np.full(nP, F_FACADE | (F_TALL if tall else 0), dtype=np.int64)
    flags[list(photo or ())] |= street_looks.F_LOOK
    shop_bays, beside_shop = {}, np.zeros(nP, bool)
    if kind_win == K_WALL_WIN:
        nb = np.floor(L / module)
        plane_win = np.zeros(nP, bool)
        plane_win[pid[kinds == K_WALL_WIN]] = True
        # facets of a rounded facade, narrower than one module: one bay each (whole polygonal pavilions and corner
        # turrets were blank, QA w13 oldtown-09, stfrancois-13)
        facets = curved_facets(T, U, pid, vertical, np.nonzero(plane_win & (nb < 1) & (L >= 1.9))[0], nP)
        nb[facets] = 1
        stats['curved_facets'] += len(facets)
        plane_win &= nb >= 1
        lose = (kinds == K_WALL_WIN) & ~plane_win[pid]
        kinds = np.where(lose, K_WALL, kinds)
        scale = np.where(plane_win, nb / np.maximum(L, 1e-6), 0.0)
        bay = np.where(plane_win, L / np.maximum(nb, 1), 0.0)
        flags |= np.minimum(1023, np.round(bay * 100)).astype(np.int64)
        U = np.where(plane_win[pid][:, None], U * scale[pid][:, None], U)
        stats['windowed_facades'] += int(plane_win.sum())
        # shopfronts: the street facade nearest to each shop / café inside the footprint (+ any within 3 m)
        if shop_tree is not None:
            hits = shop_tree.query(fp.buffer(2.0), predicate='intersects')
            ptop = np.full(nP, -np.inf)
            np.maximum.at(ptop, pid[vertical], T[vertical][:, :, 1].max(axis=1))
            cand = np.nonzero(ground & plane_win & (L >= 3.0) & (ptop - base > 2.6))[0]     # a low parapet is no shop
            if len(hits) and len(cand):
                segs = []
                for p_ in cand:
                    m_ = (pid == p_) & vertical
                    Vp = T[m_].reshape(-1, 3)
                    Up = U[m_].ravel()
                    a_, b_ = Vp[np.argmin(Up)], Vp[np.argmax(Up)]
                    segs.append(LineString([(a_[0], a_[2]), (b_[0], b_[2])]))
                # a shop window needs a street: a facade behind a grass bank or in a yard keeps its windows
                # (QA w13 ouchy-09)
                # ... and it is an outside wall: inside a big block the nearest plane was often the side of a higher part,
                # and the shop's street front stayed blank (Place de la Gare, Rue de Bourg)
                rim = fp.boundary.buffer(1.0)
                on = [k for k, s_ in enumerate(segs) if s_.intersection(rim).length >= 0.5 * s_.length]
                stats['shop_facades_inside_block'] += len(segs) - len(on)
                cand, segs = cand[on], [segs[k] for k in on]
                if ways is not None:
                    on = [k for k, s_ in enumerate(segs) if faces_way(s_, fp, ways, terrain)]
                    stats['shop_facades_off_street'] += len(segs) - len(on)
                    cand, segs = cand[on], [segs[k] for k in on]
                for k, on in shops.bays(fp, segs, [int(nb[p_]) for p_ in cand]).items():       # only its own bays (w19, report 27)
                    flags[cand[k]] |= F_SHOP
                    shop_bays[int(cand[k])] = on
                    stats['shop_bays'] += int(on.sum())
                for h in (hits if len(segs) else ()):
                    d = np.array([s_.distance(shop_tree.geometries[int(h)]) for s_ in segs])
                    beside_shop[cand[(d <= d.min() + 1e-6) | (d <= 3.0)]] = True
                stats['shop_buildings'] += 1
    stats['facade_planes'] += int(ground.sum())
    v = T[:, :, 1] - base[pid][:, None]
    E[:, :, 0] = np.where(vertical[:, None], v, 0.0)
    E[:, :, 1] = np.where(vertical, flags[pid], 0)[:, None]
    # facade height (top - street level), constant per facade: the shader gets the distance below the
    # eaves as H - v (eaves AO, cornice)
    top = np.full(nP, -np.inf)
    np.maximum.at(top, pid, T[:, :, 1].max(axis=1))
    top_t = top[pid]
    for p_ in np.nonzero(flags & F_SHOP)[0]:
        # a low annex in line with the shop's taller wall: its own top, or arched windows are cut by its roof (w15 gare-15)
        k_ = np.nonzero((pid == p_) & vertical)[0]
        part = edge_components(T[k_])
        for c_ in np.unique(part):
            m_ = part == c_
            u_, t_ = U[k_[m_]], float(T[k_[m_]][:, :, 1].max())
            over = (U[k_].max(axis=1) > u_.min() + 0.05) & (U[k_].min(axis=1) < u_.max() - 0.05) & (T[k_][:, :, 1].max(axis=1) > t_ + 0.05)
            if t_ < top[p_] - 1.0 and not over.any():
                top_t[k_[m_]] = t_
                stats['shop_annex_tops'] += 1
    E[:, :, 2] = np.where(vertical, np.clip(top_t - base[pid], 0, 600), 0.0)[:, None]
    info = {'base': base, 'L': L, 'flags': flags, 'pitch': pitch, 'plinth': plinth, 'ground': ground, 'top': top,
            'shop_bays': shop_bays, 'beside_shop': beside_shop}
    return U, E, kinds, info


D_BALCONY, D_AWNING, D_IRON, D_DOOR = 0, 1, 2, 3
AWNING_TOP = 3.2     # m over the pavement: the valance hangs 0.8 m lower, so one walks and rides under it (w19; it was 2.75, 1.95 m under the edge)
BALC_KINDS = ('Gebaeude Einzelhaus', 'osm:apartments', 'osm:yes', 'osm:residential')
RESIDENTIAL_GKLAS = (1110, 1121, 1122, 1130)
OSM_UTILITY = ('osm:yes', 'osm:data_center', 'osm:service', 'osm:container')   # OSM boxes that may be a terrace or plant room
USED_GKLAS = (1211, 1212, 1220, 1230, 1261, 1262, 1263, 1264, 1265)   # hotels, offices, shops, schools, hospitals
# per era: (share of street facades with balconies, detail kind, allowed bay patterns)
#   patterns 0 every bay, 1 every other bay, 2 central bays (±1); 'ends' = first + top floor only
BALC_ERA = {
    ERA_OLD: (0.12, D_IRON, (2,), 'first'),          # an occasional wrought-iron balcony on the first floor
    ERA_BELLE: (0.65, D_IRON, (0, 0, 2), 'ends'),     # balcons filants on the 1st and top floors
    ERA_INTER: (0.25, D_BALCONY, (1, 2), 'all'),
    ERA_POST: (0.60, D_BALCONY, (0, 0, 1, 2), 'all'), # cantilevered slabs, metal railings
    ERA_MOD: (0.35, D_BALCONY, (0, 1), 'all'),
    ERA_UNK: (0.35, D_BALCONY, (0, 1, 2), 'all'),
}


def roof_levels(T, x, z):
    """Heights of all roof triangles over a point."""
    a, b, c = T[:, 0, [0, 2]], T[:, 1, [0, 2]], T[:, 2, [0, 2]]
    v0, v1, v2 = b - a, c - a, np.array([x, z]) - a
    den = v0[:, 0] * v1[:, 1] - v0[:, 1] * v1[:, 0]
    ok = np.abs(den) > 1e-6
    den = np.where(ok, den, 1.0)
    u = (v2[:, 0] * v1[:, 1] - v2[:, 1] * v1[:, 0]) / den
    w = (v0[:, 0] * v2[:, 1] - v0[:, 1] * v2[:, 0]) / den
    m = ok & (u >= 0) & (w >= 0) & (u + w <= 1)
    return T[m, 0, 1] + u[m] * (T[m, 1, 1] - T[m, 0, 1]) + w[m] * (T[m, 2, 1] - T[m, 0, 1])


def house_looks(T, pid, vertical, nsum, fp):
    """{plane: HOUSE_LOOKS entry} for one building's walls."""
    out, best = {}, {}
    cen = T.mean(axis=1)[:, [0, 2]]
    size = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) + 1e-9
    for h in HOUSE_LOOKS + podiums.LOOKS + street_looks.near(fp):
        if 'at' in h:
            if fp.contains(shapely.Point(*h['at'])):
                out.update({int(p_): h for p_ in np.unique(pid[vertical])})
            continue
        a, b = np.array(h['line'][0]), np.array(h['line'][1])
        ln = LineString([a, b])
        if not len(cen) or np.hypot(*(cen - (a + b) / 2).T).min() > 12:
            continue
        d = (b - a) / np.hypot(*(b - a))
        on = shapely.distance(ln, shapely.points(cen)) < 0.8
        for p_ in np.unique(pid[vertical]):
            m = (pid == p_) & vertical
            n = nsum[p_] / max(np.linalg.norm(nsum[p_]), 1e-9)
            if abs(n @ d) >= 0.2:
                continue
            if not h.get('photo'):
                if int(p_) not in out and ln.distance(shapely.Point(*cen[m].mean(axis=0))) < 0.8:
                    out[int(p_)], best[int(p_)] = h, 9.0
                continue
            # (w28) a wall takes the photo that shows most of it, two fifths at least. By the middle of its triangles a crowd of slivers at one end of a narrow strip pulled it over to its neighbour
            part = size[m & on].sum() / size[m].sum()
            if part > max(0.4, best.get(int(p_), 0.0) + 0.02):
                out[int(p_)], best[int(p_)] = h, part
    return out


def split_walls_at(T, pid, level, arrays):
    """Cut the wall triangles of the planes in `level` {plane: y} at that height. Returns (T, pid, arrays, below)."""
    idx, W = [], []
    for k in range(len(T)):
        y = level.get(int(pid[k]))
        v = T[k, :, 1]
        if y is None or v.max() <= y + 0.02 or v.min() >= y - 0.02:
            idx.append(k)
            W.append(np.eye(3))
            continue
        for sgn in (1, -1):
            poly = []
            for i in range(3):
                j = (i + 1) % 3
                a, b = sgn * (v[i] - y), sgn * (v[j] - y)
                if a >= 0:
                    poly.append(np.eye(3)[i])
                if a * b < 0:
                    poly.append(np.eye(3)[i] * (b / (b - a)) + np.eye(3)[j] * (a / (a - b)))
            for i in range(1, len(poly) - 1):
                idx.append(k)
                W.append(np.array([poly[0], poly[i], poly[i + 1]]))
    idx, W = np.array(idx), np.array(W)
    # per-vertex arrays are interpolated, per-triangle ones copied
    lerp = lambda A: np.einsum('kij,kj...->ki...', W, A[idx])
    T2 = lerp(T)
    out = [lerp(A) if A.ndim > 1 and A.shape[1] == 3 and vtx else A[idx] for A, vtx in arrays]
    pid2 = pid[idx]
    lv = np.array([level.get(int(p_), -1e9) for p_ in pid2])
    return T2, pid2, out, T2[:, :, 1].mean(axis=1) < lv


def stair_roofs():
    """Roofs of the covered stairs of the market (w19, pipeline/heroes/escaliers.json) as triangles: no awning sticks through them."""
    with open(os.path.join(ROOT, 'pipeline', 'heroes', 'escaliers.json')) as f:
        rows = [r['rows'] for r in json.load(f)['roofs']]
    return np.array([t for R in rows for a, b in zip(R, R[1:]) for l0, r0, l1, r1 in [((a[0], a[4], a[1]), (a[2], a[4], a[3]), (b[0], b[4], b[1]), (b[2], b[4], b[3]))]
                     for t in ((l0, r0, r1), (l0, r1, l1))])


STAIR_ROOFS = stair_roofs()


def facade_details(T, Um, pid, vertical, kinds, info, tan, nsum, u0, fp, b, seed, stats, era=ERA_UNK, gklas=0,
                   terrain=None, roofT=None, looks=None, bare=None, school=None):
    """Balconies (residential blocks, by era, hashed) and awnings (shopfronts) for one building's facades.
    Returns [(kind, variant, x, y, z, angle, width)] with angle = heading of the outward normal."""
    out, codes = [], {}
    if np.all(np.isin(np.asarray(era), (ERA_SMALL, ERA_GARAGE))):
        return out, codes
    residential = b.get('style') == 'plain' and (b.get('kind') in BALC_KINDS or gklas in RESIDENTIAL_GKLAS)
    shops_only = not residential
    if b.get('style') != 'plain':
        return out, codes
    nP = len(info['L'])
    era = np.broadcast_to(np.asarray(era), (nP,))
    for p_ in range(nP):
        m = (pid == p_) & vertical & (kinds == K_WALL_WIN)
        if not m.any():
            continue
        share, dkind, patterns, floors = BALC_ERA.get(int(era[p_]), BALC_ERA[ERA_UNK])
        pitch, plinth = float(info['pitch'][p_]), float(info['plinth'][p_])
        era_p = int(era[p_])
        bay = (info['flags'][p_] & 1023) / 100.0
        L = info['L'][p_]
        known = (looks or {}).get(p_)                   # a known house has the awnings of its photo, one over a third of the shop windows elsewhere has none
        if bay <= 0 or (L < 6 and not (known and known.get('awnings'))):
            continue
        nb = int(round(L / bay))
        nrm = nsum[p_] / max(np.linalg.norm(nsum[p_]), 1e-9)
        t = tan[p_]
        Tp = T[m]
        Up = Um[m]
        # a point on the facade line where u = 0
        v0 = Tp[0, 0]
        o = np.array([v0[0], v0[2]]) - t * Up[0, 0]
        mid = o + t * (L / 2)
        if fp.contains(shapely.Point(*(mid + nrm * 0.6))):   # make the normal point outwards
            nrm = -nrm
        ang = math.atan2(nrm[0], -nrm[1])                     # heading convention: dir = (sin h, -cos h)
        # facade outline in (u, y) to test that a balcony / awning sits on the wall
        try:
            poly = shapely.union_all([Polygon(np.column_stack([Up[k], Tp[k, :, 1]])).buffer(0.01) for k in range(len(Tp))])
        except Exception:
            continue
        base = info['base'][p_]
        hsh = h32(f'{seed}:{p_}:d')
        if (info['flags'][p_] & F_SHOP) and info['ground'][p_]:
            hung = street_looks.awnings(known, o, t, L) if known else [((k + 0.5) * bay, bay - 0.35, hsh % 6) for k in range(nb)
                                                                    if h32(f'{hsh}:{k}') & 3 and info['shop_bays'][p_][k]]
            for uc, wide, colour in hung:
                y = base + plinth - 0.55
                if terrain is not None:
                    # on a slope the awning follows the street, not the building base: its top stays AWNING_TOP over
                    # the highest ground under its span (1.4 m out, = the signs layer's rule); dropped when that
                    # pushes it past the first-floor windows (QA w9 slopes)
                    sp = np.array([o + t * (uc + s_ * (wide / 2 - 0.02)) + nrm * d_ for s_ in np.linspace(-1, 1, max(3, 1 + 2 * round(wide / 3))) for d_ in (0.3, 1.4)])
                    gmax = float(terrain.height(sp[:, 0], sp[:, 1]).max())
                    # a street one or more storeys lower: over the shop windows of that storey, or none
                    # (awnings on the second floor, w15 oldtown-18, slopes-13)
                    ceil_ = street_storey(base, pitch, gmax)
                    if ceil_ is not None:
                        y = ceil_ - 0.1
                        if known:                       # (w28: it hangs there on the photo, so with room for people below it, up to the sills of the first floor)
                            y = max(y, min(gmax + 3.22, ceil_ + 1.15))
                        if y < gmax + 2.5:
                            stats['awnings_dropped_low_storey'] += 1
                            continue
                    y = max(y, gmax + AWNING_TOP if ceil_ is None else y)
                    # past the first-floor windows, or two storeys over the pavement (shop windows on a high plinth, w15 slopes-13).
                    # (w28: one that hangs there on the photo may cover the sills of the first floor)
                    top = base + plinth + (1.35 if known else 0.8)
                    if known and ceil_ is None and y > top >= gmax + 2.6:
                        y = top
                    if y > top or y > gmax + 5.0:
                        stats['awnings_dropped_slope'] += 1
                        continue
                if poly.contains(shapely.box(uc - wide / 2 + 0.02, y - 0.3, uc + wide / 2 - 0.02, y + 0.2)):
                    q = entrances.on_front(Tp, Up, nrm, (uc, uc - 0.4 * wide, uc + 0.4 * wide), y - 0.15, o + t * uc) + nrm * 0.02
                    if roofT is not None:
                        # no awning through or right under a canopy (QA w13 flon-05, slopes-20)
                        ry = np.concatenate([roof_levels(roofT, *(q + nrm * d_ + t * s_)) for d_ in (0.5, 1.2)
                                             for s_ in np.linspace(-0.4 * wide, 0.4 * wide, max(2, round(wide / 1.8)))])
                        if ((ry > y - 1.3) & (ry < y + (0.25 if known else 1.2))).any():        # (w28: under the canopy of Avenue Gabriel-de-Rumine 3 there is one)
                            stats['awnings_dropped_canopy'] += 1
                            continue
                    out.append((D_AWNING, colour, q[0], y, q[1], ang, wide))
                    stats['awnings'] += 1
        # (street doors: entrances.py)
        if school is not None:      # (w19) one wide entrance, on the front towards its street: nearest the middle, two leaves
            known = civic.ENTRANCE.get(school['name'])
            for k in range(nb if terrain is not None and (info['ground'][p_] or known) and bay >= 2.4 and nb >= 3 else 0):
                q = o + t * (k + 0.5) * bay
                gq = terrain.height(*np.array([q + nrm * 0.5 + t * s_ for s_ in (-1.2, 0.0, 1.2)]).T)
                y, gf = float(gq.min()) - 0.04, float(terrain.height(*(q + nrm * 2.5).reshape(2, 1))[0])
                lo_, over = (base, base + plinth) if y > base - 0.8 else (base - pitch, base)      # the storey at the door: a front on a slope begins one lower
                if abs(gf - float(gq.mean())) > 0.9 or np.ptp(gq) > 0.6 or not lo_ - 0.8 < y < over - 2.6 or \
                        not poly.contains(shapely.box((k + 0.5) * bay - 1.3, y + 0.1, (k + 0.5) * bay + 1.3, y + 2.5)):
                    continue
                far = min((g.distance(shapely.Point(q + nrm)) for g in school['ways']), default=0.0)
                score = min(L, 25.0) - far - abs(k + 0.5 - nb / 2) * bay
                if known:
                    score = -math.dist(q, known)
                if score > school.get('score', -60.0):
                    school.update(score=score, plane=p_, bay=k if over > base else -1, door=[(q + t * s_ + nrm * 0.01, y, ang) for s_ in (-0.64, 0.64)],
                                  sign=[round(float(q[0] + nrm[0] * 0.02), 2), round(float(q[1] + nrm[1] * 0.02), 2), round(math.degrees(ang), 1),
                                        round(float(over + 0.3), 2), round(0.85 * float(L), 1)])
            stats['fronts_without_balconies'] += 1
            continue
        if L < 6:
            continue
        if bare is not None and bare[p_]:                              # (no balconies of flats on a school or an office)
            stats['fronts_without_balconies'] += 1
            continue
        look = (looks or {}).get(p_)
        if look:
            if look['balcony'] is None:
                continue
            pattern, floors, dkind = look['balcony'][0], look['balcony'][1], D_IRON
        # balconies: a share of the street facades per era; per facade a bay pattern
        elif shops_only or (hsh % 100) >= share * 100 or not info['ground'][p_] or info['beside_shop'][p_]:
            continue
        else:
            pattern = patterns[(hsh >> 8) % len(patterns)]
        par = (hsh >> 12) % 2
        # upper floors that fit under the eaves
        fl = []
        for f in range(1, 16):
            y = base + plinth + (f - 1) * pitch      # slab top = floor level of upper floor f
            if y + 2.6 > Tp[:, :, 1].max() - 0.8:
                break
            fl.append((f, y))
        if not fl:
            continue
        if floors == 'first':
            fl = fl[:1]
        elif floors == 'ends':
            fl = [fl[0]] + ([fl[-1]] if len(fl) > 2 else [])
        n0 = len(out)
        for f, y in fl:
            for k in range(nb):
                if pattern == 1 and k % 2 != par:
                    continue
                if pattern == 2 and abs(k - (nb - 1) / 2) > 1.0:
                    continue
                uc = (k + 0.5) * bay
                w = bay - (0.02 if dkind == D_IRON and pattern == 0 else 0.3)
                if not poly.contains(shapely.box(uc - w / 2, y - 0.3, uc + w / 2, y + 2.6)):
                    continue
                q = entrances.on_front(Tp, Up, nrm, (uc, uc - 0.4 * w, uc + 0.4 * w), y + 0.1, o + t * uc)
                if terrain is not None:
                    # head room under the balcony slab (also over a footpath climbing along the wall)
                    sp = np.array([q + t * s_ * w / 2 + nrm * d_ for s_ in (-1, 0, 1) for d_ in (0.2, 1.2)])
                    if y - 0.2 - float(terrain.height(sp[:, 0], sp[:, 1]).max()) < 2.4:
                        stats['balconies_dropped_low'] += 1
                        continue
                var = (hsh >> 4) % 4 + (4 if era_p == ERA_MOD else 0)
                out.append((dkind, var, q[0], y, q[1], ang, w))
                stats['balconies' if dkind == D_BALCONY else 'iron_balconies'] += 1
        if len(out) > n0:
            # ext.w for the shader: bits 0-1 pattern + 1, bit 2 parity, bits 3-10 bay count (central bays) or a house door's bay + 1, bits 11-14 top
            # balcony floor (1-based), bit 15: only the first and the top balcony floor have balconies
            fmax = max(1, min(15, int(round((max(d_[3] for d_ in out[n0:]) - (base + plinth)) / pitch)) + 1))
            codes[p_] = (pattern + 1) | (par << 2) | ((min(nb, 255) if pattern == 2 else 0) << 3) | (fmax << 11) | \
                ((1 << 15) if floors in ('ends', 'first') else 0)
    return out, codes


def drop_details_under_bridges(details):
    """Balconies / awnings on walls that a bridge deck runs along or over (Pont Bessières, Grand-Pont): they
    read as floating next to / under the deck. Decks: public/data/roads/bridges.json structures[].stations
    (x, z, y, u0, u1 per station; u = signed offsets of the deck edges)."""
    p = os.path.join(ROOT, 'public/data/roads/bridges.json')
    if not os.path.exists(p):
        return details
    segs = []
    for st in json.load(open(p)).get('structures', []):
        a = np.array(st.get('stations') or [], float).reshape(-1, 5)
        if len(a) < 2:
            continue
        half = float(np.abs(a[:, 3:5]).max())
        line = LineString(a[:, :2])
        segs.append((line.buffer(half + 1.5), line, a))
    if not segs:
        return details
    out, dropped = [], 0
    for d_ in details:
        x, y, z = d_[2], d_[3], d_[4]
        pt = shapely.Point(x, z)
        hit = False
        for poly, line, a in segs:
            if poly.contains(pt):
                k = int(np.argmin(np.hypot(a[:, 0] - x, a[:, 1] - z)))
                if y < a[k, 2] + 1.0:
                    hit = True
                    break
        if hit:
            dropped += 1
        else:
            out.append(d_)
    log('details dropped under / along bridge decks', dropped)
    return out


def write_details(details):
    """public/data/buildings/details.bin.gz: 'CMD1', u32 n, n × (f32 x, y, z, angle, width, u8 kind, u8 variant,
    u16 building id + 1 (footprint id of footprints.bin.gz; 0 = none) — used to hide replaced buildings)."""
    buf = bytearray(b'CMD1') + struct.pack('<I', len(details))
    for (k, var, x, y, z, a, w, bi) in details:
        buf += struct.pack('<fffffBBH', x, y, z, a, w, k, var, min(65535, bi + 1))
    with open(os.path.join(OUT, 'details.bin.gz'), 'wb') as f:
        f.write(gzip.compress(bytes(buf), compresslevel=9, mtime=0))


def edge_components(T):
    """Edge-connected components of a triangle soup -> component id per triangle."""
    q = np.round(T * 20).astype(np.int64)
    n = len(T)
    par = np.arange(n)

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    seen = {}
    for t in range(n):
        for k in range(3):
            a, b_ = tuple(q[t, k]), tuple(q[t, (k + 1) % 3])
            e = (a, b_) if a < b_ else (b_, a)
            if e in seen:
                ra, rb = find(t), find(seen[e])
                if ra != rb:
                    par[ra] = rb
            else:
                seen[e] = t
    return np.array([find(t) for t in range(n)])


def roof_skirts(T, fp, terrain, wall_top=None, fascia=0.2):
    """Floating roof edges get a skirt (QA w9 floating slabs: gare-01 = building 1216, walls to +11 m, its
    roof at +22 m). One rule for every roof:
      - a building with walls: an open roof edge more than 0.5 m above the highest wall of the building cannot
        rest on any wall; over the footprint a wall drops from it to the terrain, within 4 m outside it down to
        the wall top, further out a 1 m fascia;
      - a roof-only canopy (wall_top None): every open edge gets a fascia `fascia` m deep, so the slab
        reads as a slab with a thickness and not as a paper sheet (its posts come from canopy_posts), and an
        underside `fascia` m below the roof, facing down (the material is single-sided: from below a bare roof
        sheet was invisible / paper-thin, QA w10).
    Returns (n, 3, 3) triangles."""
    if not len(T):
        return np.zeros((0, 3, 3))
    q = np.round(T * 20).astype(np.int64)
    cnt = {}
    for t in range(len(T)):
        for k in range(3):
            a, b_ = tuple(q[t, k]), tuple(q[t, (k + 1) % 3])
            e = (a, b_) if a < b_ else (b_, a)
            cnt[e] = cnt.get(e, 0) + 1
    out = []
    inner = fp.buffer(0.3)
    for (a, b_), c in cnt.items():
        if c != 1:
            continue
        A, B = np.array(a) / 20.0, np.array(b_) / 20.0
        if np.hypot(*(A - B)[[0, 2]]) < 0.05:
            continue
        if wall_top is not None:
            if min(A[1], B[1]) < wall_top + 0.5:
                continue
            m = (A + B) / 2
            pm = shapely.Point(m[0], m[2])
            if inner.contains(pm):
                ya, yb = terrain.height(np.array([A[0], B[0]]), np.array([A[2], B[2]])) - 0.5
            elif fp.distance(pm) < 4.0:
                ya = yb = wall_top - 0.3      # an overhang just past the walls: close the gap down to them
            else:
                ya, yb = A[1] - 1.0, B[1] - 1.0
        else:
            ya, yb = A[1] - fascia, B[1] - fascia
        A2, B2 = np.array([A[0], ya, A[2]]), np.array([B[0], yb, B[2]])
        out += [[A, B, B2], [A, B2, A2]]
    if wall_top is None:
        U_ = T.copy()
        U_[:, :, 1] -= fascia
        n_ = np.cross(U_[:, 1] - U_[:, 0], U_[:, 2] - U_[:, 0])
        up = n_[:, 1] > 0
        U_[up] = U_[up][:, [0, 2, 1]]          # wound to face down
        out += list(U_)
    return np.asarray(out, dtype=np.float64).reshape(-1, 3, 3)


def roof_wall_gaps(R, W, fp, min_gap=1.0, reach=1.2, storey=3.0, deep=2.8):
    """Open roof edges (eaves) that float above the LOD2 wall right under them (QA ouchy-w12-01: footprint
    2500's walls stop at +11.8 m, its hipped roof starts at +13.3..14.1 m, sky through the band; only 13 cm
    sliver triangles reach the eave, so the building-wide wall top looked closed). The local wall top is
    the highest wall triangle (> 0.5 m tall) within `reach` of the edge midpoint. Returns
    [(A, B, length, gap, local_top)] for edges near the footprint whose lower end is more than `min_gap`
    above it. (w15) A gap of more than a `storey` means that wall is a plinth or a low wing, and the facade itself stands
    further back under the eaves: walls up to `deep` away count then (840, Avenue de Tivoli: blank sheets 23 m high hung
    1.3 m in front of its windows)."""
    if R is None or not len(R) or W is None or not len(W):
        return []
    q = np.round(R * 20).astype(np.int64)
    cnt = {}
    for t in range(len(R)):
        for k in range(3):
            a, b_ = tuple(q[t, k]), tuple(q[t, (k + 1) % 3])
            e = (a, b_) if a < b_ else (b_, a)
            cnt[e] = cnt.get(e, 0) + 1
    n_, a_ = tri_normals(W)
    hgt = W[:, :, 1].max(axis=1) - W[:, :, 1].min(axis=1)
    sel = (np.abs(n_[:, 1]) < 0.3) & (a_ > 1e-3) & (hgt > 0.5)
    if not sel.any():
        return []
    Ws = W[sel]
    segs = []
    for t in Ws:
        xz = t[:, [0, 2]]
        d = [np.hypot(*(xz[i] - xz[j])) for i, j in ((0, 1), (1, 2), (2, 0))]
        i, j = [(0, 1), (1, 2), (2, 0)][int(np.argmax(d))]
        segs.append(LineString([xz[i], xz[j]]) if max(d) > 0.05 else shapely.Point(xz[0]))
    tops = Ws[:, :, 1].max(axis=1)
    tree = shapely.STRtree(segs)
    near = fp.buffer(1.5)
    out = []
    for (a, b_), c in cnt.items():
        if c != 1:
            continue
        A, B = np.array(a) / 20.0, np.array(b_) / 20.0
        L = float(np.hypot(*(A - B)[[0, 2]]))
        if L < 0.3:
            continue
        pm = shapely.Point((A[0] + B[0]) / 2, (A[2] + B[2]) / 2)
        if not near.contains(pm):
            continue
        hits = tree.query(pm.buffer(reach))
        hits = [int(h) for h in hits if segs[int(h)].distance(pm) < reach]
        if not hits:
            continue
        top = float(tops[hits].max())
        gap = min(A[1], B[1]) - top
        if gap > storey:
            top = max(top, float(tops[[int(h) for h in tree.query(pm.buffer(deep)) if segs[int(h)].distance(pm) < deep]].max()))
            gap = min(A[1], B[1]) - top
        if gap > min_gap:
            out.append((A, B, L, gap, top))
    return out


def floor_skirts(E, roofT, W, step=1.0):
    """Upper LOD2 parts whose floor hangs over a lower roof of the same building with nothing between them
    (QA w11 gare-w11-08: a beige upper block floating 8 m above its own lower wing, Boulevard de Grancy).
    Along each open edge of the elevated floor `E`, where the own roof directly below (sampled 0.4 m inside
    the edge) is more than 1 m under the floor and no LOD2 wall already spans the gap there, a wall drops
    from the floor to that roof. Edges over the terrain (real cantilevers, arcades, building bridges) are
    left alone: the rider can be under those. Returns (n, 3, 3) triangles."""
    if E is None or not len(E) or roofT is None or not len(roofT):
        return np.zeros((0, 3, 3))
    q = np.round(E * 20).astype(np.int64)
    cnt = {}
    for t in range(len(E)):
        for k in range(3):
            a, b_ = tuple(q[t, k]), tuple(q[t, (k + 1) % 3])
            e = (a, b_) if a < b_ else (b_, a)
            cnt[e] = cnt.get(e, 0) + 1
    ep = poly2d(E)
    if ep is None or ep.is_empty:
        return np.zeros((0, 3, 3))
    R = roofT
    r0, r1, r2 = R[:, 0, [0, 2]], R[:, 1, [0, 2]], R[:, 2, [0, 2]]
    d00 = r1 - r0
    d11 = r2 - r0
    den = d00[:, 0] * d11[:, 1] - d00[:, 1] * d11[:, 0]
    okR = np.abs(den) > 1e-6
    # existing wall pieces as (segment, ymin, ymax)
    wsegs = []
    if W is not None and len(W):
        n_, a_ = tri_normals(W)
        for t in W[(np.abs(n_[:, 1]) < 0.3) & (a_ > 1e-3)]:
            xz = t[:, [0, 2]]
            d = [np.hypot(*(xz[i] - xz[j])) for i, j in ((0, 1), (1, 2), (2, 0))]
            i, j = [(0, 1), (1, 2), (2, 0)][int(np.argmax(d))]
            wsegs.append((LineString([xz[i], xz[j]]), float(t[:, 1].min()), float(t[:, 1].max())))
    wtree = shapely.STRtree([s for s, _, _ in wsegs]) if wsegs else None

    def roof_below(x, z, ytop):
        v = np.array([x, z]) - r0
        u = np.where(okR, (v[:, 0] * d11[:, 1] - v[:, 1] * d11[:, 0]) / np.where(okR, den, 1), -1)
        w = np.where(okR, (d00[:, 0] * v[:, 1] - d00[:, 1] * v[:, 0]) / np.where(okR, den, 1), -1)
        inside = (u >= -1e-3) & (w >= -1e-3) & (u + w <= 1 + 1e-3)
        if not inside.any():
            return None
        y = R[inside, 0, 1] + u[inside] * (R[inside, 1, 1] - R[inside, 0, 1]) + w[inside] * (R[inside, 2, 1] - R[inside, 0, 1])
        y = y[y < ytop - 0.3]
        return float(y.max()) if len(y) else None

    def walled(p, ylo, yhi):
        if wtree is None:
            return False
        mid = 0.5 * (ylo + yhi)
        for h in wtree.query(p.buffer(0.25)):
            s, lo, hi = wsegs[int(h)]
            if s.distance(p) < 0.25 and lo < mid < hi:
                return True
        return False

    out = []
    for (a, b_), c in cnt.items():
        if c != 1:
            continue
        A, B = np.array(a) / 20.0, np.array(b_) / 20.0
        L = float(np.hypot(*(A - B)[[0, 2]]))
        if L < 0.3:
            continue
        k = max(1, int(round(L / step)))
        dxz = (B - A)[[0, 2]] / L
        nrm = np.array([-dxz[1], dxz[0]])
        mid = (A + B)[[0, 2]] / 2
        if not ep.contains(shapely.Point(*(mid + 0.4 * nrm))):
            nrm = -nrm
        for i in range(k):
            P0, P1 = A + (B - A) * (i / k), A + (B - A) * ((i + 1) / k)
            pm = (P0 + P1)[[0, 2]] / 2
            ytop = 0.5 * (P0[1] + P1[1])
            s_ = pm + 0.4 * nrm
            yr = roof_below(s_[0], s_[1], ytop)
            if yr is None or ytop - yr < 1.0:
                continue
            if walled(shapely.Point(*pm), yr, ytop):
                continue
            Q0 = np.array([P0[0], yr - 0.1, P0[2]])
            Q1 = np.array([P1[0], yr - 0.1, P1[2]])
            out += [[P0, P1, Q1], [P0, Q1, Q0]]
    return np.asarray(out, dtype=np.float64).reshape(-1, 3, 3)


LOW_ROOF = 3.2       # m, a roof lower than this over the ground: a terrace / covered yard, not a house
EAVE_MAX = 1.2       # m, eaves reach at most this far past the walls
GAP_STOREY = 2.6     # m, a gap under an eave from here on is closed as a facade (windows), below as a plaster band


def gap_panels(gaps, fp):
    """Upright panels from open eaves down to the wall tops under them (roof_wall_gaps), facing out. (n, 3, 3)"""
    out = []
    for (A, B, L, _, top) in gaps:
        A2, B2 = np.array([A[0], top - 0.1, A[2]]), np.array([B[0], top - 0.1, B[2]])
        n = np.cross(B - A, B2 - A)
        n = n[[0, 2]] / max(np.hypot(n[0], n[2]), 1e-9)
        m = (A + B)[[0, 2]] / 2
        inward = fp.contains(shapely.Point(*(m + 0.6 * n))) and not fp.contains(shapely.Point(*(m - 0.6 * n)))
        out += [[A, B2, B], [A, A2, B2]] if inward else [[A, B, B2], [A, B2, A2]]
    return np.asarray(out, dtype=np.float64).reshape(-1, 3, 3)


def tall_skirts(Sk, fp):
    """(panels at least a storey high, facing out; the rest) of roof_skirts, whose triangles come in pairs per edge."""
    Q = np.asarray(Sk, dtype=np.float64).reshape(-1, 2, 3, 3)
    tall = np.ptp(Q[:, :, :, 1], axis=(1, 2)) >= GAP_STOREY if len(Q) else np.zeros(0, bool)
    out = []
    for q in Q[tall]:
        (A, B, B2), A2 = q[0], q[1][2]
        n = np.cross(B - A, B2 - A)
        n = n[[0, 2]] / max(np.hypot(n[0], n[2]), 1e-9)
        m = (A + B)[[0, 2]] / 2
        inward = fp.contains(shapely.Point(*(m + 0.6 * n))) and not fp.contains(shapely.Point(*(m - 0.6 * n)))
        out += [[A, B2, B], [A, A2, B2]] if inward else [[A, B, B2], [A, B2, A2]]
    return np.asarray(out, dtype=np.float64).reshape(-1, 3, 3), Q[~tall].reshape(-1, 3, 3)


def sheet_u(T, U, E, C, c):
    """(w15) Upright faces the pipeline adds itself (skirts, eave gaps, linings) had no coordinate along the wall: the plaster
    was drawn out into level stripes over 240 000 m2. Metres along the face, the same for all faces of one plane."""
    kind = np.asarray(C[:, 3]).astype(np.int64) >> 6
    n, a = tri_normals(T)
    m = ((kind == K_WALL) | (kind == K_STONE)) & (np.abs(n[:, 1]) < 0.3) & (a > 1e-6) & (E == 0).all(axis=(1, 2)) & (U == 0).all(axis=1)
    if m.any():
        t = np.stack([-n[m, 2], n[m, 0]], axis=1)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        t = np.round(np.where((t[:, :1] < -1e-3) | ((np.abs(t[:, :1]) <= 1e-3) & (t[:, 1:] < 0)), -t, t), 2)   # one direction per plane
        d = (T[m][:, :, 0] - c.x) * t[:, :1] + (T[m][:, :, 2] - c.y) * t[:, 1:]
        U[m] = np.clip(d + 200.0, 0, 600)
    return int(m.sum())


def point_tri_dist(P, T):
    """Smallest distance from any of the points P to any of the triangles T."""
    a, ab, ac = T[:, 0], T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    best = np.inf
    n = np.cross(ab, ac)
    nn = np.maximum((n * n).sum(1), 1e-12)
    for p in P:
        ap = p - a
        w = (np.cross(ab, ap) * n).sum(1) / nn
        v = (np.cross(ap, ac) * n).sum(1) / nn
        ins = (v >= 0) & (w >= 0) & (v + w <= 1)
        if ins.any():
            best = min(best, float((np.abs((ap * n).sum(1)) / np.sqrt(nn))[ins].min()))
        for i, j in ((0, 1), (1, 2), (2, 0)):
            e = T[:, j] - T[:, i]
            s_ = np.clip(((p - T[:, i]) * e).sum(1) / np.maximum((e * e).sum(1), 1e-12), 0, 1)
            best = min(best, float(np.linalg.norm(p - T[:, i] - s_[:, None] * e, axis=1).min()))
    return best


def eave_strips(roofs, walls, fp):
    """Eaves of a lower part that LOD2 draws on in front of a taller wall: a thin strip across its windows (QA w13
    slopes-18). Every 0.5 m along the outline the wall's top is compared with the roof just outside it.
    Returns {roof index: (triangle indices, area to remove)}."""
    pts, nrm = [], []
    for q in polys_of(fp):
        for r in [q.exterior] + list(q.interiors):
            c = np.asarray(r.coords)
            for a, b in zip(c[:-1], c[1:]):
                l = np.hypot(*(b - a))
                if l < 1.5:
                    continue
                t = (np.arange(int(l / 0.5)) + 0.5) * 0.5 / l
                pts.append(a + (b - a) * t[:, None])
                nrm.append(np.repeat([[-(b - a)[1] / l, (b - a)[0] / l]], len(t), axis=0))
    if not pts:
        return {}
    P, N = np.concatenate(pts), np.concatenate(nrm)
    ins = shapely.contains_xy(fp, *(P + N * 0.1).T)
    N[ins] *= -1
    # height of the wall over each point
    nw, aw = tri_normals(walls)
    W = walls[(np.abs(nw[:, 1]) < 0.3) & (aw > 0.05)]
    top = np.full(len(P), -np.inf)
    if not len(W):
        return {}
    pt, wi = shapely.STRtree(shapely.points(P)).query(shapely.linestrings(W[:, [0, 1, 2, 0]][:, :, [0, 2]]), predicate='dwithin', distance=0.25)[::-1]
    for i, j in ((0, 1), (1, 2), (2, 0)):
        a, b = W[wi, i], W[wi, j]
        d = (b - a)[:, [0, 2]]
        l2 = (d * d).sum(1)
        t = ((P[pt] - a[:, [0, 2]]) * d).sum(1) / np.maximum(l2, 1e-9)
        ok = (t >= -0.02) & (t <= 1.02) & (l2 > 1e-4)
        np.maximum.at(top, pt[ok], (a[:, 1] + (b - a)[:, 1] * np.clip(t, 0, 1))[ok])
    out = {}
    q0, q1 = shapely.points(P + N * 0.12), shapely.points(P + N * 1.0)
    for ri, (_, T, _) in enumerate(roofs):
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        flat = np.nonzero(np.abs(n[:, 1]) > 0.2 * np.linalg.norm(n, axis=1))[0]
        if not len(flat):
            continue
        tree = shapely.STRtree(shapely.polygons(T[flat][:, :, [0, 2]]))
        def heights(q):
            p, k = tree.query(q, predicate='intersects')
            k, c = flat[k], shapely.get_coordinates(q)[p]
            return p, k, T[k, 0, 1] - (n[k, 0] * (c[:, 0] - T[k, 0, 0]) + n[k, 2] * (c[:, 1] - T[k, 0, 2])) / n[k, 1]

        p_, k_, y = heights(q0)
        # the same roof goes on 1 m out: a canopy, not an eave (w19: at its height; the slab at the ground is another one)
        far = defaultdict(list)
        for i, h in zip(*heights(q1)[::2]):
            far[i].append(h)
        deep = np.array([any(abs(h - v) < 0.9 for h in far.get(i, ())) for i, v in zip(p_, y)], bool)
        hit = (top[p_] > y + 1.6) & np.isfinite(top[p_]) & ~deep
        if hit.sum() < 3:
            continue
        run = shapely.union_all(shapely.linestrings(np.stack([P[p_[hit]] + N[p_[hit]] * 0.03, P[p_[hit]] + N[p_[hit]] * 1.3], axis=1)).tolist())
        area = run.buffer(0.27, cap_style='flat').buffer(0.02)
        area = shapely.union_all([z for z in polys_of(area) if z.area > 1.5])
        if not area.is_empty:
            out[ri] = (np.unique(k_[hit]), area.difference(fp.buffer(0.02)))
    return out


def inner_strips(roofs, walls):
    """The same in front of the inner walls (a tall part behind a low corner wing, Avenue de Florimont, QA 49): eaves less than
    1 m wide on a wall that goes on above and below, with no wall of their own under them (that would be a ledge)."""
    nw, aw = tri_normals(walls)
    W = walls[(np.abs(nw[:, 1]) < 0.3) & (aw > 0.05)]
    if len(W) < 8:
        return {}
    lo, hi, cut = W[:, :, 1].min(1), W[:, :, 1].max(1), {}
    level = lambda y: cut.get(round(y, 2)) or cut.setdefault(round(y, 2), slits.Level(W, lo, hi, y))  # noqa: E731
    sheets = []
    for ri, (_, T, _) in enumerate(roofs):
        n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
        f = np.flatnonzero(np.abs(n[:, 1]) > 0.2 * np.linalg.norm(n, axis=1))
        if len(f):
            sheets.append((ri, T, n, f, shapely.STRtree(shapely.polygons(T[f][:, :, [0, 2]]))))

    def heights(sheet, q):
        _, T, n, f, tree = sheet
        p, k = tree.query(shapely.points(q), predicate='intersects')
        k = f[k]
        return p, k, T[k, 0, 1] - (n[k, 0] * (q[p, 0] - T[k, 0, 0]) + n[k, 2] * (q[p, 1] - T[k, 0, 2])) / n[k, 1]

    found = defaultdict(list)
    for y in np.arange(lo.min() + 3.5, hi.max() - 1.6, 1.0):
        lv, P, N = level(y), [], []
        for (a, b), l in zip(lv.P, lv.L):
            if l >= 0.5:
                q = a + (b - a) * ((np.arange(int(l / 0.5)) + 0.5) * 0.5 / l)[:, None]
                m = np.repeat([[-(b - a)[1] / l, (b - a)[0] / l]], len(q), axis=0)
                P += [q, q]
                N += [m, -m]
        up, down = level(y + 1.0), level(y - 1.0)
        if not P or not len(up.P) or not len(down.P):
            continue
        P, N = np.concatenate(P), np.concatenate(N)
        for s in sheets:
            p, k, h = heights(s, P + N * 0.12)
            m = np.abs(h - y) <= 0.5
            p, k, h = p[m], k[m], h[m]
            if not len(p):
                continue
            pt, hits = shapely.points(P[p]), []
            under = shapely.linestrings(np.stack([P[p] + N[p] * 0.06, P[p] + N[p] * 1.15], axis=1))
            for i in (up.tree.query(pt, predicate='dwithin', distance=0.15), down.tree.query(pt, predicate='dwithin', distance=0.15),
                      down.tree.query(under, predicate='intersects')):
                hits.append(np.zeros(len(p), bool))
                hits[-1][i[0]] = True
            wide = np.zeros(len(p), bool)
            for t in sheets:
                i, _, h1 = heights(t, P[p] + N[p])
                wide[i[np.abs(h1 - h[i]) < 0.9]] = True
            for i in np.flatnonzero(hits[0] & hits[1] & ~hits[2] & ~wide):
                found[s[0]].append((k[i], P[p[i]] + N[p[i]] * 0.03, P[p[i]] + N[p[i]]))
    out = {}
    for ri, v in found.items():
        run = shapely.union_all(shapely.linestrings([np.stack(z[1:]) for z in v]).tolist()).buffer(0.4, cap_style='flat').buffer(0.02)
        area = shapely.union_all([z for z in polys_of(run) if z.area > 0.7])
        if not area.is_empty:
            out[ri] = (np.unique([z[0] for z in v]), area)
    return out


def clip_tris(T, K):
    """The triangles T without the parts whose plan lies in K."""
    import mapbox_earcut as earcut
    new = []
    for t in T:
        tp = shapely.Polygon(t[:, [0, 2]])
        n = np.cross(t[1] - t[0], t[2] - t[0])
        if abs(n[1]) < 1e-3 * np.linalg.norm(n) or not tp.is_valid:     # vertical face
            if not K.contains(shapely.Point(*t.mean(axis=0)[[0, 2]])):
                new.append(t[None])
            continue
        for q in polys_of(tp.difference(K)):
            if q.area < 1e-3:
                continue
            q = q.simplify(0.02)
            rings = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
            v2 = np.vstack(rings)
            idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings]).astype(np.uint32))
            y = t[0, 1] - (n[0] * (v2[:, 0] - t[0, 0]) + n[2] * (v2[:, 1] - t[0, 2])) / n[1]
            new.append(np.column_stack([v2[:, 0], y, v2[:, 1]])[np.asarray(idx).reshape(-1, 3)])
    return new


def cut_strips(T, strip, stats):
    ks, K = strip
    keep = np.ones(len(T), bool)
    keep[ks] = False
    new = clip_tris(T[ks], K)
    stats['wall_strips_cut'] += 1
    stats['wall_strip_m2'] += float(shapely.union_all(shapely.polygons(T[ks][:, :, [0, 2]])).intersection(K).area)
    return np.concatenate([T[keep]] + new)


def clean_roofs(roofs, walls, fp, stats):
    """Roof parts no real building has (QA w13 oldtown-09, gare-13, ouchy-03, slopes-18): eave spikes and strips
    reaching past EAVE_MAX (narrower than 1.5 m: wider ones are porch roofs and get posts) are clipped, and small
    pieces that touch neither a wall nor another roof (or lie wholly beside the building) are dropped.
    Returns the same [(uuid, T, outline)] list, cleaned."""
    if walls is None or not len(walls) or not roofs:
        return roofs
    out = []
    lim = fp.buffer(EAVE_MAX, join_style='mitre', mitre_limit=1.6)
    strips = eave_strips(roofs, walls, fp)
    for ri, (ru, T, rp) in enumerate(roofs):
        if ri in strips:
            T = cut_strips(T, strips[ri], stats)
        in_ = inner_strips([(ru, T, rp)], walls).get(0)
        if in_:
            T = cut_strips(T, in_, stats)
        p = poly2d(T)
        thin = [q for q in polys_of(p.difference(lim)) if q.buffer(-0.75).is_empty] if p is not None else []
        if thin and sum(q.area for q in thin) > 0.02:
            K = shapely.union_all([q.buffer(0.01, join_style='mitre') for q in thin])
            tp = shapely.polygons(T[:, :, [0, 2]])
            hit = shapely.intersects(tp, K)
            new = clip_tris(T[hit], K)
            stats['eave_spikes_clipped'] += len(thin)
            stats['eave_spike_m2'] += sum(q.area for q in thin)
            stats['eave_spike_buildings'] += 1
            T = np.concatenate([T[~hit]] + new)
        out.append((ru, T, rp))
    # detached shards
    R = np.concatenate([T for _, T, _ in out])
    src = np.concatenate([np.full(len(T), k) for k, (_, T, _) in enumerate(out)])
    comp = edge_components(R)
    a3 = tri_normals(R)[1]
    drop = np.zeros(len(R), bool)
    for g in np.unique(comp):
        m = comp == g
        ar = float(a3[m].sum())
        if ar >= 12 or m.all():
            continue
        P = R[m].reshape(-1, 3)
        lo, hi = P.min(axis=0) - 0.6, P.max(axis=0) + 0.6
        oth = np.concatenate([walls, R[~m & ~drop]])
        oth = oth[(oth.max(axis=1) > lo).all(axis=1) & (oth.min(axis=1) < hi).all(axis=1)]
        beside = ar < 3 and not shapely.contains_xy(fp.buffer(0.3), P[:, 0], P[:, 2]).any()
        if beside or not len(oth) or point_tri_dist(np.unique(np.round(P, 2), axis=0), oth) > 0.35:
            drop |= m
            stats['roof_shards_dropped'] += 1
            stats['roof_shard_tris'] += int(m.sum())
    if drop.any():
        out = [(ru, R[(src == k) & ~drop], rp) for k, (ru, _, rp) in enumerate(out)]
        out = [r for r in out if len(r[1])]
    return out


def loose_walls(b, roofs, terrain, stats):
    """Wall pieces that carry nothing and stand on nothing: a band (the parapet of a roof LOD2 left out, QA w13
    oldtown-08) or a single gable triangle in the sky (ouchy-03). Returns the walls without them."""
    W = b['walls']
    comp = edge_components(W)
    a3 = tri_normals(W)[1]
    R = np.concatenate([T for _, T, _ in roofs]) if roofs else np.zeros((0, 3, 3))
    drop = np.zeros(len(W), bool)
    for g in np.unique(comp):
        m = comp == g
        P = W[m]
        if m.all() or a3[m].sum() > 60 or np.ptp(P[:, :, 1]) > 2.0:
            continue
        if float((P[:, :, 1] - terrain.height(P[:, :, 0], P[:, :, 2])).min()) < 2.5:
            continue
        lo, hi = P.min(axis=(0, 1)) - 0.6, P.max(axis=(0, 1)) + 0.6
        oth = np.concatenate([W[~m & ~drop], R])
        oth = oth[(oth.max(axis=1) > lo).all(axis=1) & (oth.min(axis=1) < hi).all(axis=1)]
        q = np.concatenate([P[:, i] * (1 - t) + P[:, (i + 1) % 3] * t for i in range(3) for t in (0.0, 0.25, 0.5, 0.75)])
        near = 0
        if len(oth):
            near = np.mean([point_tri_dist(x_[None], oth) < 0.4 for x_ in q])
        if near < 0.35:
            drop |= m
            stats['loose_wall_parts'] += 1
            stats['loose_wall_tris'] += int(m.sum())
    return W[~drop] if drop.any() else W


def join_wedges(T, n, area, pid, wedges):
    """A triangle that close_slits put into a wall belongs to the largest plane it shares an edge with: as a plane of its own it was too
    small for windows and plaster and stood as a bright plank between them (w19, find 79)."""
    pid, key = pid.copy(), np.round(T * 20).astype(np.int64)
    size = np.bincount(pid, weights=area)
    known, foot = {tuple(v) for v in key.reshape(-1, 3)}, {}
    for x, y, z in key.reshape(-1, 3):
        foot[x, z] = min(y, foot.get((x, z), y))
    for w in np.round(np.asarray(wedges) * 20).astype(np.int64):
        # (a corner at the foot of the wall has been let into the ground since)
        w = {v if v in known else (v[0], foot.get((v[0], v[2]), v[1]), v[2]) for v in map(tuple, w)}
        for i in np.flatnonzero([{tuple(v) for v in t} == w for t in key]):
            beside = [j for j in range(len(T)) if j != i and pid[j] != pid[i] and n[i] @ n[j] > 0.9 and len(w & {tuple(v) for v in key[j]}) == 2]
            if beside:
                pid[i] = pid[max(beside, key=lambda j: size[pid[j]])]
    return np.unique(pid, return_inverse=True)[1].ravel()


def sink(T, terrain, deep=0.3, most=3.0):
    """The roof triangles T laid `deep` under the ground, everywhere and not only at their corners: in pieces of at most 12 m, those that still
    come through in smaller ones. A piece at a step that would have to go down by more than `most` is left out."""
    k = [(i / 6, j / 6) for i in range(7) for j in range(7 - i)]
    B = np.array([(1 - a - b, a, b) for a, b in k])
    side = [(0, 0)] + [(2.0 * np.cos(q), 2.0 * np.sin(q)) for q in np.arange(8) * np.pi / 4]
    T, out = T.copy(), []
    T[:, :, 1] = np.minimum(T[:, :, 1], terrain.height(T[:, :, 0], T[:, :, 2]) - deep)
    while len(T):
        P = np.einsum('kj,tjc->tkc', B, T)
        low = np.min([terrain.height(P[:, :, 0] + a, P[:, :, 2] + b) for a, b in side], axis=0)
        over = (P[:, :, 1] - low + deep).max(axis=1)
        edge = np.linalg.norm(T - np.roll(T, 1, axis=1), axis=2).max(axis=1)
        split = (edge > 12) | ((over > 0.1) & (edge > 3))
        down = T[~split & (over <= most)]
        down[:, :, 1] -= np.maximum(over[~split & (over <= most)], 0)[:, None]
        out.append(down)
        a, b, c = T[split].transpose(1, 0, 2)
        ab, bc, ca = (a + b) / 2, (b + c) / 2, (c + a) / 2
        T = np.concatenate([np.stack(t, axis=1) for t in ((a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca))])
    return np.concatenate(out) if out else T


def steep_slopes(T, n):
    """The steep lower slope of a mansard roof: a leaning plane of the roof at least STEEP_MIN high. Seen from above it is a thin strip
    and nearly upright, and it was drawn as a white apron over the top floor (w19: 15,500 m2 on 204 houses, Avenue Beauregard)."""
    if not len(T):
        return np.zeros(0, bool)
    pid = planar_groups(T, n).ravel()
    lo, hi = np.full(pid.max() + 1, np.inf), np.full(pid.max() + 1, -np.inf)
    np.minimum.at(lo, pid, T[:, :, 1].min(axis=1))
    np.maximum.at(hi, pid, T[:, :, 1].max(axis=1))
    ny = np.abs(n[:, 1])
    return (ny > 0.05) & (ny < 0.6) & ((hi - lo)[pid] >= STEEP_MIN)


def ground_slopes(T, n, terrain):
    """Sloping roof faces that come down to the ground and stay below a storey: GROUND_SHARE of the face lies on it or under it. (The roof of a low
    wing that touches a bank with one corner stands on walls: house 2552 lost its tiles that way, a fifth of it is near the ground, w19.)"""
    if not len(T):
        return np.zeros(0, bool)
    over = T[:, :, 1] - terrain.height(T[:, :, 0], T[:, :, 2])
    ny = np.abs(n[:, 1])
    pid = planar_groups(T, n).ravel()
    lo, hi = np.full(pid.max() + 1, np.inf), np.full(pid.max() + 1, -np.inf)
    np.minimum.at(lo, pid, over.min(axis=1))
    np.maximum.at(hi, pid, over.max(axis=1))
    B = np.array([((i + 1 / 3) / 6, (j + 1 / 3) / 6) for i in range(6) for j in range(6 - i)])
    P = np.einsum('kj,tjc->tkc', np.column_stack([1 - B.sum(axis=1), B]), T)
    near = (P[:, :, 1] - terrain.height(P[:, :, 0], P[:, :, 2]) < 0.7).mean(axis=1)
    m2 = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    share = np.bincount(pid, near * m2) / np.maximum(np.bincount(pid, m2), 1e-9)
    return (ny > 0.3) & (ny < 0.97) & (lo[pid] < 0.7) & (share[pid] > GROUND_SHARE) & (hi[pid] < LOW_ROOF)


GROUND_SHARE = 0.4   # of a slope that ends on the ground (the terraces have 0.7 and more)
STEEP_MIN = 1.2      # m


def thin_roof_parts(T, area, fp, terrain):
    """Roof components that are thin strips (parapet / retaining-wall copings modelled as roofs).
    Returns (cap, drop) bool masks per triangle: cap = render as a stone wall cap (no tiles); drop = a low
    strip outside the footprint that only duplicates a terrain step (it floated as a ribbon)."""
    cap = np.zeros(len(T), bool)
    drop = np.zeros(len(T), bool)
    if len(T) < 2:
        return cap, drop
    comp = edge_components(T)
    for g in np.unique(comp):
        m = comp == g
        Tg = T[m]
        xz = Tg[:, :, [0, 2]].reshape(-1, 2)
        ext = float(np.linalg.norm(xz.max(axis=0) - xz.min(axis=0)))
        if ext < 6.0 or area[m].sum() > 2 * THIN_HALF * ext * 1.6:
            continue      # short, or too much area for a strip
        p = poly2d(Tg)
        if p is None or p.is_empty or not p.buffer(-THIN_HALF).is_empty:
            continue
        cen = Tg.mean(axis=1)
        h = float(np.median(cen[:, 1] - terrain.height(cen[:, 0], cen[:, 2])))
        inside = p.intersection(fp).area / max(p.area, 1e-6)
        if h < 3.0 and inside < 0.5:
            drop |= m
        else:
            cap |= m
    return cap, drop


def shed_attrs(T, fp, b, vertical, n, others=None, terrain=None):
    """Large open canopies (the Gare platform roofs): coordinates along / across the long axis for the
    ribbed glass-and-metal shed shader. Returns (U, E) or (None, None)."""
    if b.get('kind') not in SHED_KINDS or fp.area < SHED_MIN_AREA:
        return None, None
    rc = np.asarray(fp.minimum_rotated_rectangle.exterior.coords)[:4]
    e1, e2 = rc[1] - rc[0], rc[2] - rc[1]
    a = e1 if np.linalg.norm(e1) >= np.linalg.norm(e2) else e2
    a = a / np.linalg.norm(a)
    p = np.array([-a[1], a[0]])
    ua = T[:, :, 0] * a[0] + T[:, :, 2] * a[1]
    vp = T[:, :, 0] * p[0] + T[:, :, 2] * p[1]
    U = np.clip(ua - ua.min(), 0, 650)
    E = np.zeros((len(T), 3, 4))
    E[:, :, 0] = np.clip(vp - vp.min(), 0, 500)
    shed = np.abs(n[:, 1]) > 0.88       # only the (near-)flat canopy faces, not hipped roofs merged into it
    if others is not None:              # ... nor roofs over another building's footprint (the station hall)
        cen = T.mean(axis=1)
        shed &= ~shapely.contains_xy(others, cen[:, 0], cen[:, 2])
    if shed.any():                      # ... nor the station hall roofs LOD2 merged into the canopy (> 10 m higher)
        cy = T[:, :, 1].mean(axis=1)
        shed &= cy < cy[shed].min() + 10.0
    E[:, :, 1] = np.where(shed, F_SHED, 0)[:, None]
    E[:, :, 0] = np.where(shed[:, None], E[:, :, 0], 0.0)
    U = np.where(shed[:, None], U, 0.0)
    return U, E


CIVIC_OLD = ('Ancien évêché', 'Pyxis')      # medieval / 18th c. stone houses: few, widely spaced windows


def split_styles(all_b, notable, osm_b, stats):
    """Blind ashlar is for churches, chapels, towers and the cathedral only (QA w13 oldtown-10, slopes-11, ouchy-11):
      - named historic houses in MOLASSE_NAMES (Ancien Évêché, Pyxis) become windowed molasse buildings;
      - swisstopo merges a chapel with the school / convent / street block around it (Champittet, Valentin): there
        only the walls on OSM's church outline keep the stone. Returns {footprint id: church outline};
      - towers without a name (swisstopo kind) are stone, not a stack of flats."""
    osm = {o['id']: o for o in osm_b}
    out = {}
    for n in notable:
        o = osm.get(n['osm'])
        if o is None:
            continue
        t = o['tags']
        if t.get('amenity') != 'place_of_worship' and t.get('building') not in ('church', 'chapel', 'cathedral'):
            continue
        for i in n['ids']:
            if all_b[i]['style'] == 'oldstone' and o['poly'].intersection(all_b[i]['fp']).area < 0.6 * all_b[i]['fp'].area:
                out[i] = shapely.union_all([out.get(i, Polygon()), o['poly'].buffer(1.5, join_style='mitre')])
    for i in out:
        all_b[i]['style'] = 'plain'
        stats['church_blocks_split'] += 1
    for b in all_b:
        nm = b.get('name') or ''
        if b['style'] == 'oldstone' and (civic.manor(nm) or any(k in nm for k in MOLASSE_NAMES)):
            b['style'] = 'plain'
            stats['historic_houses_windowed'] += 1
        elif b['style'] == 'plain' and b['kind'] in ('Turm', 'Sakraler Turm'):
            b['style'] = 'oldstone'
            stats['plain_towers_stone'] += 1
    return out


def selected_buildings(all_b):
    """Footprint ids to build: all, or (quick mode, for iterating) those touching BLD_BOX="x0,z0,x1,z1[;...]"."""
    boxes = [shapely.box(*map(float, t.split(','))) for t in os.environ.get('BLD_BOX', '').split(';') if t.strip()]
    if not boxes:
        return list(range(len(all_b)))
    area = shapely.union_all(boxes)
    return [i for i, b in enumerate(all_b) if b['fp'].intersects(area)]


def fork_jobs(jobs):
    """Fork `jobs` workers. Returns (k, collect) in worker k and (None, collect) in the parent; collect(part) never
    returns in a worker (it hands `part` over and exits) and returns every worker's part in the parent."""
    import pickle
    import sys
    import tempfile
    import traceback
    if jobs <= 1:
        return 0, lambda part: [part]
    tmp = tempfile.mkdtemp(prefix='bld-')
    sys.stdout.flush()
    pids = []
    for k in range(jobs):
        pid = os.fork()
        if pid == 0:
            def fail(t, e, tb):
                traceback.print_exception(t, e, tb)
                sys.stderr.flush()
                os._exit(1)
            sys.excepthook = fail

            def hand_over(part):
                with open(os.path.join(tmp, f'{k}.pkl'), 'wb') as f:
                    pickle.dump(part, f, protocol=pickle.HIGHEST_PROTOCOL)
                sys.stdout.flush()
                os._exit(0)
            return k, hand_over
        pids.append(pid)

    def collect(_):
        if any([os.waitpid(p, 0)[1] for p in pids]):
            raise SystemExit('buildings: a worker failed (see above)')
        parts = []
        for k in range(jobs):
            with open(os.path.join(tmp, f'{k}.pkl'), 'rb') as f:
                parts.append(pickle.load(f))
            os.remove(os.path.join(tmp, f'{k}.pkl'))
        os.rmdir(tmp)
        return parts
    return None, collect


def on_a_way(T, ways, terrain):
    """Would the piece of wall T (upright triangles in one plane) block a way: stand across it, or along its middle, 0.4 or 1.2 m over it (its deck, where
    it is a bridge)? The end of a path at a door is no way through, nor is the outline of a square."""
    X = T.reshape(-1, 3)
    if not len(X):
        return False
    m = X[:, [0, 2]].mean(0)
    u = np.linalg.svd(X[:, [0, 2]] - m, full_matrices=False)[2][0]
    s = (X[:, [0, 2]] - m) @ u
    if np.ptp(s) < 0.02:
        return False
    line = LineString([m + s.min() * u, m + s.max() * u])
    face = shapely.union_all(shapely.polygons(np.stack([s - s.min(), X[:, 1]], 1).reshape(-1, 3, 2)))
    for h in ways.tree.query(line.buffer(1.0), predicate='intersects'):
        w, way = ways.ways[int(h)], ways.lines[int(h)]
        if w.get('area'):
            continue
        on = line.intersection(way.buffer(min(max(0.05, w['width'] / 2 - 0.4), 0.9), cap_style='flat'))
        if on.is_empty:
            continue
        x = line.intersection(way)
        p = on.representative_point() if x.is_empty else x.representative_point()
        through = not x.is_empty and min(way.project(p), way.length - way.project(p)) > 1.5
        if not through and on.length < 2:
            continue
        if w.get('ys'):
            c = np.asarray(w['pts']).reshape(-1, 2)
            y = float(np.interp(way.project(p), np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))], w['ys']))
        else:
            y = float(terrain.height(p.x, p.y))
        if any(face.covers(shapely.Point(line.project(p), y + up)) for up in (0.4, 1.2)):
            return True
    return False


def up_to_the_next(bi, T, is_front, others, terrain, ways, stats):
    """The walls T of house bi with the slits closed (slits.py) that added pieces leave to the walls and roofs beside them"""
    for _ in range(2):
        near_ = np.concatenate([T] + others)
        more = slit_walls(near_, np.where(np.arange(len(near_)) < len(T), bi, -1), terrain, ways, stats, (-1,)).get(bi)
        if not more:
            break
        T = np.concatenate([T, np.asarray(more, dtype=np.float64)])
        is_front = np.concatenate([is_front, np.zeros(len(more), bool)])
    return T, is_front


def process(terrain, aerial, buildings, canopies, notable, all_b, osm_b, osm_pass, filled, t0):
    # ---- per building processing
    sight = see_through.SeeThrough(all_b, lambda b: [T for _, T, _ in drawn_roofs(b)], roof_walls, roof_at, hero_ids() - HERO_PARTS)
    sight.source = as_surveyed({all_b[i]['uuid']: i for i in sight.by_house if all_b[i].get('uuid')})
    chunks = defaultdict(lambda: {'T': [], 'C': [], 'U': [], 'E': [], 'B': []})
    shops = shop_points()
    lonlat = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)
    shopping = ground_floors.Shops(lambda lon, lat: (lambda e, n: (e - ORIGIN_E, ORIGIN_N - n))(*lonlat.transform(lon, lat)))
    measured = ground_floors.Fronts()
    gwr = gwr_points()
    gwr_tree = shapely.STRtree(shapely.points(gwr[0])) if len(gwr[0]) else None
    log('gwr buildings', len(gwr[0]))
    details = []
    bera = {}   # footprint id -> [era, GWR class, ashlar] (pipeline/buildings/shopfronts.mjs)
    shop_tree = shapely.STRtree(shapely.points(shops)) if len(shops) else None
    log('shop points', len(shops))
    stats_fac = defaultdict(int)
    rings_out = []
    listing = bool(os.environ.get('BLD_OVERHANGS'))
    stats = defaultdict(int)
    floating = []
    wall_rgb_cache = {}
    passage_polys, pass_ids, pass_kinds = [], [], []
    ways = Ways()
    drawn_w = {w_['id']: float(w_.get('width') or 0) or None for w_ in ways.ways}
    closed = {p_['id'] for p_ in osm_pass if p_['tags'].get('covered') not in ('arcade', 'colonnade')}
    mapped = {h_ for h_, w_ in enumerate(ways.ways) if w_['id'] in closed}
    for p_ in osm_pass:
        c_ = passage_corridor(p_, drawn_w.get(p_['id']))
        own = north.corridor(p_['id'])      # (a tunnel's opening, not a path's: w19)
        c_ = LineString(own[0]).buffer(own[1] / 2, cap_style='flat') if own else c_
        if c_ is not None and not c_.is_empty:
            passage_polys.append(c_)
            pass_ids.append(p_['id'])
            pass_kinds.append(p_['kind'])
    pass_tree = shapely.STRtree(passage_polys) if passage_polys else None
    passage_hits = []
    roofways = []
    collider_ids = []
    paths = passages.Paths()
    POST_WAYS[:] = [paths]
    all_heroes = hero_ids()
    heroes = all_heroes - HERO_PARTS
    openings = []
    settled = []
    osm_ground = [o['poly'] for o in osm_b if not o['poly'].is_empty
                  and o['tags'].get('building') not in SKIP_OSM | {'roof', 'canopy', 'carport'}
                  and o['tags'].get('location') not in ('underground', 'roof')
                  and not str(o['tags'].get('layer', '0')).startswith('-')]
    osm_tree = shapely.STRtree(osm_ground) if osm_ground else None
    fp_tree = shapely.STRtree([b_['fp'] for b_ in all_b])
    canopy_ids = {id(c_) for c_ in canopies}
    log('ways', len(ways.ways), 'osm ground outlines', len(osm_ground))

    drop_polys = [o['poly'] for o in osm_b if o['id'] in DROP_ROOF_WAYS and not o['poly'].is_empty]
    drop_union = shapely.union_all(drop_polys).buffer(0.3) if drop_polys else None
    log('drop roof ways', len(drop_polys))
    dropped_slabs = []
    try:
        metro_ent = [(e['x'], e['z']) for e in json.load(open(os.path.join(ROOT, 'public/data/metro/metro.json')))['entrances']]
    except Exception:
        metro_ent = None
    pre_stats = defaultdict(int)       # counted once, before the fork
    open_roofs(all_b, osm_b, osm_ground, osm_tree, canopy_ids, hero_ids(('ids', 'id', 'hidden', 'hiddenIds', 'building', 'buildings', 'footprint')), pre_stats)
    church_parts = split_styles(all_b, notable, osm_b, pre_stats)
    church_look = churches.looks_of(all_b, osm_b, church_parts)
    for i_ in church_look:
        if i_ not in church_parts:
            all_b[i_]['style'] = 'oldstone'
    todo = selected_buildings(all_b)
    school_houses = civic.schools(osm_schools())
    school_tree, school_doors = shapely.STRtree([q['poly'] for q in school_houses]), []
    doors_at, entered = entrances.Doors(all_b, todo, ways, terrain, fp_tree), []
    jobs = max(1, min(int(os.environ.get('BLD_JOBS', '0')) or min(6, (os.cpu_count() or 2) // 2), len(todo) or 1))
    job, wait_jobs = fork_jobs(jobs)       # the buildings are independent: shared out over forked workers
    for bi in (todo[job::jobs] if job is not None else ()):
        b = all_b[bi]
        fp = b['fp']
        if fp.is_empty:                           # (gone since 2020, laser_2025.json)
            continue
        if drop_union is not None and b['walls'] is None and fp.intersection(drop_union).area > 0.5 * fp.area:
            stats_fac['dropped_stair_roofs'] += 1     # canopy over the Escaliers du Marché (heroes layer roof)
            continue
        # open structures (no collider: canopies, open buildings, roof-only slabs) whose roof lies at the
        # ground: car-park / plaza roofs at street level (the Riponne), not shelters. Drawn they hovered as
        # beige slabs over ramps and squares (QA w11 oldtown-w11-07). Removed whole; listed in meta for terrain
        open_kind = b['kind'] in NO_COLLIDER_KINDS or id(b) in canopy_ids
        deep_ = False
        if open_kind and b['roofs']:
            rT_ = np.concatenate([rT for (_, rT, _) in b['roofs']])
            cen_ = rT_.mean(axis=1)
            deep_ = False
            if b['walls'] is not None and b['kind'] == 'Flugdach':
                Wv_ = b['walls'].reshape(-1, 3)
                deep_ = float((Wv_[:, 1] - terrain.height(Wv_[:, 0], Wv_[:, 2])).min()) < -20.0
            # (a 'canopy roof' over walls 20 m into the ground is the lid of an underground structure whose top
            # is a park / esplanade in reality (Montbenon): drawn over the DTM it was a ceiling, QA flon-w11-04)
            # ... but only when fully buried: a wall standing > 2 m above the terrain is a real facade (the
            # Montbenon car park's 19 m front on Allée Ernest-Ansermet, QA w11 regression gare-w11-05). Then the
            # walls stay and only the roof pieces at the ground go (below)
            exposed_ = 0.0
            if b['walls'] is not None and len(b['walls']):
                Wv_ = b['walls'].reshape(-1, 3)
                exposed_ = float((Wv_[:, 1] - terrain.height(Wv_[:, 0], Wv_[:, 2])).max())
            buried_ = exposed_ <= 2.0
            if not buried_:
                stats_fac['ground_slabs_kept_facade'] += 1
            if buried_ and bi not in all_heroes and (deep_ or float(np.median(cen_[:, 1] - terrain.height(cen_[:, 0], cen_[:, 2]))) < 1.0):
                stats_fac['dropped_ground_slabs'] += 1
                dropped_slabs.append((bi, round(fp.centroid.x), round(fp.centroid.y), b['kind']))
                continue
        # small roof-only canopies over a metro entrance: the metro layer draws the entrance and its canopy
        # (QA gare-w11-09: a lone slab on one pillar on Place de la Gare)
        if id(b) in canopy_ids and b['walls'] is None and fp.area < 200 and metro_ent is not None \
                and fp.distance(shapely.MultiPoint(metro_ent)) < 8.0:
            stats_fac['dropped_metro_canopies'] += 1
            dropped_slabs.append((bi, round(fp.centroid.x), round(fp.centroid.y), 'metro canopy'))
            continue
        gmin = terrain.min_under(fp)
        seed = h32(b['uuid'])
        s6 = seed & 63
        tri_list, col_list, u_list, e_list = [], [], [], []
        # colours
        bname = b.get('name') or ''
        is_molasse = False
        tops = [float(rT[:, :, 1].max()) for (_, rT, _) in drawn_roofs(b) if len(rT)]
        if b['walls'] is not None and len(b['walls']):
            tops.append(float(b['walls'][:, :, 1].max()))
        rim_ = shapely.get_coordinates(shapely.segmentize(fp.boundary, 2.0))
        era, gyear, gklas, ghits, old_town = building_era(b, fp, gmin, max(tops) if tops else gmin, gwr, gwr_tree,
                                                          float(np.median(terrain.height(rim_[:, 0], rim_[:, 1]))))
        stats_fac[f'era_{ERA_NAMES[era]}'] += 1
        ashlar = False
        school = civic.school_of(fp, school_tree, school_houses) if b['style'] == 'plain' and era in (ERA_BELLE, ERA_INTER, ERA_POST, ERA_MOD) and fp.area > 60 else None
        if school is not None:
            stats_fac['schools'] += 1
            named = [(w_['name'], g_) for w_, g_ in zip(ways.ways, ways.lines) if w_.get('name') and g_.distance(fp) < 60]
            school = dict(school, ways=[g_ for n_, g_ in named if n_ == school['street']] or [g_ for _, g_ in named])
        # a school, a hotel, a country house: stone without shutters (a merged block: front by front, below)
        public = b['style'] == 'plain' and (civic.manor(bname) or school is not None and era in (ERA_BELLE, ERA_INTER) or len(ghits) == 1 and civic.public_front(gklas, era, fp.area))
        if b['style'] == 'stone':
            wall_base = [hex_rgb(h) for h in STONE]
        elif b['style'] == 'oldstone':
            wall_base = [hex_rgb(h) for h in (OLD_STONE if 'Château' in bname else MOLASSE)]
        elif any(k in bname for k in MOLASSE_NAMES):
            is_molasse = True
            wall_base = [jitter(hex_rgb(MOLASSE[seed % len(MOLASSE)]), seed >> 8, 0.02)]
            stats_fac['molasse_buildings'] += 1
        elif era == ERA_BELLE and fp.area > 450 and gklas in ASHLAR_GKLAS:
            ashlar = True        # Belle Époque public / commercial buildings: ashlar (Gare, banks, hotels)
            wall_base = [jitter(hex_rgb(BELLE_STONE[seed % len(BELLE_STONE)]), seed >> 8, 0.02)]
            stats_fac['ashlar_buildings'] += 1
        elif public:
            wall_base = [jitter(hex_rgb(BELLE_STONE[seed % len(BELLE_STONE)]), seed >> 8, 0.02)]
            stats_fac['public_buildings'] += 1
        elif era in ERA_PALETTE:
            pal = ERA_PALETTE[era]
            wall_base = [jitter(hex_rgb(pal[(seed >> 3) % len(pal)]), seed >> 8, 0.03)]
        else:
            wall_base = [jitter(hex_rgb(WALL_PALETTE[(seed >> 3) % len(WALL_PALETTE)]), seed >> 8, 0.025)]
        tall = b['style'] == 'oldstone' and 'Château' in bname   # neo-Gothic châteaux: windows + stone courses
        wall_kind_win = K_STONE if b['style'] in ('stone', 'oldstone') and not tall else K_WALL_WIN
        wall_kind_plain = K_STONE if b['style'] in ('stone', 'oldstone') and not tall else K_WALL
        if bname in BLIND_BRICK:      # blind brick volumes (MCBA, Plateforme 10): grey brick, no windows
            wall_base = [hex_rgb(BLIND_BRICK[bname])]
            wall_kind_win = K_WALL
        civic_old = is_molasse and any(k in bname for k in CIVIC_OLD)
        # chimneys, lift and ventilation shafts: no flats 3 m wide and seven storeys tall (QA w13 slopes-12)
        rr_ = fp.minimum_rotated_rectangle
        rc_ = np.asarray(rr_.exterior.coords) if rr_.geom_type == 'Polygon' else None
        if rc_ is not None and tops and fp.area < 16 and wall_kind_win == K_WALL_WIN:
            side_ = sorted((np.hypot(*(rc_[1] - rc_[0])), np.hypot(*(rc_[2] - rc_[1]))))
            if side_[0] < 3.6 and max(tops) - gmin > 2.5 * side_[1]:
                wall_kind_win = K_WALL
                stats_fac['shafts_blind'] += 1
        # built into a slope (underground car parks, plant rooms, reservoirs): a flat top level with the ground on a part of the
        # rim, without housing, offices or a shop: a plain wall too. Some of them have no roof in the data (a park lies on it)
        dug = b['style'] == 'plain' and not b['kind'].startswith('osm:') and era not in (ERA_SMALL, ERA_GARAGE) and not is_molasse \
            and fp.area >= 60 and dug_in(b, fp, terrain) and not any(int(gwr[2][int(j)]) in RESIDENTIAL_GKLAS + USED_GKLAS + (1251,) for j in ghits) \
            and not (shop_tree is not None and len(shop_tree.query(fp.buffer(1.0), predicate='intersects')))
        # long, low structures without housing or a shop (esplanade terraces, reservoirs, covered yards): a stone
        # retaining wall with a coping, not a row of flats (QA w13 flon-17, in front of the Casino)
        retaining = False
        if rc_ is not None and b['walls'] is not None and b['style'] == 'plain' and era not in (ERA_SMALL, ERA_GARAGE) \
                and b['roofs'] and not is_molasse and b['kind'] != 'Treibhaus' and (not b['kind'].startswith('osm:') or b['kind'] in OSM_UTILITY) \
                and max(np.hypot(*(rc_[1] - rc_[0])), np.hypot(*(rc_[2] - rc_[1]))) >= 18:
            rv_ = np.concatenate([rT for (_, rT, _) in b['roofs']]).reshape(-1, 3)
            homes = any(int(gwr[2][int(j)]) in RESIDENTIAL_GKLAS + USED_GKLAS for j in ghits)
            over = float(np.median(rv_[:, 1] - terrain.height(rv_[:, 0], rv_[:, 2])))
            if b['kind'] in OSM_UTILITY[1:]:   # plant rooms dug into a slope: only the uphill side counts
                rg_ = fp.buffer(4.0).exterior
                rg_ = shapely.get_coordinates(rg_.segmentize(3.0))
                over = float(np.median(rv_[:, 1]) - np.percentile(terrain.height(rg_[:, 0], rg_[:, 1]), 95))
            if over < LOW_ROOF and not homes \
                    and not (shop_tree is not None and len(shop_tree.query(fp.buffer(1.0), predicate='intersects'))):
                retaining = True
                wall_kind_win = K_WALL
                wall_base = [jitter(hex_rgb(MOLASSE[seed % len(MOLASSE)]), seed >> 8, 0.02)]
                stats_fac['retaining_structures'] += 1
                log('low structure', bi, b['kind'], round(fp.area), round(fp.centroid.x), round(fp.centroid.y), bname)
        if dug and not retaining and wall_kind_win == K_WALL_WIN:
            retaining = True
            wall_kind_win = K_WALL
            wall_base = [jitter(hex_rgb(MOLASSE[seed % len(MOLASSE)]), seed >> 8, 0.02)]
            stats_fac['dug_in_structures'] += 1
            log('dug in', bi, b['kind'], round(fp.area), round(fp.centroid.x), round(fp.centroid.y))
        if tall:
            stats_fac['tall_window_buildings'] += 1
        bheight_top = gmin

        # roof-only structures: walls (and a collider) only when they are high (a building whose LOD2 walls
        # are missing), not for canopies / slabs a few metres above the ground
        if id(b) in canopy_ids and b['walls'] is not None:
            T_ = b['roofs'][0][1]
            c_ = fp.centroid
            if float(T_[:, :, 1].min() - terrain.height(c_.x, c_.y)) <= (SITE_WALL_CLR if b['kind'] == 'Im Bau' else CANOPY_WALL_CLR):
                b['walls'], b['floor'] = None, None
                stats['canopy_walls_dropped'] += 1
        has_collider = b['walls'] is not None and (b['kind'] not in NO_COLLIDER_KINDS or b.get('shell', False))
        tiny = fp.area < TINY

        # passages through this footprint: OSM tunnel=building_passage / covered=yes ways, and ways running
        # where swisstopo's roof outline reaches beyond OSM's ground outline (eaves over pavements, gaps
        # between two OSM buildings). Each opens the collider and, where there is headroom, the render.
        cuts, cut_ids, gap = [], set(), None
        by_hand = lambda i_: 'pts' in paths.hand.get((i_, bi), {})      # noqa: E731  (passages.py opens these)
        # walkways across roofs that are the real walking surface: nothing is cut below them (a decision by hand in
        # passages.json goes first)
        on_roof = [] if tiny or bi in heroes else roof_walkways(
            fp, np.concatenate([rT for h in fp_tree.query(fp, predicate='intersects') for (_, rT, _) in all_b[int(h)]['roofs']] or [np.zeros((0, 3, 3))]),
            terrain, ways, b['walls'])
        on_roof = [r_ for r_ in on_roof if (ways.ways[r_[0]]['id'], bi) not in paths.hand]
        if has_collider:
            allroof = np.concatenate([rT for (_, rT, _) in b['roofs']]) if b['roofs'] else np.zeros((0, 3, 3))
            rc = allroof.mean(axis=1) if len(allroof) else np.zeros((0, 3))

            def roof_cap(inter):
                # lowest roof over the corridor (not the lowest roof of the whole building)
                over = shapely.contains_xy(inter.buffer(1.0), rc[:, 0], rc[:, 2]) if len(rc) else np.zeros(0, bool)
                return float(allroof[over][:, :, 1].min()) - 0.3 if over.any() else 1e9
            if pass_tree is not None:
                for h in pass_tree.query(fp, predicate='intersects'):
                    cp = passage_polys[int(h)]
                    inter = fp.intersection(cp)
                    if inter.area < 0.5 or by_hand(pass_ids[int(h)]):
                        continue
                    cuts.append((cp, roof_cap(inter), 'local' if pass_kinds[int(h)] in passages.MOTOR else 'foot', int(h)))
            # (a mapped passage has its opening already, no wider one where OSM's front stands behind this one: w19, Rue Centrale)
            gap = None if tiny else osm_gap_cuts(fp, osm_ground, osm_tree, ways, {r_[0] for r_ in on_roof} | mapped, bi, listing)
            if gap is not None:      # 'solid' in passages.json: the house stands here, whatever OSM's outline leaves out
                for s_ in (h_['solid'] for (_, b_), h_ in paths.hand.items() if b_ == bi and h_.get('solid')):
                    gap = gap.difference(Polygon(s_))
                gap = None if gap.area < 0.3 else gap
            if gap is not None:
                for q in polys_of(gap):
                    cuts.append((q.buffer(0.05, join_style='mitre'), roof_cap(q), 'local', -1))
            for q in b.get('open_under', ()):
                cuts.append((q.buffer(0.05, join_style='mitre'), roof_cap(q), 'roof', -1))
                gap = q if gap is None else gap.union(q)
            for q in () if tiny else measured.gateways(fp, gap):      # open gateways and loading bays (w19, gates.json)
                cuts.append((q.buffer(0.05, join_style='mitre'), roof_cap(q), 'local', -1))
                gap = q if gap is None else gap.union(q)
                stats_fac['open_gateways'] += 1
        if b['walls'] is not None and b['roofs'] and not tiny and (b['kind'] == 'Offenes Gebaeude' or b.get('shell')):
            # open structures (no collider, but for the closed ones) that ways run through: a covered ramp / walk under a deck showed the inside of
            # the block. Render-only passage: walls cut, a ceiling and a floor along the way
            allroof = np.concatenate([rT for (_, rT, _) in b['roofs']])
            rc = allroof.mean(axis=1)
            for h, pc in ways.through(fp.buffer(0.3, join_style='mitre'), min_len=3.0, tails=not b.get('shell')):
                if paths.hand.get((ways.ways[h]['id'], bi), {}).get('do') == 'skip':
                    continue
                pc = pc if listing else ways.opens(h, pc, fp, bi)
                if pc is None or b.get('shell') and (h in mapped or any(h == r_[0] for r_ in on_roof)):
                    continue
                q = ways.corridor(h, pc, cap='round').intersection(fp.buffer(0.3, join_style='mitre'))
                if q.is_empty or q.area < 1.0:
                    continue
                over = shapely.contains_xy(q.buffer(1.0), rc[:, 0], rc[:, 2])
                cap_ = float(allroof[over][:, :, 1].min()) - 0.3 if over.any() else 1e9
                for qq in polys_of(q):
                    cuts.append((qq, cap_, 'local', -1))
                    if has_collider:
                        gap = qq if gap is None else gap.union(qq)
                stats_fac['open_structure_passages'] += 1
        for ring_, soffit, *low_ in WALLS_BY_HAND.get(bi, {}).get('under', ()):
            cuts.append((Polygon(ring_).buffer(0), soffit, 'fixed', -1, *low_))
        b['cuts'] = cuts
        if listing:       # only the list for overhangs.py: a few seconds on one core, nothing is written
            log_overhangs(bi, fp, cuts, terrain, ways, [all_b[int(h)]['fp'] for h in fp_tree.query(fp.buffer(2.0), predicate='intersects') if int(h) != bi])
            continue
        opened = None
        # the drawn roofs (the colliders below keep judging by the source roofs)
        roofs = drawn_roofs(b) if open_kind or b.get('kind') in SHED_KINDS else clean_roofs(drawn_roofs(b), b['walls'], fp, stats_fac)
        sky = hanging_decks(cuts, fp, np.concatenate([rT for (_, rT, _) in roofs]), terrain) if cuts and roofs else None
        if sky is not None:
            stats_fac['hanging_decks_cut'] += 1
            stats_fac['hanging_decks_m2'] += sky.area
            log('hanging deck', bi, round(sky.area), round(sky.centroid.x), round(sky.centroid.y))
            roofs = [(ru, np.concatenate(t_), rp) for (ru, rT, rp) in roofs if (t_ := clip_tris(rT, sky))]

        # walls
        if b['walls'] is not None:
            T = loose_walls(b, roofs, terrain, stats_fac).copy()
            # foot vertices: match floor vertices (same position) and near the terrain
            V = T.reshape(-1, 3)
            ter = terrain.height(V[:, 0], V[:, 2])
            if b['floor'] is not None:
                fv = b['floor'].reshape(-1, 3)
                keys = set(map(tuple, np.round(fv * 20).astype(np.int64)))
                isfloor = np.array([tuple(k) in keys for k in np.round(V * 20).astype(np.int64)])
            else:
                isfloor = V[:, 1] <= V[:, 1].min() + 0.05
            # (a floor vertex well above the building's lowest floor is the soffit of an overhang / arcade
            # (an elevated floor part): pulled down it dragged the upper facade plane across the recessed ground
            # floor as a white wedge (QA stfrancois-w11-04). Those only follow the terrain when within 1.2 m)
            flo = float(V[isfloor, 1].min()) if isfloor.any() else -1e9
            foot = isfloor & (V[:, 1] < ter + FOOT_CLEAR) & ((V[:, 1] < flo + 0.6) | (V[:, 1] < ter + 1.2))
            stats['soffit_feet_kept'] += int((isfloor & (V[:, 1] < ter + FOOT_CLEAR) & ~foot).sum())
            if (not foot.any() or V[isfloor, 1].min() > gmin + 0.5 + FOOT_CLEAR) and b['kind'] not in NO_COLLIDER_KINDS \
                    and elevated_parts(b, terrain) < 0.5:
                # a closed building whose base sits entirely above the DTM (it would float): ground it
                foot = isfloor.copy()
                stats['grounded_buildings'] += 1
            high_foot = isfloor & ~foot
            if high_foot.any():
                stats['high_foot_vertices'] += int(high_foot.sum())
            newy = min(gmin - BURY, float(V[foot, 1].min()) if foot.any() else gmin - BURY)
            V[foot, 1] = np.minimum(V[foot, 1], newy)
            T = V.reshape(-1, 3, 3)
            cuts = [deep_cut(fp, c_, stats_fac, ways, bi) for c_ in cuts] if cuts else cuts
            if cuts:
                for cut in cuts:
                    T, nchanged = cut_walls(T, [cut], terrain)
                    stats['passage_wall_tris_changed'] += nchanged
                    if nchanged and cut[3] >= 0:
                        cut_ids.add(cut[3])
                    if nchanged and cut[3] < 0:
                        stats['gap_cuts_rendered'] += 1
                shell, front, opened = passage_shell(fp, cuts, newy, terrain, sky)
                if len(shell):
                    tri_list.append(shell)
                    u_list.append(np.zeros((len(shell), 3)))
                    es_ = np.zeros((len(shell), 3, 4))
                    es_[:, :, 1] = F_LINING          # the shader: lamps in the ceiling, a darker dado on the walls
                    e_list.append(es_)
                    sc = np.repeat((wall_base[0] * 0.62)[None, :], len(shell), axis=0)
                    col_list.append(np.column_stack([sc, np.full(len(shell), wall_kind_plain << 6 | s6)]))
                    stats['passages_rendered'] += len(cuts)
            is_front = np.zeros(len(T), bool)
            if cuts and len(front):
                T = np.concatenate([T, front])
                is_front = np.concatenate([is_front, np.ones(len(front), bool)])
                stats_fac['recessed_front_tris'] += len(front)
            # (w15) where whole storeys of wall are missing under an eave (840, Avenue de Tivoli: its LOD2 walls run askew
            # under a straight roof), the gap is closed as a facade with windows like the others, not with a blank sheet
            if roofs and b.get('kind') not in SHED_KINDS and not open_kind:
                gaps_ = roof_wall_gaps(np.concatenate([rT for (_, rT, _) in roofs]), b['walls'], fp)
                panels = [gap_panels([g_ for g_ in gaps_ if g_[3] >= GAP_STOREY], fp)]
                gaps_ = [g_ for g_ in gaps_ if g_[3] < GAP_STOREY]
                if not cuts:   # ... and the same under roofs that float above all walls (1216, west of the station)
                    top_ = float(b['walls'][:, :, 1].max()) if len(b['walls']) else None
                    panels += [tall_skirts(roof_skirts(rT, fp, terrain, top_), fp)[0] for (_, rT, _) in roofs if top_ is not None and len(rT)]
                panels = np.concatenate(panels)
                if len(panels):
                    T = np.concatenate([T, panels])
                    is_front = np.concatenate([is_front, np.zeros(len(panels), bool)])
                    stats_fac['gap_facade_tris'] += len(panels)
                    stats_fac['gap_facade_m2'] += float(tri_normals(panels)[1].sum())
                    stats_fac['gap_facade_buildings'] += 1
                    # ... and up to the walls beside them (slits.py), where the eave ends short of its neighbour
                    round_ = [t_ for h in fp_tree.query(fp.buffer(3.0), predicate='intersects') if int(h) != bi
                              for t_ in [all_b[int(h)]['walls']] + [rT for (_, rT, _) in drawn_roofs(all_b[int(h)])] if t_ is not None and len(t_)]
                    T, is_front = up_to_the_next(bi, T, is_front, [rT for (_, rT, _) in roofs] + round_, terrain, ways, stats_fac)
            if bi in sight.anew and roofs:
                stay, more = sight.front_anew(bi, T, [rT for (_, rT, _) in roofs], fp, newy)
                T, is_front = np.concatenate([T[stay], more]), np.concatenate([is_front[stay], np.zeros(len(more), bool)])
                sight.strips[bi] = more
            if bi in sight.by_house and roofs:             # fronts with a hole (w20, see_through.py)
                round_ = [(all_b[int(h)]['walls'], [rT for (_, rT, _) in drawn_roofs(all_b[int(h)])]) for h in fp_tree.query(fp.buffer(5.0), predicate='intersects') if int(h) != bi]
                more = sight.close(bi, T, [rT for (_, rT, _) in roofs], fp, newy, round_, stats_fac,
                                   lambda P: on_a_way(cut_walls(P, cuts, terrain)[0] if cuts else P, ways, terrain))
                more = cut_walls(more, cuts, terrain)[0] if cuts and len(more) else more
                if len(more):
                    n_, T = len(T), np.concatenate([T, more])
                    is_front = np.concatenate([is_front, np.zeros(len(more), bool)])
                    b['wedges'] = np.concatenate([b['wedges'], more]) if b.get('wedges') is not None else more
                    T, is_front = up_to_the_next(bi, T, is_front, [rT for (_, rT, _) in roofs] + [t_ for w_, R_ in round_ for t_ in [w_] + R_ if t_ is not None and len(t_)], terrain, ways, stats_fac)
                    sight.strips[bi] = np.concatenate([sight.strips.get(bi, T[:0]), T[n_:]])
            n, area = tri_normals(T)
            ok = area > 1e-4
            T, n, area, is_front = T[ok], n[ok], area[ok], is_front[ok]
            # window flag per wall plane (grouped by normal + offset)
            inv = planar_groups(T, n)
            if 'wedges' in b:
                inv = join_wedges(T, n, area, inv.ravel(), b['wedges'])
            if bi in podiums.HOUSES:                       # a row of houses in one wall: each its own (w19, podiums.json)
                T, inv, (n, area, is_front) = podiums.split_houses(bi, T, inv.ravel(), [n, area, is_front])
                area = tri_normals(T)[1]
            if (rows := [h_['line'] for h_ in street_looks.near(fp) if h_.get('cut')]):        # ... and those of a street photo (w25, looks.json)
                T, inv, (n, area, is_front) = podiums.split_lines(rows, T, inv.ravel(), [n, area, is_front])
                area = tri_normals(T)[1]
            plane_area = np.bincount(inv.ravel(), weights=area)
            tri_h = T[:, :, 1].max(axis=1) - T[:, :, 1].min(axis=1)
            plane_h = np.zeros(len(plane_area))
            np.maximum.at(plane_h, inv.ravel(), tri_h)
            vertical = np.abs(n[:, 1]) < 0.3
            win = vertical & (plane_area[inv.ravel()] >= 14) & (plane_h[inv.ravel()] >= 3.5)
            low_win = low_storeys(T, inv.ravel(), vertical, plane_area, plane_h, terrain) if wall_kind_win == K_WALL_WIN else \
                np.zeros(len(plane_area), bool)
            win |= vertical & low_win[inv.ravel()]
            stats_fac['single_storey_windows'] += int(low_win.sum())
            kinds = np.where(win, wall_kind_win, wall_kind_plain)
            church_tri = np.zeros(len(T), bool)
            if bi in church_parts:            # the church inside a merged block: only its own walls are blind stone
                cp_ = T.mean(axis=1)
                inside_ = shapely.contains_xy(church_parts[bi], cp_[:, 0], cp_[:, 2])
                share_ = np.bincount(inv.ravel(), weights=area * inside_, minlength=len(plane_area)) / np.maximum(plane_area, 1e-9)
                church_tri = share_[inv.ravel()] > 0.6
                kinds = np.where(church_tri, K_STONE, kinds)
            elif bi in church_look:
                church_tri = vertical.copy()
            clook = church_look.get(bi)
            if clook and not clook['stone']:
                kinds = np.where(church_tri, K_WALL, kinds)
            if len(wall_base) > 1:
                pid = inv.ravel()
                cols = np.array([wall_base[(h32(f'{seed}:{p}') % len(wall_base))] for p in range(len(plane_area))])[pid]
                cols = cols * (0.96 + 0.08 * ((pid * 2654435761 % 97) / 97.0))[:, None]
            else:
                cols = np.repeat(wall_base[0][None, :], len(T), axis=0)
            for p_, what_ in measured.plain(fp, T, inv.ravel(), vertical).items():       # under a garden, at the back of a gateway (w19)
                on_ = (inv.ravel() == p_) & vertical
                kinds[on_] = K_STONE if what_ == 'masonry' else K_WALL
                cols[on_] = hex_rgb(MOLASSE[seed % len(MOLASSE)] if what_ == 'masonry' else CONCRETE_WALL)
                stats_fac['plain_fronts_m2'] += float(area[on_].sum())
            if church_tri.any():
                cols[church_tri] = hex_rgb(clook['wall'] if clook else MOLASSE[seed % len(MOLASSE)])
            # underside faces (overhangs, passage ceilings) slightly darker
            cols = np.where((n[:, 1] < -0.5)[:, None], cols * 0.8, cols)
            # wall coordinate u (metres along the wall plane, from the plane's first vertex) for the
            # window shader: exact and continuous per facade, stored in the spare 4th position component
            pid = inv.ravel()
            nsum = np.zeros((len(plane_area), 2))
            np.add.at(nsum, pid, n[:, [0, 2]] * area[:, None])
            nl = np.linalg.norm(nsum, axis=1)
            tan = np.column_stack([-nsum[:, 1], nsum[:, 0]]) / np.maximum(nl, 1e-9)[:, None]
            ur = T[:, :, 0] * tan[pid, 0][:, None] + T[:, :, 2] * tan[pid, 1][:, None]
            u0 = np.full(len(plane_area), np.inf)
            np.minimum.at(u0, pid, ur.min(axis=1))
            U = np.clip(ur - u0[pid][:, None], 0, 650)
            U[~vertical] = 0
            Um = U.copy()
            # era + plaster colour per facade: the nearest GWR entry of the block (one per house)
            nPl = len(plane_area)
            plane_era = np.full(nPl, era, np.int64)
            public_pl = np.full(nPl, public)
            bare_pl = np.full(nPl, b['style'] == 'plain' and (school is not None or len(ghits) == 1 and civic.no_flats(gklas, era, fp.area)))
            if len(ghits) > 1 and school is None and era in ERA_PALETTE and era not in (ERA_SMALL, ERA_GARAGE) and b['style'] == 'plain' \
                    and not (is_molasse or tall or ashlar or public):
                cen = T.mean(axis=1)
                mid = np.zeros((nPl, 2))
                cnt = np.zeros(nPl)
                np.add.at(mid, pid, cen[:, [0, 2]])
                np.add.at(cnt, pid, 1)
                mid /= np.maximum(cnt, 1)[:, None]
                gx = gwr[0][ghits]
                near = np.argmin(((mid[:, None, :] - gx[None, :, :]) ** 2).sum(axis=2), axis=1)
                for p_ in range(nPl):
                    j = int(ghits[near[p_]])
                    e_ = era_for(int(gwr[1][j]), old_town, float(gwr[3][j]))
                    if e_ not in ERA_PALETTE or e_ in (ERA_SMALL, ERA_GARAGE):
                        continue
                    plane_era[p_] = e_
                    pal = ERA_PALETTE[e_]
                    bare_pl[p_] = civic.no_flats(int(gwr[2][j]), e_, float(gwr[3][j]))
                    if civic.public_front(int(gwr[2][j]), e_, float(gwr[3][j])):
                        pal, public_pl[p_] = BELLE_STONE, True
                        stats_fac['public_planes'] += 1
                    if vertical[pid == p_].any() and not church_tri[pid == p_].any():
                        cols[pid == p_] = np.array(jitter(hex_rgb(pal[h32(f'gwr{j}') % len(pal)]), h32(f'gwr{j}') >> 8, 0.03))
                stats_fac['multi_era_blocks'] += int(len(set(plane_era.tolist())) > 1)
            if bi in sight.strips:
                cols = see_through.as_beside(T, cols, pid, vertical, area, sight.strips[bi], sight.anew.get(bi, {}).get('like'))
            looks = house_looks(T, pid, vertical, nsum, fp) if not church_tri.any() else {}
            looks.update(street_looks.same_house(T, pid, vertical, fp, looks, gwr[0][ghits]))        # the other walls of a house on a photo
            for p_, h_ in looks.items():
                plane_era[p_], public_pl[p_], bare_pl[p_] = h_['era'], False, False
                cols[pid == p_] = hex_rgb(h_['wall'])
                stats_fac['house_look_planes'] += 1
            looked = np.isin(pid, list(looks))
            seed_pl = np.full(nPl, s6, np.int64)                       # a front after a photo: its own storeys and shutters (looks.py)
            photo_pl = {p_: h_ for p_, h_ in looks.items() if h_.get('photo')}
            for p_, h_ in photo_pl.items():
                m_ = (pid == p_) & vertical
                hi_, lo_ = float(T[m_][:, :, 1].max()), terrain.height(T[m_][:, :, 0].ravel(), T[m_][:, :, 2].ravel())
                seed_pl[p_] = street_looks.seed_of(hi_ - float(np.median(lo_)), h_.get('storeys'), h_['era'], h_.get('shutters'))
                stats_fac['photo_look_sides' if h_.get('side') else 'photo_look_planes'] += 1
                if h_.get('blind'):
                    kinds[m_] = K_WALL
            # recessed ground floors: one low storey hung under the upper floors; single storeys (attics, bridges):
            # their floor line at their own foot. Both with post-war dimensions (3.0-3.3 m, wide windows)
            base_over = np.full(nPl, np.nan)
            py0, py1 = np.full(nPl, np.inf), np.full(nPl, -np.inf)
            np.minimum.at(py0, pid, T[:, :, 1].min(axis=1))
            np.maximum.at(py1, pid, T[:, :, 1].max(axis=1))
            front_pl = np.bincount(pid, weights=is_front, minlength=nPl) >= np.bincount(pid, minlength=nPl)
            for p_ in np.nonzero(front_pl | low_win)[0]:
                if p_ in photo_pl:
                    continue
                if plane_era[p_] != ERA_OLD or low_win[p_]:
                    plane_era[p_] = ERA_POST
                pi_, pl_, _ = facade_dims(s6, False, int(plane_era[p_]), school is not None)
                base_over[p_] = py1[p_] - pl_ if front_pl[p_] else py0[p_] - pl_ - pi_
            U, E, kinds, finfo = facade_attrs(T, U, pid, vertical, kinds, nPl, s6, gmin, terrain,
                                              wall_kind_win, fp, shop_tree, shopping, stats_fac, tall, plane_era,
                                              base_over, ways, 1.45 if civic_old else 1.0, school is not None, {p_: (int(seed_pl[p_]), h_) for p_, h_ in photo_pl.items()})
            fields_ = podiums.panels(T, U, pid, vertical, finfo, {p_: h_ for p_, h_ in looks.items() if h_.get('panel')}, s6) if finfo is not None and any(h_.get('panel') for h_ in looks.values()) else ((), ())
            door_code, codes = np.zeros(nPl, np.int64), {}
            if finfo is not None and clook and church_tri.any():
                near_ = [rT for h in fp_tree.query(fp.buffer(2.0), predicate='intersects') for (_, rT, _) in all_b[int(h)]['roofs']]
                near_ = np.concatenate(near_) if near_ else np.zeros((0, 3, 3))
                plane_era[np.unique(pid[church_tri])] = ERA_UNK
                for p_, code in churches.facades(T, U, E, pid, np.unique(pid[church_tri & vertical]), finfo, clook, terrain,
                                                 lambda x_, z_: roof_levels(near_, x_, z_), lambda s_: faces_way(s_, fp, ways, terrain), stats_fac).items():
                    door_code[p_] = code
            if era == ERA_GARAGE and finfo is not None:
                # garages: doors on the sides a way leads to, the others are plain walls
                sides = {}
                for p_ in np.unique(pid[vertical]):
                    V_ = T[(pid == p_) & vertical].reshape(-1, 3)
                    k_ = np.argmin(Um[(pid == p_) & vertical]), np.argmax(Um[(pid == p_) & vertical])
                    sides[p_] = len(ways.tree.query(LineString(V_[list(k_)][:, [0, 2]]), predicate='dwithin', distance=9.0)) > 0
                if any(sides.values()):
                    plane_era[[p_ for p_, on_ in sides.items() if not on_]] = ERA_UNK
            stone_ = is_molasse or tall or ashlar or retaining
            if finfo is not None and (looks or school is not None or not stone_):   # no balconies on civic stone buildings
                nb_ = [rT for h in fp_tree.query(fp.buffer(2.0), predicate='intersects') for (_, rT, _) in all_b[int(h)]['roofs']]
                dets, codes = facade_details(T, Um, pid, vertical, np.where(looked | (school is not None) | (not stone_), kinds, K_WALL), finfo, tan, nsum,
                                                     u0, fp, b, seed, stats_fac, plane_era, gklas, terrain,
                                                     np.concatenate([*nb_, STAIR_ROOFS]), {p_: h_ for p_, h_ in looks.items() if not h_.get('side')}, public_pl | bare_pl, school)
                if school is not None and 'door' in school:
                    dets += [(D_DOOR, seed % 8, q_[0], y_, q_[1], a_, 1.3) for q_, y_, a_ in school['door']]
                    school_doors.append((bi, school['name'], *school['sign']))
                details.extend(tuple(d_) + (bi,) for d_ in dets)
                for p_, code in codes.items():
                    msk = (pid == p_) & vertical
                    E[msk, :, 3] = code
                    E[msk, :, 1] += F_BALC
            if finfo is not None and school is not None:       # ext.w of a front without balconies: a school | (bay of its entrance + 1) << 1
                E[vertical & (kinds == K_WALL_WIN) & (E[:, 0, 1].astype(np.int64) & F_BALC == 0), :, 3] = 1
                E[vertical & (kinds == K_WALL_WIN) & (pid == school.get('plane', -1)), :, 3] = 1 | (school.get('bay', -1) + 1) << 1
            if finfo is not None and (stone_ or public_pl.any() or photo_pl):
                fac = vertical & (E[:, 0, 1] > 0) & (~looked & (stone_ | public_pl[pid]) | np.isin(pid, [p_ for p_, h_ in photo_pl.items() if h_.get('stone')]))
                E[fac, :, 1] += F_STONE
            door_bays = {}
            if school is None and not church_tri.any() and (b['style'] in ('plain', 'stone') or bi in doors_at.of) and era != ERA_GARAGE:      # house doors (w19)
                win_ = {int(p_): (float(finfo['flags'][p_] & 1023) / 100.0, max(1, int(round(finfo['L'][p_] / ((finfo['flags'][p_] & 1023) / 100.0)))))
                        for p_ in np.unique(pid[vertical & (kinds == K_WALL_WIN)]) if finfo['flags'][p_] & 1023} if finfo is not None else {}
                put_, door_bays, miss_ = doors_at.place(bi, fp, doors_at.walls(T, Um, pid, vertical, nsum, tan, fp, win_), finfo, finfo['shop_bays'] if finfo is not None else {}, seed)
                for x_, y_, z_, a_, w_, e_, s_ in put_:
                    details.append((D_DOOR, seed % 8 if e_ >= 0 else 7, x_, y_, z_, a_, w_, bi))
                    entered.append((e_, bi, round(x_, 2), round(y_, 2), round(z_, 2), s_))
                    stats_fac['doors' if e_ >= 0 else 'doors_plain'] += 1
                entered += [(e_, bi, why_) for e_, why_ in miss_]
                stats_fac['entrances_without_door'] += len(miss_)
                for p_ in list(door_bays):                    # ext.w of a front without balconies: its door bays + 1 (bits 1-7, 8-15); else, or with a third door, the bay is cut out of the mesh
                    k_, w_ = np.flatnonzero(door_bays[p_]) + 1, codes.get(p_)      # (with balconies: one, where they are not on the central bays only)
                    on_ = (pid == p_) & vertical & (kinds == K_WALL_WIN)
                    if len(k_) <= (2 if w_ is None else 1) and k_[-1] < 128 and (w_ is None or w_ & 3 < 3):
                        E[on_, :, 3] = int(k_[0]) << 1 | (int(k_[1]) << 8 if len(k_) > 1 else 0) if w_ is None else w_ | int(k_[0]) << 3
                        del door_bays[p_]
                        stats_fac['door_fronts_marked'] += 1
                    else:
                        stats_fac['door_fronts_cut'] += 1
                if era == ERA_SMALL and put_:
                    door_code[:] = 1                          # (no boarded door of the shader beside it)
            elif bi in doors_at.of:
                entered += [(e_, bi, 'school' if school is not None else 'garage' if era == ERA_GARAGE else 'church') for e_ in doors_at.of[bi]]
            # ext.z = era << 13 | street-door bay << 11 | facade height in 5 cm steps (integer, written as is)
            fac = E[:, 0, 1] > 0
            E[fac, :, 2] = (plane_era[pid] * 8192 + door_code[pid] * 2048)[fac][:, None] + np.clip(np.round(E[fac, :, 2] * 20), 0, 2047)
            if finfo is not None and finfo['shop_bays']:       # shop windows in the shop's own bays only, no street door there
                T, pid, vertical, U, (E, cols, kinds), on_ = ground_floors.split_bays(T, pid, vertical, U, [(E, True), (cols, False), (kinds, False)], finfo['shop_bays'])
                E[:, :, 1:] = np.round(E[:, :, 1:])
                fl_ = E[:, :, 1].astype(np.int64)
                off_ = (fl_ & F_SHOP > 0) & ~on_[:, None]
                E[:, :, 1] = np.where(off_, fl_ - F_SHOP, fl_)
                E[on_, :, 2] -= ((E[on_, :, 2].astype(np.int64) >> 11) & 3) * 2048
            if door_bays:                                      # the bay of a house door: no window behind it (facade.js)
                T, pid, vertical, U, (E, cols, kinds), on_ = ground_floors.split_bays(T, pid, vertical, U, [(E, True), (cols, False), (kinds, False)], door_bays)
                E[:, :, 1:] = np.round(E[:, :, 1:])
                E[on_, :, 2] += np.where((E[on_, :, 2].astype(np.int64) >> 11) & 3, 0, 2048)
            low_y = measured.low(T, pid, vertical, finfo) if finfo is not None else {}
            if low_y:                                          # a plain ground floor under the windows (w19, ground_hand.json)
                T, pid, (U, E, cols, kinds), low_ = split_walls_at(T, pid, low_y, [(U, True), (E, True), (cols, False), (kinds, False)])
                E[low_], kinds[low_] = 0, K_WALL
                log('plain ground floor', bi, {p_: round(y_, 2) for p_, y_ in low_y.items()})
            if finfo is not None and any(h_['ground'] for h_ in looks.values()):
                lv_ = {p_: float(finfo['base'][p_] + finfo['plinth'][p_] + h_.get('low', 0) * finfo['pitch'][p_]) for p_, h_ in looks.items() if h_['ground']}
                T, pid, (U, E, cols, kinds), low_ = split_walls_at(T, pid, lv_, [(U, True), (E, True), (cols, False), (kinds, False)])
                for p_ in lv_:
                    cols[low_ & (pid == p_)] = hex_rgb(looks[p_]['ground'])
            tri_list.append(T)
            u_list.append(U)
            e_list.append(E)
            col_list.append(np.column_stack([np.clip(cols, 0, 255), (kinds << 6 | seed_pl[pid])]))
            if len(fields_[0]):
                tri_list.append(fields_[0])
                u_list.append(np.zeros((len(fields_[0]), 3)))
                e_list.append(np.zeros((len(fields_[0]), 3, 4)))
                col_list.append(fields_[1])
            bheight_top = max(bheight_top, float(T[:, :, 1].max()))
            stats['wall_tris'] += len(T)

        # elevated floor parts: render (visible from below) + open for colliders
        elevated = None
        if b['floor'] is not None:
            F = b['floor']
            Fv = F.reshape(-1, 3)
            clear = (Fv[:, 1] - terrain.height(Fv[:, 0], Fv[:, 2])).reshape(-1, 3)
            cen = F.mean(axis=1)
            cclear = cen[:, 1] - terrain.height(cen[:, 0], cen[:, 2])
            el = (clear.min(axis=1) >= PASSAGE_CLEAR - 0.6) & (cclear >= PASSAGE_CLEAR)
            if el.any():
                E = F[el]
                tri_list.append(E)
                u_list.append(np.zeros((len(E), 3)))
                e_list.append(np.zeros((len(E), 3, 4)))
                cols = np.repeat((wall_base[0] * 0.72)[None, :], len(E), axis=0)
                col_list.append(np.column_stack([cols, np.full(len(E), wall_kind_plain << 6 | s6)]))
                if roofs and not cuts:
                    Fs = floor_skirts(E, np.concatenate([rT for (_, rT, _) in roofs]), b['walls'])
                    if len(Fs):
                        tri_list.append(Fs)
                        u_list.append(np.zeros((len(Fs), 3)))
                        e_list.append(np.zeros((len(Fs), 3, 4)))
                        col_list.append(np.column_stack([np.repeat(np.clip(wall_base[0], 0, 255)[None, :], len(Fs), axis=0),
                                                         np.full(len(Fs), wall_kind_plain << 6 | s6)]))
                        stats_fac['floor_skirt_tris'] += len(Fs)
                        stats_fac['floor_skirt_buildings'] += 1
                ep = poly2d(E)
                if ep is not None and not ep.is_empty:
                    ep = ep.buffer(-0.8).buffer(0.8)
                    if not ep.is_empty and ep.area >= 6:
                        elevated = ep
                        stats['elevated_floor_area'] += ep.area
                        stats['buildings_with_elevated_floor'] += 1

        # roofs
        roof_top = gmin
        wall_top = float(b['walls'][:, :, 1].max()) if b['walls'] is not None and len(b['walls']) else None
        for (ru, T, rp) in roofs:
            n, area = tri_normals(T)
            ok = area > 1e-4
            T, n, area = T[ok], n[ok], area[ok]
            if drop_union is not None and len(T):
                cen_ = T.mean(axis=1)
                keep_ = ~shapely.contains_xy(drop_union, cen_[:, 0], cen_[:, 2])
                stats_fac['dropped_stair_roof_tris'] += int((~keep_).sum())
                T, n, area = T[keep_], n[keep_], area[keep_]
            if open_kind and len(T):
                # ... and of the others, the roof pieces at the ground (parts of slabs half buried in the DTM)
                cen_ = T.mean(axis=1)
                hi_ = cen_[:, 1] - terrain.height(cen_[:, 0], cen_[:, 2]) >= (4.0 if deep_ else 1.0)   # a kept esplanade lid: no ceiling a rider could be under
                stats_fac['dropped_ground_slab_tris'] += int((~hi_).sum())
                T, n, area = T[hi_], n[hi_], area[hi_]
            strip_ = None
            if not open_kind and len(T):
                # roof pieces lying on the ground (a roof park whose ground the terrain now lifts to the roof,
                # Mon-Repos 1012, QA stfrancois-w11-01): drawn they z-fought with the lawn and paths
                cen_ = T.mean(axis=1)
                dz_ = np.abs(cen_[:, 1] - terrain.height(cen_[:, 0], cen_[:, 2]))
                flat_ = np.abs(n[:, 1]) > 0.9
                keep_ = ~(flat_ & (dz_ < 0.5)) | ('laser' in b)      # (a garage dug into the slope: its roof is seen from the street)
                seen_ = ~keep_ & (seen_roofs.share(T) > 0.5)         # (and so did the laser from above: no lawn, whatever the grid does under it)
                stats_fac['low_roofs_seen_m2'] += float(area[seen_].sum())
                keep_ |= seen_
                stats_fac['ground_roof_tris_dropped'] += int((~keep_).sum())
                # (left out they opened the house to the sky wherever the lawn ends short of its walls: a hall under a garden at (1000, 818),
                # w19. They lie under the lawn now, except where a stair or a tunnel goes down through them)
                if (~keep_).any():
                    strip_ = thin_roof_parts(T, area, fp, terrain)      # (of the whole roof: what is left of it before a lawn is no coping, w19)
                    under_ = sink(T[~keep_], terrain)
                    q_, h_ = ways.tree.query(shapely.buffer(shapely.polygons(under_[:, :, [0, 2]]), 1.5), predicate='intersects')
                    down_ = [ways.ways[int(w_)].get('steps') or ways.ways[int(w_)].get('tunnel') for w_ in h_]
                    free_ = np.ones(len(under_), bool)
                    free_[q_[np.asarray(down_, bool)] if len(q_) else []] = False
                    T = np.concatenate([T[keep_], under_[free_]])
                    strip_ = [np.concatenate([m_[keep_], np.zeros(int(free_.sum()), bool)]) for m_ in strip_]
                    n, area = tri_normals(T)
                    stats_fac['roofs_under_lawn_m2'] += float(area[keep_.sum():].sum())
            cap, dropt = strip_ or thin_roof_parts(T, area, fp, terrain)
            if dropt.any():
                stats_fac['thin_roof_dropped_tris'] += int(dropt.sum())
                stats_fac['thin_roof_dropped_parts'] += 1
                T, n, area, cap = T[~dropt], n[~dropt], area[~dropt], cap[~dropt]
            if cap.any():
                stats_fac['thin_roof_cap_tris'] += int(cap.sum())
            if not len(T):
                continue
            flat = float(np.sum(np.abs(n[:, 1]) * area) / max(area.sum(), 1e-6))
            if b['style'] == 'stone':
                samp = aerial.sample(rp)
                rc = tasteful_roof(samp, flat, seed)
            else:
                rc = tasteful_roof(aerial.sample(rp), flat, seed) if 'rgb' not in b else hex_rgb(b['rgb'])
            steep = steep_slopes(T, n)
            cap &= ~steep
            stats_fac['steep_slopes_m2'] += float(area[steep & (np.abs(n[:, 1]) < 0.2)].sum())
            vertical = (np.abs(n[:, 1]) < 0.2) & ~steep
            cols = np.where(vertical[:, None], wall_base[0][None, :], rc[None, :])
            kinds = np.where(vertical, wall_kind_plain, K_ROOF)
            # subtle per-slope variation
            slope_id = np.round(np.arctan2(n[:, 0], n[:, 2]) * 4).astype(np.int64)
            cols = cols * (0.97 + 0.06 * (((slope_id * 7919 + seed) % 13) / 13.0))[:, None]
            # thin strips (parapet / wall copings): stone cap in the wall colour, no tiles
            cols = np.where(cap[:, None], wall_base[0][None, :] * 0.9, cols)
            kinds = np.where(cap, wall_kind_plain, kinds)
            # slopes that end on the ground: the edge of a terrace, paved like it, no tin or tiles (w19)
            if b['walls'] is not None and not open_kind:
                ramp = ground_slopes(T, n, terrain)
                cols = np.where(ramp[:, None], hex_rgb(CONCRETE_WALL)[None, :], cols)
                kinds = np.where(ramp, K_WALL, kinds)
                stats_fac['ground_slopes_m2'] += float(area[ramp].sum())
            tri_list.append(T)
            others = None
            if b.get('kind') in SHED_KINDS:
                oh = [all_b[int(h)]['fp'] for h in fp_tree.query(fp, predicate='intersects')
                      if all_b[int(h)] is not b and all_b[int(h)].get('kind') not in SHED_KINDS]
                others = shapely.union_all(oh).buffer(1.0) if oh else None
            Ur, Er = shed_attrs(T, fp, b, vertical, n, others, terrain)
            if Ur is not None:
                stats_fac['shed_roof_tris'] += int((Er[:, 0, 1] > 0).sum())
            u_list.append(np.zeros((len(T), 3)) if Ur is None else Ur)
            Er = np.zeros((len(T), 3, 4)) if Er is None else Er
            # roof height above the DTM (orthophoto lean correction in the shader)
            Er[:, :, 3] = np.clip(T[:, :, 1] - terrain.height(T[:, :, 0], T[:, :, 2]), 0, 600)
            # construction era of the building on its roofs too (ext.w bits 13-15 after the ×2): the shader re-tints
            # old-town pitched roofs to tile even where the orthophoto reads grey-beige
            Er[:, :, 3] += int(era) * 4096
            # roof material code (ext.w bit 12 after the ×2): 1 = copper (green patina) spires
            if any(k_ in bname for k_ in COPPER_SPIRES):
                steep = (np.abs(n[:, 1]) < 0.6) & (T[:, :, 1].min(axis=1) > gmin + COPPER_SPIRES[next(k_ for k_ in COPPER_SPIRES if k_ in bname)])
                Er[steep, :, 3] += 2048
                stats_fac['copper_roof_tris'] += int(steep.sum())
            e_list.append(Er)
            col_list.append(np.column_stack([np.clip(cols, 0, 255), (kinds << 6 | s6)]))
            roof_top = max(roof_top, float(T[:, :, 1].max()))
            stats['roof_tris'] += len(T)
            # wide overhangs of walled buildings (kiosk butterfly roofs, cantilevered decks): a 0.2 m slab
            # (underside + edge fascia) instead of a zero-thickness sheet (QA w11 ouchy-w11-05)
            if wall_top is not None and b.get('kind') not in SHED_KINDS and len(T):
                cen_ = T.mean(axis=1)
                ov = ~shapely.contains_xy(fp.buffer(1.0), cen_[:, 0], cen_[:, 2])
                ov &= cen_[:, 1] - terrain.height(cen_[:, 0], cen_[:, 2]) > 1.5
                if ov.sum() >= 2:
                    Ov = roof_skirts(T[ov], fp, terrain, None, 0.2)
                    if len(Ov):
                        tri_list.append(Ov)
                        u_list.append(np.zeros((len(Ov), 3)))
                        e_list.append(np.zeros((len(Ov), 3, 4)))
                        col_list.append(np.column_stack([np.repeat(np.clip(wall_base[0] * 0.85, 0, 255)[None, :], len(Ov), axis=0),
                                                         np.full(len(Ov), wall_kind_plain << 6 | s6)]))
                        stats_fac['overhang_slab_tris'] += len(Ov)
                        stats_fac['overhang_slab_roofs'] += 1
            # floating roof edges: skirt walls (walled buildings) / a fascia (roof-only canopies)
            if b.get('kind') not in SHED_KINDS and not cuts and (wall_top is not None or id(b) in canopy_ids):
                Sk = roof_skirts(T, fp, terrain, wall_top, b.get('edge', 0.2))
                if wall_top is not None and not open_kind and len(Sk):
                    Sk = tall_skirts(Sk, fp)[1]   # (those of a storey and more are facades already)
                if len(Sk):
                    tri_list.append(Sk)
                    u_list.append(np.zeros((len(Sk), 3)))
                    e_list.append(np.zeros((len(Sk), 3, 4)))
                    sc = hex_rgb(b['rgb']) if 'rgb' in b else wall_base[0] * (1.0 if wall_top is not None else 0.8)
                    col_list.append(np.column_stack([np.repeat(np.clip(sc, 0, 255)[None, :], len(Sk), axis=0),
                                                     np.full(len(Sk), wall_kind_plain << 6 | s6)]))
                    stats_fac['roof_skirt_tris' if wall_top is not None else 'canopy_fascia_tris'] += len(Sk)
                    stats_fac['roof_skirt_buildings' if wall_top is not None else 'canopy_fascias'] += 1

        # eaves floating above the wall right under them (source gaps between LOD2 walls and roof, QA
        # ouchy-w12-01): a wall band from the eave down to that wall's top
        if wall_top is not None and roofs and b.get('kind') not in SHED_KINDS and not open_kind:
            if gaps_:   # (the tall ones are facades already)
                G_ = gap_panels(gaps_, fp)
                tri_list.append(G_)
                u_list.append(np.zeros((len(G_), 3)))
                e_list.append(np.zeros((len(G_), 3, 4)))
                col_list.append(np.column_stack([np.repeat(np.clip(wall_base[0], 0, 255)[None, :], len(G_), axis=0),
                                                 np.full(len(G_), wall_kind_plain << 6 | s6)]))
                stats_fac['eave_gap_tris'] += len(G_)
                stats_fac['eave_gap_buildings'] += 1

        # roof wings reaching far past the footprint (porch / carport roofs modelled in LOD2 without walls,
        # QA ouchy-w12-02: a 14 m L-wing of 2660): posts under the part beyond the walls
        if wall_top is not None and roofs:
            Ra_ = np.concatenate([rT for (_, rT, _) in roofs])
            cr_ = Ra_.mean(axis=1)
            out_ = ~shapely.contains_xy(fp.buffer(1.0), cr_[:, 0], cr_[:, 2])
            out_ &= cr_[:, 1] - terrain.height(cr_[:, 0], cr_[:, 2]) > 2.2
            if out_.sum() >= 2:
                wing = poly2d(Ra_[out_])
                if wing is not None and not wing.is_empty:
                    wing = wing.difference(fp.buffer(1.0))
                    wv_ = b['walls'].reshape(-1, 3, 3) if b['walls'] is not None else np.zeros((0, 3, 3))
                    wv_ = wv_[np.ptp(wv_[:, :, 1], axis=1) > 1.0] if len(wv_) else wv_
                    wc_ = wv_.mean(axis=1) if len(wv_) else np.zeros((0, 3))
                    for wp in polys_of(wing):
                        if wp.area < 12 or wp.buffer(-1.0).is_empty:
                            continue
                        if wp.area > 200:
                            # bigger wings are usually footprint mismatches (walls under them), not porches ...
                            # ... unless no wall stands under the wing: a roof-only canopy slab of the building
                            # (QA gare-w12-02: 216 m2 canopy of 1380 over the east end of Place de la Gare)
                            # and low (a canopy is one or two storeys up; 653's 14 m high "wings" are a mismatch)
                            inner_ = wp.buffer(-0.5)
                            if wp.area > 600 and b['kind'] not in SHED_KINDS or inner_.is_empty or (len(wc_) and
                                    shapely.contains_xy(inner_, wc_[:, 0], wc_[:, 2]).any()):
                                continue
                            cw_ = cr_[out_]
                            if float(np.median(cw_[:, 1] - terrain.height(cw_[:, 0], cw_[:, 2]))) > 8.0:
                                continue
                            stats_fac['wing_posts_big'] += 1
                        Pw = canopy_posts(wp, Ra_, terrain)
                        if len(Pw):
                            tri_list.append(Pw)
                            u_list.append(np.zeros((len(Pw), 3)))
                            e_list.append(np.zeros((len(Pw), 3, 4)))
                            col_list.append(np.column_stack([np.repeat(np.clip(wall_base[0] * 0.9, 0, 255)[None, :], len(Pw), axis=0),
                                                             np.full(len(Pw), wall_kind_plain << 6 | s6)]))
                            stats_fac['wing_posts'] += len(Pw) // 8
                            stats_fac['wing_post_wings'] += 1

        for q in b.get('open_under', ()):
            Pw = canopy_posts(q, np.concatenate([rT for (_, rT, _) in roofs]), terrain) if roofs else ()
            if len(Pw):
                tri_list.append(Pw)
                u_list.append(np.zeros((len(Pw), 3)))
                e_list.append(np.zeros((len(Pw), 3, 4)))
                col_list.append(np.column_stack([np.repeat(np.clip(wall_base[0] * 0.9, 0, 255)[None, :], len(Pw), axis=0), np.full(len(Pw), wall_kind_plain << 6 | s6)]))
        # roof-only structures stand on posts down to the current terrain (which later pipeline stages
        # may have flattened under them)
        P_ = None
        if id(b) in canopy_ids and b['walls'] is None and roofs and not b.get('hung'):      # (a canopy on the front of a house needs none)
            P_ = canopy_posts(fp, np.concatenate([rT for (_, rT, _) in roofs]), terrain)
            if len(P_) // 8 < 2 and fp.area > 25 and bi not in all_heroes and bi not in SEEN_SLABS:
                # a sizeable slab that only one post (or none) could carry: unsupported, dropped (QA gare-w11-09)
                tri_list.clear(); col_list.clear(); u_list.clear(); e_list.clear()
                stats_fac['dropped_unsupported_canopies'] += 1
                dropped_slabs.append((bi, round(fp.centroid.x), round(fp.centroid.y), 'unsupported canopy'))
                P_ = None
        elif open_kind and b['walls'] is not None and len(b['walls']) and roofs and b.get('kind') not in SHED_KINDS:
            # open structures with a few walls (carports, pergolas, covered terraces): the roof parts far from
            # those walls hung in the air (QA ouchy-w12-02, an L-shaped wing of 2660): posts there
            P_ = canopy_posts(fp, np.concatenate([rT for (_, rT, _) in roofs]), terrain)
            if len(P_):
                Wv = b['walls']
                wl = shapely.union_all([LineString(t[:, [0, 2]][[0, 1, 2, 0]]) for t in Wv
                                        if t[:, 1].max() - t[:, 1].min() > 1.0])
                grp = P_.reshape(-1, 8, 3, 3)
                cen_ = grp.mean(axis=(1, 2))
                far_ = np.array([wl.distance(shapely.Point(c_[0], c_[2])) > 2.0 for c_ in cen_]) if not wl.is_empty \
                    else np.ones(len(cen_), bool)
                P_ = grp[far_].reshape(-1, 3, 3)
                stats_fac['open_structure_posts'] += int(far_.sum())
        elif tri_list and b['walls'] is not None and float(min(t_[:, :, 1].min() for t_ in tri_list)) > gmin + 0.5:
            # lifted structure (all of it above the ground, passages open below): posts under its underside
            P_ = canopy_posts(fp, np.concatenate(tri_list), terrain)
        if P_ is not None:
            if len(P_):
                tri_list.append(P_)
                u_list.append(np.zeros((len(P_), 3)))
                e_list.append(np.zeros((len(P_), 3, 4)))
                # painted steel / cast-iron columns (Gare platforms: dark green-grey), not the building's plaster
                post_rgb = np.array(hex_rgb('#4b5650'), float)
                col_list.append(np.column_stack([np.repeat(post_rgb[None, :], len(P_), axis=0),
                                                 np.full(len(P_), K_WALL << 6 | s6)]))
                stats['canopy_posts'] += len(P_) // 8
        if not tri_list:
            continue
        T = np.concatenate(tri_list)
        C = np.concatenate(col_list)
        flip = orient_outward(T, C, fp)
        T[flip] = T[flip][:, [0, 2, 1]]
        stats['flipped_tris'] += int(flip.sum())
        Uc = np.concatenate(u_list)
        Uc[flip] = Uc[flip][:, [0, 2, 1]]
        Ec = np.concatenate(e_list)
        Ec[flip] = Ec[flip][:, [0, 2, 1]]
        top = max(roof_top, bheight_top)
        c = fp.centroid
        stats_fac['added_walls_with_u'] += sheet_u(T, Uc, Ec, C, c)
        # paths that still run through a wall drawn here (passages.py). Heroes draw these buildings themselves
        gates, shut = [], []
        if bi not in heroes and b['walls'] is not None:
            (T, C, Uc, Ec), gates, shut, rec_ = passages.settle(bi, fp, (T, C, Uc, Ec), terrain, paths, opened, float(T[:, :, 1].min()),
                                                                wall_base[0], wall_kind_plain << 6 | s6, roof_at, F_LINING, log,
                                                                {ways.ways[r_[0]]['id'] for r_ in on_roof}, surface)
            settled.extend(rec_)
            W_ = T[passages.walls_of(T)]
            openings.extend(passages.record(bi, gates, fp, W_, paths))
            mine_ = cut_records(bi, fp, b['cuts'], cuts, pass_ids, terrain, W_, paths)
            openings.extend(mine_)
            if gates or mine_:
                in_ = [(shapely.Polygon(np.reshape(o_['p'], (-1, 2))), o_['y']) for o_ in mine_]
                details = [d_ for d_ in details if d_[-1] != bi or not (passages.in_the_way(gates, d_[2], d_[3], d_[4], d_[6]) or any(
                    y_[0] - 1 < d_[3] < y_[1] + 0.6 and p_.distance(shapely.Point(d_[2], d_[4])) < d_[6] / 2 + 0.1 for p_, y_ in in_))]
        ck = chunk_of(c.x, c.y)
        chunks[ck]['T'].append(T)
        chunks[ck]['C'].append(C)
        chunks[ck]['U'].append(Uc)
        chunks[ck]['E'].append(Ec)
        bera[bi] = [int(era), int(gklas or 0), int(ashlar)]
        chunks[ck]['B'].append(np.full(len(T), bi, np.int64))   # footprint id per triangle (building replacement)
        b['top'] = top
        b['gmin'] = gmin
        b['chunk'] = ck

        # floating check (after burying): lowest wall vertex vs terrain at the footprint
        if b['walls'] is not None:
            lowest = float(T[:, :, 1].min())
            if lowest > gmin + 0.5 and b['kind'] not in NO_COLLIDER_KINDS:   # canopies are meant to float
                floating.append((b['uuid'], round(c.x), round(c.y), round(lowest - gmin, 1)))

        roofways.extend({'building': bi, 'way': ways.ways[h_]['id'], 'width': w_, 'pts': [[round(v_, 2) for v_ in p_] for p_ in pts_]}
                        for h_, pts_, w_, _ in on_roof)
        # collider footprint
        if not has_collider:
            for q in shut:       # (the wall across a path is solid even where the building has no collider)
                rings_out.extend((bi, gmin - 2.0, top, np.asarray(p.exterior.coords)[:-1]) for p in polys_of(q) if p.area > 0.55)
            continue
        g = fp.simplify(0.1, preserve_topology=True)
        if elevated is not None:
            g = g.difference(elevated)
        # open ground: courtyards / roof plazas / buried parts / lifted floors, except where a LOD2 wall
        # really stands in the rider's band
        nb_roofs = [rT for h in fp_tree.query(fp, predicate='intersects') if 'wing' not in all_b[int(h)] or 'wing' in b
                    for (_, rT, _) in all_b[int(h)].get('source', all_b[int(h)]['roofs']) + all_b[int(h)].get('shown', [])]
        # (a building's roofs may have joined a neighbour's UUID: use every roof over the footprint. w19: and those from `Building_solid`:
        # 70 houses whose roof the `Roof` layer lacks counted as courts one can ride into)
        roofT = np.concatenate(nb_roofs) if nb_roofs else None
        og = open_ground(b, g, terrain, roofT, b['floor'])
        if og is not None:
            strips = ground_wall_strips(b['walls'], terrain, og)
            opened = og if strips is None else og.difference(strips)
            a0 = g.area
            g = g.difference(opened)
            if a0 - g.area > 1:
                stats['open_ground_area'] += a0 - g.area
                stats['buildings_with_open_ground'] += 1
        if gap is not None:
            a0 = g.area
            g = g.difference(gap)
            if a0 - g.area > 0.5:
                stats['gap_cut_area'] += a0 - g.area
                stats['buildings_with_gap_cuts'] += 1
        for ring_, _, *low_ in WALLS_BY_HAND.get(bi, {}).get('under', ()):     # a recess by hand is open ground
            g = g if low_ else g.difference(Polygon(ring_).buffer(0.05, join_style='mitre'))
        # passages where LOD2 shows the building lifted over the way
        lp = None if tiny else lifted_passages(b, g, terrain, ways, roofT)
        if lp is not None:
            a0 = g.area
            g = g.difference(lp)
            if a0 - g.area > 0.5:
                stats['lifted_passage_area'] += a0 - g.area
                stats['lifted_passages'] += 1
        # ... they are decks at roof height, the collider is cut below
        for r_ in on_roof:
            a0 = g.area
            shut = [q.difference(r_[3]) for q in shut]     # (the path is on the roof, not at a door)
            g = g.difference(r_[3])
            stats['roofway_cut_area'] += a0 - g.area
        for s_ in ROOF_STRIPS:
            if s_['building'] == bi:
                ln_ = LineString([(p_[0], p_[2]) for p_ in s_['pts']])
                ends_ = [shapely.Point(ln_.coords[k_]).buffer(s_['width'] / 2) for k_ in (0, -1)]       # (out over the edge of the roof)
                g = g.difference(shapely.union_all([ln_.buffer(s_['width'] / 2, cap_style='flat', join_style='mitre')] + ends_))
        # tiny structures (huts, stair heads, pillars) never block a way through them
        if g.area < TINY and not shut and ways.through(g.buffer(0.3), 1.0):
            stats['tiny_dropped'] += 1
            continue
        if pass_tree is not None:
            for h in pass_tree.query(g, predicate='intersects'):
                if by_hand(pass_ids[int(h)]):
                    continue
                cut = passage_polys[int(h)]
                before = g.area
                inter = g.intersection(cut)
                g = g.difference(cut)
                if before - g.area > 0.5:
                    ic = inter.centroid
                    opening = int(h) in cut_ids or bool(elevated is not None and elevated.buffer(0.5).intersection(inter).area > 0.3 * inter.area)
                    passage_hits.append({'building': bi, 'osm': f"way/{pass_ids[int(h)]}", 'kind': pass_kinds[int(h)],
                                         'x': round(ic.x, 1), 'z': round(ic.y, 1), 'area': round(before - g.area, 1),
                                         'opening3d': opening})
        # what passages.py decided: the drawn openings are the holes in the collider, its doors are solid
        if shut:
            g = g.union(shapely.union_all(shut)).buffer(0)
        for P_ in gates:
            g = g.difference(P_.poly.buffer(0.02))
        doors = shapely.union_all(shut) if shut else None
        for p in polys_of(g):
            door = doors is not None and p.intersects(doors)      # (as thin as a wall)
            door = door or any(P_.arch and p.distance(P_.poly) < 0.05 for P_ in gates)      # the pier that carries an arch
            if p.area < (0.55 if door else 2.0):
                continue
            for q0 in split_holes(p):
                q0 = q0.simplify(0.05, preserve_topology=True)
                parts = [q0] if q0.is_valid else [Polygon(x.exterior) for x in polys_of(shapely.make_valid(q0))]
                for q in parts:
                    if not isinstance(q, Polygon) or q.area < (0.55 if door else 1.0) or not q.is_valid:
                        continue
                    ring = np.asarray(q.exterior.coords)[:-1]
                    if len(ring) < 3:
                        continue
                    rings_out.append((bi, gmin - 2.0, top, ring))
        stats['buildings_with_collider'] += 1
        collider_ids.append(bi)

    if listing:
        return
    # a hero's footprint stays, whatever the ground under it looks like now (hero layers read it; the mudac's was lost when
    # the terrain rose to the roof that swissBUILDINGS3D has there)
    have = {r_[0] for r_ in rings_out}
    for bi in (todo[job::jobs] if job is not None else ()):
        b = all_b[bi]
        if bi in all_heroes and bi not in have and b['kind'] not in NO_COLLIDER_KINDS and not b.get('open_roof'):
            g = b['fp'].simplify(0.1, preserve_topology=True).buffer(-0.02, join_style='mitre')
            for h in ways.tree.query(g, predicate='intersects'):
                g = g.difference(ways.lines[int(h)].buffer(1.2, cap_style='flat'))
            for p in polys_of(g):
                for q in split_holes(p) if p.area >= 2.0 else ():
                    c = np.asarray(q.exterior.coords)[:-1]
                    y0 = float(terrain.height(c[:, 0], c[:, 1]).min()) - 2.0
                    rings_out.append((bi, y0, y0 + 14.0 if b.get('top') is None else max(y0 + 6.0, float(b['top'])), c))
    # ---- merge the workers' results, in building order (same output for any number of jobs)
    part = {'chunks': {k: dict(v) for k, v in chunks.items()}, 'details': details, 'bera': bera, 'rings': rings_out,
            'stats': dict(stats), 'stats_fac': dict(stats_fac), 'floating': floating, 'passage_hits': passage_hits,
            'roofways': roofways, 'settled': settled, 'openings': openings, 'collider_ids': collider_ids, 'dropped_slabs': dropped_slabs, 'school_doors': school_doors, 'entered': entered,
            'built': {bi: {k: all_b[bi][k] for k in ('top', 'gmin', 'chunk')} for bi in bera}}
    parts = wait_jobs(part)
    chunks = defaultdict(lambda: {'T': [], 'C': [], 'U': [], 'E': [], 'B': []})
    runs = [(int(c_['B'][k][0]), ck, {f_: c_[f_][k] for f_ in c_}) for p_ in parts for ck, c_ in p_['chunks'].items()
            for k in range(len(c_['B']))]
    for _, ck, r_ in sorted(runs, key=lambda r: r[0]):
        for f_, a_ in r_.items():
            chunks[ck][f_].append(a_)
    details = sorted((d_ for p_ in parts for d_ in p_['details']), key=lambda d_: d_[-1])
    rings_out = sorted((r_ for p_ in parts for r_ in p_['rings']), key=lambda r_: r_[0])
    passage_hits = sorted((h_ for p_ in parts for h_ in p_['passage_hits']), key=lambda h_: h_['building'])
    roofways = sorted((r_ for p_ in parts for r_ in p_['roofways']), key=lambda r_: r_['building'])
    roofways = [r_ for r_ in roofways if all(r_['way'] != s_['way'] for s_ in ROOF_STRIPS)] + ROOF_STRIPS
    settled = sorted((r_ for p_ in parts for r_ in p_['settled']), key=lambda r_: (r_['building'], r_['way'], r_.get('x', 0)))
    openings = sorted((o_ for p_ in parts for o_ in p_['openings']), key=lambda o_: (o_['b'], o_.get('way', 0), o_['p']))
    for r_ in settled:
        log('PASSAGE', json.dumps(r_, ensure_ascii=False))
    collider_ids = sorted(i_ for p_ in parts for i_ in p_['collider_ids'])
    school_doors = sorted((d_ for p_ in parts for d_ in p_['school_doors']), key=lambda d_: d_[0])
    doors_ = {(d_[-1], round(d_[2]), round(d_[4])) for d_ in drop_details_under_bridges(details) if d_[0] == D_DOOR}      # (none in a passage or under a bridge)
    school_doors = [q_ for q_ in school_doors if any((q_[0], round(q_[2]) + i_, round(q_[3]) + j_) in doors_ for i_ in (-1, 0, 1) for j_ in (-1, 0, 1))]
    entered = sorted((tuple(d_) for p_ in parts for d_ in p_['entered']), key=lambda d_: (d_[0], d_[1:]))
    dropped_slabs = sorted((d_ for p_ in parts for d_ in p_['dropped_slabs']), key=lambda d_: d_[0])
    floating = [f_ for p_ in parts for f_ in p_['floating']]
    stats, stats_fac, bera = defaultdict(int), pre_stats, {}
    for p_ in parts:
        for a_, b_ in ((stats, p_['stats']), (stats_fac, p_['stats_fac'])):
            for k, v in b_.items():
                a_[k] += v
        bera.update(p_['bera'])
        for bi, v in p_['built'].items():
            all_b[bi].update(v)
    bera = {k: bera[k] for k in sorted(bera)}
    fronts = podiums.build(terrain.height, len(all_b))      # (w19) one-storey fronts under a terrace: behind all houses, no number moves
    for q_ in fronts:
        ck = chunk_of(*q_['at'])
        for f_ in 'TCUE':
            chunks[ck][f_].append(q_[f_])
        chunks[ck]['B'].append(np.full(len(q_['T']), q_['bi'], np.int64))
        rings_out.append((q_['bi'], q_['low'], q_['top'], q_['ring']))
        details.extend((*d_, q_['bi']) for d_ in q_['awnings'])
        bera[q_['bi']] = [q_['era'], 0, 0]

    solid_probes = make_solid_probes(all_b, collider_ids, fp_tree, terrain, ways, openings)
    log('chunks', len(chunks), 'rings', len(rings_out), dict(stats))
    log('facades', dict(stats_fac))
    log('floating buildings (lowest wall above ground min + 0.5 m):', len(floating), floating[:10])

    # ---- write raw chunk meshes for encode.mjs (welded, f32 positions, u8 colours, u32 indices)
    index = []
    raw_path = os.path.join(OUT_RAW, 'chunks.bin')
    total_tris = 0
    with open(raw_path, 'wb') as f:
        off = 0
        for (cx, cz) in sorted(chunks, key=lambda k: (k[1], k[0])):
            T = np.concatenate(chunks[(cx, cz)]['T'])
            C = np.concatenate(chunks[(cx, cz)]['C'])
            Uu = np.concatenate(chunks[(cx, cz)]['U']).reshape(-1, 1)
            Ee = np.concatenate(chunks[(cx, cz)]['E']).reshape(-1, 4)
            V = T.reshape(-1, 3)
            Cv = np.repeat(np.clip(np.round(C), 0, 255).astype(np.uint8), 3, axis=0)
            q = np.round(V * 100).astype(np.int64)
            ev = np.where(Ee[:, 1] > 0, np.clip(np.round((Ee[:, 0] + EXT_V_OFF) * 100), 0, 65535), 0).astype(np.int64)
            # facades: ext.z already encoded (era << 13 | height × 20); roofs: height above the DTM in 0.5 m
            # steps (+ roof material << 12); facades: balcony code (see facade_details)
            fac_ = (Ee[:, 1].astype(np.int64) & F_FACADE) > 0
            e2 = np.clip(np.round(np.where(fac_, Ee[:, 2], Ee[:, 2] * 100)), 0, 65535).astype(np.int64)
            e3 = np.clip(np.round(np.where(fac_, Ee[:, 3], Ee[:, 3] * 2)), 0, 65535).astype(np.int64)
            key = np.column_stack([q, np.round(Uu * 100).astype(np.int64), Cv.astype(np.int64),
                                   ev, Ee[:, 1].astype(np.int64), e2, e3])
            uniq, inv = np.unique(key, axis=0, return_inverse=True)
            inv = inv.ravel().astype(np.uint32)
            pos = (uniq[:, :4] / 100.0).astype(np.float32)   # x, y, z, u
            col = uniq[:, 4:8].astype(np.uint8)
            ext = uniq[:, 8:12].astype(np.uint16)             # v_enc, flags, facade height cm, roof height (0.5 m)
            idx = inv.reshape(-1, 3)
            good = (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
            idx = idx[good].ravel()
            tb = np.concatenate(chunks[(cx, cz)]['B'])[good]     # building (footprint id) per triangle, contiguous runs
            cut = np.flatnonzero(np.diff(tb)) + 1
            starts = np.concatenate([[0], cut])
            counts = np.diff(np.concatenate([starts, [len(tb)]]))
            bld = [[int(tb[s_]), int(s_), int(n_)] for s_, n_ in zip(starts, counts)]
            blobs = [pos.tobytes(), col.tobytes(), idx.astype(np.uint32).tobytes(), ext.tobytes()]
            o_ = np.cumsum([off] + [len(b_) for b_ in blobs])
            entry = {'cx': cx, 'cz': cz, 'verts': len(pos), 'tris': len(idx) // 3,
                     'pos': [int(o_[0]), len(blobs[0])], 'col': [int(o_[1]), len(blobs[1])],
                     'idx': [int(o_[2]), len(blobs[2])], 'ext': [int(o_[3]), len(blobs[3])], 'bld': bld}
            for bl in blobs:
                f.write(bl)
                off += len(bl)
            index.append(entry)
            total_tris += entry['tris']
    json.dump({'chunks': index}, open(os.path.join(OUT_RAW, 'chunks.json'), 'w'))
    json.dump(bera, open(os.path.join(OUT_RAW, 'eras.json'), 'w'))
    log('raw chunks written', len(index), 'tris', total_tris)
    json.dump(dropped_slabs, open(os.path.join(OUT_RAW, 'dropped_slabs.json'), 'w'))
    log('dropped ground slabs', dropped_slabs)

    # ---- footprints.bin.gz : 'CMF1' u32 count, then per ring: u32 id, f32 yMin, f32 yMax, u32 n, n*(f32 x, f32 z)
    buf = bytearray(b'CMF1')
    buf += struct.pack('<I', len(rings_out))
    for (bi, ymin, ymax, ring) in rings_out:
        buf += struct.pack('<IffI', bi, ymin, ymax, len(ring))
        buf += np.asarray(ring, dtype='<f4').tobytes()
    with gzip.open(os.path.join(OUT, 'footprints.bin.gz'), 'wb', compresslevel=9) as f:
        f.write(bytes(buf))

    # ---- details.bin.gz (render only): balconies + awnings as instances
    details = drop_details_under_bridges(details)
    write_details(details)
    with open(os.path.join(ROOT, 'data-raw/buildings/entered.json'), 'w') as f:      # entrance of entrances.json, house, x, y, z of its door, side of its plate; or why it has none (numbers.mjs)
        json.dump(entered, f, separators=(',', ':'))
    log('details', len(details), dict(stats_fac))

    # ---- meta.json (geometry sizes are filled in by encode.mjs)
    stars = {}
    for n_ in notable:
        if n_['landmark']:
            stars.setdefault(n_['name'], n_)
    meta = {
        'version': 1,
        'source': 'swisstopo swissBUILDINGS3D 3.0 (2020, LOD2) + SWISSIMAGE 2 m roof colours; names (c) OpenStreetMap contributors',
        'buildings': len(buildings), 'canopies': len(canopies),
        'colliderRings': len(rings_out),
        'triangles': total_tris,
        'stats': {k: (round(v, 1) if isinstance(v, float) else v) for k, v in stats.items()},
        'floating': len(floating),
        'osmFilled': len(filled),
        'passagesCut': len(passage_hits),
        'roofWalkways': len(roofways),
        # 500 random points deep inside ordinary buildings (>= 3 m from the outline and from any way, roof
        # >= 3 m above the DTM, floor at or below it): the collider must stay solid there (test/buildings)
        'solidProbes': solid_probes,
        'passagesWith3dOpening': sum(1 for p_ in passage_hits if p_['opening3d']),
        'passages': passage_hits,
        'osmPassageWays': len(osm_pass),
        'landmarks': [{'name': s['name'], 'x': s['x'], 'z': s['z'], 'ids': s['ids'],
                       'top': round(max(all_b[i].get('top', 0) for i in s['ids']), 1)} for s in stars.values()],
        # entrances of the schools: house, name (the largest house of each), x, z, heading, height for the name, width of the front
        'schools': [list(d_) for d_ in school_doors],
        # one-storey fronts under a terrace (podiums.py): number, level of the roof, bays (the signs and the shop windows read them)
        'podiums': [q_['meta'] for q_ in fronts],
        'notable': [{'name': n_['name'], 'x': n_['x'], 'z': n_['z'], 'ids': n_['ids'],
                     'top': round(max(all_b[i].get('top', 0) for i in n_['ids']), 1)} for n_ in notable],
    }
    json.dump(meta, open(os.path.join(OUT_RAW, 'meta.partial.json'), 'w'), ensure_ascii=False, indent=1)
    # roof walkways (decks over walkable roofs), registered by src/world/buildings/colliders.js
    json.dump({'version': 1, 'decks': roofways}, open(os.path.join(OUT, 'roofways.json'), 'w'), separators=(',', ':'))
    log('roof walkways', len(roofways))
    json.dump({'version': 1, 'openings': openings}, open(os.path.join(OUT, 'openings.json'), 'w'), separators=(',', ':'))
    log('openings', len(openings))
    # debug dump of footprints for reports
    log('done in', round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
