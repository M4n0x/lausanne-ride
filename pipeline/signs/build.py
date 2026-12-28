#!/usr/bin/env python3
"""Storefront signs: OSM + Overture POIs -> signs on the real swissBUILDINGS3D walls + an SDF text atlas.

  .venv/bin/python pipeline/signs/fetch_pois.py      # once: Overpass -> data-raw/signs/pois.json
  .venv/bin/python pipeline/signs/build.py [--fast]  # -> public/data/signs/* (--fast: while iterating, bigger atlases)

Outputs (public/data/signs/):
  signs.bin.gz     'CMS4' | u32 nSigns | u32 nElems
                   signs: nSigns × (f32 x, y, z, heading, u32 firstElem, u16 count, u8 kind, u8 flags)  24 B
                   elems: boxes  (u8 type 0|3, u8 colour, u16 0, i16 u, v, w [mm], u16 su, sv, sw [mm])     16 B
                          text   (u8 type 4-7, u8 colour, u16 n, i16 u, v, w [mm], u16 em [mm], i16 track [1/1000 em],
                                  u16 0) + n × u16 glyph id                                               16 + 2n B
                   A sign is a local frame: origin (x, y, z), heading = its front normal (dir = (sin h, 0, -cos h)),
                   u = to the right as seen from the front, v = up, w = out of the front face.
                   Types: 0 box (centre, size), 3 lit box; 4 text facing +w, 5 text facing -w (blade backs: reads
                   correctly from behind), 6 lit text +w, 7 lit text -w; 8 / 9 logo quad facing +w / -w (a box record,
                   u16 = index into signs.json logos.uv). Text: centred on u, baseline at v.
  signs.json       { colours: [[r, g, b, metal, rough, lit]...] (sRGB 0-255), glyphs: [[advance, x0, y0, x1, y1, u0, v0,
                   u1, v1]...] (em units, y up from the baseline, quad incl. SDF padding; atlas UV v down from the top;
                   spaces have only the advance), atlas: {file, w, h, spread, pxPerEm} }
  logos.webp       colour atlas of the real shop logos (pipeline/signs/logos/*.svg, logo_styles.py), opaque tiles
  atlas.webp       single-channel signed-distance glyph atlas (0.5 = glyph edge), stored as grey
  shopfronts.json  hand-off to the facades owner: [{building, x0, z0, x1, z1, kind, name}]
  source.json      data sources, fonts and their licences

Rules (brief, Wave 7): named POIs; skip upper floors (level >= 1) except hotels; dedupe by name / brand within 25 m;
signs on the nearest street-facing footprint wall within 12 m; fascia at the top of the shop window
(2.8-3.8 m above the street); one wall shared by several POIs is split; cafés write their name on the awning valance
(the buildings layer draws the awnings, read from details.bin.gz).
"""
import gzip
import hashlib
import json
import math
import os
import re
import struct
import subprocess
import sys
import unicodedata
from collections import Counter, defaultdict

import numpy as np
import shapely
from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(__file__))
from styles import (AWNING_TEXT, BLACK, BOARD_PALETTE, BRANDS, CAFE, FONTS, HOTELS, LETTER_COLORS, PHARMA_GREEN,  # noqa: E402
                    SANS, SERIF, WHITE)
from logo_styles import LOGOS, logo_of  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public/data/signs')
FONT_DIR = os.path.join(ROOT, 'data-raw/signs/fonts')
TR = Transformer.from_crs(4326, 2056, always_xy=True)
XMAX, ZMAX = 1245, 1495
MAX_WALL = 12.0          # POI -> wall
DEDUPE = 25.0
FASCIA_C = 3.15          # fascia centre above the street (facade shader: base + plinth - 0.5, plinth 3.4-3.9)
DEBUG = '--debug' in sys.argv
WEBP_METHOD = 1 if '--fast' in sys.argv else 6     # --fast: bigger atlas files, for iterating
TRACE = os.environ.get('TRACE', '').lower()
TRACES = [t for t in TRACE.split('|') if t]


def h32(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)


def local(lon, lat):
    e, n = TR.transform(lon, lat)
    return e - 2538250, 1151750 - n


# ------------------------------------------------------------------ terrain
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
        hA, hB, hC, hD = self.h[j, i], self.h[j, i + 1], self.h[j + 1, i], self.h[j + 1, i + 1]
        up = hA + (hB - hA) * fx + (hC - hA) * fz
        dn = hD + (hC - hD) * (1 - fx) + (hB - hD) * (1 - fz)
        return np.where(fx + fz <= 1, up, dn)


# ------------------------------------------------------------------ POIs
SKIP_AMENITY = {'atm', 'post_box', 'place_of_worship', 'school', 'kindergarten', 'university', 'college', 'hospital',
                'police', 'townhall', 'courthouse', 'social_facility', 'childcare', 'fuel', 'car_wash',
                'community_centre', 'library', 'payment_centre', 'conference_centre', 'exhibition_centre',
                'marketplace', 'bicycle_rental', 'doctors', 'dentist', 'clinic', 'veterinary', 'studio',
                'music_school', 'dancing_school', 'language_school', 'driving_school', 'events_venue',
                'money_transfer', 'arts_centre'}
OFFICE_KEEP = {'insurance', 'estate_agent', 'travel_agent', 'employment_agency', 'telecommunication', 'bank'}
SKIP_SHOP = {'vacant', 'no', 'yes;vacant', 'storage_rental', 'fuel'}


def category(t):
    a, s, tour = t.get('amenity'), t.get('shop'), t.get('tourism')
    if tour in ('hotel', 'hostel', 'guest_house', 'motel'):
        return 'hotel'
    if a == 'pharmacy' or t.get('healthcare') == 'pharmacy' or s == 'chemist' and 'pharm' in t.get('name', '').lower():
        return 'pharmacy'
    if a in ('bank', 'bureau_de_change') or t.get('office') == 'bank':
        return 'bank'
    if a == 'post_office':
        return 'post'
    if a in ('cafe', 'ice_cream', 'internet_cafe') or s in ('coffee', 'tea'):
        return 'cafe'
    if s in ('bakery', 'pastry', 'confectionery', 'chocolate'):
        return 'bakery'
    if a in ('restaurant', 'fast_food', 'food_court', 'biergarten'):
        return 'restaurant'
    if a in ('bar', 'pub', 'nightclub', 'casino'):
        return 'bar'
    if a in ('cinema', 'theatre'):
        return 'cinema'
    if s in ('supermarket',) or (s == 'convenience' and t.get('brand')) or s == 'department_store':
        return 'supermarket'
    if s in ('kiosk', 'newsagent', 'tobacco', 'convenience', 'lottery'):
        return 'kiosk'
    if t.get('leisure'):
        return 'fitness'
    if a == 'car_rental':
        return 'shop'
    if s:
        return 'shop'
    if t.get('office') in OFFICE_KEEP or t.get('craft'):
        return 'shop'
    return None


def keep_osm(t):
    a, s, o = t.get('amenity'), t.get('shop'), t.get('office')
    if a in SKIP_AMENITY or s in SKIP_SHOP:
        return False
    if o and o not in OFFICE_KEEP and not t.get('shop') and not a:
        return False
    if t.get('healthcare') and t.get('healthcare') != 'pharmacy' and not s and a != 'pharmacy':
        return False
    if t.get('tourism') in ('museum', 'apartment'):
        return False
    if t.get('disused:shop') or t.get('opening_hours') == 'closed':
        return False
    return True


def level_of(t):
    lv = t.get('level') or t.get('addr:floor') or ''
    m = re.findall(r'-?\d+(?:\.\d+)?', str(lv))
    return min(float(v) for v in m) if m else 0.0


OVT_CAT = {
    'restaurant': 'restaurant', 'casual_eatery': 'restaurant', 'fast_food_restaurant': 'restaurant',
    'bar': 'bar', 'pub': 'bar', 'cafe': 'cafe', 'coffee_shop': 'cafe', 'bakery': 'bakery', 'tea_room': 'cafe',
    'ice_cream_shop': 'cafe', 'fashion_and_apparel_store': 'shop', 'food_and_beverage_store': 'shop',
    'shopping': 'shop', 'flowers_and_gifts_store': 'shop', 'sporting_goods_store': 'shop',
    'personal_care_and_beauty_store': 'shop', 'pharmacy_and_drug_store': 'pharmacy', 'hotel': 'hotel',
    'personal_or_beauty_service': 'shop', 'hardware_home_and_garden_store': 'shop', 'electronics_store': 'shop',
    'jewelry_store': 'shop', 'book_store': 'shop', 'optician': 'shop', 'eyewear_store': 'shop',
    'grocery_store': 'shop', 'supermarket': 'supermarket', 'convenience_store': 'kiosk', 'bank': 'bank',
    'furniture_store': 'shop', 'shoe_store': 'shop', 'clothing_store': 'shop', 'toy_store': 'shop',
    'butcher_shop': 'shop', 'wine_store': 'shop', 'liquor_store': 'shop', 'chocolatier': 'bakery',
    'gift_shop': 'shop', 'florist': 'shop', 'hair_salon': 'shop', 'barber': 'shop', 'beauty_salon': 'shop',
    'cinema': 'cinema', 'movie_theater': 'cinema', 'theatre': 'cinema', 'night_club': 'bar',
    'specialty_store': 'shop', 'department_store': 'supermarket', 'travel_agency': 'shop',
}


# shop subtype for the shopfront interiors (buildings agent): OSM shop/office/craft/amenity or Overture taxonomy ->
# a small vocabulary; names decide when the tags don't (Overture "shopping", OSM office=company...)
SUBTYPE = {
    'clothes': ('clothes', 'boutique', 'fashion', 'fashion_accessories', 'second_hand', 'tailor', 'fabric', 'sewing',
                'clothing_store', 'womens_clothing_store', 'mens_clothing_store', 'fashion_and_apparel_store',
                'childrens_clothing_store', 'bridal_shop', 'baby_goods', 'charity', 'wigs'),
    'shoes': ('shoes', 'shoe_store', 'shoemaker', 'leather'),
    'jewelry': ('jewelry', 'watches', 'jewelry_store', 'jeweller', 'clockmaker', 'gold_buyer', 'watch_store'),
    'books': ('books', 'stationery', 'book_store', 'newsagent', 'copyshop', 'publisher', 'printing_service'),
    'florist': ('florist', 'garden_centre', 'flowers_and_gifts_store'),
    'funeral': ('funeral_directors', 'funeral_services_and_cemeteries', 'funeral_home'),
    'sweets': ('confectionery', 'chocolate', 'candy_store', 'chocolatier', 'pastry', 'ice_cream', 'ice_cream_shop'),
    'food': ('butcher', 'deli', 'cheese', 'greengrocer', 'seafood', 'health_food', 'grocery_store', 'butcher_shop',
             'beverages', 'coffee', 'tea', 'food_and_beverage_store', 'caterer', 'general', 'variety_store', 'convenience'),
    'wine': ('wine', 'alcohol', 'wine_store', 'liquor_store', 'brewery'),
    'beauty': ('beauty', 'cosmetics', 'perfumery', 'massage', 'beauty_salon', 'spa', 'massage_therapy', 'soap',
               'personal_care_and_beauty_store', 'personal_or_beauty_service', 'beauty_product_supplier', 'nail_salon',
               'chemist', 'hairdresser_supply', 'tattoo', 'tattoo_and_piercing', 'erotic'),
    'hairdresser': ('hairdresser', 'hair_salon', 'barber'),
    'optician': ('optician', 'eyewear_store', 'hearing_aids'),
    'electronics': ('electronics', 'computer', 'mobile_phone', 'telecommunication', 'hifi', 'electronics_store',
                    'it_service_and_computer_repair', 'electronics_repair', 'games', 'music', 'photo', 'e-cigarette'),
    'home': ('furniture', 'interior_decoration', 'bed', 'kitchen', 'carpet', 'hardware', 'furniture_store', 'doityourself',
             'hardware_home_and_garden_store', 'interior_design', 'gift', 'gift_shop', 'craft', 'concept_store',
             'pottery', 'upholsterer', 'cabinet_maker', 'houseware', 'lighting'),
    'art': ('art', 'antiques', 'art_gallery', 'artist_studio', 'frame', 'luthier', 'musical_instrument'),
    'sports': ('sports', 'outdoor', 'bicycle', 'sporting_goods_store', 'motorcycle', 'bicycle_shop'),
    'toys': ('toys', 'toy_store', 'model'),
    'tobacco': ('tobacco', 'cannabis', 'kiosk', 'lottery', 'ticket'),
    'travel': ('travel_agency', 'travel_agent', 'travel_service'),
    'cars': ('car', 'car_repair', 'motorcycle_repair', 'automotive_repair', 'car_rental', 'tyres'),
    'laundry': ('laundry', 'dry_cleaning'),
    'office': ('company', 'ngo', 'government', 'estate_agent', 'employment_agency', 'architect', 'insurance',
               'association', 'lawyer', 'coworking', 'it', 'accountant', 'advertising_agency', 'consulting', 'foundation',
               'therapist', 'financial', 'engineer', 'graphic_design', 'real_estate_agent', 'attorney_or_law_firm',
               'professional_service', 'corporate_or_business_office', 'insurance_agency', 'financial_service', 'yes'),
}
SUBTYPE_OF = {v: k for k, vs in SUBTYPE.items() for v in vs}
NAME_SUBTYPE = [
    (r'pompes? fun[eè]bres|fun[eé]raire|fun[eé]railles', 'funeral'), (r'candies|bonbon|confiser|chocolat|sweet|gelat|glacier', 'sweets'),
    (r'fleur|flower|fleuriste', 'florist'), (r'coiff|hair|barber|barbier', 'hairdresser'),
    (r'opti(que|ci|k)|lunett|visilab|fielmann', 'optician'), (r'bijou|joaill|jewel|horlog|watch|montres', 'jewelry'),
    (r'librair|books?\b|papeter', 'books'), (r'chaussur|shoe|dosenbach|bata\b', 'shoes'),
    (r'beaut|esth[eé]ti|nail|ongle|spa\b|massage|cosm[eé]|parfum|institut', 'beauty'),
    (r'vins?\b|wine|cave\b|caviste', 'wine'), (r'boucher|fromag|traiteur|[eé]picerie|deli\b|primeur|bio\b', 'food'),
    (r'immobil|r[ée]gie|avocat|notaire|fiduciaire|assurance|conseil|consult|architect|bureau|agence|sa\b$', 'office'),
    (r'antiqu|galerie|gallery|art\b|atelier', 'art'), (r'voyage|travel', 'travel'), (r'v[eé]lo|cycle|bike|sport|ski\b', 'sports'),
    (r'jouet|toy', 'toys'), (r'phone|mobile|swisscom|sunrise|salt\b|interdiscount|fust|computer|informatique|apple', 'electronics'),
    (r'meuble|d[eé]co|home|maison|interior|cuisine', 'home'), (r'tabac|kiosk|presse', 'tobacco'),
    (r'pressing|laverie|laundry|nettoyage', 'laundry'), (r'garage|auto\b|carross|tesla|polestar', 'cars'),
    (r'mode\b|fashion|boutique|v[eê]tement|wear|store|shop|vintage', 'clothes'),
]


def shop_subtype(p):
    """Finer shop type for a POI (SUBTYPE vocabulary); other categories keep their category."""
    if p['cat'] != 'shop':
        return p['cat']
    if re.search(r'pompes? fun[eè]bres|fun[eé]rai', p['name'].lower()):     # stronger than any tag
        return 'funeral'
    t = p.get('tags') or {}
    for k in ('shop', 'craft', 'amenity', 'office'):
        v = t.get(k)
        if v in SUBTYPE_OF and not (k == 'office' and v == 'yes' and t.get('shop')):
            return SUBTYPE_OF[v]
    if p.get('ovt_type') in SUBTYPE_OF:
        return SUBTYPE_OF[p['ovt_type']]
    if t.get('amenity') in ('funeral_hall',) or t.get('shop') == 'funeral_directors':
        return 'funeral'
    n = p['name'].lower()
    for pat, sub in NAME_SUBTYPE:
        if re.search(pat, n):
            return sub
    return 'office' if t.get('office') or t.get('craft') else 'other'


BAD_NAME = re.compile(r'(^lausanne\b)|(\b(rue|avenue|av\.|chemin|place|route|boulevard|quai)\b.*\d)|https?:|@|\d{4}|'
                      r'd[ée]finitivement|permanently closed|dauerhaft geschlossen',      # ("Seven Bar fermé définitivement" hung over a door)
                      re.I)


def street_only(p):
    """An entry of the company list with a street but no number: its pin is the middle of the street (the makers of the ice cream at the
    old port hung on the villa of the Olympic Museum). Places people wrote down themselves (galleries, parks, the station) are kept."""
    return {s.get('dataset') for s in p.get('sources') or []} <= {'Microsoft', 'Overture'} and not any(re.search(r'\d', a.get('freeform') or '') for a in p['addresses'])


# the best-known bars, cafés and restaurants, looked up one by one (venues.json; README.md, "Venues"): {osm id: record}
# and other shops and offices with signs placed by hand (places.json)
VENUES = {v['osm']: v for f in ('venues', 'places') for v in json.load(open(os.path.join(ROOT, f'pipeline/signs/{f}.json')))[f]}


def load_pois():
    out = []
    els = json.load(open(os.path.join(ROOT, 'data-raw/signs/pois.json')))['elements']
    for e in els:
        t = e.get('tags', {})
        name = t.get('name') or t.get('brand')
        if not name or not keep_osm(t):
            continue
        cat = category(t)
        if not cat:
            continue
        if e['type'] == 'node':
            lon, lat = e['lon'], e['lat']
        elif 'center' in e:
            lon, lat = e['center']['lon'], e['center']['lat']
        else:
            continue
        x, z = local(lon, lat)
        if abs(x) > XMAX or abs(z) > ZMAX:
            continue
        lv = level_of(t)
        ven = VENUES.get(f"{e['type'][0]}{e['id']}")
        if (lv >= 1 or lv < 0) and cat != 'hotel' and not (ven and (ven.get('sign') or ven.get('signs'))):
            continue
        out.append(dict(src=f"osm:{e['type']}/{e['id']}", name=name.strip(), brand=t.get('brand', ''),
                        cat=cat, x=x, z=z, osm_type=e['type'], tags=t, ext='osm'))
        if ven:
            out[-1].update(name=ven['name'], venue=ven)
            if ven.get('door'):
                out[-1].update(x=ven['door'][0], z=ven['door'][1])
    n_osm = len(out)
    # Overture gap filling: storefront categories with an address and a decent confidence
    js = json.load(open(os.path.join(ROOT, 'data-raw/overture/place.geojson')))
    ovt = []
    for f in js['features']:
        p = f['properties']
        if f['geometry']['type'] != 'Point':
            continue
        if (p.get('operating_status') or 'open') != 'open':
            continue
        bc = p.get('basic_category') or ''
        tax = (p.get('taxonomy') or {}).get('primary') or ''
        cat = OVT_CAT.get(tax) or OVT_CAT.get(bc)
        if not cat or (p.get('confidence') or 0) < 0.75 or not p.get('addresses'):
            continue
        name = (p.get('names') or {}).get('primary')
        if not name or BAD_NAME.search(name) or len(name) > 40 or street_only(p):
            continue
        x, z = local(*f['geometry']['coordinates'])
        if abs(x) > XMAX or abs(z) > ZMAX:
            continue
        brand = ((p.get('brand') or {}).get('names') or {}).get('primary') or ''
        ovt.append(dict(src=f"overture:{f['id']}", name=name.strip(), brand=brand, cat=cat, x=x, z=z, tags={},
                        ext='overture', ovt_type=tax or bc))
        if ven := VENUES.get(ovt[-1]['src']):      # a shop that only Overture has, its sign placed by hand (places.json)
            ovt[-1].update(name=ven['name'], venue=ven)
    return out, ovt, n_osm


