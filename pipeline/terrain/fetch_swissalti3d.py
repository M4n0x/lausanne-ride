#!/usr/bin/env python3
"""Download swissALTI3D 2 m GeoTIFF tiles (newest year per 1 km tile) covering a LV95 box.

Usage: python3 pipeline/terrain/fetch_swissalti3d.py [eMin nMin eMax nMax] [--res 2|0.5]
Defaults to the game's core area (see src/core/config.js). Output: data-raw/swissalti3d/
"""
import json, os, sys, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'data-raw', 'swissalti3d')
STAC = 'https://data.geo.admin.ch/api/stac/v0.9/collections/ch.swisstopo.swissalti3d/items'


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    res = '0.5' if '--res' in sys.argv and sys.argv[sys.argv.index('--res') + 1] == '0.5' else '2'
    e0, n0, e1, n1 = (map(int, args[:4]) if len(args) >= 4 else (2537000, 1150250, 2539500, 1153250))
    os.makedirs(OUT, exist_ok=True)
    wanted = {(e, n) for e in range(e0 // 1000, (e1 - 1) // 1000 + 1) for n in range(n0 // 1000, (n1 - 1) // 1000 + 1)}
    # bbox in WGS84 generously covering the LV95 box (1 km tiles, small area -> loose box is fine)
    bbox = '6.55,46.45,6.75,46.60'
    url = f'{STAC}?bbox={bbox}&limit=100'
    best = {}
    while url:
        with urllib.request.urlopen(url, timeout=60) as r:
            d = json.load(r)
        for f in d['features']:
            # id: swissalti3d_<year>_<E>-<N>
            _, year, tile = f['id'].split('_')
            e, n = map(int, tile.split('-'))
            if (e, n) not in wanted:
                continue
            for k, a in f['assets'].items():
                if k.endswith(f'_{res}_2056_5728.tif'):
                    if (e, n) not in best or int(year) > best[(e, n)][0]:
                        best[(e, n)] = (int(year), a['href'])
        url = next((l['href'] for l in d.get('links', []) if l.get('rel') == 'next'), None)
    missing = wanted - set(best)
    if missing:
        print('WARNING missing tiles:', sorted(missing))
    for (e, n), (year, href) in sorted(best.items()):
        dst = os.path.join(OUT, f'alti_{res}_{e}_{n}.tif')
        if os.path.exists(dst) and os.path.getsize(dst) > 0:
            continue
        print('get', year, e, n, href)
        urllib.request.urlretrieve(href, dst)
    print('tiles:', len(best), '->', OUT)


if __name__ == '__main__':
    main()
