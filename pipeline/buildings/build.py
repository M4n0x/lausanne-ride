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
import tifffile
from pyproj import Transformer
from shapely.geometry import LineString, MultiPolygon, Polygon, box
from shapely.ops import split

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wkb  # noqa: E402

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

# ---- ground colliders (see README "Colliders")
RASTER = 0.5          # m, grid of the per-building roof / floor rasters
ROOF_WALK = 1.2       # roof surfaces less than this above the DTM are ridden over (buried buildings, roof plazas)
CLEAR = 2.4           # an underside more than this above the DTM leaves the ground open (building bridges, arcades)
TINY = 20.0           # m², structures this small never block a way that runs through them
CANOPY_WALL_CLR = 6.0  # roof-only structures get extruded walls (and a collider) only above this clearance + in OSM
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
BLIND_BRICK = {'Musée Cantonal des Beaux-Arts': '#6f6b66'}   # QA w10 gare-01: the MCBA is a blind grey-brick volume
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


def facade_dims(s6, tall=False, era=0):
    """Per-building floor pitch, ground-floor (plinth) height and window module (m), by construction era
    (ERA_*). The shader (src/world/buildings/facade.js, bDims) derives the same pitch and plinth from the
    6-bit seed, F_TALL and the era in ext.z."""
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
    ERA_BELLE: ['#e7e6e4', '#dddcd9', '#d2d2d0', '#c6c5c3', '#e0ddd8', '#d2cfca', '#ecebe9', '#dddddc',
                '#cac9c7', '#d3bd9b', '#dabfb2', '#dedacf'],
    ERA_INTER: ['#dcdbd8', '#e2e1df', '#cecdcb', '#c2c2c0', '#e5e4e2', '#d6d3cd', '#d3d5d5', '#dabdae',
                '#d7d2c5'],
    ERA_POST: ['#e6e6e5', '#d6d6d4', '#bfbfbe', '#d9d6d1', '#cecdcb', '#c5cacd', '#eaeae9', '#dadcdd',
               '#e2e2e0', '#d2c8c2', '#d6d1c4'],
    ERA_MOD: ['#c3c2c0', '#9c9ea0', '#e5e5e3', '#7a7978', '#aea8a0', '#dededc', '#d3d1cd'],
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


def building_era(b, fp, gmin, top, gwr, gwr_tree):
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
    height = top - gmin
    if k == 1242 or str(b.get('kind', '')).startswith('osm:garage'):
        if fp.area < 400 and height < 6.0:
            era = ERA_GARAGE
    elif fp.area < 70 and height < 6.5 and k not in (1110, 1121, 1122):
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
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon)]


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


def cut_walls(T, cuts, terrain=None):
    """Open building passages in the render mesh: remove the part of every vertical wall triangle that
    lies inside a passage corridor (2D polygon) below the passage ceiling. cuts: [(poly2d, top_y)] or
    [(poly2d, roof_cap, 'local')]: then the ceiling follows the terrain under each wall piece
    (min(ground + 3.4, roof_cap)), so passages climbing steps open too; pieces with < 2 m headroom stay."""
    import mapbox_earcut as earcut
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
            poly, top = cut[0], cut[1]
            local = len(cut) > 2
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
                    t_ = min(gmx + 3.4, top)
                    if t_ < gmx + 2.0 or ymin >= t_:
                        continue
                holes.append(box(ss.min(), ymin - 10, ss.max(), t_))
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