def norm(s):
    s = unicodedata.normalize('NFKD', s.lower())
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r'\.(ch|com)$', '', s.strip())                # ("thegreekproject.ch" and "The Greek Project")
    s = re.sub(r'\b(sa|sarl|ag|gmbh|lausanne|pharmacie|pharmacies|hotel|restaurant|cafe|boulangerie)\b', ' ', s)
    return re.sub(r'[^a-z0-9]+', '', s)


def dedupe(osm, ovt):
    allp = osm + ovt
    pts = np.array([[p['x'], p['z']] for p in allp])
    keys = [(norm(p['name']), norm(p['brand'])) for p in allp]
    keep = [True] * len(allp)
    tree = STRtree([Point(*q) for q in pts])
    PR = {'hotel': 0, 'supermarket': 1, 'pharmacy': 2, 'bank': 3, 'post': 3}
    rank = lambda i: (0 if allp[i]['ext'] == 'osm' else 1, PR.get(allp[i]['cat'], 5),
                      0 if allp[i].get('osm_type', 'node') == 'node' else 1)
    order = sorted(range(len(allp)), key=rank)
    for i in order:
        if not keep[i]:
            continue
        for j in tree.query(Point(*pts[i]).buffer(DEDUPE)):
            j = int(j)
            if j == i or not keep[j] or rank(j) < rank(i):
                continue
            a, b = keys[i], keys[j]
            samecat = allp[i]['cat'] == allp[j]['cat']
            same = (a[0] and (a[0] == b[0] or (samecat and len(a[0]) > 4 and (a[0] in b[0] or b[0] in a[0])))) or \
                   (a[1] and a[1] == b[1]) or (a[1] and len(a[1]) >= 4 and b[0].startswith(a[1])) or \
                   (b[1] and len(b[1]) >= 4 and a[0].startswith(b[1]))
            if same:
                keep[j] = False
    # one shop, two addresses: OpenStreetMap has it at the one, Overture at the other
    for i, p in enumerate(allp):
        if p['ext'] != 'osm' and keys[i][0] in ONE_PLACE and any(q['ext'] == 'osm' and keys[j][0] == keys[i][0] for j, q in enumerate(allp)):
            keep[i] = False
    return [p for p, k in zip(allp, keep) if k]


ONE_PLACE = ('liliflo', 'bachli')         # (Bächli: under the deck of the Avenue d'Ouchy 6, not on the tower) (Rue des Côtes-de-Montbenon, not at Saint-François; most other names twice on the map are shops with branches)


# ------------------------------------------------------------------ walls
def parse_footprints():
    buf = gzip.decompress(open(os.path.join(ROOT, 'public/data/buildings/footprints.bin.gz'), 'rb').read())
    assert buf[:4] == b'CMF1'
    n = struct.unpack_from('<I', buf, 4)[0]
    o, out = 8, []
    for _ in range(n):
        bid, y0, y1, m = struct.unpack_from('<IffI', buf, o)
        o += 16
        ring = np.frombuffer(buf, '<f4', 2 * m, o).reshape(m, 2).astype(np.float64)
        o += 8 * m
        out.append((bid, y0, y1, ring))
    return out


def parse_awnings():
    path = os.path.join(ROOT, 'public/data/buildings/details.bin.gz')
    buf = gzip.decompress(open(path, 'rb').read())
    assert buf[:4] == b'CMD1'
    n = struct.unpack_from('<I', buf, 4)[0]
    out = []
    for i in range(n):
        x, y, z, h, w, kind, var = struct.unpack_from('<fffffBB', buf, 8 + 24 * i)
        if kind == 1:
            out.append(dict(x=x, y=y, z=z, h=h, w=w, var=var))
    return out


def _openings():
    """Paths through the buildings (pipeline/buildings/passages.py): no sign, awning or shop window hangs in one."""
    p = os.path.join(ROOT, 'public/data/buildings/openings.json')
    if not os.path.exists(p):
        return None
    return [Polygon(np.reshape(o['p'], (-1, 2))).buffer(0) for o in json.load(open(p))['openings']]


OPENINGS = _openings()
ALONG = 3.5      # m


def in_passage(f):
    """Does the wall of facade f look into a passage over more than half its length? No shop has its front there (w19, Vasano)."""
    if f.L < 0.5:
        return False
    side = Polygon([f.a + f.n * 0.15, f.b + f.n * 0.15, f.b + f.n * 1.0, f.a + f.n * 1.0])
    return sum(o.intersection(side).area for o in OPENINGS or () if o.distance(side) == 0) > 0.5 * side.area


def beside_openings(f, lo, hi, s):
    """The part of the slot [lo, hi] (m along facade f) without an opening that is nearest to s, or None."""
    if OPENINGS is None:
        return lo, hi
    front = LineString([f.a + f.t * lo, f.a + f.t * hi])
    strip, blocked = front.buffer(1.0, cap_style='flat'), []
    for o in OPENINGS:
        if o.is_empty or o.distance(front) >= 1.0:
            continue
        cut = o.buffer(0.1).intersection(strip)
        for q in getattr(cut, 'geoms', [cut]):
            if q.geom_type == 'Polygon' and not q.is_empty:
                k = (np.asarray(q.exterior.coords) - f.a) @ f.t
                # (a passage that runs along behind the front, and never comes through it, leaves the wall standing: w19, Vasano,
                # Rue du Petit-Chêne)
                if k.max() - k.min() > ALONG and o.distance(front) > 0.12:
                    continue
                blocked.append((float(k.min()), float(k.max())))
    if not blocked:
        return lo, hi
    free, at = [], lo
    for a, b in sorted(blocked):
        if a - 0.2 - at >= 1.2:
            free.append((at, a - 0.2))
        at = max(at, b + 0.2)
    if hi - at >= 1.2:
        free.append((at, hi))
    return min(free, key=lambda q: max(q[0] - s, s - q[1], 0.0), default=None)


class Facade:
    __slots__ = ('bid', 'a', 'b', 'L', 't', 'n', 'h', 'ring_i', 'street', 'road', 'ymax', 'ymin', 'awn', 'line', 'hero')

    def __init__(self, bid, a, b, ring_i, ymin, ymax):
        self.bid, self.a, self.b, self.ring_i, self.ymin, self.ymax = bid, a, b, ring_i, ymin, ymax
        d = b - a
        self.L = float(np.hypot(*d))
        self.t = d / self.L
        self.n = np.array([0.0, 0.0])
        self.h = 0.0
        self.street = None
        self.road = None
        self.awn = []
        self.hero = False   # the generic building is replaced by a hero model (HERO_IDS)
        self.line = None    # the real (slightly bent) wall: positions snap onto it

    def at(self, s, off=0.0):
        p = self.a + self.t * s
        if self.line is not None:
            q = self.line.interpolate(self.line.project(Point(*p)))
            p = np.array([q.x, q.y])
        return p + self.n * off


def build_facades(rings, roads):
    polys = []
    for bid, y0, y1, r in rings:
        try:
            p = Polygon(r)
            if not p.is_valid:
                p = p.buffer(0)
        except Exception:
            p = Polygon()
        polys.append(p)
    ptree = STRtree(polys)
    # seams between rings of one building: edges present twice
    ecount = Counter()
    q = lambda v: (round(v[0], 2), round(v[1], 2))
    for bid, _, _, r in rings:
        for i in range(len(r)):
            a, b = q(r[i]), q(r[(i + 1) % len(r)])
            ecount[(bid,) + tuple(sorted((a, b)))] += 1
    facades = []
    for ri, (bid, y0, y1, r) in enumerate(rings):
        m = len(r)
        if m < 3 or polys[ri].is_empty:
            continue
        edges = []
        for i in range(m):
            a, b = r[i], r[(i + 1) % m]
            if np.hypot(*(b - a)) < 0.05:
                continue
            if ecount[(bid,) + tuple(sorted((q(a), q(b))))] > 1:
                edges.append(None)
                continue
            edges.append((a, b))
        # merge runs of nearly collinear edges
        runs, cur = [], []
        for e in edges:
            if e is None:
                if cur:
                    runs.append(cur)
                cur = []
                continue
            if cur:
                a0 = cur[0][0]
                d0 = cur[-1][1] - a0
                d1 = e[1] - e[0]
                ang = abs(math.atan2(d0[0] * d1[1] - d0[1] * d1[0], d0 @ d1))
                chord = e[1] - a0
                cl = np.hypot(*chord)
                dev = max(abs((p[0] - a0[0]) * chord[1] - (p[1] - a0[1]) * chord[0]) / max(cl, 1e-9) for p in [c[1] for c in cur])
                if ang < math.radians(14) and dev < 0.45:
                    cur.append(e)
                    continue
                runs.append(cur)
            cur = [e]
        if cur:
            runs.append(cur)
        turn = 1.0 if np.dot(r[:, 0], np.roll(r[:, 1], -1)) > np.dot(r[:, 1], np.roll(r[:, 0], -1)) else -1.0
        # join the last run with the first when the ring starts mid-facade
        for run in runs:
            a, b = run[0][0], run[-1][1]
            if np.hypot(*(b - a)) < 1.5:
                continue
            f = Facade(bid, a.copy(), b.copy(), ri, y0, y1)
            if len(run) > 1:
                f.line = LineString([run[0][0]] + [e[1] for e in run])
            # out of the house by the way the ring runs (a point 0.3 m inside, asked for before, lies past a strip of house as thin as a
            # passage leaves it: the front of Vasano looked backwards, w19)
            nrm = np.array([f.t[1], -f.t[0]]) * turn
            f.n = nrm
            f.h = math.atan2(nrm[0], -nrm[1])
            facades.append(f)
    # cut facades into free runs (not against another building: party walls, courtyards)
    out = []
    for f in facades:
        ns = max(2, int(f.L / 0.5))
        ss = np.linspace(0.2, f.L - 0.2, ns)
        free = []
        for s in ss:
            p = Point(*f.at(s, 0.9))
            hit = False
            for j in ptree.query(p):
                if polys[int(j)].contains(p):
                    hit = True
                    break
            free.append(not hit)
        s0 = None
        for k, fr in enumerate(free + [False]):
            if fr and s0 is None:
                s0 = k
            elif not fr and s0 is not None:
                a_s, b_s = ss[s0] - 0.2, ss[k - 1] + 0.2
                if b_s - a_s >= 1.5:
                    g = Facade(f.bid, f.a + f.t * a_s, f.a + f.t * b_s, f.ring_i, f.ymin, f.ymax)
                    g.n, g.h, g.line = f.n, f.h, f.line
                    out.append(g)
                s0 = None
    # street facing: a road centreline in front of the wall (within 25 m), the facade not looking at a wall
    lines, meta = [], []
    for w in roads:
        if w.get('tunnel') or w['kind'] in ('corridor', 'elevator', 'platform') or w.get('indoor'):
            continue
        p = w['pts']
        if len(p) < 4:
            continue
        lines.append(LineString(list(zip(p[::2], p[1::2]))))
        meta.append(w)
    rtree = STRtree(lines)
    kept = []
    for f in out:
        best = None
        for s in (0.25 * f.L, 0.5 * f.L, 0.75 * f.L):
            for d in (2.0, 5.0, 9.0, 14.0, 20.0):
                p = Point(*f.at(s, d))
                j = rtree.nearest(p)
                if j is None:
                    continue
                j = int(j)
                dist = lines[j].distance(p)
                w = meta[j]
                if dist <= max(0.5 * w.get('width', 4.0) + 1.5, 3.0):
                    # nothing solid between the wall and the street point
                    seg = LineString([f.at(s, 0.9), f.at(s, d)])
                    blocked = any(polys[int(k)].intersects(seg) for k in ptree.query(seg))
                    if blocked:
                        break
                    sc = d + (6 if w['kind'] in ('service', 'footway', 'path', 'steps') and not w.get('name') else 0)
                    if best is None or sc < best[0]:
                        best = (sc, w, d)
                    break
        if best:
            f.street = best[2]
            f.road = best[1]
            kept.append(f)
    return kept, polys, ptree, out


# ------------------------------------------------------------------ text
CHARSET = (''.join(chr(c) for c in range(32, 127)) + 'àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŒÆß’«»°')
REF = 256   # font units for metrics (px per em)
S = 52      # atlas px per em
SPREAD = 7  # SDF spread (atlas px)


class Fonts:
    def __init__(self):
        self.f = {}
        self.metrics = {}
        self.used = {}

    def font(self, key, size=REF):
        k = (key, size)
        if k not in self.f:
            file, var = FONTS[key]
            ft = ImageFont.truetype(os.path.join(FONT_DIR, file), size)
            if var:
                ft.set_variation_by_name(var)
            self.f[k] = ft
        return self.f[k]

    def glyph(self, key, ch):
        """em-space metrics: advance, quad box incl. SDF padding (x0, y0, x1, y1; y up from the baseline)."""
        k = (key, ch)
        if key[0] == '@':        # a one-colour logo as a glyph: 1 em = the logo's height, baseline = its bottom
            pad = SPREAD / LOGO_S
            asp = ART.aspect(key[1:])
            return asp, (-pad, -pad, asp + pad, 1 + pad)
        if k not in self.metrics:
            ft = self.font(key)
            adv = ft.getlength(ch) / REF
            bb = ft.getbbox(ch, anchor='ls')
            if bb[2] <= bb[0] or ch == ' ':
                self.metrics[k] = (adv, None)
            else:
                pad = SPREAD / S
                self.metrics[k] = (adv, (bb[0] / REF - pad, -bb[3] / REF - pad, bb[2] / REF + pad, -bb[1] / REF + pad))
        return self.metrics[k]

    def gid(self, key, ch):
        k = (key, ch)
        if k not in self.used:
            self.used[k] = len(self.used)
        return self.used[k]

    def cap(self, key):
        if key[0] == '@':
            return 1.0
        bb = self.font(key).getbbox('H', anchor='ls')
        return -bb[1] / REF

    def width(self, key, text):
        return sum(self.glyph(key, c)[0] for c in text)


FONTS_ = Fonts()


# ------------------------------------------------------------------ real logos (pipeline/signs/logos/*.svg)
LOGO_S = 54             # atlas px of a logo drawn as an SDF glyph (its height)
LOGO_PPM = 138          # colour atlas px per metre of sign (one texel per pixel at ~7 m, 900 px high view)
LOGO_DIR = os.path.join(ROOT, 'data-raw/signs/logos')
LOGO_PAD = 0.06         # margin of fascia colour kept around the artwork (share of its height)


class Art:
    """The logos in use: masters rasterised by logos.mjs, one opaque tile per (logo, fascia colour, tint)."""

    def __init__(self):
        self.index = None
        self.tiles = {}      # (id, bg, tint) -> [tile index, largest drawn height in m]
        self.cands = []      # every shop of a known brand: (brand key, logo key or None, name, x, z)

    def load(self):
        subprocess.run(['node', os.path.join(ROOT, 'pipeline/signs/logos.mjs')], check=True)
        self.index = json.load(open(os.path.join(LOGO_DIR, 'index.json')))

    def has(self, lid):
        return lid in self.index

    def aspect(self, lid):
        e = self.index[lid]
        return e['w'] / e['h']

    def tile(self, lid, bg, tint, h):
        t = self.tiles.setdefault((lid, bg, tint), [len(self.tiles), 0.0])
        t[1] = max(t[1], h)
        return t[0]

    def border(self, lid):
        """The colour of a logo that brings its own panel, taken just inside its left edge."""
        im = self.master(lid)
        px = np.asarray(im)[im.height // 3: 2 * im.height // 3, 6:12, :3].reshape(-1, 3)
        return '#%02x%02x%02x' % tuple(int(v) for v in np.median(px, axis=0))

    def master(self, lid):
        return Image.open(os.path.join(LOGO_DIR, lid + '.png')).convert('RGBA')


ART = Art()


def hex_rgb(c):
    return tuple(int(c.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))


def put_art(sg, st, uc, vc, h, w_, back=False):
    """The logo of style st, h m high, centred on (uc, vc), on the face w_ (facing -w when back)."""
    lid, m = st['art'], h * LOGO_PAD
    i = ART.tile(lid, st['bg'], st.get('tint'), h)
    sg.el.append((9 if back else 8, PAL('#ffffff', 0.0, 0.42), i, uc, vc, w_, h * ART.aspect(lid) + 2 * m, h + 2 * m, 0.0))
    sg.logo = lid


def clean_text(s, upper=False, font=None):
    s = s.replace('’', "'").replace('–', '-').replace('—', '-').replace('´', "'").replace('`', "'")
    s = ''.join(c for c in s if c in CHARSET)
    s = re.sub(r'\s+', ' ', s).strip()
    if font in ('bebas', 'roman', 'roman-r'):
        upper = True
    if upper:
        s = s.upper().replace('ß', 'SS')
    return s


# words a shortened name cannot end in ("Feminity Nails and", QA w15 stfrancois-22)
DANGLING = {'and', 'et', 'und', 'e', 'de', 'des', 'du', 'd', 'di', 'da', 'la', 'le', 'les', 'l', 'the', 'of', 'by', 'à', 'a', 'au', 'aux', 'en',
            'chez', 'pour', 'sur', 'by', 'for', 'your', '&', '+', '-', '–', '/', '|'}


def short_names(name):
    """Candidate texts, longest first."""
    n = re.sub(r'\s*\((.*?)\)', '', name)
    n = re.sub(r',.*$', '', n)
    n = re.sub(r'\b(S\.?A\.?|Sàrl|SARL|AG|GmbH|Sagl|SNC)\b\.?', '', n).strip(' -–·|')
    out = [n]

    def whole(words):
        while len(words) > 1 and words[-1].lower().strip("'’.,") in DANGLING:
            words = words[:-1]
        return ' '.join(words)

    for pat in (r'\s*[-–|·:]\s*.*$', r'\s+(Lausanne|Gare|Flon|Centre)$'):
        m = whole(re.sub(pat, '', n).split())
        if m and m not in out and m.lower() not in DANGLING:
            out.append(m)
    words = n.split()
    while len(words) > 2:
        words = words[:-1]
        w = whole(words)
        words = w.split()
        if w not in out and w.lower() not in DANGLING:
            out.append(w)
    return out


# ------------------------------------------------------------------ colours
class Palette:
    def __init__(self):
        self.idx = {}
        self.list = []

    def __call__(self, c, metal=0.0, rough=0.55, lit=0):
        if c == 'brass':
            c, metal, rough = '#c9a560', 1.0, 0.32
        elif c == 'steel':
            c, metal, rough = '#c4c6c8', 1.0, 0.35
        elif c == 'gold':
            c, metal, rough = '#d8b463', 1.0, 0.28
        if isinstance(c, str):
            c = c.lstrip('#')
            rgb = (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16))
        else:
            rgb = tuple(int(v) for v in c)
        k = (rgb, round(metal, 2), round(rough, 2), lit)
        if k not in self.idx:
            assert len(self.list) < 255
            self.idx[k] = len(self.list)
            self.list.append([*rgb, round(metal, 2), round(rough, 2), lit])
        return self.idx[k]

    def dark(self, c, k=0.35):
        if c in ('brass', 'gold'):
            return self('#5a4526', 1.0, 0.45)
        if c == 'steel':
            return self('#55585b', 1.0, 0.45)
        c = c.lstrip('#')
        rgb = [int(c[i:i + 2], 16) * k for i in (0, 2, 4)]
        return self(rgb, 0.0, 0.6)


