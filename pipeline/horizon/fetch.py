"""Download raw data for the horizon layer (context ring + far backdrop). Cached in data-raw/horizon/.

    .venv/bin/python -I pipeline/horizon/fetch.py [alti] [image] [far]

  alti   swissALTI3D 2 m GeoTIFF tiles (STAC ch.swisstopo.swissalti3d) covering the ring
  image  SWISSIMAGE WMTS tiles, LV95 matrix set 2056_28 level 22 (2.5 m/px) covering the ring
  far    AWS Terrain Tiles (terrarium PNG, zoom 11, ~52 m/px) covering the far backdrop
  far12  same at zoom 12 (~26 m/px) over the Alps south/south-east of the lake (sharper peaks)
  osm    OpenStreetMap buildings in the ring (one Overpass query, `out tags geom`)
  sat    EOX Sentinel-2 cloudless 2016 (CC BY 4.0) web-mercator JPEG tiles: zoom 11 over the far
         backdrop, zoom 12 over the inner +-24 km
<= 6 concurrent requests, User-Agent ca-monte-build/0.1, cached files are never re-downloaded.
"""
import math, os, sys, time, json
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from lxml import etree
from pyproj import Transformer

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'horizon')
UA = {'User-Agent': 'ca-monte-build/0.1'}
ORIGIN_E, ORIGIN_N = 2538250, 1151750
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import RING, FAR  # noqa: E402

session = requests.Session()


def get(url, path, ok=lambda r: True):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return 'cached'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    delay = 1.0
    for _ in range(6):
        try:
            r = session.get(url, headers=UA, timeout=60)
            if r.status_code == 200 and ok(r):
                open(path + '.part', 'wb').write(r.content)
                os.replace(path + '.part', path)
                return 'ok'
            if r.status_code in (403, 404):
                return f'missing{r.status_code}'
        except requests.RequestException:
            pass
        time.sleep(delay)
        delay *= 2
    return 'failed'


def run(jobs, label):
    stats = {}
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(get, u, p): (u, p) for u, p in jobs}
        for i, f in enumerate(as_completed(futs)):
            s = f.result()
            stats[s] = stats.get(s, 0) + 1
            if s not in ('ok', 'cached'):
                print('  ', s, futs[f][0], flush=True)
            if i % 50 == 0:
                print(f'{label} {i}/{len(jobs)} {stats}', flush=True)
    print(label, 'done', stats, flush=True)


def ring_lv95():
    return (ORIGIN_E + RING['x0'], ORIGIN_N - RING['z1'], ORIGIN_E + RING['x1'], ORIGIN_N - RING['z0'])


