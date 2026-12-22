"""Fetch SWISSIMAGE WMTS tiles (LV95 tile matrix set) covering the core area + margin.

Reads the tile matrix (origin, resolution, tile size) from the WMTS capabilities instead of
hard-coding it. Caches tiles under data-raw/swissimage/<matrix>/<col>/<row>.jpeg; already cached
tiles are skipped. <= 6 concurrent requests, polite retries with backoff.

    .venv/bin/python -I pipeline/imagery/fetch_swissimage.py [--level 27] [--margin 40]
"""
import argparse, json, math, os, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests
from lxml import etree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'swissimage')
CAPS_URL = 'https://wmts.geo.admin.ch/EPSG/2056/1.0.0/WMTSCapabilities.xml'
LAYER = 'ch.swisstopo.swissimage'
UA = {'User-Agent': 'ca-monte-build/0.1'}
CORE = dict(eMin=2537000, eMax=2539500, nMin=1150250, nMax=1153250)
NS = {'w': 'http://www.opengis.net/wmts/1.0', 'ows': 'http://www.opengis.net/ows/1.1'}


def load_caps():
    path = os.path.join(RAW, 'WMTSCapabilities.xml')
    if not os.path.exists(path):
        os.makedirs(RAW, exist_ok=True)
        r = requests.get(CAPS_URL, headers=UA, timeout=60)
        r.raise_for_status()
        open(path, 'wb').write(r.content)
    return etree.parse(path)


def tile_matrix(caps, level):
    """-> dict(template, tms, res, e0, n0, tile) for LAYER at the given matrix level."""
    for layer in caps.findall('.//w:Contents/w:Layer', NS):
        if layer.find('ows:Identifier', NS).text != LAYER:
            continue
        tms_id = layer.find('w:TileMatrixSetLink/w:TileMatrixSet', NS).text
        template = layer.find('w:ResourceURL', NS).get('template').replace('{Time}', 'current')
        break
    else:
        raise SystemExit(f'{LAYER} not in capabilities')
    for tms in caps.findall('.//w:Contents/w:TileMatrixSet', NS):
        if tms.find('ows:Identifier', NS).text != tms_id:
            continue
        for tm in tms.findall('w:TileMatrix', NS):
            if tm.find('ows:Identifier', NS).text != str(level):
                continue
            sd = float(tm.find('w:ScaleDenominator', NS).text)
            e0, n0 = map(float, tm.find('w:TopLeftCorner', NS).text.split())
            tile = int(tm.find('w:TileWidth', NS).text)
            res = round(sd * 0.00028, 6)  # OGC standard pixel 0.28 mm
            return dict(template=template, tms=tms_id, level=level, res=res, e0=e0, n0=n0, tile=tile,
                        cols=int(tm.find('w:MatrixWidth', NS).text), rows=int(tm.find('w:MatrixHeight', NS).text))
    raise SystemExit(f'level {level} not in {tms_id}')


def tile_range(tm, margin):
    span = tm['res'] * tm['tile']
    c0 = math.floor((CORE['eMin'] - margin - tm['e0']) / span)
    c1 = math.floor((CORE['eMax'] + margin - tm['e0']) / span)
    r0 = math.floor((tm['n0'] - (CORE['nMax'] + margin)) / span)
    r1 = math.floor((tm['n0'] - (CORE['nMin'] - margin)) / span)
    return c0, c1, r0, r1


def fetch(session, url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return 'cached', 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    delay = 1.0
    for attempt in range(6):
        try:
            r = session.get(url, headers=UA, timeout=30)
            if r.status_code == 200 and r.headers.get('content-type', '').startswith('image'):
                tmp = path + '.part'
                open(tmp, 'wb').write(r.content)
                os.replace(tmp, path)
                return 'ok', len(r.content)
            if r.status_code == 404:
                return 'missing', 0
            if r.status_code not in (429, 500, 502, 503, 504):
                return f'http{r.status_code}', 0
        except requests.RequestException:
            pass
        time.sleep(delay)
        delay *= 2
    return 'failed', 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--level', type=int, default=27)   # 0.25 m/px in 2056_28
    ap.add_argument('--margin', type=float, default=40)
    ap.add_argument('--workers', type=int, default=6)
    a = ap.parse_args()
    tm = tile_matrix(load_caps(), a.level)
    c0, c1, r0, r1 = tile_range(tm, a.margin)
    tm.update(c0=c0, c1=c1, r0=r0, r1=r1)
    out = os.path.join(RAW, str(a.level))
    os.makedirs(out, exist_ok=True)
    json.dump(tm, open(os.path.join(out, 'matrix.json'), 'w'), indent=1)
    jobs = [(c, r) for r in range(r0, r1 + 1) for c in range(c0, c1 + 1)]
    print(f"{tm['tms']} level {a.level}: {tm['res']} m/px, tiles {c0}..{c1} x {r0}..{r1} = {len(jobs)}", flush=True)
    stats, nbytes = {}, 0
    session = requests.Session()
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=min(6, a.workers)) as ex:
        futs = {ex.submit(fetch, session, tm['template'].format(TileMatrix=a.level, TileCol=c, TileRow=r),
                          os.path.join(out, str(c), f'{r}.jpeg')): (c, r) for c, r in jobs}
        for i, f in enumerate(as_completed(futs)):
            s, n = f.result()
            stats[s] = stats.get(s, 0) + 1
            nbytes += n
            if s not in ('ok', 'cached'):
                print('  ', futs[f], s, flush=True)
            if i % 200 == 0:
                print(f'  {i}/{len(jobs)} {stats} {nbytes/1e6:.1f} MB {time.time()-t0:.0f}s', flush=True)
    print('done', stats, f'{nbytes/1e6:.1f} MB downloaded', f'{time.time()-t0:.0f}s')
    if stats.get('failed') or stats.get('missing'):
        sys.exit(1)


if __name__ == '__main__':
    main()