PAL = Palette()


def lum(hexc):
    if hexc in ('brass', 'gold', 'steel'):
        return 0.5
    c = hexc.lstrip('#')
    r, g, b = (int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


# ------------------------------------------------------------------ sign composition
class Sign:
    current = ''
    current_bid = -1    # footprint id of the wall the sign is on (-1: freestanding / anchored)

    def __init__(self, x, y, z, h, kind):
        self.x, self.y, self.z, self.h, self.kind = x, y, z, h, kind
        self.el = []
        self.flags = 0      # 1: rolled frame (u = up, v = -right): vertical text reading upward
        self.name = Sign.current
        self.bid = Sign.current_bid

    def box(self, u0, u1, v0, v1, w0, w1, col, lit=False):
        self.el.append((3 if lit else 0, col, 0, (u0 + u1) / 2, (v0 + v1) / 2, (w0 + w1) / 2, u1 - u0, v1 - v0, w1 - w0))

    def text(self, s, font, em, uc, vb, w, col, back=False, lit=False, align='c', track=0.0):
        """A text run: glyphs of s, baseline at vb, centred on uc; facing +w (or -w if back: reads correctly from
        behind). Laid out at runtime from the glyph metrics (advance + track * em between letters)."""
        width = FONTS_.width(font, s) * em + track * em * max(len(s) - 1, 0)
        gids = [FONTS_.gid(font, ch) for ch in s]
        t = (7 if back else 6) if lit else (5 if back else 4)
        self.el.append((t, col, gids, uc, vb, w, em, track))
        return width


def fit_text(name, font, upper, cap_target, max_w, min_cap=None):
    """Pick the longest candidate text that fits max_w with a cap height between min_cap and cap_target."""
    capr = FONTS_.cap(font)
    min_cap = min_cap or cap_target * 0.6
    for cand in short_names(name):
        s = clean_text(cand, upper, font)
        if not s:
            continue
        em = cap_target / capr
        w = FONTS_.width(font, s) * em
        if w > max_w:
            em *= max_w / w
        if em * capr >= min_cap:
            return s, em, FONTS_.width(font, s) * em
    return None, 0, 0


def brand_of(p):
    if 'coop city' in p['name'].lower():
        return 'coop city', BRANDS['coop city']
    for k in (p['brand'], p['name']):
        if not k:
            continue
        kl = k.lower().strip()
        if kl in BRANDS:
            return kl, BRANDS[kl]
    nl = p['name'].lower()
    for kl in sorted(BRANDS, key=len, reverse=True):
        st = BRANDS[kl]
        if st is None or len(kl) < 3:
            continue
        if nl.startswith(kl + ' ') or nl == kl or (p['brand'] and p['brand'].lower().startswith(kl)):
            return kl, st
    if 'coop city' in nl:
        return 'coop city', BRANDS['coop city']
    # big chains named in a longer name ("Supermarché Migros - La Harpe", "Coop Supermarché Grancy")
    words = re.findall(r"[\w']+", nl)
    for kl in ('migros', 'coop', 'denner', 'manor', 'globus', 'lidl', 'aldi', 'amavita', 'benu'):
        if kl in words and not any(w in words for w in ('change', 'bank', 'restaurant', 'école', 'ecole', 'club')):
            return kl, BRANDS[kl]
    return None, None


# lettering by trade (shop / amenity / cuisine words of the POI): jewellers in light romans, hairdressers thin or
# scripted, garages and phone shops in heavy grotesques, bookshops in book faces...
TRADE_FONTS = [
    (('jewel', 'watch', 'perfum', 'boutique', 'fashion', 'leather', 'antique', 'art', 'gallery', 'interior'),
     ['roman', 'roman-r', 'didone-r', 'geo-l', 'bask', 'didone']),
    (('clothes', 'shoes', 'bag'), ['geo-l', 'didone', 'grotesk-m', 'roman-r', 'cond2', 'geo']),
    (('hairdresser', 'beauty', 'massage', 'cosmetics', 'nail', 'florist'), ['script', 'geo-l', 'didone-r', 'deco', 'grotesk-m', 'cond2']),
    (('books', 'stationery', 'wine', 'cheese', 'chocolate', 'confectionery', 'tea', 'deli', 'butcher'),
     ['bask', 'serif', 'slab', 'roman', 'script', 'didone']),
    (('electronics', 'mobile', 'computer', 'car', 'bicycle', 'sports', 'hardware', 'convenience', 'kiosk', 'laundry', 'fitness', 'copyshop'),
     ['grotesk', 'cond', 'bebas', 'geo', 'cond2', 'grotesk']),
    (('estate', 'insurance', 'travel', 'optician', 'bank', 'employment', 'lawyer'), ['grotesk-m', 'geo', 'geo-l', 'bask', 'grotesk']),
    (('pizza', 'italian', 'french', 'regional'), ['script', 'serif', 'bask', 'didone', 'slab']),
    (('burger', 'kebab', 'asian', 'sushi', 'chinese', 'thai', 'fast_food', 'chicken'), ['bebas', 'cond', 'geo', 'slab', 'round-b']),
    (('bar', 'pub', 'nightclub'), ['deco', 'slab', 'bebas', 'script', 'cond2']),
]


def trade_font(p, hsh):
    t = p.get('tags') or {}
    words = ' '.join(str(t.get(k, '')) for k in ('shop', 'amenity', 'cuisine', 'craft', 'office', 'leisure', 'tourism')).lower()
    words = re.findall(r'[a-z_]+', words)
    for keys, fonts in TRADE_FONTS:
        if any(w.startswith(k) for w in words for k in keys):
            return fonts[(hsh >> 8) % len(fonts)]
    return None


def venue_style(q):
    """(logo key or None, style) of a sign described in venues.json; the plain lettering of `fallback` while its logo
    file (no open licence, not in the repository) is missing."""
    st = dict(form='board', fit=0.6, upper=False, font='grotesk', fg='#1a1a1a')
    st.update({k: v for k, v in q.items() if k not in ('logo', 'fallback', 'at', 'abs', 'w', 'wall', 'posts')})
    lid = q.get('logo')
    if lid and ART.has(lid):
        return lid, dict(st, art=lid)
    st.update(q.get('fallback') or {})
    if st.get('blade') == 'logo':
        st['blade'] = 'text'
    return None, st


def venue_signs(terr):
    """The signs of venues.json with a place of their own (`signs`: under a bridge, on the station), not found by the
    wall search. `wall`: on a hero wall (probed like the others), `exact`: on the drawn wall measured at `at` (`model`: that wall is a hand-made model's), else
    free-standing or hanging. `blade`: "text", a projecting sign."""
    out = []
    for v in VENUES.values():
        for q in v.get('signs', []):
            x, z, hd, up = q['at']
            Sign.current, Sign.current_bid = v['name'], -1
            up = q['abs'] - float(terr.height(x, z)) if 'abs' in q else up      # `abs`: metres above the sea, where the ground steps at the wall
            if q.get('blade'):                                   # hangs out from the wall at `at` (heading: away from the wall), written on both sides
                r, n_b = math.radians(hd), len(out)
                wall = type('Wall', (), dict(h=r, at=staticmethod(lambda _, o: (x + math.sin(r) * o, z - math.cos(r) * o))))
                compose_blade(v, venue_style(q)[1], wall, 0, float(terr.height(x, z)) + up, h32(v['name']), out)
                for sg in out[n_b:]:
                    sg.fixed = True
                continue
            sg = Sign(x, float(terr.height(x, z)) + up, z, math.radians(hd),
                      'totem' if q.get('posts') else q.get('form', 'board'))
            lkey, st = venue_style(q)
            hsh = h32(v['name'])
            if not (compose_letters if st['form'] == 'letters' else compose_board)(sg, v['name'], st, q['w'], hsh):
                continue
            v0, v1 = sign_vext(sg)
            half, dark = sg.span / 2, PAL('#2b2d30', 0.5, 0.5)
            if q.get('posts'):
                for u in (-half + 0.1, half - 0.1):
                    sg.box(u - 0.04, u + 0.04, -up - 0.4, v1, -0.06, 0.02, dark)
            elif not q.get('wall') and not q.get('exact'):       # letters on a rail
                sg.box(-half - 0.1, half + 0.1, v0 - 0.08, v0 - 0.03, -0.03, 0.02, dark)
            if q.get('wall'):
                sg.flags |= 2
                sg.room = 1.5
            else:
                sg.fixed = True
                if q.get('model'):       # on a front that a hand-made model draws: no wall of the survey behind it
                    sg.flags |= 2
            out.append(sg)
    # w19: a school's name over its entrance (pipeline/buildings/civic.py finds the front and the height between two rows of windows)
    for bid, name, x, z, hd, y, wide in json.load(open(os.path.join(ROOT, 'public/data/buildings/meta.json'))).get('schools', []):
        if not name:
            continue
        Sign.current, Sign.current_bid = name, bid
        sg = Sign(x, y, z, math.radians(hd), 'letters')
        if compose_letters(sg, name, dict(font='roman', upper=True, form='letters', fg='#3b3a37', cap=0.4), min(wide, 14.0), h32(name)):
            sg.fixed = True
            out.append(sg)
    return out


def generic_style(p, hsh, ped=False):
    cat = p['cat']
    r = (hsh >> 4) % 100
    if cat in ('cafe', 'restaurant', 'bar', 'bakery'):
        font = CAFE[(hsh >> 8) % len(CAFE)]
    elif cat == 'pharmacy':
        font = ['geo', 'grotesk', 'geo-l', 'serif'][(hsh >> 8) % 4]
    else:
        font = (SERIF if (hsh >> 12) % 3 == 0 else SANS)[(hsh >> 8) % (len(SERIF) if (hsh >> 12) % 3 == 0 else len(SANS))]
    if cat != 'pharmacy':
        font = trade_font(p, hsh) or font
    upper = font in ('bebas', 'roman', 'roman-r', 'cond', 'cond2') or (hsh >> 16) % 3 == 0
    if font == 'script':
        upper = False
    # spaced capitals, as sign writers set them: none, a little or a lot (roman / light faces)
    track = [0.0, 0.0, 0.04, 0.08][(hsh >> 18) % 4] + (0.06 if font in ('roman', 'roman-r', 'didone-r', 'geo-l', 'deco') else 0.0) if upper else 0.0
    if cat == 'pharmacy':
        bg, fg = [(WHITE, PHARMA_GREEN), (PHARMA_GREEN, WHITE), ('#f4f3ef', '#1d6b3a')][(hsh >> 20) % 3]
        return dict(font=font, upper=True, form='board', bg=bg, fg=fg, blade='cross')
    if r < 52:
        bg, fg = BOARD_PALETTE[(hsh >> 20) % len(BOARD_PALETTE)]
        st = dict(font=font, upper=upper, form='board', bg=bg, fg=fg, track=track)
    else:
        fg = LETTER_COLORS[(hsh >> 20) % len(LETTER_COLORS)]
        st = dict(font=font, upper=upper, form='letters', fg=fg, cap=0.28 + 0.14 * ((hsh >> 24) % 4) / 3, track=track)
    # blades: the old town's pedestrian streets are full of them (photos rue-de-bourg-1, rue-st-francois-1)
    q = (hsh >> 27) % 20
    if q < (11 if ped else 8 if cat in ('cafe', 'restaurant', 'bar', 'bakery') else 4):
        st['blade'] = 'text'
    return st


def compose_board(sg, name, st, slot_w, hsh, y_lim=None):
    """Fascia board centred on the sign origin (v = 0)."""
    big = st.get('big')
    Hb = st.get('h', 0.95 if big else 0.7 if st.get('art') else [0.58, 0.66, 0.74, 0.82][hsh % 4])
    if y_lim:
        Hb = min(Hb, y_lim)
    if st.get('art'):
        return compose_logo_board(sg, st, slot_w, Hb)
    cap = Hb * (0.46 if st['font'] not in ('script',) else 0.36)
    logo = st.get('logo')
    lw = Hb * 0.86 if logo in ('cross', 'mbox', 'keys', 'bcv') else 0.0
    pad = Hb * 0.55
    max_w = slot_w - 2 * pad - lw - 0.3
    tr = 0.0 if st.get('parts') else st.get('track', 0.0)
    s, em, tw = fit_text(st.get('text') or name, st['font'], st['upper'], cap, max_w / (1 + tr * 1.4))
    if not s:
        return False
    tw += tr * em * max(len(s) - 1, 0)
    full = (hsh >> 3) % 3 == 0 or big
    bw = min(slot_w - 0.3, max(tw + 2 * pad + lw, min(slot_w * 0.9, tw + lw + 6.0) if full else 0))
    bw = max(bw, tw + lw + 2 * Hb * 0.25)
    bg = st['bg']
    edge = st.get('edge')
    sg.box(-bw / 2, bw / 2, -Hb / 2, Hb / 2, 0.02, 0.09, PAL(bg, 0.0, 0.45))
    if edge:
        e = Hb * 0.08
        sg.box(-bw / 2, bw / 2, -Hb / 2, -Hb / 2 + e, 0.09, 0.095, PAL(edge, 0.0, 0.45))
    else:  # thin metal frame
        sg.box(-bw / 2 - 0.015, bw / 2 + 0.015, -Hb / 2 - 0.015, -Hb / 2 + 0.005, 0.015, 0.095, PAL('#2b2b2b', 0.6, 0.5))
        sg.box(-bw / 2 - 0.015, bw / 2 + 0.015, Hb / 2 - 0.005, Hb / 2 + 0.015, 0.015, 0.095, PAL('#2b2b2b', 0.6, 0.5))
    capr = FONTS_.cap(st['font'])
    uc = lw / 2
    if logo:
        draw_logo(sg, logo, -tw / 2 - lw / 2 + uc - 0.05 * Hb, 0.0, Hb * 0.72, 0.095, st)
        uc += 0.05 * Hb
    if st.get('parts'):
        x0 = uc - tw / 2
        for txt, colr in st['parts']:
            if txt[:1] == ' ':
                x0 += FONTS_.width(st['font'], ' ') * em  # clean_text strips the leading space between parts
            t_ = clean_text(txt, st['upper'], st['font'])
            pw = FONTS_.width(st['font'], t_) * em
            sg.text(t_, st['font'], em, x0 + pw / 2, -em * capr / 2, 0.096, PAL(colr, 0.0, 0.4))
            x0 += pw
    else:
        sg.text(s, st['font'], em, uc, -em * capr / 2, 0.096, PAL(st['fg'], 0.0, 0.4, lit=1 if st.get('lit') else 0),
                lit=bool(st.get('lit')), track=tr)
    sg.span = bw
    return True


def board_box(sg, W_, H_, bg, w0=0.02, w1=0.09):
    sg.box(-W_ / 2, W_ / 2, -H_ / 2, H_ / 2, w0, w1, PAL(bg, 0.0, 0.42))
    for v in (-H_ / 2, H_ / 2):       # thin metal frame
        sg.box(-W_ / 2 - 0.012, W_ / 2 + 0.012, v - 0.01, v + 0.01, w0 - 0.005, w1 + 0.004, PAL('#3a3a3a', 0.6, 0.5))


def compose_logo_board(sg, st, slot_w, Hb):
    """A chain's fascia: its colour across the shopfront with the real logo on it (and its wording, `text`)."""
    asp = ART.aspect(st['art'])
    if slot_w < 0.8:
        return False
    h = Hb * st['fit']
    tw = em = 0.0
    if st.get('text'):
        em = Hb * 0.36 / FONTS_.cap(st['font'])
        tw = FONTS_.width(st['font'], st['text']) * em + 0.3 * Hb
    max_w = slot_w - 0.3 - 0.36 * Hb
    k = min(1.0, max_w / (h * asp + tw))
    if tw and k < 0.75:               # no room for the wording: the mark alone
        tw, k = 0.0, min(1.0, max_w / (h * asp))
    h, tw, em = h * k, tw * k, em * k
    if h < 0.1:
        return False
    if k < 0.8:
        Hb = max(h / st['fit'], Hb * 0.7)
    lw = h * asp
    # the fascia runs along most of the shopfront, as chains do (at most ~3 logo widths)
    bw = min(slot_w - 0.3, max(lw + tw + 0.36 * Hb, min(slot_w * 0.92, 3.2 * (lw + tw) + 1.5)))
    board_box(sg, bw, Hb, st['bg'])
    put_art(sg, st, -tw / 2, 0.0, h, 0.0935)
    if tw:
        t_ = tw - 0.3 * Hb * k
        sg.text(st['text'], st['font'], em, -tw / 2 + lw / 2 + 0.3 * Hb * k + t_ / 2, -em * FONTS_.cap(st['font']) / 2, 0.096,
                PAL(st['fg'], 0.0, 0.4))
    sg.span = bw
    return True


def compose_canopy(st, awn, signs):
    """A chain under awnings: its fascia hangs on the front of the canopy (box over the valance, 1.42 m out; not probed), where
    the street sees it, and ends with it (2.4 m of room, buildings/headroom.mjs). A wall sign right above the canvas is hidden behind it from below (QA w13 gare-09)."""
    d = np.array([math.sin(awn['h']), -math.cos(awn['h'])])
    c = np.array([awn['x'], awn['z']]) + d * 1.4
    asp = ART.aspect(st['art'])
    H_, W_ = 0.62 if asp < 1.7 else 0.46, awn['w'] + 0.04
    sg = Sign(c[0], awn['y'] - 0.8 + H_ / 2, c[1], awn['h'], 'canopy')
    h = min(H_ * 0.84 if asp < 3 else H_ * 0.66, (W_ - 0.2) / asp)
    board_box(sg, W_, H_, st['bg'], 0.0, 0.045)
    put_art(sg, st, 0.0, 0.0, h, 0.0485)
    sg.span = W_
    signs.append(sg)
    return True


def compose_vinyl(st, f, s, y, signs):
    """A white cut-out of the logo on the shop window at eye level (glass: 4 cm proud of the wall)."""
    lid = st['art']
    asp = ART.aspect(lid)
    h = min(0.2, 1.1 / asp)
    c = f.at(s, 0.0)
    sg = Sign(c[0], y, c[1], f.h, 'vinyl')
    sg.text('X', '@' + lid, h, 0.0, -h / 2, 0.062, PAL('#f4f4f2', 0.0, 0.5))
    sg.span = h * asp
    signs.append(sg)
    return True


def compose_banner(p, st, f, s_pos, y_bot, hsh, signs, n=2, gap=2.6):
    """Manor: tall vertical fabric banners hung off the facade, white caps reading upward, a red mark on top."""
    W_, H_ = 0.9, 3.0
    ok = False
    for k in range(n):
        sp = s_pos + (k - (n - 1) / 2) * gap
        if sp < 0.6 or sp > f.L - 0.6:
            continue
        off = 0.35 + W_ / 2
        c = f.at(sp, off)
        # rolled frame (format.js flag 1): u runs up the banner, v towards the wall
        sg = Sign(c[0], y_bot + H_ / 2, c[1], f.h + math.pi / 2, 'banner')
        sg.flags = 1
        sg.off = off
        sg.box(-H_ / 2, H_ / 2, -W_ / 2, W_ / 2, -0.012, 0.012, PAL(st.get('banner_bg', st['bg']), 0.0, 0.85))
        sg.box(H_ / 2 - 0.02, H_ / 2 + 0.03, W_ / 2 - 0.02, off, -0.02, 0.02, PAL('#2a2a2a', 0.7, 0.45))   # rod
        if st.get('art'):
            h_ = min(0.5, (H_ - 0.5) / ART.aspect(st['art']))
            for back in (False, True):
                put_art(sg, dict(st, bg=st['banner_bg']), 0.0, 0.0, h_, -0.014 if back else 0.014, back=back)
            signs.append(sg)
            ok = True
            continue
        m = 0.11
        for du, dv in ((-1, 0), (1, 0), (0, -1), (0, 1)):          # four-petal mark
            cu, cv = H_ / 2 - 0.32 + du * m, dv * m
            for w in (0.0135, -0.0135):
                sg.box(cu - 0.08, cu + 0.08, cv - 0.08, cv + 0.08, w - 0.001, w + 0.001, PAL(st['mark'], 0.0, 0.8))
        txt = clean_text('MANOR', True, st['font'])
        capr = FONTS_.cap(st['font'])
        em = min(0.42 / capr, (H_ - 0.9) / FONTS_.width(st['font'], txt))
        for back in (False, True):
            sg.text(txt, st['font'], em, -0.25, -em * capr / 2, -0.014 if back else 0.014, PAL(st['fg'], 0, 0.8), back=back)
        signs.append(sg)
        ok = True
    return ok


def compose_letters(sg, name, st, slot_w, hsh, cap=None):
    cap = cap or st.get('cap', 0.3)
    if st.get('art'):                 # the logo cut out and fixed on the wall: one SDF glyph
        asp = ART.aspect(st['art'])
        em = min(cap, (slot_w - 0.5) / asp)
        if em < 0.1:
            return False
        sg.text('X', '@' + st['art'], em, 0.0, -em / 2, 0.03, PAL(st['fg'], 0.0, 0.45) if st['fg'][0] == '#' else PAL(st['fg']))
        sg.span = em * asp
        sg.logo = st['art']
        return True
    logo = st.get('logo')
    lw = cap * 1.6 if logo else 0.0
    tr = st.get('track', 0.0)
    s, em, tw = fit_text(st.get('text') or name, st['font'], st['upper'], cap, (slot_w - 0.6 - lw) / (1 + tr * 0.9),
                         min_cap=cap * 0.55)
    if not s:
        return False
    tw += tr * em * max(len(s) - 1, 0)
    capr = FONTS_.cap(st['font'])
    fg = st['fg']
    col = PAL(fg, 0.0, 0.45) if fg not in ('brass', 'steel', 'gold') else PAL(fg)
    uc = lw / 2
    vb = -em * capr / 2
    if logo:
        draw_logo(sg, logo, -tw / 2 - lw / 2 + uc - 0.1 * cap, 0.0, cap * 1.35, 0.06, st)
        uc += 0.1 * cap
    # one layer close to the wall: a second 'return' layer behind read as doubled text at grazing angles (QA w9)
    sg.text(s, st['font'], em, uc, vb, 0.03, col, track=tr)
    sg.span = tw + lw
    return True


def draw_logo(sg, logo, uc, vc, size, w, st, back=False):
    hs = size / 2
    sw = -1 if back else 1
    if logo == 'cross':          # Swiss cross square (Post)
        sg.box(uc - hs, uc + hs, vc - hs, vc + hs, min(w - 0.005 * sw, w + 0.002 * sw), max(w - 0.005 * sw, w + 0.002 * sw), PAL('#e30613', 0, 0.4))
        a, b = size * 0.1, size * 0.31
        w0, w1 = sorted((w + 0.002 * sw, w + 0.006 * sw))
        sg.box(uc - b, uc + b, vc - a, vc + a, w0, w1, PAL(WHITE, 0, 0.4))
        sg.box(uc - a, uc + a, vc - b, vc + b, w0, w1, PAL(WHITE, 0, 0.4))
    elif logo == 'bcv':          # BCV: green square with a white chevron-ish mark
        sg.box(uc - hs, uc + hs, vc - hs, vc + hs, w - 0.004, w + 0.003, PAL('#00965e', 0, 0.45))
        sg.box(uc - hs * 0.55, uc + hs * 0.1, vc - hs * 0.55, vc + hs * 0.55, w + 0.003, w + 0.006, PAL(WHITE, 0, 0.45))
    elif logo == 'mbox':         # Migros: a big orange M
        sg.box(uc - hs, uc + hs, vc - hs, vc + hs, w - 0.005, w + 0.004, PAL('#ff6000', 0, 0.45))
        em = size * 0.8 / FONTS_.cap('heavy')
        sg.text('M', 'heavy', em, uc, vc - size * 0.4, w + 0.006, PAL(WHITE, 0, 0.45))
    elif logo == 'keys':         # UBS: three crossed keys, abstracted to three slanted bars
        for k in (-1, 0, 1):
            sg.box(uc + k * size * 0.22 - size * 0.03, uc + k * size * 0.22 + size * 0.03, vc - hs * 0.9, vc + hs * 0.9,
                   w - 0.01, w + 0.01, PAL('#1a1a1a', 0.0, 0.45))
    elif logo == 'kbox':
        sg.box(uc - hs, uc + hs, vc - hs, vc + hs, w - 0.005, w + 0.004, PAL('#e30613', 0, 0.45))


def compose_blade(p, st, f, s_pos, y_c, hsh, signs):
    """Projecting sign perpendicular to the wall: text both sides, or the pharmacy cross."""
    hb = f.h + math.pi / 2       # blade front normal = along the wall
    kind = st.get('blade')
    if kind == 'post':
        W_ = 0.62
        off = 0.18 + W_ / 2
        c = f.at(s_pos, off)
        sg = Sign(c[0], y_c, c[1], hb, 'blade')
        sg.off = off
        sg.box(-off, -W_ / 2, W_ / 2 + 0.03, W_ / 2 + 0.06, -0.012, 0.012, PAL('#2a2a2a', 0.7, 0.45))
        sg.box(-W_ / 2, W_ / 2, 0.0, W_ / 2, -0.035, 0.035, PAL('#ffcc00', 0, 0.45))
        sg.box(-W_ / 2, W_ / 2, -W_ / 2, 0.0, -0.035, 0.035, PAL('#eeeeea', 0, 0.45))
        for sd in (1, -1):
            draw_logo(sg, 'cross', 0.0, -W_ / 4, 0.2, sd * 0.036, st, back=sd < 0)
            capr = FONTS_.cap('grotesk-x')
            em = min(0.1 / capr, (W_ - 0.08) / FONTS_.width('grotesk-x', 'LA POSTE'))
            sg.text('LA POSTE', 'grotesk-x', em, 0.0, W_ / 4 - em * capr / 2, sd * 0.037, PAL(BLACK, 0, 0.45), back=sd < 0)
        signs.append(sg)
        return True
    if kind == 'cross':
        S_ = 0.7
        off = 0.16 + S_ / 2
        c = f.at(s_pos, off)
        sg = Sign(c[0], y_c, c[1], hb, 'cross')
        sg.off = off
        # bracket arm from the wall
        sg.box(-off, -S_ / 2, S_ / 2 - 0.05, S_ / 2 - 0.02, -0.015, 0.015, PAL('#3a3a3a', 0.7, 0.45))
        sg.box(-off, -off + 0.02, -S_ / 2 + 0.1, S_ / 2 - 0.02, -0.03, 0.03, PAL('#3a3a3a', 0.7, 0.45))
        a, b = S_ * 0.18, S_ / 2
        green = PAL(st.get('cross', '#19d35a'), 0, 0.35, lit=1)
        sg.box(-b, b, -a, a, -0.06, 0.06, green, lit=True)
        sg.box(-a, a, -b, b, -0.06, 0.06, green, lit=True)
        # darker rim (the cross body) slightly bigger so the lit face reads as a lightbox
        rim = PAL('#0b5a2a', 0.2, 0.5)
        sg.box(-b - 0.015, b + 0.015, -a - 0.015, a + 0.015, -0.05, 0.05, rim)
        sg.box(-a - 0.015, a + 0.015, -b - 0.015, b + 0.015, -0.05, 0.05, rim)
        signs.append(sg)
        return True
    if st.get('art') and kind:        # the chain's blade: its logo on both sides
        asp = ART.aspect(st['art'])
        bg = st['bg'] if st['form'] == 'board' or not st.get('fg', '')[:1] == '#' else WHITE
        h = 0.58 if asp < 1.25 else 0.76 / asp if asp < 4 else 0.92 / asp
        W_, H_ = max(h * asp + 0.12, 0.5), max(h + 0.12, 0.26)
        off = 0.2 + W_ / 2
        c = f.at(s_pos, off)
        sg = Sign(c[0], y_c, c[1], hb, 'blade')
        sg.off = off
        sg.box(-off, -W_ / 2, H_ / 2 + 0.03, H_ / 2 + 0.06, -0.012, 0.012, PAL('#2a2a2a', 0.7, 0.45))
        sg.box(-off, -off + 0.02, -H_ / 2 + 0.05, H_ / 2 + 0.06, -0.025, 0.025, PAL('#2a2a2a', 0.7, 0.45))
        sg.box(-W_ / 2, W_ / 2, -H_ / 2, H_ / 2, -0.035, 0.035, PAL(bg, 0, 0.42))
        for sd in (1, -1):
            put_art(sg, dict(st, bg=bg, tint=st.get('tint') or (st['fg'] if st['form'] == 'letters' and st['fg'][0] == '#' else None)),
                    0.0, 0.0, h, sd * 0.0385, back=sd < 0)
        signs.append(sg)
        return True
    W_ = [0.5, 0.6, 0.7][hsh % 3]
    H_ = [0.5, 0.6, 0.45, 0.7][(hsh >> 2) % 4]
    off = 0.2 + W_ / 2
    c = f.at(s_pos, off)
    sg = Sign(c[0], y_c, c[1], hb, 'blade')
    sg.off = off
    bg = st.get('bg') or BOARD_PALETTE[(hsh >> 6) % len(BOARD_PALETTE)][0]
    fg = st.get('fg') if st.get('bg') else BOARD_PALETTE[(hsh >> 6) % len(BOARD_PALETTE)][1]
    if fg in ('brass', 'steel', 'gold') or not fg:
        fg = WHITE
    if abs(lum(bg) - lum(fg)) < 0.25:
        fg = WHITE if lum(bg) < 0.5 else BLACK
    sg.box(-off, -W_ / 2, H_ / 2 + 0.03, H_ / 2 + 0.06, -0.012, 0.012, PAL('#2a2a2a', 0.7, 0.45))
    sg.box(-off, -off + 0.02, -H_ / 2 + 0.05, H_ / 2 + 0.06, -0.025, 0.025, PAL('#2a2a2a', 0.7, 0.45))
    sg.box(-W_ / 2, W_ / 2, -H_ / 2, H_ / 2, -0.03, 0.03, PAL(bg, 0, 0.45))
    font = st['font']
    s, em, tw = fit_text(st.get('text') or p['name'], font, st['upper'], H_ * 0.22, W_ - 0.12, min_cap=0.045)
    if not s:
        # two lines
        words = clean_text(short_names(st.get('text') or p['name'])[-1], st['upper'], font).split()
        if len(words) < 2:
            return False
        half = (len(words) + 1) // 2
        lines = [' '.join(words[:half]), ' '.join(words[half:])]
        capr = FONTS_.cap(font)
        em = min(H_ * 0.16 / capr, min((W_ - 0.12) / max(FONTS_.width(font, ln), 1e-3) for ln in lines))
        if em * capr < 0.04:
            return False
        col = PAL(fg, 0, 0.45)
        for k, ln in enumerate(lines):
            vb = (0.25 - 0.62 * k) * em * capr * 1.6 - em * capr * 0.1
            sg.text(ln, font, em, 0.0, vb, 0.032, col)
            sg.text(ln, font, em, 0.0, vb, -0.032, col, back=True)
    else:
        capr = FONTS_.cap(font)
        col = PAL(fg, 0, 0.45)
        sg.text(s, font, em, 0.0, -em * capr / 2, 0.032, col)
        sg.text(s, font, em, 0.0, -em * capr / 2, -0.032, col, back=True)
    signs.append(sg)
    return True


def compose_valance(p, st, awn, f, hsh, signs):
    """Name on the awning valance (the buildings layer's awning: valance face 1.42 m out, top-0.8 .. top-0.55)."""
    hd = awn['h']
    d = np.array([math.sin(hd), -math.cos(hd)])
    c = np.array([awn['x'], awn['z']]) + d * (1.425 + 0.0)
    sg = Sign(c[0], awn['y'] - 0.675, c[1], hd, 'valance')
    font = st['font'] if st['font'] in CAFE + SANS + SERIF + ['round-b'] else 'serif'
    s, em, tw = fit_text(p['name'], font, st['upper'], 0.14, awn['w'] * 0.88, min_cap=0.06)
    if not s:
        return False
    capr = FONTS_.cap(font)
    sg.text(s, font, em, 0.0, -em * capr / 2, 0.004, PAL(AWNING_TEXT[hsh % len(AWNING_TEXT)], 0, 0.8))
    signs.append(sg)
    return True


# ------------------------------------------------------------------ main
# ------------------------------------------------------------------ hero models (ARCHITECTURE §5.6, Wave 8)
# Footprint ids the hero layers hide and redraw. Their walls differ from the footprint (pilasters, arcades, porticos)
# and they have no generic awnings, so signs on them: no awning valances (fascia boards / letters instead), snapped
# onto the hero walls by raycast.mjs --probe (several rays across the sign: in front of the pilasters), dropped when
# the probe finds no hero wall; and none where the hero paints the building's own lettering.
HERO_IDS = {
    2692: 'hero-ouchy', 2656: 'hero-ouchy',
    1359: 'hero-gare', 1347: 'hero-gare', 2779: 'hero-gare', 2796: 'hero-gare', 2800: 'hero-gare',
    1011: 'hero-stfrancois', 1075: 'hero-stfrancois', 1131: 'hero-stfrancois', 1070: 'hero-stfrancois',
    621: 'hero-palud',
    780: 'hero-flon', 792: 'hero-flon', 797: 'hero-flon', 770: 'hero-flon', 834: 'hero-flon', 824: 'hero-flon',
    841: 'hero-flon', 802: 'hero-flon',
}


def _hero_ids_from_data():
    """Every id the hero layers hide (whole ids and merged blocks they hide parts of), read from their data so new
    heroes are covered without editing this list (QA w9: Angleterre / Place du Port, Ouchy ids 2610 2652 2667...)."""
    out = {}
    def j(name):
        try:
            return json.load(open(os.path.join(ROOT, 'public/data', name)))
        except (OSError, ValueError):
            return None
    for lay, f in (('hero-ouchy', 'hero-ouchy/ouchy.json'), ('hero-stfrancois', 'hero-stfrancois/stfrancois.json')):
        d = j(f)
        for b in (d or {}).get('buildings', []):
            for i in list(b.get('ids') or []) + [q['id'] for q in (b.get('parts') or [])]:
                out[int(i)] = lay
    d = j('hero-lakeside/lakeside.json')
    for st in (d or {}).get('sites', []):
        for i in st.get('ids') or []:
            out[int(i)] = 'hero-lakeside'
    d = j('hero-gare/gare.json')
    for i in (d or {}).get('ids', []):
        out[int(i)] = 'hero-gare'
    d = j('hero-palud/palud.json') or {}
    for k in d:           # (every model of the layer: Rumine, the Château, the synagogue, the two courts, the pool …)
        for i in (d[k].get('hide') or [] if isinstance(d[k], dict) else []):
            out[int(i)] = 'hero-palud'
    d = j('hero-flon/flon.json') or {}
    for b in d.get('buildings', []):
        if b.get('id') is not None:
            out[int(b['id'])] = 'hero-flon'
    for k in ('interface', 'belair', 'fnac'):
        if (d.get(k) or {}).get('id') is not None:
            out[int(d[k]['id'])] = 'hero-flon'
    return out


HERO_IDS.update(_hero_ids_from_data())
PARTS = defaultdict(list)       # house id: [(outline a model replaces, the names that model writes itself)]


def read_hidden():
    """What the game takes away for the models, asked from the models (hidden.mjs): whole houses, and parts of merged blocks (the Opéra, the
    Hôtel de la Paix, Notre-Dame ...). The game leaves out every sign on a wall that is gone: signs of these places hang on the model."""
    r = subprocess.run(['node', os.path.join(ROOT, 'pipeline/signs/hidden.mjs')], capture_output=True, text=True, cwd=ROOT)
    if r.returncode or not r.stdout.startswith('{'):
        raise SystemExit('hidden.mjs: ' + r.stderr[-600:])
    d = json.loads(r.stdout)
    for i in d['ids']:
        HERO_IDS.setdefault(i, 'model')
    for q in d['parts']:
        P = Polygon(np.array(q['ring']).reshape(-1, 2))
        PARTS[q['id']].append((P if P.is_valid else P.buffer(0), [norm(o) for o in q['own']]))
    if OPENINGS is not None:     # (w20: the open fronts of car parks are openings too)
        OPENINGS.extend(Polygon(np.array(q).reshape(-1, 2)).buffer(0) for q in d.get('bare', []))


def on_part(bid, x, z):
    """Is the wall point (x, z), inside the house, replaced by a model? None, or the names that model writes itself (often none: [])."""
    hit = [own for P, own in PARTS.get(int(bid), ()) if P.contains(Point(x, z))]
    return [o for own in hit for o in own] if hit else None


def on_replaced_wall(sg):
    """As hiddenSigns() in src/world/signs/format.js: the wall behind the sign belongs to a part a model replaces."""
    nx, nz = wall_normal(sg)
    back = 1.0 if sg.kind in ('blade', 'cross') else 0.5
    return on_part(sg.bid, sg.x - nx * back, sg.z - nz * back)
# walls that never carry shop signs: the Église Saint-François (hero-stfrancois; QA w9 "Paillasse" on the church),
# Saint-Laurent church (750) and the Château Saint-Maire (472, cantonal government) of hero-palud
NO_SIGN_IDS = {1011, 750, 472}
# lettering the heroes draw themselves (hero-flon paint.js and fnac.js, hero-gare textures.js, hero-palud Rumine inscription);
# Devialet is a counter inside the Fnac (Overture has it as a shop of its own: it took the front under the Terrasse Jean-Monnet)
HERO_TEXT = re.compile(r'^(fnac|devialet|mad|port franc|quartier du flon|entrep[oô]t|stop sida|sbb|cff|gare de lausanne|'
                       r'palais de rumine|rumine|royal savoy)\b', re.I)


def landmark_ids(rings):
    """Footprints of landmarks no shop sign belongs on (QA w11 oldtown-06: 'Tour du beffroi' on the cathedral's
    south-west tower): the buildings the `heroes` layer dresses (cathedral portals, rose, triplets: heroes.json
    cathedral features within 1.5 m of a footprint)."""
    out = set()
    try:
        h = json.load(open(os.path.join(ROOT, 'public/data/heroes/heroes.json')))
    except (OSError, ValueError):
        return out
    pts = [Point(f['o'][0], f['o'][2]) for f in (h.get('cathedral') or {}).get('features', []) if 'o' in f]
    for bid, _, _, ring in rings:
        if len(ring) < 3:
            continue
        P = Polygon(ring)
        if any(P.distance(q) < 1.5 for q in pts):
            out.add(int(bid))
    return out


# POIs that are monuments, not shops (the bell tower of the cathedral is an OSM tourism / shop node)
LANDMARK_NAME = re.compile(r'^(tour du beffroi|beffroi|cath[ée]drale|[ée]glise|temple|chapelle|basilique)\b', re.I)
FREESTANDING_TOTEMS = False   # kiosk totems need a kiosk model under them (none yet)
HEAD = 2.15        # sign bottom over the uphill end of its slot (m)
AWN_CLEAR = 0.28   # sign bottom over an awning's top: nearer, the canvas hides it from the street (QA w13 gare-09)
SILL_GAP = 0.22    # sign top under the sill line (the sill stone and window surround reach ~0.17 m below it)
FLOOR_REQ = os.path.join(ROOT, 'data-raw/signs/floor-req.json')
FLOOR_RES = os.path.join(ROOT, 'data-raw/signs/floor-res.json')


def seen_wall(fl):
    """Has the drawn house a wall along this edge of its outline (floor line of floor_lines)?"""
    return bool(fl) and (not fl.get('cov') or fl['cov'][1] - fl['cov'][0] > 0.5)


def floor_lines(facades):
    """Floor lines of the rendered facade behind each street facade (pipeline/signs/floorlines.mjs, from
    buildings.bin.gz): {fi: {base, plinth, pitch, era, sill, shop, off, bay, u0, du, flip}}. `sill` = lowest first-
    floor window sill; u0/du map the distance along the facade (from f.a) to the facade shader's bay units."""
    req, flip = [], {}
    for fi, f in enumerate(facades):
        a, b = f.a, f.b
        fl = float(np.dot(np.array([f.t[1], -f.t[0]]), f.n)) < 0      # request a->b with the outward normal on the left
        if fl:
            a, b = b, a
        flip[fi] = fl
        req.append([str(fi), int(f.bid), round(float(a[0]), 2), round(float(a[1]), 2), round(float(b[0]), 2),
                    round(float(b[1]), 2)])
    json.dump(req, open(FLOOR_REQ, 'w'))
    subprocess.run(['node', os.path.join(ROOT, 'pipeline/signs/floorlines.mjs'), FLOOR_REQ, FLOOR_RES], check=True)
    res = json.load(open(FLOOR_RES))
    out = {}
    for fi, f in enumerate(facades):
        r = res.get(str(fi))
        if r:
            r['flip'] = flip[fi]
            out[fi] = r
    return out


def win_head(fl):
    """Top of the first-floor windows above their sill (facade.js: wh, the tallest variant)."""
    e, pitch = fl['era'], fl['pitch']
    return {1: 1.65, 2: min(2.1, pitch - 1.2), 3: 1.45, 4: 1.45, 5: pitch - 0.75}.get(e, min(1.8, pitch - 1.15))


def scale_sign(sg, k):
    """Shrink a wall sign uniformly about its origin (boards, letters: a smaller fascia fits under the sills)."""
    el = []
    for e in sg.el:
        if 4 <= e[0] < 8:
            t, col, gids, u, v, w, em, track = e
            el.append((t, col, gids, u * k, v * k, w, em * k, track))
        else:
            t, col, g, u, v, w, su, sv, sw = e
            el.append((t, col, g, u * k, v * k, w, su * k, sv * k, sw))
    sg.el = el
    if hasattr(sg, 'span'):
        sg.span *= k


def wall_band(fl, floor, H, gmax, kmax=2):
    """The wall band between window rows that a sign H m high fits in, lowest first: (lo, hi, k) with the sign's
    bottom >= max(floor, lo) and top <= hi. k = 0: under the first-floor sills; 1: between the first- and second-floor
    windows (ground floor buried by a steep street). None: no band within two floors."""
    for k in range(kmax):
        hi = fl['sill'] + k * fl['pitch'] - SILL_GAP
        if fl.get('top'):
            hi = min(hi, fl['top'] - 0.12)      # one-storey fronts: under the roof edge (QA w12 gare-08)
        lo = -1e9 if k == 0 else fl['sill'] + (k - 1) * fl['pitch'] + win_head(fl) + 0.1
        if hi - H >= max(floor, lo, gmax + HEAD) - 1e-6:
            return lo, hi, k
    return None


def off_street(shopfronts, roads, terr):
    """Same street rule as pipeline/buildings/shopfronts.mjs (offStreet): no way within 9 m and a bank in front, the nearest way
    1.2 m lower or higher, or none within 20 m -> no shop window."""
    lines = [LineString(list(zip(w['pts'][::2], w['pts'][1::2]))) for w in roads if not w.get('tunnel') and len(w['pts']) >= 4]
    tree = STRtree(lines)
    out = []
    for e in shopfronts:
        x0, z0, x1, z1 = e['_seg']
        L, m = math.hypot(x1 - x0, z1 - z0), Point((x0 + x1) / 2, (z0 + z1) / 2)
        if min(lines[tree.nearest(q)].distance(q) for q in (Point(x0, z0), m, Point(x1, z1))) > 9:
            nx, nz = (z1 - z0) / L, -(x1 - x0) / L
            g = [float(terr.height(m.x + nx * d, m.y + nz * d)) for d in (1, 3, 5, 7)]
            near = lines[tree.nearest(m)]
            p = near.interpolate(near.project(m))
            if max(g[1:]) - g[0] > 0.8 or near.distance(m) > 20 or abs(float(terr.height(p.x, p.y)) - g[0]) > 1.2:
                continue
        out.append(e)
    return out


def on_dark_fascia(signs):
    """The signs that stand on the fascia band the facade shader draws over its own shop windows (floorlines at the sign)."""
    req = []
    for i, sg in enumerate(signs):
        dx, dz = math.cos(sg.h) * sg.span / 2, math.sin(sg.h) * sg.span / 2
        req.append([str(i), int(sg.bid), *(round(v, 2) for v in (sg.x - dx, sg.z - dz, sg.x + dx, sg.z + dz))])
    rq, rs = FLOOR_REQ.replace('.json', '-fa.json'), FLOOR_RES.replace('.json', '-fa.json')
    json.dump(req, open(rq, 'w'))
    subprocess.run(['node', os.path.join(ROOT, 'pipeline/signs/floorlines.mjs'), rq, rs], check=True)
    res = json.load(open(rs))
    out = []
    for i, sg in enumerate(signs):
        fl = res.get(str(i))
        if fl and fl['shop']:
            v0, v1 = sign_vext(sg)
            c = fl['base'] + fl['plinth'] - 0.5          # facade.js `fascia`: 0.24 m either side
            if sg.y + v1 > c - 0.24 and sg.y + v0 < c + 0.24:
                out.append(sg)
    return out


def wall_backed(shopfronts, skipped):
    """Same wall-coverage rule as pipeline/buildings/shopfronts.mjs (floorlines `cov`): a shopfront whose rendered
    wall backs less than 1.9 m of it gets no panel there, so it is not handed over (QA w12 flon-27 / gare-11)."""
    req = [[str(i), e['building'], *[round(v, 2) for v in e['_seg']]] for i, e in enumerate(shopfronts)]
    probes = json.load(open(PROBE_RES)) if os.path.exists(PROBE_RES) else {}
    preq = json.load(open(PROBE_REQ))
    rq, rs = FLOOR_REQ.replace('.json', '-sf.json'), FLOOR_RES.replace('.json', '-sf.json')
    json.dump(req, open(rq, 'w'))
    subprocess.run(['node', os.path.join(ROOT, 'pipeline/signs/floorlines.mjs'), rq, rs], check=True)
    res = json.load(open(rs))
    out = []
    for i, e in enumerate(shopfronts):
        seg = e.pop('_seg')
        r = res.get(str(i))
        if not r:
            # no wall of that building here in the floor-line data: ask the raycast (3 rays), and no glass box standing
            # free on the pavement (QA w13 stfrancois-02, Rue du Lion-d'Or)
            x0, z0, x1, z1 = seg
            L = math.hypot(x1 - x0, z1 - z0)
            nx, nz = (z1 - z0) / L, -(x1 - x0) / L
            keys = []
            for q in (0.15, 0.5, 0.85):
                x, z, y = x0 + (x1 - x0) * q, z0 + (z1 - z0) * q, e['ybot'] - 0.6
                keys.append(f'sf{x:.1f},{y:.1f},{z:.1f}')
                preq.append([keys[-1], round(x, 2), round(y, 2), round(z, 2), round(nx, 4), round(nz, 4)])
            if sum(q in probes and (probes[q] is None or abs(probes[q]) > 1.0) for q in keys) >= 2:
                skipped['shopfront: no rendered wall'] += 1
                continue
        if r and r.get('cov'):
            L = math.hypot(seg[2] - seg[0], seg[3] - seg[1])
            a = r['cov'][0] + 0.1 if r['cov'][0] > 0.05 else 0.0
            b = r['cov'][1] - 0.1 if r['cov'][1] < L - 0.05 else L
            if b - a < 1.9:
                skipped['shopfront: rendered wall too short'] += 1
                continue
        out.append(e)
    json.dump(preq, open(PROBE_REQ, 'w'))
    return out


def glazing_fits(e, ground):
    """Same glazing-top rule as pipeline/buildings/shopfronts.mjs: >= 1.9 m of shop window under the sign and the
    sills (entries that can't get a panel are not handed over)."""
    ytop = min(max(e['y'] - 0.42, ground + 2.3), ground + 5.0, e['ybot'] - 0.1)
    if 'sill' in e:
        k0 = 1 if e['ybot'] > e['sill'] else 0
        caps = [e['sill'] + k * e['pitch'] - 0.15 for k in range(k0, 2) if e['sill'] + k * e['pitch'] - 0.15 - ground >= 1.9]
        if not caps:
            return False
        ytop = min(ytop, caps[0])
    return min(ytop, e.get('_top', ytop)) - ground >= 1.9


def pier_at(fl, f, s):
    """The nearest pier between two windows (facade shader bays) to distance s along facade f, or s."""
    if not fl or fl.get('bay', 0) <= 0 or abs(fl.get('du', 0)) < 1e-6:
        return s
    a = f.L - s if fl['flip'] else s
    u = fl['u0'] + fl['du'] * a
    a2 = (round(u) - fl['u0']) / fl['du']
    return f.L - a2 if fl['flip'] else a2


def hero_zones():
    """Areas a hero model covers beyond whole footprints: the station (hero-gare, footprint ids not in this
    footprints file) and the Hôtel de Ville overlay inside block 814 (hero-palud). Nothing of ours goes there."""
    zones = []
    g = json.load(open(os.path.join(ROOT, 'public/data/hero-gare/gare.json')))
    th, ox, oz = g['frame']['theta'], g['frame']['ox'], g['frame']['oz']
    u_, v_ = np.array([math.cos(th), math.sin(th)]), np.array([-math.sin(th), math.cos(th)])
    w = g['station']['wing']
    o = np.array([ox, oz])
    zones.append(Polygon([o + u_ * u + v_ * v for u, v in ((w['u0'] - 1, -8), (w['u1'] + 1, -8), (w['u1'] + 1, w['vS'] + 1),
                                                         (w['u0'] - 1, w['vS'] + 1))]))
    h = json.load(open(os.path.join(ROOT, 'public/data/hero-palud/palud.json')))['hdv']['frame']
    o, t, n = np.array(h['o']), np.array(h['t']), np.array(h['n'])
    zones.append(Polygon([o + n * 1.0, o + t * h['len'] + n * 1.0, o + t * h['len'] - n * 25, o - n * 25]))
    return zones


def main():
    terr = Terrain()
    ART.load()
    osm, ovt, n_osm = load_pois()
    pois = dedupe(osm, ovt)
    print(f'POIs: osm {n_osm}, overture {len(ovt)} -> {len(pois)} after dedupe')
    rings = parse_footprints()
    roads = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']
    facades, polys, ptree, all_facades = build_facades(rings, roads)
    read_hidden()
    for f in all_facades:
        f.hero = f.bid in HERO_IDS
    NO_SIGN_IDS.update(landmark_ids(rings))
    FL = floor_lines(facades)
    print('floor lines: rendered facade found behind', len(FL), 'of', len(facades), 'street facades')
    print('street facades', len(facades), 'on hero buildings', sum(f.hero for f in facades))
    fl = [LineString([f.a, f.b]) for f in facades]
    ftree = STRtree(fl)
    awnings = parse_awnings()
    for a in awnings:
        pt = Point(a['x'], a['z'])
        for j in ftree.query(pt.buffer(1.2)):
            f = facades[int(j)]
            if fl[int(j)].distance(pt) < 1.0 and abs(math.atan2(math.sin(f.h - a['h']), math.cos(f.h - a['h']))) < 0.35:
                s = float(np.dot(np.array([a['x'], a['z']]) - f.a, f.t))
                if not f.hero and on_part(f.bid, *f.at(s, -0.5)) is None:           # the models have no generic awnings
                    f.awn.append((s, a))
                break

    # fronts under a terrace (pipeline/buildings/podiums.json, w19): their shops have a bay each, found by the name
    podiums = json.load(open(os.path.join(ROOT, 'public/data/buildings/meta.json'))).get('podiums', [])
    pod_ids = {q['b'] for q in podiums}
    pod_bays = defaultdict(list)
    for q in podiums:
        for e in q['shops']:
            pod_bays[norm(e['name'])].append((q['b'], np.array(e['seg'][:2]), np.array(e['seg'][2:])))

    def bay_of(p):
        """(facade, metres along it, from, to) of the shop's bay in such a front, or None."""
        for bid, a, b in pod_bays.get(norm(p['name']), ()):
            m = (a + b) / 2
            if math.hypot(*(m - (p['x'], p['z']))) > 40:
                continue
            for j in ftree.query(Point(*m).buffer(0.6)):
                f = facades[int(j)]
                # (its outer face: where the front is thin the back of its wall is as near, w20: a sign on the terrace behind)
                if f.bid == bid and float(f.t @ (b - a)) > 0.95 * math.hypot(*(b - a)):
                    lo, hi = sorted((float((a - f.a) @ f.t), float((b - f.a) @ f.t)))
                    return int(j), (lo + hi) / 2, max(lo, 0.05), min(hi, f.L - 0.05)
        return None

    def in_a_bay(p):
        """Overture's second entry of such a shop ("Supermarché Migros - Lausanne - La Borde"): not once more on the house above."""
        n = norm(p['name'])
        return p['ext'] != 'osm' and any((n.startswith(k) or len(k) > 4 and k in n) and math.hypot(*((a + b) / 2 - (p['x'], p['z']))) < 40
                                         for k, l in pod_bays.items() for _, a, b in l)

    # ---- assign POIs to facades
    PRIO = {'hotel': 0, 'supermarket': 1, 'pharmacy': 2, 'bank': 3, 'post': 3, 'cinema': 4, 'cafe': 5, 'restaurant': 5,
            'bar': 6, 'bakery': 5, 'kiosk': 6, 'shop': 7, 'fitness': 7}
    by_f = defaultdict(list)
    skipped = Counter()
    inner = {j for j, f in enumerate(facades) if in_passage(f)}
    print('walls inside a passage', len(inner))
    for p in pois:
        if p.get('venue') and not p['venue'].get('sign') and (p['venue'].get('signs') or p['venue'].get('nosign')):
            continue             # placed by hand below, or no sign known
        bay = bay_of(p)
        if bay is None and in_a_bay(p):
            skipped['twice: its other name has a bay under the terrace'] += 1
            continue
        if bay:
            by_f[bay[0]].append((bay[1], p))
            p['bay'] = bay[2:]
            continue
        pt = Point(p['x'], p['z'])
        best = None
        chain = p['ext'] == 'osm' and logo_of(p['brand'], p['name'])[0]
        maxd = MAX_WALL if p.get('osm_type', 'node') == 'node' and p['cat'] not in ('hotel', 'supermarket', 'cinema') \
            and not chain else 30.0      # chains fill big buildings: their node sits deep inside
        for j in ftree.query(pt.buffer(maxd)):
            j = int(j)
            d = fl[j].distance(pt)
            if d > maxd or j in inner or facades[j].bid in pod_ids:      # (a front under a terrace: only the shops named there)
                continue
            f = facades[j]
            sc = d + (3.0 if (f.road['kind'] in ('service', 'footway', 'path', 'steps') and not f.road.get('name')) else 0.0)
            # a POI outside the building should be in front of the wall, not behind it
            side = float(np.dot(np.array([p['x'], p['z']]) - f.a, f.n))
            if side < -0.5 and not any(polys[int(k)].contains(pt) for k in ptree.query(pt)):
                sc += 6.0
            if not f.hero and not seen_wall(FL.get(j)):       # an edge of the outline without a wall in the drawn house (w19: names in the air
                sc += 6.0                                     # or inside the house): the next wall that one sees
            if chain and f.L < 2.4:       # no room for a fascia on a wall stub: the wall next to it
                sc += 8.0
            k = (round(sc, 2), -round(abs(side), 2), j)       # at a corner two walls are equally near: the one it stands more squarely before
            if best is None or k < best[0]:
                best = (k, j)
        if any(t in p['name'].lower() for t in TRACES):
            print('TRACE', p['name'], p['cat'], round(p['x']), round(p['z']), 'best', best and (round(best[0][0], 1), facades[best[1]].road.get('name'), facades[best[1]].road['kind']))
        if best is None:
            skipped['no wall'] += 1
            if p['cat'] == 'kiosk':
                p['freestanding'] = True
            continue
        f = facades[best[1]]
        s = float(np.clip(np.dot(np.array([p['x'], p['z']]) - f.a, f.t), 0, f.L))
        by_f[best[1]].append((s, p))
    # one shop, one house: Overture often has a shop of OpenStreetMap a second time on another side of its house ("Mobygo" for Moby Go)
    known = {(facades[j].bid, norm(p['name'])) for j, l in by_f.items() for _, p in l if p['ext'] == 'osm'}
    for j, l in by_f.items():
        twice = [q for q in l if q[1]['ext'] != 'osm' and (facades[j].bid, norm(q[1]['name'])) in known]
        for q in twice:
            print('twice on house', facades[j].bid, q[1]['name'])
            skipped['twice on its house'] += 1
        l[:] = [q for q in l if not any(q is t for t in twice)]

    signs, shopfronts, bare = [], [], []     # bare: letters fixed straight on a shop facade
    stats = Counter()
    brands_found = Counter()
    # ---- named hotels: their name on the facade where the photos show it (styles.HOTELS)
    afl = [LineString([f.a, f.b]) for f in all_facades]
    atree = STRtree(afl)
    done_hotels = set()
    for p in pois:
        if p['cat'] not in ('hotel', 'cinema'):
            continue
        hk = next((k_ for k_ in HOTELS if k_ in p['name'].lower()), None)
        if hk is None:
            continue
        p['done'] = True
        if hk in done_hotels:
            continue
        hs = HOTELS[hk]
        if hs.get('at'):
            x, z, hd = hs['at']
            nrm = np.array([math.sin(hd), -math.cos(hd)])
            c = np.array([x, z])
            g = float(terr.height(*(c + nrm * 3.0)))
            width, ymax = hs.get('w', 30.0), None
        else:
            pt = Point(p['x'], p['z'])
            inside = {rings[int(k)][0] for k in ptree.query(pt) if polys[int(k)].contains(pt)}
            best = None
            for j in atree.query(pt.buffer(35)):
                f = all_facades[int(j)]
                if inside and f.bid not in inside:
                    continue
                d = afl[int(j)].distance(pt)
                face = hs.get('face')
                ang = 0 if face is None else abs(math.atan2(math.sin(f.h - math.radians(face)), math.cos(f.h - math.radians(face))))
                if ang > math.radians(60):
                    continue
                sc = f.L * (1.3 if f.road is not None else 1.0) * math.cos(ang) - 0.3 * d
                if best is None or sc > best[0]:
                    best = (sc, f)
            if best is None:
                print('hotel: no facade for', p['name'])
                continue
            f = best[1]
            sc_ = f.L / 2 + hs.get('shift', 0.0)
            c = f.at(sc_, 0.0)
            hd = f.h
            g = float(terr.height(*f.at(sc_, 3.0)))
            width, ymax = f.L - 1.0, f.ymax
        if hs.get('yabs'):
            y = hs['yabs']
        elif hs.get('y'):
            y = g + hs['y']
        else:
            y = ymax - hs.get('eaves', 1.5)
        Sign.current = p['name']
        Sign.current_bid = -1 if hs.get('at') else f.bid
        hsh = h32(p['name'])
        if hs['place'] == 'panel':
            sg = Sign(c[0], y, c[1], hd, 'hotel')
            sg.fixed = bool(hs.get('at'))
            capr = FONTS_.cap(hs['font'])
            t1 = clean_text(hs['text'], True, hs['font'])
            em = hs['cap'] / capr
            tw = FONTS_.width(hs['font'], t1) * em * 1.12
            sub = clean_text(hs.get('sub', ''), True, hs['font'])
            em2 = em * 0.42
            H = hs['cap'] * 1.6 + (em2 * capr * 1.8 if sub else 0)
            W = tw + hs['cap'] * 1.2
            sg.box(-W / 2, W / 2, -H / 2, H / 2, 0.0, 0.05, PAL(hs['bg'], 0.0, 0.7))
            sg.box(-W / 2 - 0.08, W / 2 + 0.08, -H / 2 - 0.08, H / 2 + 0.08, -0.01, 0.03, PAL('#d9d2c0', 0.0, 0.7))   # stone frame
            top = H / 2 - hs['cap'] * 0.3
            sg.text(t1, hs['font'], em, 0.0, top - hs['cap'], 0.06, PAL(hs['fg'], 0.6, 0.45), track=0.12)
            if sub:
                sg.text(sub, hs['font'], em2, 0.0, top - hs['cap'] * 1.35 - em2 * capr, 0.06, PAL(hs['fg'], 0.6, 0.45), track=0.3)
            signs.append(sg)
            ok = True
        else:
            sg = Sign(c[0], y, c[1], hd, 'hotel')
            sg.fixed = bool(hs.get('at'))
            st_h = dict(font=hs['font'], upper=True, form='letters', fg=hs['fg'], cap=hs['cap'], text=hs.get('text'),
                        track=hs.get('track', 0.0))
            if hs.get('art') and ART.has(hs['art']):
                st_h['art'] = hs['art']
            ok = compose_letters(sg, p['name'], st_h, min(width, 45.0), hsh, cap=hs['cap'])
            if ok:
                signs.append(sg)
        if ok:
            stats['hotel'] += 1
            done_hotels.add(hk)
            print('hotel', p['name'], 'h', round(math.degrees(hd)), 'y', round(y - g, 1), 'above ground', 'width', round(width, 1))
    for fi, lst in by_f.items():
        f = facades[fi]
        lst.sort(key=lambda e: e[0])
        # drop the less important one of POIs closer than 2 m on one wall
        kept = []
        for s, p in lst:
            if kept and s - kept[-1][0] < 2.0:
                if (not p.get('venue'), PRIO[p['cat']]) < (not kept[-1][1].get('venue'), PRIO[kept[-1][1]['cat']]):
                    kept[-1] = (s, p)
                skipped['crowded'] += 1
                continue
            kept.append((s, p))
        n = len(kept)
        # every awning belongs to one shop: the one whose stretch of wall it hangs on (two names were printed on one
        # valance, QA w13 flon-12)
        cuts = [(kept[k - 1][0] + kept[k][0]) / 2 for k in range(1, n)]
        awn_owner = [(int(np.searchsorted(cuts, s_)), s_, a) for s_, a in f.awn]
        for k, (s, p) in enumerate(kept):
            if p.get('done'):
                continue
            lo = 0.25 if k == 0 else (kept[k - 1][0] + s) / 2
            hi = f.L - 0.25 if k == n - 1 else (s + kept[k + 1][0]) / 2
            lo, hi = p.get('bay', (lo, hi))
            hsh = h32(p['name'] + p['src'])
            Sign.current = p['name']
            Sign.current_bid = f.bid
            if f.bid in NO_SIGN_IDS or LANDMARK_NAME.match(p['name'].strip()):
                skipped['church / monument wall'] += 1
                continue
            part = on_part(f.bid, *f.at(min(max(s, 0.3), f.L - 0.3), -0.5))
            if part and any(o in norm(p['name']) or norm(p['name']) in o for o in part if norm(p['name'])):
                skipped['hero lettering'] += 1
                continue
            hero = f.hero or part is not None
            fl_ = None if hero else FL.get(fi)
            band_k, sign_top = 0, None
            if hero and HERO_TEXT.match(p['name'].strip()):
                skipped['hero lettering'] += 1
                continue
            bkey, st = brand_of(p)
            lkey, lst = logo_of(p['brand'], p['name'])
            if lkey and ART.has(lst.get('art', lkey)):
                if lst['bg'] == 'art':
                    lst['bg'] = ART.border(lst.get('art', lkey))
                st = dict(lst, art=lst.get('art', lkey), font=lst.get('font', 'grotesk'), upper=False)
                bkey = bkey or lkey
                if lkey == 'globus' and p['name'].lower() == 'globus':
                    st['yabove'] = 12.5          # photo globus-1 (Rue Centrale): panel at the 4th floor
                if lkey == 'manor':
                    st['form'] = 'banner'        # photo manor-1 (Rue St-Laurent): vertical banners
                    st['banner_bg'] = '#2a2230'
            else:
                lkey = None
            vsign = p.get('venue', {}).get('sign')
            if vsign:
                bkey, (lkey, st) = None, venue_style(vsign)
            if bkey:
                brands_found[bkey] += 1
            if (bkey or (p['brand'] and p['ext'] == 'osm')) and 'concert hall' not in p['name'].lower():       # Overture's brand guesses are unreliable
                ART.cands.append((bkey or p['brand'].lower(), lkey, p['name'], *(float(v) for v in f.at(s))))
            big = st and st.get('big')
            maxw = 34.0 if big else (14.0 if p['cat'] in ('hotel', 'supermarket', 'cinema') else 9.0)
            if not p.get('bay'):
                lo, hi = max(lo, s - maxw / 2), min(hi, s + maxw / 2)
            if fl_ and fl_.get('cov') and fl_['cov'][1] - fl_['cov'][0] > 1.5:
                # not past the corner of the rendered wall (QA w13 oldtown-15: Le Comptoir des 3 Places in mid-air)
                c0, c1 = fl_['cov']
                if fl_['flip']:
                    c0, c1 = f.L - c1, f.L - c0
                if c0 - 0.5 <= s <= c1 + 0.5 and min(hi, c1) - max(lo, c0) >= 1.4:
                    if lo < c0 - 0.05 or hi > c1 + 0.05:
                        stats['slots clamped to the rendered wall'] += 1
                    lo, hi = max(lo, c0 + 0.1), min(hi, c1 - 0.1)
            if any(t in p['name'].lower() for t in TRACES):
                print('TRACE slot', p['name'], round(lo, 1), round(hi, 1), 'of', round(f.L, 1), [q['name'] for _, q in kept])
            beside = beside_openings(f, lo, hi, s)
            if beside is None:
                skipped['opening'] += 1
                continue
            stats['slots beside an opening'] += beside != (lo, hi)
            lo, hi = beside
            if hi - lo < 1.2:
                skipped['narrow'] += 1
                continue
            sc = (lo + hi) / 2
            if p['cat'] == 'hotel':
                hk = next((k_ for k_ in HOTELS if k_ in p['name'].lower()), None)
                if hk is None and lkey:
                    pass             # a hotel chain with its real logo
                elif hk is None:
                    st = dict(font=['didone', 'roman', 'serif', 'bask', 'geo-l'][hsh % 5], upper=True, form='letters',
                              fg=['brass', '#1a1a1a', 'brass', '#2b2b2b', 'gold'][(hsh >> 4) % 5], cap=0.32)
                else:
                    hs = HOTELS[hk]
                    st = dict(font=hs['font'], upper=True, form='letters', fg=hs['fg'], cap=hs['cap'], text=hs.get('text'),
                              place=hs['place'], y=hs.get('y'))
            ped = f.road['kind'] in ('pedestrian', 'living_street', 'footway', 'steps')
            if st is None:
                st = generic_style(p, hsh, ped)
                if p['cat'] in ('bank', 'post'):
                    st = dict(st, form='board')
            st = dict(st)
            if lkey and not vsign and st.get('blade') is not False and (st.get('blade') or ped or (hsh >> 9) % 5 < 2):
                st['blade'] = 'logo'
            if bkey and not lkey and ped and st.get('form') == 'board' and not st.get('blade') and not st.get('big') and (hsh >> 9) % 5 < 2:
                st['blade'] = 'text'     # chains hang a blade in their colours too (C&A, Ochsner, Vögele...)
            # ground and fascia height for this slot
            ss = np.linspace(lo, hi, 6)
            pts = np.array([f.at(v, 1.6) for v in ss])
            g = terr.height(pts[:, 0], pts[:, 1])
            gmin, gmax = float(g.min()), float(g.max())
            road = f.road
            if road.get('bridge') and road.get('ys'):
                # elevated street (Grand-Pont, Bessières...): the deck is the street level
                rl = LineString(list(zip(road['pts'][::2], road['pts'][1::2])))
                tt = rl.project(Point(*f.at(sc, 1.6)), normalized=True)
                ys = road['ys']
                gmin = gmax = float(np.interp(tt, np.linspace(0, 1, len(ys)), ys))
            if fl_ and fl_['pitch'] and (n_s := math.floor((fl_['base'] - gmax + 0.7) / fl_['pitch'])) >= 1:
                # the street lies n_s storeys under the facade's ground floor (facade.js nS): the shop is in that storey, and
                # the sills over it are the next row's, not the first floor's (w15 stfrancois-14)
                top_ = fl_['base'] - (n_s - 1) * fl_['pitch']
                fl_ = dict(fl_, sill=top_ + (1.25 if n_s == 1 else 0.93), street_top=top_ - 0.12)
                stats['slots in a storey below the ground floor'] += 1
            letters = None
            awn_in = [(s_, a) for (s_, a) in f.awn if s_ + a['w'] / 2 > lo + 0.05 and s_ - a['w'] / 2 < hi - 0.05]   # over this slot
            awn_own = [a for (o_, _, a) in awn_owner if o_ == k]
            awn_f = [a for (_, a) in f.awn]
            if awn_f:
                # the awnings hang from the shop fascia (buildings: awning top = base + plinth - 0.55): signs go
                # just above the top of this slot's own awnings (on a slope the facade's median is wrong), and never
                # lower than 2.75 m over the uphill end of the slot (QA w9 stfrancois-03 / gare-06)
                top = float(np.median([a['y'] for _, a in awn_in] if awn_in else [a['y'] for a in awn_f]))
                yc = max(top + 0.3, gmax + 2.75)
            else:
                yc = max(gmin + FASCIA_C, gmax + 2.75)
            stats_kind = None
            ybot = yc - 0.3          # lowest point of this shop's fascia sign (shopfronts.json `ybot`)
            slot_w = hi - lo
            if p['cat'] == 'hotel' and st.get('place') == 'roof':
                st = dict(st, cap=0.3)      # the roof letters are placed in the named-hotel pass; small ones here
            used_valance = False
            if p['cat'] == 'pharmacy':
                st['blade'] = 'cross'
            blade_end = None
            if st.get('blade'):
                # the blade hangs at the slot end nearer to the POI; the fascia keeps clear of it
                at_lo = (s - lo) < (hi - s)
                blade_end = lo + 0.45 if at_lo else hi - 0.45
                if slot_w - 1.3 >= 2.0:
                    lo2, hi2 = (lo + 1.3, hi) if at_lo else (lo, hi - 1.3)
                    sc, slot_w = (lo2 + hi2) / 2, hi2 - lo2
            if p['cat'] in ('cafe', 'restaurant', 'bar', 'bakery') and awn_own and not lkey and not vsign:
                for a in awn_own[:4]:
                    if compose_valance(p, st, a, f, hsh, signs):
                        used_valance = True
                        stats['valance'] += 1
            if used_valance:
                stats_kind = 'valance'
            else:
                y_lim = None
                if awn_in:
                    yc = max(float(np.median([a['y'] for _, a in awn_in])) + 0.33, gmax + 2.75)
                    y_lim = 0.5
                    if lkey and fl_:      # chains: as tall as the wall between the canvas and the sills allows
                        y_lim = min(0.95, max(0.42, fl_['sill'] - SILL_GAP - max(a['y'] for _, a in awn_in) - AWN_CLEAR - 0.03))
                c = f.at(sc, 0.0)
                sg = Sign(c[0], yc, c[1], f.h, st.get('form', 'board'))
                if st.get('yabove'):        # high panels / letters (Globus 4th floor, Pathé)
                    sg.y = gmin + st['yabove']
                if st.get('form') == 'banner':
                    ok = compose_banner(p, st, f, sc, gmin + 4.3 if not awn_in else max(gmin + 4.3, max(a['y'] for _, a in awn_in) + 0.3), hsh, signs)
                    if ok:
                        stats['banner'] += 1
                        stats_kind = 'banner'
                    sg = None
                elif st.get('form') == 'letters':
                    cap = st.get('cap', 0.3)
                    if y_lim:
                        cap = min(cap, 0.3)
                    if st.get('big') and not awn_in and not y_lim and not st.get('yabove'):
                        # big store letters sit higher, above the ground floor fascia
                        sg.y = yc + 0.25 + cap * 0.5
                    # a long name on a narrow front: smaller letters rather than no sign (w15: Restaurant 9, Rodeo Shop)
                    ok = any(compose_letters(sg, p['name'], st, slot_w, hsh, cap=cap * k_) for k_ in (1.0, 0.75, 0.55))
                else:
                    if 'bg' not in st:
                        st['bg'], st['fg'] = BOARD_PALETTE[(hsh >> 20) % len(BOARD_PALETTE)]
                    if lkey and awn_own and y_lim and y_lim < 0.6 and ART.aspect(st['art']) < 1.7:
                        ok = False       # a compact mark would be tiny there: on the canopy front (below)
                    else:
                        ok = any(compose_board(sg, p['name'], st, slot_w, hsh, y_lim=y_) for y_ in (y_lim, min(y_lim or 9, 0.5), min(y_lim or 9, 0.38)))
                if ok and sg is not None and fl_ and not st.get('yabove') and sg.y - yc < 1.5:
                    # keep the board / letters on the wall between window rows of the rendered facade: under the
                    # first-floor sills (QA w11 gare-11 / oldtown-10: 'H Coiffure' on the sills, B&O over the
                    # shutters), over its own awnings, at head height over the uphill end; a ground floor buried by a
                    # steep street moves the sign up one floor, between the window rows
                    v0, v1 = sign_vext(sg)
                    floor_ = max(a['y'] for _, a in awn_in) + AWN_CLEAR if awn_in else -1e9
                    band = wall_band(fl_, floor_, v1 - v0, gmax, kmax=1)
                    for k_s in (0.85, 0.7, 0.6):
                        if band is not None:
                            break
                        # a smaller board / letters under the first-floor sills before moving a floor up
                        if wall_band(fl_, floor_, (v1 - v0) * k_s, gmax, kmax=1) is not None:
                            scale_sign(sg, k_s)
                            v0, v1 = sign_vext(sg)
                            band = wall_band(fl_, floor_, v1 - v0, gmax, kmax=1)
                            stats['signs: smaller, under the sills'] += 1
                    if band is None and awn_in and wall_band(fl_, -1e9, (v1 - v0) * 0.6, gmax, kmax=1) is not None:
                        # the street leaves room under the sills, the (slope-raised) awnings don't: no wall sign
                        # rather than one over the first-floor windows (the awnings / blade carry the shop)
                        band = 'awning'
                    elif band is None:
                        band = wall_band(fl_, floor_, v1 - v0, gmax)
                    if band == 'awning':
                        ok = False
                        skipped['no room between awning and sills'] += 1
                    elif band is None:
                        ok = False
                        skipped['no wall band (steep street / low first floor)'] += 1
                    else:
                        lo_, hi_, band_k = band
                        y_new = min(sg.y, hi_ - v1)
                        y_new = max(y_new, max(lo_, floor_, gmax + HEAD) - v0)
                        sg.key_y = sg.y      # raycast probes (snap_to_rendered_walls) stay keyed by the placed height
                        if abs(y_new - sg.y) > 0.005:
                            stats['signs: under the sills' if band_k == 0 else 'signs: up a floor (buried ground floor)'] += 1
                        sg.y = y_new
                        sign_top = sg.y + v1
                    sg.fl_off = fl_['off']
                elif ok and sg is not None and awn_in and not st.get('yabove'):
                    sg.y = max(sg.y, max(a['y'] for _, a in awn_in) + AWN_CLEAR - sign_vext(sg)[0])
                if not ok and awn_own and st.get('form') != 'banner':
                    # no wall free above the awnings: the name goes on them (chains: their fascia on the canopy front)
                    mid = sorted(awn_own, key=lambda a: math.hypot(a['x'] - c[0], a['z'] - c[1]))
                    if lkey:
                        for a in mid[:2 if len(mid) > 3 else 1]:
                            compose_canopy(st, a, signs)
                        stats['canopy'] += 1
                        stats_kind = 'canopy'
                    else:
                        for a in mid[:3]:
                            if compose_valance(p, st, a, f, hsh, signs):
                                stats['valance'] += 1
                                stats_kind = 'valance'
                if ok and sg is not None:
                    sg.room = max((slot_w - getattr(sg, 'span', slot_w)) / 2, 0.0)   # free wall on each side
                    signs.append(sg)
                    if st.get('form') == 'letters' and not lkey:
                        letters = sg
                        bare.append(sg)
                    if sg.y - yc < 1.5:          # not the high panels (Globus 4th floor, Pathé)
                        ybot = min(ybot, sg.y + sign_vext(sg)[0])
                    stats_kind = st.get('form', 'board')
                    stats[stats_kind] += 1
            if st.get('blade'):
                end = blade_end
                if st['blade'] == 'text' and 'bg' not in st:
                    st['bg'], st['fg'] = BOARD_PALETTE[(hsh >> 20) % len(BOARD_PALETTE)]
                # first floor, like the photos (rue-de-bourg-1, pharmacy-1)
                yb = max(gmin + 4.3, gmax + 3.3, yc + 0.8)
                if awn_in:
                    yb = max(yb, max(a['y'] for _, a in awn_in) + 0.5)
                if sign_top is not None:
                    yb = max(yb, sign_top + 0.5)
                if fl_ and fl_.get('top') and end is not None:
                    # never above the wall it hangs from (QA w12 gare-08: Sushizen Grancy over a one-storey front):
                    # lower it beside the fascia, or no blade when the wall is too low for head room under it
                    y_cap = fl_['top'] - 0.55
                    if yb > y_cap:
                        y_min = max(gmax + HEAD + 0.45, (max(a['y'] for _, a in awn_in) + 0.5) if awn_in else -1e9)
                        if y_cap >= y_min:
                            yb = y_cap
                            stats['blades: lowered under the roof edge'] += 1
                        else:
                            end = None
                            skipped['blade: wall too low'] += 1
                if fl_ and fl_.get('bay', 0) > 0 and end is not None:
                    # on a pier between two windows, not out of a window pane (QA w11 gare-11)
                    cands = sorted({pier_at(fl_, f, end + d_) for d_ in (-fl_['bay'], 0.0, fl_['bay'])},
                                   key=lambda q: abs(q - end))
                    cands = [q for q in cands if lo + 0.15 <= q <= hi - 0.15 and 0.3 <= q <= f.L - 0.3]
                    if cands:
                        end = cands[0]
                        stats['blades on a pier'] += 1
                    elif st['blade'] != 'cross':
                        end = None
                        skipped['blade: no pier in the slot'] += 1
                n_b = len(signs)
                if end is not None and compose_blade(p, st, f, end, yb, hsh, signs):
                    stats['cross' if st['blade'] == 'cross' else 'blade'] += 1
                    for q in signs[n_b:]:
                        if fl_:
                            q.fl_off = fl_['off']
            # the shop window stays where no sign fits (w15), if the wall is as tall as the window; hero buildings: the
            # generic shopfront is hidden
            if not hero and (stats_kind or st.get('blade') or (p['cat'] != 'hotel' and fl_ and (fl_.get('top') or 0) > yc - 0.1)):
                a, b = f.at(lo), f.at(hi)
                e = dict(building=int(f.bid), x0=round(float(a[0]), 1), z0=round(float(a[1]), 1),
                         x1=round(float(b[0]), 1), z1=round(float(b[1]), 1), y=round(float(yc), 2),
                         ybot=round(float(ybot), 2), kind=p['cat'], type=shop_subtype(p), name=p['name'])
                if bkey:
                    e['brand'] = bkey
                if fl_:
                    # the rendered facade (floorlines.mjs): first-floor sill, floor pitch, wall offset along the normal
                    e.update(sill=fl_['sill'], pitch=fl_['pitch'], off=fl_['off'])
                    if 'street_top' in fl_:
                        e['_top'] = fl_['street_top']
                if not glazing_fits(e, gmax if p.get('bay') else float(max(terr.height(*a), terr.height(*b)))):      # (under a terrace the 2 m grid still climbs at the wall itself)
                    skipped['shopfront: no room for the glazing'] += 1
                    continue
                flip_ = float(np.dot(np.array([f.t[1], -f.t[0]]), f.n)) < 0   # outward normal on the left of a->b
                e['_seg'] = [float(v) for v in ((*b, *a) if flip_ else (*a, *b))]
                e.pop('_top', None)
                e['_sg'] = letters
                shopfronts.append(e)
                stats['shops'] += 1
                if st.get('vinyl') and lkey and hi - lo > 2.5:
                    sv = lo + (hi - lo) * (0.24 if hsh & 1 else 0.76)
                    n_b = len(signs)
                    pv = f.at(sv, 1.0)
                    compose_vinyl(st, f, sv, float(terr.height(*pv)) + 1.55, signs)
                    stats['vinyl'] += 1
                    if fl_:
                        signs[n_b].fl_off = fl_['off']
    # freestanding kiosk signs (kiosks in squares, no wall near)
    rl, rmeta = [], []
    for w in roads:
        if not w.get('tunnel') and len(w['pts']) >= 4:
            rl.append(LineString(list(zip(w['pts'][::2], w['pts'][1::2]))))
            rmeta.append(w)
    rtree = STRtree(rl)
    Sign.current_bid = -1
    for p in pois:
        # no kiosk model is drawn under them: a name board on a bare pole (QA w11 metro, Place de la Gare k kiosk)
        if not FREESTANDING_TOTEMS:
            break
        if not p.get('freestanding') or not re.search(r'kiosk|tabac|presse', p['name'].lower()):
            continue
        pt = Point(p['x'], p['z'])
        j = rtree.nearest(pt)
        if j is None or rl[int(j)].distance(pt) > 15:
            continue
        q = rl[int(j)].interpolate(rl[int(j)].project(pt))
        dx, dz = q.x - p['x'], q.y - p['z']
        hd = math.atan2(dx, -dz)
        gy = float(terr.height(p['x'], p['z']))
        bkey, st = brand_of(p)
        st = dict(st or dict(font='grotesk', upper=False, form='board', bg='#e30613', fg=WHITE))
        sg = Sign(p['x'], gy + 2.55, p['z'], hd, 'totem')
        sg.box(-0.04, 0.04, -2.55, 0.0, -0.04, 0.04, PAL('#2f3133', 0.7, 0.45))
        bw = 1.1
        sg.box(-bw / 2, bw / 2, -0.2, 0.2, -0.04, 0.04, PAL(st.get('bg', '#e30613'), 0, 0.45))
        s, em, tw = fit_text(st.get('text') or p['name'], st['font'], st['upper'], 0.16, bw - 0.12)
        if s:
            capr = FONTS_.cap(st['font'])
            sg.text(s, st['font'], em, 0, -em * capr / 2, 0.042, PAL(st.get('fg', WHITE), 0, 0.45))
            sg.text(s, st['font'], em, 0, -em * capr / 2, -0.042, PAL(st.get('fg', WHITE), 0, 0.45), back=True)
            signs.append(sg)
            stats['totem'] += 1

    zones = hero_zones()
    n0 = len(signs)
    signs[:] = [sg for sg in signs if sg.bid in HERO_IDS or not any(z.contains(Point(sg.x, sg.z)) for z in zones)]
    stats['in hero zones (dropped)'] = n0 - len(signs)
    for sg in signs:
        if sg.bid in HERO_IDS or on_replaced_wall(sg) is not None:
            sg.flags |= 2
    signs += venue_signs(terr)
    snap_to_rendered_walls(signs, stats)
    for sg in signs:         # moved onto the drawn wall, and that one is a model's
        if not sg.flags & 2 and sg.kind not in ('valance', 'canopy') and on_replaced_wall(sg) is not None:
            sg.flags |= 2
    settle(signs, shopfronts, stats)
    n0 = len(shopfronts)
    shopfronts[:] = off_street(shopfronts, roads, terr)
    skipped['shopfront: off the street'] = n0 - len(shopfronts)
    shopfronts[:] = wall_backed(shopfronts, skipped)
    # dark letters where no shopfront panel replaces the facade shader's dark fascia (w15 oldtown-22): a light board behind them
    fronted = {id(e.pop('_sg')) for e in shopfronts}
    for sg in on_dark_fascia([sg for sg in bare if id(sg) not in fronted]):
        cols = {tuple(PAL.list[e[1]][:3]) for e in sg.el if 4 <= e[0] < 8}
        metal = any(PAL.list[e[1]][3] > 0.5 for e in sg.el)       # brass: as dark as the board in the shade
        if metal or all(0.2126 * r + 0.7152 * g_ + 0.0722 * b < 90 for r, g_, b in cols):
            v0, v1 = sign_vext(sg)
            sg.box(-sg.span / 2 - 0.18, sg.span / 2 + 0.18, v0 - 0.08, v1 + 0.08, 0.004, 0.024, PAL('#e7dfcc', 0.0, 0.5))
            stats['dark letters: board behind'] += 1
    print('logos on signs', sum(hasattr(sg, 'logo') for sg in signs), 'tiles', len(ART.tiles))
    print('signs', len(signs), dict(stats), 'skipped', dict(skipped))
    print('brands', brands_found.most_common())
    write(signs, shopfronts, stats, brands_found, n_osm, len(ovt), len(pois))


# ------------------------------------------------------------------ rendered walls
PROBE_REQ = os.path.join(ROOT, 'data-raw/signs/probe-req.json')
PROBE_RES = os.path.join(ROOT, 'data-raw/signs/probe-res.json')


def wall_normal(sg):
    hd = sg.h - math.pi / 2 if sg.kind in ('blade', 'cross', 'banner') else sg.h
    return math.sin(hd), -math.cos(hd)


def sign_vext(sg):
    """Vertical extent (v0, v1) of a sign in its own frame, from its elements."""
    v0, v1 = 0.0, 0.0
    for e in sg.el:
        if e[0] in (0, 3, 8, 9):
            v0, v1 = min(v0, e[4] - e[7] / 2), max(v1, e[4] + e[7] / 2)
        else:
            v0, v1 = min(v0, e[4] - 0.2 * e[6]), max(v1, e[4] + (1.0 if getattr(sg, 'logo', None) else 0.75) * e[6])
    return v0, v1


SCAN_DU, SCAN_DV = 0.25, 0.2        # hero wall scan grid (m)


def hero_fits(sg, grid, rows, cols):
    """Spots for a wall sign on a hero facade from the scanned relief `grid[row][col]` (wall offset along the normal,
    None = no wall), best first: slid along the wall within its free room and up/down a little. A spot is valid when
    the wall is found everywhere behind the sign, the sign doesn't mostly cover openings (cells more than 0.1 m deeper
    than the dominant wall plane: windows, doors, arches) and protrusions (pilasters, columns, surrounds) stay within
    0.6 m (boards) / 0.35 m (letters): the sign stands in front of the frontmost one. Returns [(du, dv, off), ...]."""
    half = max(getattr(sg, 'span', 0.0) / 2, 0.3)
    v0, v1 = sign_vext(sg)
    out = []
    for dv in (0.0, 0.2, 0.4, -0.2, 0.6, 0.8, 1.0):
        r = [i for i, v in enumerate(rows) if v0 + dv - 0.05 <= v <= v1 + dv + 0.05]
        if not r:
            continue
        for du in np.arange(-getattr(sg, 'room', 0.0), getattr(sg, 'room', 0.0) + 1e-6, SCAN_DU):
            c = [j for j, u in enumerate(cols) if du - half - 0.05 <= u <= du + half + 0.05]
            vals = [grid[i][j] for i in r for j in c]
            if not vals or any(v is None for v in vals):
                continue
            med = float(np.median(vals))
            deep = sum(v < med - 0.1 for v in vals) / len(vals)
            front = max(vals)
            if deep > 0.3 or front - med > (0.35 if sg.kind == 'letters' else 0.6) or abs(front) >= 3.0:
                continue
            cost = 3 * deep + 2 * (front - med) + 0.3 * abs(du) + 0.5 * abs(dv)
            out.append((cost, float(du), dv, front))
    return [o[1:] for o in sorted(out)]


def sign_box(sg):
    """(x, z, heading, half width along the wall, y0, y1) of a wall sign; blades: their bracket footprint."""
    v0, v1 = sign_vext(sg)
    if sg.kind in ('blade', 'cross', 'banner'):
        return (sg.x, sg.z, sg.h - math.pi / 2, 0.4, sg.y + v0, sg.y + v1)
    return (sg.x, sg.z, sg.h, max(getattr(sg, 'span', 0.0) / 2, 0.2), sg.y + v0, sg.y + v1)


def boxes_clash(a, b):
    if abs(math.atan2(math.sin(a[2] - b[2]), math.cos(a[2] - b[2]))) > 0.35:
        return False
    nx, nz = math.sin(a[2]), -math.cos(a[2])
    dx, dz = b[0] - a[0], b[1] - a[1]
    if abs(dx * nx + dz * nz) > 1.0:
        return False
    along = abs(dx * -nz + dz * nx)
    return along < a[3] + b[3] + 0.15 and a[4] < b[5] and b[4] < a[5]


def snap_to_rendered_walls(signs, stats):
    """The footprints are ground-level outlines; the rendered LOD2 walls can stand in front of them (upper floors
    over arcades, cornices, stone plinths). pipeline/signs/raycast.mjs --probe measures, per sign, where the rendered
    wall really is along its normal (data-raw/signs/probe-res.json); signs move onto it. Requests are written every
    run, results are used when present (keyed by the unsnapped position).
    Signs on hero buildings (flag 2): wall signs get a scan of the hero facade around them (SCAN_DU × SCAN_DV grid)
    and move to the flattest nearby spot in front of the frontmost relief (pilasters, columns, window surrounds), or
    are dropped when there is none; blades are probed at their bracket and dropped when no hero wall is found."""
    req = []
    res = json.load(open(PROBE_RES)) if os.path.exists(PROBE_RES) else {}
    moved, dropped, slid, keep, later = 0, 0, 0, [], []
    for sg in signs:
        if sg.kind in ('valance', 'canopy') or getattr(sg, 'fixed', False):      # they hang on the awning front
            keep.append(sg)
            continue
        nx, nz = wall_normal(sg)
        wx, wz = sg.x, sg.z      # probed from 4 m in front along the wall normal
        key = f'{wx:.1f},{getattr(sg, "key_y", sg.y):.1f},{wz:.1f}'
        if sg.flags & 2 and sg.kind not in ('blade', 'cross', 'banner', 'totem'):
            rx, rz = -math.cos(sg.h), -math.sin(sg.h)          # the sign's right vector
            half = getattr(sg, 'span', 0.0) / 2 + min(getattr(sg, 'room', 0.0), 2.5)
            v0, v1 = sign_vext(sg)
            cols = list(np.arange(-math.ceil(half / SCAN_DU) * SCAN_DU, half + 1e-6, SCAN_DU))
            rows = list(np.arange(v0 - 0.25, v1 + 1.25, SCAN_DV))
            for i, v in enumerate(rows):
                for j, u in enumerate(cols):
                    req.append([f'{key}@{i},{j}', round(wx + rx * u, 2), round(sg.y + v, 2), round(wz + rz * u, 2),
                                round(nx, 4), round(nz, 4)])
            if not res:
                keep.append(sg)
                continue
            grid = [[res.get(f'{key}@{i},{j}') for j in range(len(cols))] for i in range(len(rows))]
            sg.room = min(getattr(sg, 'room', 0.0), 2.5)
            fits = hero_fits(sg, grid, rows, cols)
            for _ in range(2):
                if fits:
                    break
                scale_sign(sg, 0.75)          # no flat spot between the windows of the model: a smaller sign (w19)
                fits = hero_fits(sg, grid, rows, cols)
            later.append((sg, fits, rx, rz, nx, nz))
            continue
        req.append([key, round(wx, 2), round(sg.y, 2), round(wz, 2), round(nx, 4), round(nz, 4)])
        off = res.get(key)
        half = getattr(sg, 'span', 0.0) / 2 - 0.1
        ends = None
        if half > 0.5 and sg.kind not in ('blade', 'cross', 'banner', 'totem', 'vinyl') and not sg.flags & 2:
            # both ends of a wide sign too: a wall that bends towards the street swallowed the last letters
            # ('Cave du Chardon', QA w13 oldtown-15)
            rx, rz = -math.cos(sg.h), -math.sin(sg.h)
            ends = [f'{key}#{half:.1f}{e}' for e in '-+']
            for k_, e in zip(ends, (-half, half)):
                req.append([k_, round(wx + rx * e, 2), round(sg.y, 2), round(wz + rz * e, 2), round(nx, 4), round(nz, 4)])
            ends = [res.get(k_) for k_ in ends]
        if sg.flags & 2:          # hero blades / crosses: on the hero wall or not at all
            if res and (off is None or abs(off + getattr(sg, 'off', 0.0)) >= 3.0):
                dropped += 1
                continue
            keep.append(sg)
            if off is not None:
                off = off + getattr(sg, 'off', 0.0)
                if abs(off) > 0.01:
                    sg.x += nx * off
                    sg.z += nz * off
                    moved += 1
            continue
        keep.append(sg)
        if key in res and (off is None or off < -3.0) and sg.kind != 'vinyl':
            keep.pop()           # nothing rendered behind it: a sign floating in the air (QA w13 stfrancois-02)
            stats['no rendered wall behind (dropped)'] += 1
            continue
        if off is None and getattr(sg, 'fl_off', None) is not None:
            # no probe for this position (moved under the sills since): the rendered facade plane (floorlines.mjs)
            if 0.03 < abs(sg.fl_off) < 3.0 and (sg.kind not in ('blade', 'cross', 'banner') or sg.fl_off >= 0):
                sg.x += nx * sg.fl_off
                sg.z += nz * sg.fl_off
                moved += 1
            continue
        if off is None:
            continue
        if sg.kind in ('blade', 'cross', 'banner'):
            # wall at `off` (relative to the blade centre); the footprint wall is at -sg.off: keep the bracket gap
            off = off + getattr(sg, 'off', 0.0)
            if off < 0:
                continue
        if ends and None not in ends and max(abs(e - off) for e in ends) < 0.9 and max(ends) > off + 0.03:
            # hung along the chord between the two ends, in front of the wall in the middle
            dn = ends[1] - ends[0]
            off = max(off, sum(ends) / 2)
            hx, hz = nx * 2 * half - rx * dn, nz * 2 * half - rz * dn
            sg.h = math.atan2(hx, -hz)
            stats['signs: along a bent wall'] += 1
        if 0.03 < abs(off) < 3.0:
            sg.x += nx * off
            sg.z += nz * off
            moved += 1
    # hero wall signs last, each on its best spot that doesn't run into a sign already there
    placed = [sign_box(q) for q in keep if q.kind not in ('valance', 'canopy')]
    for sg, fits, rx, rz, nx, nz in later:
        x0, y0, z0 = sg.x, sg.y, sg.z
        for du, dv, off in fits:
            sg.x, sg.y, sg.z = x0 + rx * du + nx * off, y0 + dv, z0 + rz * du + nz * off
            bx = sign_box(sg)
            if not any(boxes_clash(bx, q) for q in placed):
                placed.append(bx)
                keep.append(sg)
                moved += 1
                slid += abs(du) > 0.01 or dv != 0
                break
        else:
            dropped += 1
    signs[:] = keep
    json.dump(req, open(PROBE_REQ, 'w'))
    stats['snapped'] = moved
    stats['hero: slid to a flat spot'] = slid
    stats['hero: no clear wall (dropped)'] = dropped


WALL_KINDS = ('board', 'letters')


def settle(signs, shopfronts, stats):
    """After snapping: one sign per shop name and place (Kiehl's twice on one wall), no two wall signs across each
    other, and every shop window stays under all the signs hanging over it, its neighbours' too (QA w13 oldtown-07 /
    stfrancois-26)."""
    placed, keep = [], []
    order = sorted(range(len(signs)), key=lambda i: (signs[i].kind not in ('hotel',), not hasattr(signs[i], 'logo'), i))
    drop = set()
    for i in order:
        sg = signs[i]
        if sg.kind not in WALL_KINDS + ('hotel',):
            continue
        bx = sign_box(sg)
        nm = norm(sg.name) if not getattr(sg, 'fixed', False) else ''      # placed by hand: may be the second one
        for bq, nq in placed:
            if boxes_clash(bx, bq) or (nm and nm == nq and math.hypot(bx[0] - bq[0], bx[1] - bq[1]) < 9.0):
                drop.add(i)
                stats['wall signs: duplicate / clash (dropped)'] += 1
                break
        else:
            placed.append((bx, nm))
    signs[:] = [sg for i, sg in enumerate(signs) if i not in drop]
    pts = [(sg, sign_box(sg)) for sg in signs if sg.kind in WALL_KINDS]
    tree = STRtree([Point(b[0], b[1]) for _, b in pts])
    for e in shopfronts:
        x0, z0, x1, z1 = e['_seg']
        L = math.hypot(x1 - x0, z1 - z0)
        t = ((x1 - x0) / L, (z1 - z0) / L)
        for j in tree.query(LineString([(x0, z0), (x1, z1)]).buffer(9.0)):
            _, (x, z, h, half, y0, _) = pts[int(j)]
            if abs((x - x0) * t[1] - (z - z0) * t[0]) > 2.2 or abs(math.sin(h) * t[0] - math.cos(h) * t[1]) > 0.35:
                continue
            a = (x - x0) * t[0] + (z - z0) * t[1]
            if a + half < 0.05 or a - half > L - 0.05 or y0 >= e['ybot'] or e['ybot'] - y0 > 1.2:
                continue
            e['ybot'] = round(float(y0), 2)
            stats['shop windows lowered under a sign'] += 1


# ------------------------------------------------------------------ atlas + output
def bake_atlas():
    keys = sorted(FONTS_.used.items(), key=lambda kv: kv[1])
    cells = []
    for (font, ch), gid in keys:
        adv, box = FONTS_.glyph(font, ch)
        if box is None:
            continue
        s_ = LOGO_S if font[0] == '@' else S
        w = int(math.ceil((box[2] - box[0]) * s_)) + 1
        h = int(math.ceil((box[3] - box[1]) * s_)) + 1
        cells.append((gid, font, ch, box, w, h))
    # shelf packing, tallest first
    order = sorted(cells, key=lambda c: -c[5])
    AW = 2048
    x = y = rowh = 0
    pos = {}
    GAP = 2
    for c in order:
        if x + c[4] + GAP > AW:
            x, y, rowh = 0, y + rowh + GAP, 0
        pos[c[0]] = (x + 1, y + 1)
        x += c[4] + GAP
        rowh = max(rowh, c[5])
    used_h = y + rowh + 12
    AH = 1
    while AH < used_h:
        AH *= 2
    img = np.zeros((AH, AW), np.float32)
    HI = 4
    uv = [None] * len(keys)
    for gid, font, ch, box, w, h in cells:
        W, H = w * HI, h * HI
        im = Image.new('L', (W, H), 0)
        if font[0] == '@':        # a one-colour logo: its alpha mask
            a_ = ART.master(font[1:]).getchannel('A')
            im.paste(a_.resize((max(1, round(FONTS_.glyph(font, ch)[0] * LOGO_S * HI)), LOGO_S * HI), Image.LANCZOS),
                     (SPREAD * HI, SPREAD * HI))
        else:
            ft = FONTS_.font(font, S * HI)
            dr = ImageDraw.Draw(im)
            # glyph origin (baseline-left) inside the padded cell
            ox = -box[0] * S * HI
            oy = box[3] * S * HI
            dr.text((ox, oy), ch, font=ft, fill=255, anchor='ls')
        m = np.asarray(im) > 127
        din = ndimage.distance_transform_edt(m)
        dout = ndimage.distance_transform_edt(~m)
        sd = (din - dout) / HI   # atlas px, + inside
        sd = sd.reshape(h, HI, w, HI).mean(axis=(1, 3))
        val = np.clip(0.5 + sd / (2 * SPREAD), 0, 1)
        px, py = pos[gid]
        img[py:py + h, px:px + w] = val
        uv[gid] = [round(px / AW, 6), round(py / AH, 6), round((px + w) / AW, 6), round((py + h) / AH, 6)]
    # glyph table: [advance, x0, y0, x1, y1 (em, quad incl. SDF padding; y up from the baseline), u0, v0, u1, v1]
    table = []
    for (font, ch), gid in keys:
        adv, box = FONTS_.glyph(font, ch)
        r4 = lambda v: round(v, 4)
        table.append([r4(adv)] + ([r4(v) for v in box] + uv[gid] if box else []))
    uv = table
    # a solid block for boxes
    img[AH - 8:AH - 2, AW - 8:AW - 2] = 1.0
    solid = [round((AW - 5) / AW, 6), round((AH - 5) / AH, 6)]
    a8 = (img * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a8, 'L')
    path = os.path.join(OUT, 'atlas.webp')
    im.save(path, 'WEBP', lossless=True, method=WEBP_METHOD)
    if os.path.getsize(path) > 1_400_000:
        im.save(path, 'WEBP', quality=92, method=6)
    if DEBUG:
        im.save(os.path.join(ROOT, 'reports/signs/atlas-debug.png'))
    return uv, solid, (AW, AH)


def bake_logos():
    """Colour atlas of the logo tiles: each logo on its fascia colour (opaque: clean minification, no alpha fringes),
    with a gutter of that colour for the mip levels. -> dict(file, w, h, uv, ids)"""
    GUT = 10
    for shrink in (1.0, 0.97, 0.94, 0.91, 0.88):        # too many tiles for one sheet: all of them a little smaller
        cells = []
        for (lid, bg, tint), (i, h) in ART.tiles.items():
            ph = max(36, min(150, round(h * LOGO_PPM * shrink)))
            asp = ART.aspect(lid)
            if ph * asp > 760:
                ph = round(760 / asp)
            pw = max(8, round(ph * asp))
            m = round(ph * LOGO_PAD)
            cells.append((i, lid, bg, tint, pw, ph, m))
        AW = 2048
        order = sorted(cells, key=lambda c: (-(c[5] + 2 * c[6]), -c[4]))
        shelves, pos, yy = [], {}, 0        # shelf packing, first shelf with room
        for c in order:
            w, h = c[4] + 2 * (c[6] + GUT), c[5] + 2 * (c[6] + GUT)
            for sh in shelves:
                if sh[2] + w <= AW and h <= sh[1]:
                    break
            else:
                sh = [yy, h, 0]
                shelves.append(sh)
                yy += h
            pos[c[0]] = (sh[2], sh[0])
            sh[2] += w
        if yy <= 2048:
            break
    AH = 256
    while AH < yy:
        AH *= 2
    assert AH <= 2048, f'logo atlas {yy} px high'
    print(f'logo atlas {yy} px high at {shrink:.0%}')
    atlas = Image.new('RGB', (AW, AH), (128, 128, 128))
    uv, ids = [None] * len(cells), [None] * len(cells)
    for i, lid, bg, tint, pw, ph, m in cells:
        x, y = pos[i]
        cell = Image.new('RGB', (pw + 2 * (m + GUT), ph + 2 * (m + GUT)), hex_rgb(bg))
        art = ART.master(lid)
        if tint:
            art = Image.merge('RGBA', [Image.new('L', art.size, v) for v in hex_rgb(tint)] + [art.getchannel('A')])
        # premultiplied downsampling: no dark fringe from the transparent pixels
        a = np.asarray(art, np.float32) / 255
        pre = [Image.fromarray((a[..., k] * a[..., 3]).astype(np.float32)).resize((pw, ph), Image.LANCZOS) for k in range(3)]
        al = np.clip(np.asarray(Image.fromarray(a[..., 3]).resize((pw, ph), Image.LANCZOS)), 0, 1)
        b = np.array(hex_rgb(bg), np.float32) / 255
        rgb = np.stack([np.asarray(q) + b[k] * (1 - al) for k, q in enumerate(pre)], -1)
        cell.paste(Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)), (m + GUT, m + GUT))
        atlas.paste(cell, (x, y))
        uv[i] = [round((x + GUT) / AW, 6), round((y + GUT) / AH, 6), round((x + GUT + pw + 2 * m) / AW, 6),
                 round((y + GUT + ph + 2 * m) / AH, 6)]
        ids[i] = lid
    path = os.path.join(OUT, 'logos.webp')
    png = os.path.join(LOGO_DIR, 'atlas.png')
    atlas.save(png)
    subprocess.run(['node', '--input-type=module', '-e', "import s from 'sharp'; await s(process.argv[1]).webp({ quality: 82, "
                    "smartSubsample: true, effort: +process.argv[3] }).toFile(process.argv[2])", png, path, str(WEBP_METHOD)], check=True, cwd=ROOT)
    print('logo atlas', AW, AH, 'used', yy, 'tiles', len(cells), os.path.getsize(path), 'B')
    return dict(file='signs/logos.webp', w=AW, h=AH, uv=uv, ids=ids)