def passage_shell(fp, cuts, bottom, terrain=None):
    """Side walls + ceiling of the passages through a footprint (the tunnel lining). Returns (lining, front):
    front = the side walls of the gaps along the street (cut[3] < 0: LOD2 roof outline beyond the ground-floor
    outline): that is the building's real, recessed ground-floor facade, not a tunnel wall. A side wall lying in
    another corridor is left out: two adjoining corridors are one opening (QA w13 gare-04, a wall in the middle)."""
    import mapbox_earcut as earcut
    tris, front = [], []
    fp = MultiPolygon(polys_of(fp))

    def headroom(cut):
        q = fp.intersection(cut[0])
        if q.is_empty or len(cut) <= 2 or cut[2] is None:
            return True
        sp = shapely.get_coordinates(shapely.segmentize(q.boundary, 0.5))
        gq = terrain.height(sp[:, 0], sp[:, 1])
        return min(float(gq.max()) + 3.4, cut[1]) >= float(gq.min()) + 2.2
    is_open = [headroom(c_) for c_ in cuts]
    corridors = shapely.union_all([c_[0] for c_, o_ in zip(cuts, is_open) if o_]).buffer(0.06)
    solid = fp.difference(corridors)          # what stays of the building on the ground

    def faces_street(a, b, q):
        """The way runs along the facade, under the upper floors (an arcade), or nibbles a corner of the block:
        looking out from the middle of the side wall there is no other side wall, only the street."""
        m, d = (a + b) / 2, (b - a) / max(np.hypot(*(b - a)), 1e-9)
        nrm = np.array([-d[1], d[0]])
        if not q.contains(shapely.Point(*(m + nrm * 0.3))):
            nrm = -nrm
            if not q.contains(shapely.Point(*(m + nrm * 0.3))):
                return False
        ray = LineString([m + nrm * 0.25, m + nrm * 12.0])
        return not ray.intersects(solid)
    for ci, cut in enumerate(cuts):
        poly, top0 = cut[0], cut[1]
        inter = fp.intersection(poly).simplify(0.12)
        oth = [c_[0] for k_, c_ in enumerate(cuts) if k_ != ci and is_open[k_]]
        oth = shapely.union_all(oth).buffer(0.06) if oth else None
        for q in polys_of(inter):
            top = top0
            if len(cut) > 2:
                sp = shapely.get_coordinates(shapely.segmentize(q.exterior, 0.5))
                gq = terrain.height(sp[:, 0], sp[:, 1])
                top = min(float(gq.max()) + 3.4, top0)
                if top < float(gq.min()) + 2.2:
                    continue
            # side walls: corridor edges inside the footprint (not on its outline)
            inner = q.boundary.difference(fp.boundary.buffer(0.14))
            if oth is not None:
                inner = inner.difference(oth)
            for ln in getattr(inner, 'geoms', [inner]):
                if ln.is_empty or ln.geom_type != 'LineString':
                    continue
                c = np.array(ln.simplify(0.3).coords)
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
                    A0, B0, A1, B1 = [a[0], bottom, a[1]], [b2[0], bottom, b2[1]], [a[0], top, a[1]], [b2[0], top, b2[1]]
                    is_f = len(cut) > 3 and cut[3] < 0 or faces_street(a, b2, q)
                    # facing the corridor (orient_outward cannot tell inside a footprint): the shader looks up the
                    # street in front of a wall, doors and awnings hang on that side
                    m_, d_ = (a + b2) / 2, (b2 - a) / np.hypot(*(b2 - a))
                    n_ = np.array([-d_[1], d_[0]])            # normal of the winding A0 B0 B1
                    if min(q.distance(shapely.Point(*(m_ - n_ * t_))) - q.distance(shapely.Point(*(m_ + n_ * t_))) for t_ in (0.1, 0.35)) < -1e-3:
                        A0, B0, A1, B1 = B0, A0, B1, A1
                    (front if is_f else tris).extend([[A0, B0, B1], [A0, B1, A1]])
            rings = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
            v2 = np.vstack(rings)
            idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings]).astype(np.uint32))
            if len(idx):
                P = np.column_stack([v2[:, 0], np.full(len(v2), top), v2[:, 1]])
                tris += P[np.asarray(idx).reshape(-1, 3)].tolist()
    return np.asarray(tris, dtype=np.float64).reshape(-1, 3, 3), np.asarray(front, dtype=np.float64).reshape(-1, 3, 3)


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


def passage_corridor(p):
    pts = p['pts']
    if len(pts) < 2:
        return None
    try:
        w = float(str(p['tags'].get('width', '')).replace('m', '').strip())
    except ValueError:
        w = PASSAGE_WIDTH.get(p['kind'], 3.0)
    w = max(w, 2.0) + 1.0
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
        open_ |= roof - g < ROOF_WALK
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

    def corridor(self, h, pc, half=None, cap='flat'):
        w = self.ways[h]
        if half is None:
            half = max(float(w.get('width') or 2.0) / 2, 1.0) + 0.6
        return pc.buffer(half, cap_style=cap, join_style='round')


def osm_gap_cuts(fp, osm_polys, osm_tree, ways):
    """Where swisstopo's footprint (roof outline) reaches beyond OSM's ground-level outline and a way runs
    through that strip (pavement under eaves, a passage between two OSM buildings, an arcade), cut a
    corridor along the way. Also where OSM (2026) has no building at all over a 2020 swisstopo footprint
    and a way runs through it (demolished / rebuilt since). Returns a polygon or None."""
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
            # round ends: where two ways meet at a junction a flat-capped corridor leaves a notch
            cuts.append(ways.corridor(h, pc, cap='round').intersection(strict.buffer(0.1, join_style='mitre')))
            cuts.append(ways.corridor(h, pc, 0.8).intersection(comp))
    cuts = [c for c in cuts if not c.is_empty and c.area > 0.3]
    return shapely.union_all(cuts) if cuts else None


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


def make_solid_probes(all_b, ids, fp_tree, terrain, ways, n=500, seed=7):
    rng = np.random.default_rng(seed)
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
            if len(ways.tree.query(pt.buffer(3.0), predicate='intersects')):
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
    if not len(P):
        P = np.array([inner.representative_point().coords[0]])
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
    {'building': 1012, 'way': 360123305, 'width': 5.6, 'pts': [[430.3, 511.6, -607.6], [518.6, 511.6, -553.4]]},
    {'building': 1012, 'way': 360123305, 'width': 4.2, 'pts': [[516.7, 511.6, -552.5], [528.7, 511.6, -572.0]]},
]


