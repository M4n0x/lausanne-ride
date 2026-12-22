"""Download Poly Haven (CC0) texture maps into data-raw/ground/ph/<id>/. Owner: terrain/ground agent.
usage: .venv/bin/python -I reports/ground/pipeline/fetch_polyhaven.py <res> <map,...> <id> [<id> ...]
maps: Diffuse, nor_gl, arm (AO/rough/metal), Rough, AO, Displacement"""
import sys, os, json, requests
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', '..', 'data-raw', 'ground', 'ph')
UA = {'User-Agent': 'ca-monte-build/0.1'}
res, maps, ids = sys.argv[1], sys.argv[2].split(','), sys.argv[3:]

def one(aid):
    d = os.path.join(ROOT, aid); os.makedirs(d, exist_ok=True)
    fj = os.path.join(d, 'files.json')
    if not os.path.exists(fj):
        open(fj, 'w').write(requests.get(f'https://api.polyhaven.com/files/{aid}', headers=UA, timeout=30).text)
    files = json.load(open(fj))
    out = []
    for m in maps:
        e = files.get(m, {}).get(res, {})
        f = e.get('jpg') or e.get('png')
        if not f: out.append(f'{m}:missing'); continue
        p = os.path.join(d, f'{m}_{res}.' + f['url'].rsplit('.', 1)[1])
        if not os.path.exists(p):
            r = requests.get(f['url'], headers=UA, timeout=120); r.raise_for_status()
            open(p, 'wb').write(r.content)
        out.append(m)
    return aid, out

with ThreadPoolExecutor(6) as ex:
    for aid, out in ex.map(one, ids): print(aid, out)