def logo_coverage(signs):
    """{brand: [shops with the real logo, shops with text only]} over the shops that carry a sign."""
    by_name, rows = defaultdict(list), []
    for sg in signs:
        by_name[sg.name].append(sg)
    cov, n_shop = defaultdict(lambda: [0, 0]), 0
    for bkey, lkey, name, x, z in ART.cands:
        own = [sg for sg in by_name[name] if math.hypot(sg.x - x, sg.z - z) < 22.0 and sg.kind != 'cross']
        if own:
            real = any(getattr(sg, 'logo', None) for sg in own)
            cov[lkey or bkey][0 if real else 1] += 1
            rows.append([lkey or bkey, real, name, round(x, 1), round(z, 1)])
    json.dump(rows, open(os.path.join(ROOT, 'data-raw/signs/debug-logos.json'), 'w'), ensure_ascii=False)
    return dict(sorted(cov.items(), key=lambda e: (-sum(e[1]), e[0])))


def prune_atlases(signs):
    """Keeps only the glyphs and logo tiles of the signs that are really written (some were composed, then dropped)."""
    gid, tid = {}, {}
    assert len({id(sg.el) for sg in signs}) == len(signs), 'signs share an element list'
    for sg in signs:
        for k, el in enumerate(sg.el):
            if 4 <= el[0] < 8:
                el = (*el[:2], [gid.setdefault(g, len(gid)) for g in el[2]], *el[3:])
            elif el[0] >= 8:
                el = (*el[:2], tid.setdefault(el[2], len(tid)), *el[3:])
            sg.el[k] = el
    key_g = {g: k for k, g in FONTS_.used.items()}
    FONTS_.used = {key_g[g]: n for g, n in gid.items()}
    key_t = {t[0]: (k, t[1]) for k, t in ART.tiles.items()}
    ART.tiles = {key_t[i][0]: [n, key_t[i][1]] for i, n in tid.items()}