def roof_walkways(g, roofT, terrain, ways):
    """Ways that run across a roof which is the real walking surface (plazas / terraces on buildings dug
    into Lausanne's slopes): the way reaches the roof edge at ground level, the roof is smooth along it.
    Returns [(way index, deck points [(x, y, z)], corridor polygon)]."""
    out = []
    if roofT is None or g.is_empty:
        return out
    for h, pc in ways.through(g.buffer(0.3, join_style='mitre'), min_len=3.0):
        n = max(2, int(math.ceil(pc.length / 1.0)) + 1)
        Q = np.array([pc.interpolate(i / (n - 1), normalized=True).coords[0] for i in range(n)])
        R = roof_at(roofT, Q)
        G = terrain.height(Q[:, 0], Q[:, 1])
        inside = shapely.contains_xy(g, Q[:, 0], Q[:, 1])
        if not inside.any():
            continue
        Rk = np.where(np.isnan(R), G, R)           # no roof: ground
        rel = Rk - G
        if np.any(rel[inside] > ROOFWAY_MAX) or np.all(rel[inside] < ROOF_WALK):
            continue
        if np.any(np.abs(np.diff(Rk)) > max(0.6, ROOFWAY_GRADE * pc.length / (n - 1))):
            continue
        # both ends must meet the ground (or the roof) smoothly
        d0 = (Q[1] - Q[0]) / max(np.hypot(*(Q[1] - Q[0])), 1e-6)
        d1 = (Q[-1] - Q[-2]) / max(np.hypot(*(Q[-1] - Q[-2])), 1e-6)
        e0, e1 = Q[0] - d0 * 1.5, Q[-1] + d1 * 1.5
        g0, g1 = float(terrain.height(e0[0], e0[1])), float(terrain.height(e1[0], e1[1]))
        if abs(Rk[0] - g0) > 1.2 or abs(Rk[-1] - g1) > 1.2:
            continue
        pts = [(float(e0[0]), g0, float(e0[1]))] + [(float(q[0]), float(y) + 0.03, float(q[1])) for q, y in zip(Q, Rk)] + \
              [(float(e1[0]), g1, float(e1[1]))]
        corr = LineString([(p_[0], p_[2]) for p_ in pts]).buffer(1.2, cap_style='flat', join_style='round')
        out.append((h, pts, corr))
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


LEFTOVER_MAX = 12.0   # m², collider islands smaller than this left inside a mostly opened footprint are dropped


def hero_ids():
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
        elif isinstance(o, int) and key in ('ids', 'id', 'hidden', 'hiddenIds', 'hide', 'building', 'buildings', 'footprint'):
            ids.add(o)
    for f in glob.glob(os.path.join(ROOT, 'public/data/hero-*/*.json')) + glob.glob(os.path.join(ROOT, 'public/data/heroes/*.json')) \
            + glob.glob(os.path.join(ROOT, 'public/data/landmarks/*.json')):
        try:
            walk(json.load(open(f)))
        except Exception:
            pass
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
    process(terrain, aerial, buildings, canopies, notable, all_b, osm_b, osm_pass, filled, t0)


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


def prepare(terrain):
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
    walled = 0
    for cnp in canopies:
        T_ = cnp['roofs'][0][1]
        c_ = cnp['fp'].centroid
        clr = float(T_[:, :, 1].min() - terrain.height(c_.x, c_.y))
        if clr > CANOPY_WALL_CLR and cnp['kind'] not in ('Flugdach', 'Offenes Gebaeude', 'Treibhaus'):
            W_, F_ = walls_from_roof(cnp['fp'], T_, terrain.min_under(cnp['fp']))
            if len(W_):
                cnp['walls'], cnp['floor'] = W_, F_
                walled += 1
    log('canopies', len(canopies), 'given walls', walled)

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
    return {'buildings': buildings, 'canopies': canopies, 'notable': notable, 'all_b': all_b,
            'osm_b': osm_b, 'osm_pass': osm_pass, 'filled': filled}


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
    n = np.array([-d[1], d[0]])
    if fp.contains(shapely.Point(*(m + n * 0.6))):
        n = -n
    p = m + n * np.array([1.0, 3.0, 5.0, 7.0])[:, None]
    g = terrain.height(p[:, 0], p[:, 1])
    return bool(g[1:].max() - g[0] <= 0.8)


def facade_attrs(T, U, pid, vertical, kinds, nP, s6, gmin, terrain, kind_win, fp, shop_tree, shops, stats, tall=False,
                 era=ERA_UNK, base_over=None, ways=None, module_k=1.0):
    """Facade shader attributes for one building's walls.

    Returns (U, E, kinds): U in *bay units* on windowed facades (integer bays per wall: no cut windows at
    corners), E[..., 0] = v (m above the facade's street level, floor lines aligned across the building's
    facades), E[..., 1] = flags (bay width cm | F_SHOP | F_FACADE). Facades too short for one bay lose
    their windows."""
    era = np.broadcast_to(np.asarray(era), (nP,))
    dims = np.array([facade_dims(s6, tall, int(e_)) for e_ in era]).reshape(nP, 3)
    pitch, plinth, module = dims[:, 0], dims[:, 1], dims[:, 2] * module_k
    E = np.zeros((len(T), 3, 4))
    if not vertical.any():
        return U, E, kinds, None
    L = np.zeros(nP)
    np.maximum.at(L, pid, U.max(axis=1))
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
                for h in (hits if len(segs) else ()):
                    pt = shapely.Point(shops[int(h)])
                    d = np.array([s_.distance(pt) for s_ in segs])
                    sel = cand[(d <= d.min() + 1e-6) | (d <= 3.0)]
                    flags[sel] |= F_SHOP
                stats['shop_buildings'] += 1
    stats['facade_planes'] += int(ground.sum())
    v = T[:, :, 1] - base[pid][:, None]
    E[:, :, 0] = np.where(vertical[:, None], v, 0.0)
    E[:, :, 1] = np.where(vertical, flags[pid], 0)[:, None]
    # facade height (top - street level), constant per facade: the shader gets the distance below the
    # eaves as H - v (eaves AO, cornice)
    top = np.full(nP, -np.inf)
    np.maximum.at(top, pid, T[:, :, 1].max(axis=1))
    E[:, :, 2] = np.where(vertical, np.clip(top - base, 0, 600)[pid], 0.0)[:, None]
    info = {'base': base, 'L': L, 'flags': flags, 'pitch': pitch, 'plinth': plinth, 'ground': ground, 'top': top}
    return U, E, kinds, info


