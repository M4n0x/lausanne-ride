"""Download raw inputs for the buildings layer into data-raw/buildings/ (cached; re-runs skip existing files).

- swissBUILDINGS3D 3.0 (2020 per-sheet FileGDB): sheets 1243-14 and 1243-32 cover the core area.
- SWISSIMAGE 2 m GeoTIFFs (2020, same epoch as the buildings) for roof colour sampling.

Usage: .venv/bin/python -I pipeline/buildings/fetch.py
"""
import os, sys, zipfile, concurrent.futures as cf
import requests

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'buildings')
UA = {'User-Agent': 'ca-monte-build/0.1'}
STAC = 'https://data.geo.admin.ch/api/stac/v0.9/collections'
BBOX = '6.6150,46.4990,6.6530,46.5295'  # core area + margin (WGS84)


def get(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    tmp = dest + '.part'
    with requests.get(url, headers=UA, stream=True, timeout=120) as r:
        r.raise_for_status()
        with open(tmp, 'wb') as f:
            for chunk in r.iter_content(1 << 20):
                f.write(chunk)
    os.replace(tmp, dest)
    print('downloaded', os.path.relpath(dest, ROOT), os.path.getsize(dest))
    return dest


def items(collection):
    r = requests.get(f'{STAC}/{collection}/items', params={'bbox': BBOX, 'limit': 100}, headers=UA, timeout=60)
    r.raise_for_status()
    return r.json()['features']


def main():
    jobs = []
    gdb_dir = os.path.join(RAW, 'gdb')
    img_dir = os.path.join(RAW, 'swissimage')
    os.makedirs(gdb_dir, exist_ok=True)
    os.makedirs(img_dir, exist_ok=True)
    for f in items('ch.swisstopo.swissbuildings3d_3_0'):
        if '_2020_' not in f['id']:
            continue  # per-sheet 2020 delivery only (later years are national 10+ GB files)
        sheet = f['id'].rsplit('_', 1)[-1]
        for k, a in f['assets'].items():
            if k.endswith('.gdb.zip'):
                jobs.append((a['href'], os.path.join(gdb_dir, f'sb3d_{sheet}.gdb.zip')))
    for f in items('ch.swisstopo.swissimage-dop10'):
        if '_2020_' not in f['id']:
            continue
        for k, a in f['assets'].items():
            if k.endswith('_2_2056.tif'):
                jobs.append((a['href'], os.path.join(img_dir, k)))
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(lambda j: get(*j), jobs))
    for z in sorted(os.listdir(gdb_dir)):
        if z.endswith('.gdb.zip'):
            out = os.path.join(gdb_dir, z[:-len('.gdb.zip')])
            if not os.path.isdir(out):
                with zipfile.ZipFile(os.path.join(gdb_dir, z)) as zf:
                    zf.extractall(out)
                print('unzipped', z)
    print('ok', len(jobs), 'files')


if __name__ == '__main__':
    sys.exit(main())