def write(signs, shopfronts, stats, brands, n_osm, n_ovt, n_pois):
    os.makedirs(OUT, exist_ok=True)
    prune_atlases(signs)
    logos = bake_logos()
    logos['glyphs'] = {k[0][1:]: g for k, g in FONTS_.used.items() if k[0][0] == '@'}     # one-colour cut-outs: SDF glyph ids
    cov = logo_coverage(signs)
    print('coverage: shops with a real logo', sum(a for a, _ in cov.values()), 'brand shops as text', sum(b for _, b in cov.values()))
    uv, solid, (AW, AH) = bake_atlas()
    sb, eb = bytearray(), bytearray()
    KINDS = {'board': 0, 'letters': 1, 'blade': 2, 'cross': 3, 'valance': 4, 'hotel': 5, 'totem': 6, 'lightbox': 7,
             'banner': 8, 'canopy': 9, 'vinyl': 10}
    ne = 0
    mm = lambda v: int(max(-32767, min(32767, round(v * 1000))))
    um = lambda v: int(max(0, min(65535, round(v * 1000))))
    for sg in signs:
        sb += struct.pack('<ffffIHBBI', sg.x, sg.y, sg.z, sg.h, ne, len(sg.el), KINDS.get(sg.kind, 0), sg.flags,
                          max(0, int(sg.bid) + 1))
        for el in sg.el:
            if 4 <= el[0] < 8:   # text run: header + n × u16 glyph ids
                t, col, gids, u, v, w, em, track = el
                eb += struct.pack('<BBHhhhHhH', t, col, len(gids), mm(u), mm(v), mm(w), um(em), mm(track), 0)
                eb += struct.pack(f'<{len(gids)}H', *gids)
            else:
                t, col, g, u, v, w, su, sv, sw = el
                eb += struct.pack('<BBHhhhHHH', t, col, g, mm(u), mm(v), mm(w), um(su), um(sv), um(sw))
            ne += 1
    buf = b'CMS4' + struct.pack('<II', len(signs), ne) + bytes(sb) + bytes(eb)
    with open(os.path.join(OUT, 'signs.bin.gz'), 'wb') as fo:
        fo.write(gzip.compress(buf, 9, mtime=0))
    meta = dict(version=1, atlas=dict(file='signs/atlas.webp', w=AW, h=AH, spread=SPREAD, pxPerEm=S),
                colours=PAL.list, glyphs=uv, solid=solid, logos=logos, signs=len(signs), elems=ne,
                kinds=KINDS, stats=dict(stats))
    json.dump(meta, open(os.path.join(OUT, 'signs.json'), 'w'), separators=(',', ':'))
    json.dump(dict(version=1, note='Ground floors with a sign (signs agent). Segment x0,z0 -> x1,z1 on the footprint '
                   'wall of `building` (footprints.bin.gz id); y = centre of the sign fascia (m a.s.l.: the top of the '
                   'shop windows sits just under it); ybot = lowest point of the shop\'s sign: glazing / arch heads '
                   'must stay below it; kind = POI category; type = finer shop type (clothes, shoes, jewelry, books, '
                   'florist, funeral, sweets, food, wine, beauty, hairdresser, optician, electronics, home, art, '
                   'sports, toys, tobacco, travel, cars, laundry, office, other; = kind for non-shops). Hero-replaced '
                   'buildings (ARCHITECTURE 5.6) have no entries.', shopfronts=shopfronts),
              open(os.path.join(OUT, 'shopfronts.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    fonts = []
    for key, (file, var) in sorted(FONTS.items()):
        fam = file.split('[')[0].split('-')[0].replace('.ttf', '')
        if any(f_['file'] == file for f_ in fonts):
            continue
        fonts.append(dict(file=file, family=fam, licence='SIL Open Font License 1.1',
                          source=f'https://github.com/google/fonts/tree/main/ofl/{fam.lower()}'))
    src = dict(
        data=[dict(name='OpenStreetMap (Overpass, shop/amenity/tourism/office/craft/healthcare/leisure POIs)',
                   licence='ODbL 1.0, © OpenStreetMap contributors', count=n_osm),
              dict(name='Overture Maps places 2026-12-16 (gap filling)', licence='CDLA-Permissive-2.0', count=n_ovt),
              dict(name='swisstopo swissBUILDINGS3D footprints (via public/data/buildings)', licence='© swisstopo')],
        fonts=fonts,
        note='Known chains carry their real logo; every other shop has its name as text in an OFL typeface.',
        logos=dict(note='Logos are trademarks of their owners, shown only to depict the real shops. Source and licence '
                        'of each file: pipeline/signs/logos/SOURCES.md', shops=cov),
        atlas='SDF glyph atlas baked from the fonts above (pipeline/signs/build.py)',
        brands=dict(brands.most_common()), pois=n_pois)
    json.dump(src, open(os.path.join(OUT, 'source.json'), 'w'), indent=1, ensure_ascii=False)
    json.dump([dict(name=sg.name, kind=sg.kind, x=round(sg.x, 2), y=round(sg.y, 2), z=round(sg.z, 2), h=round(sg.h, 3),
                    bid=sg.bid, logo=getattr(sg, 'logo', None), span=round(getattr(sg, 'span', 0.0), 2))
               for sg in signs], open(os.path.join(ROOT, 'data-raw/signs/debug-signs.json'), 'w'), ensure_ascii=False)
    for fn in ('signs.bin.gz', 'signs.json', 'atlas.webp', 'shopfronts.json'):
        print(fn, os.path.getsize(os.path.join(OUT, fn)))
    print('glyphs', len(uv), 'atlas', AW, AH)


if __name__ == '__main__':
    main()