D_BALCONY, D_AWNING, D_IRON, D_DOOR = 0, 1, 2, 3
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


DOOR_BAYS = {1: (4, 1), 2: (5, 2), 3: (7, 3)}    # street-door pattern code -> bays k with k % m == r (= facade.js)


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


def house_looks(T, pid, vertical, nsum):
    """{plane: HOUSE_LOOKS entry} for one building's walls."""
    out = {}
    cen = T.mean(axis=1)[:, [0, 2]]
    for h in HOUSE_LOOKS:
        a, b = np.array(h['line'][0]), np.array(h['line'][1])
        ln = LineString([a, b])
        if not len(cen) or np.hypot(*(cen - (a + b) / 2).T).min() > 12:
            continue
        d = (b - a) / np.hypot(*(b - a))
        for p_ in np.unique(pid[vertical]):
            m = (pid == p_) & vertical
            n = nsum[p_] / max(np.linalg.norm(nsum[p_]), 1e-9)
            if abs(n @ d) < 0.2 and ln.distance(shapely.Point(*cen[m].mean(axis=0))) < 0.8:
                out[int(p_)] = h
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


def facade_details(T, Um, pid, vertical, kinds, info, tan, nsum, u0, fp, b, seed, stats, era=ERA_UNK, gklas=0,
                   terrain=None, roofT=None, looks=None):
    """Balconies (residential blocks, by era, hashed) and awnings (shopfronts) for one building's facades.
    Returns [(kind, variant, x, y, z, angle, width)] with angle = heading of the outward normal."""
    out, codes, dcodes = [], {}, {}
    if np.all(np.isin(np.asarray(era), (ERA_SMALL, ERA_GARAGE))):
        return out, codes, dcodes
    residential = b.get('style') == 'plain' and (b.get('kind') in BALC_KINDS or gklas in RESIDENTIAL_GKLAS)
    shops_only = not residential
    if b.get('style') != 'plain':
        return out, codes, dcodes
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
        if bay <= 0 or L < 6:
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
            for k in range(nb if p_ not in (looks or {}) else 0):      # a known house has the awnings of its photo: none
                if (h32(f'{hsh}:{k}') & 3) == 0:
                    continue
                uc = (k + 0.5) * bay
                y = base + plinth - 0.55
                if terrain is not None:
                    # on a slope the awning follows the street, not the building base: its top stays 2.75 m over
                    # the highest ground under its span (1.4 m out, = the signs layer's rule); dropped when that
                    # pushes it past the first-floor windows (QA w9 slopes)
                    sp = np.array([o + t * (uc + s_ * (bay / 2 - 0.2)) + nrm * d_ for s_ in (-1, 0, 1) for d_ in (0.3, 1.4)])
                    gmax = float(terrain.height(sp[:, 0], sp[:, 1]).max())
                    y = max(y, gmax + 2.75)
                    if y > base + plinth + 0.8:
                        stats['awnings_dropped_slope'] += 1
                        continue
                if poly.contains(shapely.box(uc - bay / 2 + 0.2, y - 0.3, uc + bay / 2 - 0.2, y + 0.2)):
                    q = o + t * uc + nrm * 0.02
                    if roofT is not None:
                        # no awning through or right under a canopy (QA w13 flon-05, slopes-20)
                        ry = np.concatenate([roof_levels(roofT, *(q + nrm * d_ + t * s_)) for d_ in (0.5, 1.2)
                                             for s_ in (-bay / 3, bay / 3)])
                        if ((ry > y - 1.3) & (ry < y + 1.2)).any():
                            stats['awnings_dropped_canopy'] += 1
                            continue
                    out.append((D_AWNING, hsh % 6, q[0], y, q[1], ang, bay - 0.35))
                    stats['awnings'] += 1
            if p_ not in (looks or {}):
                continue
        # street doors (instanced, details.js): in the middle of a bay whose ground-floor window the shader leaves
        # out (door code, ext.z bits 11-12): on the piers a 1.3 m door covered both windows beside it (QA w13
        # gare-08, ouchy-23). Each sill on the street in front of it, not on the facade's floor-line base (that left
        # doors 2 m up on downhill pavements and half buried uphill, QA w9/w10 oldtown-19 / oldtown-w10-12)
        if terrain is not None and info['ground'][p_] and bay >= 1.9 and nb >= 2 and not info['flags'][p_] & F_SHOP:
            best = None
            for j in range(3):
                code = 1 + (hsh // 7 + j) % 3
                m_, r_ = DOOR_BAYS[code]
                good, bad = [], 0
                for k in range(r_, nb, m_):
                    uc = (k + 0.5) * bay
                    q = o + t * uc
                    sp = np.array([q + nrm * 0.5 + t * s_ for s_ in (-0.5, 0.0, 0.5)])
                    gq = terrain.height(sp[:, 0], sp[:, 1])
                    y = float(gq.min()) - 0.04
                    if float(gq.max()) - float(gq.min()) > 0.6 or y + 2.3 > base + plinth - 0.1 or \
                            not poly.contains(shapely.box(uc - 0.65, y + 0.1, uc + 0.65, y + 2.3)):
                        bad += 1
                        continue
                    good.append((q + nrm * 0.01, y))
                if good and (best is None or len(good) - 2 * bad > best[0]):
                    best = (len(good) - 2 * bad, code, good)
                    if not bad:
                        break
            if best is None:
                stats['doors_skipped'] += 1
            else:
                dcodes[p_] = best[1]
                for qq, y in best[2]:
                    out.append((D_DOOR, (hsh >> 3) % 8, qq[0], y, qq[1], ang, 1.3))
                    stats['doors'] += 1
        look = (looks or {}).get(p_)
        if look:
            if look['balcony'] is None:
                continue
            pattern, floors, dkind = look['balcony'][0], look['balcony'][1], D_IRON
        # balconies: a share of the street facades per era; per facade a bay pattern
        elif shops_only or (hsh % 100) >= share * 100 or not info['ground'][p_]:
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
                q = o + t * uc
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
            # ext.w for the shader: bits 0-1 pattern + 1, bit 2 parity, bits 3-10 bay count, bits 11-14 top
            # balcony floor (1-based), bit 15: only the first and the top balcony floor have balconies
            fmax = max(1, min(15, int(round((max(d_[3] for d_ in out[n0:]) - (base + plinth)) / pitch)) + 1))
            codes[p_] = (pattern + 1) | (par << 2) | (min(nb, 255) << 3) | (fmax << 11) | \
                ((1 << 15) if floors in ('ends', 'first') else 0)
    return out, codes, dcodes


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


def roof_wall_gaps(R, W, fp, min_gap=1.0, reach=1.2):
    """Open roof edges (eaves) that float above the LOD2 wall right under them (QA ouchy-w12-01: footprint
    2500's walls stop at +11.8 m, its hipped roof starts at +13.3..14.1 m, sky through the band; only 13 cm
    sliver triangles reach the eave, so the building-wide wall top looked closed). The local wall top is
    the highest wall triangle (> 0.5 m tall) within `reach` of the edge midpoint. Returns
    [(A, B, length, gap, local_top)] for edges near the footprint whose lower end is more than `min_gap`
    above it."""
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
        p_, k_ = tree.query(q0, predicate='intersects')
        deep = np.zeros(len(P), bool)
        deep[tree.query(q1, predicate='intersects')[0]] = True      # a canopy, not an eave
        k_ = flat[k_]
        y = T[k_, 0, 1] - (n[k_, 0] * (P[p_, 0] - T[k_, 0, 0]) + n[k_, 2] * (P[p_, 1] - T[k_, 0, 2])) / n[k_, 1]
        hit = (top[p_] > y + 1.6) & np.isfinite(top[p_]) & ~deep[p_]
        if hit.sum() < 3:
            continue
        run = shapely.union_all(shapely.linestrings(np.stack([P[p_[hit]] + N[p_[hit]] * 0.03, P[p_[hit]] + N[p_[hit]] * 1.3], axis=1)).tolist())
        area = run.buffer(0.27, cap_style='flat').buffer(0.02)
        area = shapely.union_all([z for z in polys_of(area) if z.area > 1.5])
        if not area.is_empty:
            out[ri] = (np.unique(k_[hit]), area.difference(fp.buffer(0.02)))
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
        if b['style'] == 'oldstone' and any(k in nm for k in MOLASSE_NAMES):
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


def process(terrain, aerial, buildings, canopies, notable, all_b, osm_b, osm_pass, filled, t0):
    # ---- per building processing
    chunks = defaultdict(lambda: {'T': [], 'C': [], 'U': [], 'E': [], 'B': []})
    shops = shop_points()
    gwr = gwr_points()
    gwr_tree = shapely.STRtree(shapely.points(gwr[0])) if len(gwr[0]) else None
    log('gwr buildings', len(gwr[0]))
    details = []
    bera = {}   # footprint id -> [era, GWR class, ashlar] (pipeline/buildings/shopfronts.mjs)
    shop_tree = shapely.STRtree(shapely.points(shops)) if len(shops) else None
    log('shop points', len(shops))
    stats_fac = defaultdict(int)
    rings_out = []
    stats = defaultdict(int)
    floating = []
    wall_rgb_cache = {}
    passage_polys, pass_ids, pass_kinds = [], [], []
    for p_ in osm_pass:
        c_ = passage_corridor(p_)
        if c_ is not None and not c_.is_empty:
            passage_polys.append(c_)
            pass_ids.append(p_['id'])
            pass_kinds.append(p_['kind'])
    pass_tree = shapely.STRtree(passage_polys) if passage_polys else None
    passage_hits = []
    roofways = []
    collider_ids = []
    ways = Ways()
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
    church_parts = split_styles(all_b, notable, osm_b, pre_stats)
    todo = selected_buildings(all_b)
    jobs = max(1, min(int(os.environ.get('BLD_JOBS', '0')) or min(6, (os.cpu_count() or 2) // 2), len(todo) or 1))
    job, wait_jobs = fork_jobs(jobs)       # the buildings are independent: shared out over forked workers
    for bi in (todo[job::jobs] if job is not None else ()):
        b = all_b[bi]
        fp = b['fp']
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
            if buried_ and (deep_ or float(np.median(cen_[:, 1] - terrain.height(cen_[:, 0], cen_[:, 2]))) < 1.0):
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
        tops = [float(rT[:, :, 1].max()) for (_, rT, _) in b['roofs'] if len(rT)]
        if b['walls'] is not None and len(b['walls']):
            tops.append(float(b['walls'][:, :, 1].max()))
        era, gyear, gklas, ghits, old_town = building_era(b, fp, gmin, max(tops) if tops else gmin, gwr, gwr_tree)
        stats_fac[f'era_{ERA_NAMES[era]}'] += 1
        ashlar = False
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
        if tall:
            stats_fac['tall_window_buildings'] += 1
        bheight_top = gmin

        # roof-only structures: walls (and a collider) only when they are high (a building whose LOD2 walls
        # are missing), not for canopies / slabs a few metres above the ground
        if id(b) in canopy_ids and b['walls'] is not None:
            T_ = b['roofs'][0][1]
            c_ = fp.centroid
            if float(T_[:, :, 1].min() - terrain.height(c_.x, c_.y)) <= CANOPY_WALL_CLR:
                b['walls'], b['floor'] = None, None
                stats['canopy_walls_dropped'] += 1
        has_collider = b['walls'] is not None and b['kind'] not in NO_COLLIDER_KINDS
        tiny = fp.area < TINY

        # passages through this footprint: OSM tunnel=building_passage / covered=yes ways, and ways running
        # where swisstopo's roof outline reaches beyond OSM's ground outline (eaves over pavements, gaps
        # between two OSM buildings). Each opens the collider and, where there is headroom, the render.
        cuts, cut_ids, gap = [], set(), None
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
                    if inter.area < 0.5:
                        continue
                    cuts.append((cp, roof_cap(inter), 'local', int(h)))
            gap = None if tiny else osm_gap_cuts(fp, osm_ground, osm_tree, ways)
            if gap is not None:
                for q in polys_of(gap):
                    cuts.append((q.buffer(0.05, join_style='mitre'), roof_cap(q), 'local', -1))
        elif b['walls'] is not None and b['roofs'] and not tiny and b['kind'] == 'Offenes Gebaeude':
            # open structures (no collider) that ways run through: a covered ramp / walk under a deck (way
            # 363725083 through block 800 under the Terrasse Jean-Monnet, QA flon-w11-02) showed the inside of
            # the block. Render-only passage: walls cut, a ceiling and a floor along the way
            allroof = np.concatenate([rT for (_, rT, _) in b['roofs']])
            rc = allroof.mean(axis=1)
            for h, pc in ways.through(fp.buffer(0.3, join_style='mitre'), min_len=3.0, tails=True):
                q = ways.corridor(h, pc, cap='round').intersection(fp.buffer(0.3, join_style='mitre'))
                if q.is_empty or q.area < 1.0:
                    continue
                over = shapely.contains_xy(q.buffer(1.0), rc[:, 0], rc[:, 2])
                cap_ = float(allroof[over][:, :, 1].min()) - 0.3 if over.any() else 1e9
                for qq in polys_of(q):
                    cuts.append((qq, cap_, 'local', -1))
                stats_fac['open_structure_passages'] += 1
        b['cuts'] = cuts
        # the drawn roofs (the colliders below keep judging by the source roofs)
        roofs = b['roofs'] if open_kind or b.get('kind') in SHED_KINDS else clean_roofs(b['roofs'], b['walls'], fp, stats_fac)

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
                    T, nchanged = cut_walls(T, [cut[:3]], terrain)
                    stats['passage_wall_tris_changed'] += nchanged
                    if nchanged and cut[3] >= 0:
                        cut_ids.add(cut[3])
                    if nchanged and cut[3] < 0:
                        stats['gap_cuts_rendered'] += 1
                shell, front = passage_shell(fp, cuts, newy, terrain)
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
            n, area = tri_normals(T)
            ok = area > 1e-4
            T, n, area, is_front = T[ok], n[ok], area[ok], is_front[ok]
            # window flag per wall plane (grouped by normal + offset)
            inv = planar_groups(T, n)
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
            if len(wall_base) > 1:
                pid = inv.ravel()
                cols = np.array([wall_base[(h32(f'{seed}:{p}') % len(wall_base))] for p in range(len(plane_area))])[pid]
                cols = cols * (0.96 + 0.08 * ((pid * 2654435761 % 97) / 97.0))[:, None]
            else:
                cols = np.repeat(wall_base[0][None, :], len(T), axis=0)
            if church_tri.any():
                cols[church_tri] = hex_rgb(MOLASSE[seed % len(MOLASSE)])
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
            if len(ghits) > 1 and era in ERA_PALETTE and era not in (ERA_SMALL, ERA_GARAGE) and b['style'] == 'plain' \
                    and not (is_molasse or tall or ashlar):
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
                    if vertical[pid == p_].any() and not church_tri[pid == p_].any():
                        cols[pid == p_] = np.array(jitter(hex_rgb(pal[h32(f'gwr{j}') % len(pal)]), h32(f'gwr{j}') >> 8, 0.03))
                stats_fac['multi_era_blocks'] += int(len(set(plane_era.tolist())) > 1)
            looks = house_looks(T, pid, vertical, nsum) if not church_tri.any() else {}
            for p_, h_ in looks.items():
                plane_era[p_] = h_['era']
                cols[pid == p_] = hex_rgb(h_['wall'])
                stats_fac['house_look_planes'] += 1
            looked = np.isin(pid, list(looks))
            # recessed ground floors: one low storey hung under the upper floors; single storeys (attics, bridges):
            # their floor line at their own foot. Both with post-war dimensions (3.0-3.3 m, wide windows)
            base_over = np.full(nPl, np.nan)
            py0, py1 = np.full(nPl, np.inf), np.full(nPl, -np.inf)
            np.minimum.at(py0, pid, T[:, :, 1].min(axis=1))
            np.maximum.at(py1, pid, T[:, :, 1].max(axis=1))
            front_pl = np.bincount(pid, weights=is_front, minlength=nPl) >= np.bincount(pid, minlength=nPl)
            for p_ in np.nonzero(front_pl | low_win)[0]:
                if plane_era[p_] != ERA_OLD or low_win[p_]:
                    plane_era[p_] = ERA_POST
                pi_, pl_, _ = facade_dims(s6, False, int(plane_era[p_]))
                base_over[p_] = py1[p_] - pl_ if front_pl[p_] else py0[p_] - pl_ - pi_
            U, E, kinds, finfo = facade_attrs(T, U, pid, vertical, kinds, nPl, s6, gmin, terrain,
                                              wall_kind_win, fp, shop_tree, shops, stats_fac, tall, plane_era,
                                              base_over, ways, 1.45 if civic_old else 1.0)
            door_code = np.zeros(nPl, np.int64)
            civic = is_molasse or tall or ashlar or retaining
            if finfo is not None and (looks or not civic):   # no balconies on civic stone buildings
                nb_ = [rT for h in fp_tree.query(fp.buffer(2.0), predicate='intersects') for (_, rT, _) in all_b[int(h)]['roofs']]
                dets, codes, dcodes = facade_details(T, Um, pid, vertical, np.where(looked | (not civic), kinds, K_WALL), finfo, tan, nsum,
                                                     u0, fp, b, seed, stats_fac, plane_era, gklas, terrain,
                                                     np.concatenate(nb_) if nb_ else None, looks)
                for p_, code in dcodes.items():
                    door_code[p_] = code
                details.extend(tuple(d_) + (bi,) for d_ in dets)
                for p_, code in codes.items():
                    msk = (pid == p_) & vertical
                    E[msk, :, 3] = code
                    E[msk, :, 1] += F_BALC
            if finfo is not None and civic:
                fac = vertical & (E[:, 0, 1] > 0) & ~looked
                E[fac, :, 1] += F_STONE
            # ext.z = era << 13 | street-door bays << 11 | facade height in 5 cm steps (integer, written as is)
            fac = E[:, 0, 1] > 0
            E[fac, :, 2] = (plane_era[pid] * 8192 + door_code[pid] * 2048)[fac][:, None] + np.clip(np.round(E[fac, :, 2] * 20), 0, 2047)
            if finfo is not None and any(h_['ground'] for h_ in looks.values()):
                lv_ = {p_: float(finfo['base'][p_] + finfo['plinth'][p_]) for p_, h_ in looks.items() if h_['ground']}
                T, pid, (U, E, cols, kinds), low_ = split_walls_at(T, pid, lv_, [(U, True), (E, True), (cols, False), (kinds, False)])
                for p_ in lv_:
                    cols[low_ & (pid == p_)] = hex_rgb(looks[p_]['ground'])
            tri_list.append(T)
            u_list.append(U)
            e_list.append(E)
            col_list.append(np.column_stack([np.clip(cols, 0, 255), (kinds << 6 | s6)]))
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
            if not open_kind and len(T):
                # roof pieces lying on the ground (a roof park whose ground the terrain now lifts to the roof,
                # Mon-Repos 1012, QA stfrancois-w11-01): drawn they z-fought with the lawn and paths
                cen_ = T.mean(axis=1)
                dz_ = np.abs(cen_[:, 1] - terrain.height(cen_[:, 0], cen_[:, 2]))
                flat_ = np.abs(n[:, 1]) > 0.9
                keep_ = ~(flat_ & (dz_ < 0.5))
                stats_fac['ground_roof_tris_dropped'] += int((~keep_).sum())
                T, n, area = T[keep_], n[keep_], area[keep_]
            cap, dropt = thin_roof_parts(T, area, fp, terrain)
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
                rc = tasteful_roof(aerial.sample(rp), flat, seed)
            vertical = np.abs(n[:, 1]) < 0.2
            cols = np.where(vertical[:, None], wall_base[0][None, :], rc[None, :])
            kinds = np.where(vertical, wall_kind_plain, K_ROOF)
            # subtle per-slope variation
            slope_id = np.round(np.arctan2(n[:, 0], n[:, 2]) * 4).astype(np.int64)
            cols = cols * (0.97 + 0.06 * (((slope_id * 7919 + seed) % 13) / 13.0))[:, None]
            # thin strips (parapet / wall copings): stone cap in the wall colour, no tiles
            cols = np.where(cap[:, None], wall_base[0][None, :] * 0.9, cols)
            kinds = np.where(cap, wall_kind_plain, kinds)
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
                Sk = roof_skirts(T, fp, terrain, wall_top)
                if len(Sk):
                    tri_list.append(Sk)
                    u_list.append(np.zeros((len(Sk), 3)))
                    e_list.append(np.zeros((len(Sk), 3, 4)))
                    sc = wall_base[0] * (1.0 if wall_top is not None else 0.8)
                    col_list.append(np.column_stack([np.repeat(np.clip(sc, 0, 255)[None, :], len(Sk), axis=0),
                                                     np.full(len(Sk), wall_kind_plain << 6 | s6)]))
                    stats_fac['roof_skirt_tris' if wall_top is not None else 'canopy_fascia_tris'] += len(Sk)
                    stats_fac['roof_skirt_buildings' if wall_top is not None else 'canopy_fascias'] += 1

        # eaves floating above the wall right under them (source gaps between LOD2 walls and roof, QA
        # ouchy-w12-01): a wall band from the eave down to that wall's top
        if wall_top is not None and roofs and b.get('kind') not in SHED_KINDS and not open_kind:
            gaps_ = roof_wall_gaps(np.concatenate([rT for (_, rT, _) in roofs]), b['walls'], fp)
            if gaps_:
                G_ = []
                for (A, B_, _, _, top_) in gaps_:
                    A2, B2 = np.array([A[0], top_ - 0.1, A[2]]), np.array([B_[0], top_ - 0.1, B_[2]])
                    G_ += [[A, B_, B2], [A, B2, A2]]
                G_ = np.asarray(G_, dtype=np.float64)
                tri_list.append(G_)
                u_list.append(np.zeros((len(G_), 3)))
                e_list.append(np.zeros((len(G_), 3, 4)))
                col_list.append(np.column_stack([np.repeat(np.clip(wall_base[0], 0, 255)[None, :], len(G_), axis=0),
                                                 np.full(len(G_), wall_kind_plain << 6 | s6)]))
                stats_fac['eave_gap_tris'] += len(G_)
                stats_fac['eave_gap_buildings'] += 1

        # roof wings reaching far past the footprint (porch / carport roofs modelled in LOD2 without walls,
        # QA ouchy-w12-02: a 14 m L-wing of 2660): posts under the part beyond the walls
        if wall_top is not None and roofs and b.get('kind') not in SHED_KINDS:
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
                            if wp.area > 600 or inner_.is_empty or (len(wc_) and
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

        # roof-only structures stand on posts down to the current terrain (which later pipeline stages
        # may have flattened under them)
        P_ = None
        if id(b) in canopy_ids and b['walls'] is None and roofs:
            P_ = canopy_posts(fp, np.concatenate([rT for (_, rT, _) in roofs]), terrain)
            if len(P_) // 8 < 2 and fp.area > 25:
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

        # collider footprint
        if not has_collider:
            continue
        g = fp.simplify(0.1, preserve_topology=True)
        if elevated is not None:
            g = g.difference(elevated)
        # open ground: courtyards / roof plazas / buried parts / lifted floors, except where a LOD2 wall
        # really stands in the rider's band
        nb_roofs = [rT for h in fp_tree.query(fp, predicate='intersects') for (_, rT, _) in all_b[int(h)]['roofs']]
        # (a building's roofs may have joined a neighbour's UUID: use every roof over the footprint)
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
        # passages where LOD2 shows the building lifted over the way
        lp = None if tiny else lifted_passages(b, g, terrain, ways, roofT)
        if lp is not None:
            a0 = g.area
            g = g.difference(lp)
            if a0 - g.area > 0.5:
                stats['lifted_passage_area'] += a0 - g.area
                stats['lifted_passages'] += 1
        # walkways across roofs that are the real walking surface: decks at roof height, collider cut below
        for h_, pts_, corr_ in roof_walkways(g, roofT, terrain, ways):
            a0 = g.area
            g = g.difference(corr_)
            roofways.append({'building': bi, 'way': ways.ways[h_]['id'], 'width': 2.0,
                             'pts': [[round(p_[0], 2), round(p_[1], 2), round(p_[2], 2)] for p_ in pts_]})
            stats['roofway_cut_area'] += a0 - g.area
        # tiny structures (huts, stair heads, pillars) never block a way through them
        if g.area < TINY and ways.through(g.buffer(0.3), 1.0):
            stats['tiny_dropped'] += 1
            continue
        if pass_tree is not None:
            for h in pass_tree.query(g, predicate='intersects'):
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
        for p in polys_of(g):
            if p.area < 2.0:
                continue
            for q0 in split_holes(p):
                q0 = q0.simplify(0.05, preserve_topology=True)
                parts = [q0] if q0.is_valid else [Polygon(x.exterior) for x in polys_of(shapely.make_valid(q0))]
                for q in parts:
                    if not isinstance(q, Polygon) or q.area < 1.0 or not q.is_valid:
                        continue
                    ring = np.asarray(q.exterior.coords)[:-1]
                    if len(ring) < 3:
                        continue
                    rings_out.append((bi, gmin - 2.0, top, ring))
        stats['buildings_with_collider'] += 1
        collider_ids.append(bi)

    # ---- merge the workers' results, in building order (same output for any number of jobs)
    part = {'chunks': {k: dict(v) for k, v in chunks.items()}, 'details': details, 'bera': bera, 'rings': rings_out,
            'stats': dict(stats), 'stats_fac': dict(stats_fac), 'floating': floating, 'passage_hits': passage_hits,
            'roofways': roofways, 'collider_ids': collider_ids, 'dropped_slabs': dropped_slabs,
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
    collider_ids = sorted(i_ for p_ in parts for i_ in p_['collider_ids'])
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

    solid_probes = make_solid_probes(all_b, collider_ids, fp_tree, terrain, ways)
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
        'notable': [{'name': n_['name'], 'x': n_['x'], 'z': n_['z'], 'ids': n_['ids'],
                     'top': round(max(all_b[i].get('top', 0) for i in n_['ids']), 1)} for n_ in notable],
    }
    json.dump(meta, open(os.path.join(OUT_RAW, 'meta.partial.json'), 'w'), ensure_ascii=False, indent=1)
    # roof walkways (decks over walkable roofs), registered by src/world/buildings/colliders.js
    json.dump({'version': 1, 'decks': roofways}, open(os.path.join(OUT, 'roofways.json'), 'w'), separators=(',', ':'))
    log('roof walkways', len(roofways))
    # debug dump of footprints for reports
    log('done in', round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