def fetch_alti():
    e0, n0, e1, n1 = ring_lv95()
    wanted = {(e, n) for e in range(int(e0 // 1000), int((e1 - 1) // 1000) + 1)
              for n in range(int(n0 // 1000), int((n1 - 1) // 1000) + 1)}
    tr = Transformer.from_crs(2056, 4326, always_xy=True)
    lo0, la0 = tr.transform(e0 - 500, n0 - 500)
    lo1, la1 = tr.transform(e1 + 500, n1 + 500)
    url = f'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items?bbox={lo0},{la0},{lo1},{la1}&limit=100'
    best = {}
    while url:
        r = session.get(url, headers=UA, timeout=60)
        r.raise_for_status()
        d = r.json()
        for f in d['features']:
            _, year, tile = f['id'].split('_')
            e, n = map(int, tile.split('-'))
            if (e, n) not in wanted:
                continue
            for k, a in f['assets'].items():
                if k.endswith('_2_2056_5728.tif') and ((e, n) not in best or int(year) > best[(e, n)][0]):
                    best[(e, n)] = (int(year), a['href'])
        url = next((l['href'] for l in d.get('links', []) if l.get('rel') == 'next'), None)
    print('alti tiles wanted', len(wanted), 'available', len(best), 'missing (lake?)', sorted(wanted - set(best)))
    json.dump({f'{e}_{n}': v for (e, n), v in best.items()}, open(os.path.join(RAW, 'alti_index.json'), 'w'))
    run([(href, os.path.join(RAW, 'alti', f'{e}_{n}.tif')) for (e, n), (y, href) in best.items()], 'alti')


def fetch_image(level=22):
    capsp = os.path.join(ROOT, 'data-raw', 'swissimage', 'WMTSCapabilities.xml')
    if not os.path.exists(capsp):
        capsp = os.path.join(RAW, 'WMTSCapabilities.xml')
        get('https://wmts.geo.admin.ch/EPSG/2056/1.0.0/WMTSCapabilities.xml', capsp)
    NS = {'w': 'http://www.opengis.net/wmts/1.0', 'ows': 'http://www.opengis.net/ows/1.1'}
    caps = etree.parse(capsp)
    for layer in caps.findall('.//w:Contents/w:Layer', NS):
        if layer.find('ows:Identifier', NS).text == 'ch.swisstopo.swissimage':
            template = layer.find('w:ResourceURL', NS).get('template').replace('{Time}', 'current')
            tms_id = layer.find('w:TileMatrixSetLink/w:TileMatrixSet', NS).text
    for tms in caps.findall('.//w:Contents/w:TileMatrixSet', NS):
        if tms.find('ows:Identifier', NS).text != tms_id:
            continue
        for tm in tms.findall('w:TileMatrix', NS):
            if tm.find('ows:Identifier', NS).text == str(level):
                res = round(float(tm.find('w:ScaleDenominator', NS).text) * 0.00028, 6)
                te0, tn0 = map(float, tm.find('w:TopLeftCorner', NS).text.split())
                tile = int(tm.find('w:TileWidth', NS).text)
    span = res * tile
    e0, n0, e1, n1 = ring_lv95()
    c0, c1 = math.floor((e0 - te0) / span), math.floor((e1 - te0) / span)
    r0, r1 = math.floor((tn0 - n1) / span), math.floor((tn0 - n0) / span)
    meta = dict(level=level, res=res, e0=te0, n0=tn0, tile=tile, c0=c0, c1=c1, r0=r0, r1=r1, tms=tms_id)
    os.makedirs(os.path.join(RAW, 'image'), exist_ok=True)
    json.dump(meta, open(os.path.join(RAW, 'image', 'matrix.json'), 'w'))
    jobs = [(template.format(TileMatrix=level, TileCol=c, TileRow=r), os.path.join(RAW, 'image', str(level), f'{c}_{r}.jpeg'))
            for r in range(r0, r1 + 1) for c in range(c0, c1 + 1)]
    run(jobs, f'image L{level} ({len(jobs)} tiles)')


def fetch_far(z=11):
    tr = Transformer.from_crs(2056, 4326, always_xy=True)
    pts = [(ORIGIN_E + x, ORIGIN_N - zz) for x in (FAR['x0'], FAR['x1']) for zz in (FAR['z0'], FAR['z1'])]
    lons, lats = zip(*[tr.transform(e, n) for e, n in pts])
    n = 2 ** z
    tx = lambda lon: int((lon + 180) / 360 * n)
    ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    x0, x1 = tx(min(lons)), tx(max(lons))
    y0, y1 = ty(max(lats)), ty(min(lats))
    json.dump(dict(z=z, x0=x0, x1=x1, y0=y0, y1=y1), open(os.path.join(RAW, 'far_tiles.json'), 'w'))
    jobs = [(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', os.path.join(RAW, 'terrarium', str(z), f'{x}_{y}.png'))
            for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    run(jobs, f'terrarium z{z} ({len(jobs)} tiles)')


def tile_box(z, x0, x1, z0, z1):
    tr = Transformer.from_crs(2056, 4326, always_xy=True)
    pts = [(ORIGIN_E + x, ORIGIN_N - zz) for x in (x0, x1) for zz in (z0, z1)]
    lons, lats = zip(*[tr.transform(e, n) for e, n in pts])
    n = 2 ** z
    tx = lambda lon: int((lon + 180) / 360 * n)
    ty = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return tx(min(lons)), tx(max(lons)), ty(max(lats)), ty(min(lats))


ALPS12 = (-36000, 48000, 6000, 65536)  # x0, x1, z0, z1: Chablais, Dents du Midi, Rochers de Naye at zoom 12


def fetch_far12():
    x0, x1, y0, y1 = tile_box(12, *ALPS12)
    jobs = [(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{x}/{y}.png', os.path.join(RAW, 'terrarium', '12', f'{x}_{y}.png'))
            for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    run(jobs, f'terrarium z12 alps ({len(jobs)} tiles)')


def fetch_sat():
    jobs = []
    for z, ext in ((11, (FAR['x0'], FAR['x1'], FAR['z0'], FAR['z1'])), (12, (-24000, 24000, -24000, 24000))):
        x0, x1, y0, y1 = tile_box(z, *ext)
        jobs += [(f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
                  os.path.join(RAW, 's2', str(z), f'{x}_{y}.jpg')) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    run(jobs, f's2cloudless ({len(jobs)} tiles)')


def fetch_osm():
    path = os.path.join(RAW, 'osm_buildings.json')
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        print('osm cached'); return
    tr = Transformer.from_crs(2056, 4326, always_xy=True)
    e0, n0, e1, n1 = ring_lv95()
    lo0, la0 = tr.transform(e0, n0); lo1, la1 = tr.transform(e1, n1)
    q = f'[out:json][timeout:300];(way["building"]({la0:.5f},{lo0:.5f},{la1:.5f},{lo1:.5f}););out tags geom;'
    for ep in ('https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter',
               'https://overpass.kumi.systems/api/interpreter'):
        try:
            r = session.post(ep, data={'data': q}, headers=UA, timeout=400)
            if r.status_code == 200 and r.content.lstrip()[:1] == b'{':
                break
            print(ep, r.status_code)
        except requests.RequestException as e:
            print(ep, e)
        time.sleep(5)
    else:
        raise SystemExit('overpass failed')
    open(path, 'wb').write(r.content)
    print('osm buildings', len(r.content), 'bytes')


if __name__ == '__main__':
    what = sys.argv[1:] or ['alti', 'image', 'far', 'far12', 'sat']
    os.makedirs(RAW, exist_ok=True)
    if 'far' in what: fetch_far()
    if 'sat' in what: fetch_sat()
    if 'far12' in what: fetch_far12()
    if 'osm' in what: fetch_osm()
    if 'image' in what: fetch_image()
    if 'alti' in what: fetch_alti()
