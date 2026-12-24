"""Lake Geneva water mask for the water layer.

Flood-fills the open lake on the terrain heightfield (cells <= lakeLevel + 0.05 that are
4-connected to the southern grid edge, i.e. the open lake), so harbour basins connected to the
lake are water and inland hollows at/below lake level (e.g. the one by Ouchy chateau) are not.
A channel between two walls that the lake reaches up (the Vuachère; `water` in pipeline/terrain/survey_fixes.py) counts as
water whatever the grid says there, and gets no quay (`channels` in meta.json): its walls are its banks.
Then stores a signed distance to the shoreline (metres, + in water, - on land) on a coarser grid.

Output public/data/water/:
  mask.bin.gz  u8, rows x cols, row-major (j north->south, i west->east);
               sd = (v - OFFSET) / SCALE metres; sample (i, j) at x = x0 + i*res, z = z0 + j*res
  meta.json    grid + encoding + stats

  ring.bin.gz  same encoding on the horizon layer's context ring grid (10 m, x,z in [-5120, 5120]):
               the open lake = ring lake-bed cells (h <= lakeLevel - 2.4, see pipeline/horizon/bake.py)
               connected to the lake off Ouchy. Beyond the ring the runtime treats everything as
               water (the far backdrop's land sits above the lake level and hides it).
               Needs data-raw/horizon/build/ring_h.f32 (pipeline/horizon/bake.py); skipped if absent.

Usage: .venv/bin/python pipeline/water/build_mask.py [--res 2]
"""
import argparse, gzip, json, os, sys
import numpy as np
import shapely
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
EPS = 0.05
SCALE = 2.0    # 0.5 m steps
OFFSET = 32    # v = 32 -> shoreline; covers -16 m .. +111.5 m


def encode_sd(water, res):
    d_in = ndimage.distance_transform_edt(water, sampling=res)
    d_out = ndimage.distance_transform_edt(~water, sampling=res)
    sd = np.where(water, d_in - res / 2, -(d_out - res / 2))
    return np.clip(np.round(sd * SCALE + OFFSET), 0, 255).astype(np.uint8)


def channels():
    sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'terrain'))
    from survey_fixes import FIXES
    return [f['poly'] for f in FIXES if f.get('water')]


def build_ring(out_dir):
    src = os.path.join(ROOT, 'data-raw/horizon/build')
    if not os.path.exists(os.path.join(src, 'ring_h.f32')):
        print('ring: data-raw/horizon/build/ring_h.f32 missing, keeping the previous ring mask')
        old = os.path.join(out_dir, 'meta.json')
        return json.load(open(old)).get('ring') if os.path.exists(old) else None
    g = json.load(open(os.path.join(src, 'grids.json')))['ring']
    n, res = g['n'], g['res']
    h = np.fromfile(os.path.join(src, 'ring_h.f32'), '<f4').reshape(n, n)
    lake = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))['lakeLevel']
    bed = h <= lake - 2.4
    lab, _ = ndimage.label(bed)
    j0, i0 = int((3000 - g['z0']) / res), int((0 - g['x0']) / res)  # open lake south of Ouchy
    water = lab == lab[j0, i0]
    assert water[j0, i0]
    v = encode_sd(water, res)
    gz = gzip.compress(v.tobytes(), 9, mtime=0)
    open(os.path.join(out_dir, 'ring.bin.gz'), 'wb').write(gz)
    print(f'ring: {n}x{n} @ {res} m, water cells {int(water.sum())}, gz {len(gz)} B')
    return {'file': 'ring.bin.gz', 'cols': n, 'rows': n, 'res': float(res), 'x0': g['x0'], 'z0': g['z0'],
            'source': 'flood fill of the horizon ring lake bed (swissALTI3D 2 m -> 10 m)'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--res', type=int, default=2, help='output grid spacing in metres (multiple of 2)')
    a = ap.parse_args()
    m = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
    rows, cols, res = m['rows'], m['cols'], m['res']
    h = np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), '<u2').reshape(rows, cols)
    h = m['offset'] + h * m['scale']
    lake = m['lakeLevel']

    low = h <= lake + EPS
    X, Z = np.meshgrid(m['x0'] + res * np.arange(cols), m['z0'] + res * np.arange(rows))
    lines = channels()
    for q in lines:
        low |= shapely.contains_xy(shapely.Polygon(q), X, Z)
    lab, n = ndimage.label(low)  # 4-connectivity
    seeds = np.unique(lab[-1][lab[-1] > 0])  # open lake touches the south edge
    water = np.isin(lab, seeds)
    hollows = low & ~water
    hl, hn = ndimage.label(hollows)
    hollow_list = []
    for k in range(1, hn + 1):
        ys, xs = np.where(hl == k)
        hollow_list.append({'cells': int(len(xs)), 'x': float(m['x0'] + res * xs.mean()), 'z': float(m['z0'] + res * ys.mean()),
                            'minH': round(float(h[hl == k].min()), 2)})
    hollow_list.sort(key=lambda d: -d['cells'])

    # signed distance (m): + inside water, - on land
    d_in = ndimage.distance_transform_edt(water, sampling=res)
    d_out = ndimage.distance_transform_edt(~water, sampling=res)
    sd = np.where(water, d_in - res / 2, -(d_out - res / 2))

    step = a.res // int(res)
    sub = sd[::step, ::step]
    v = np.clip(np.round(sub * SCALE + OFFSET), 0, 255).astype(np.uint8)
    raw = v.tobytes()
    out_dir = os.path.join(ROOT, 'public/data/water')
    os.makedirs(out_dir, exist_ok=True)
    gz = gzip.compress(raw, 9, mtime=0)
    open(os.path.join(out_dir, 'mask.bin.gz'), 'wb').write(gz)
    meta = {
        'version': 1, 'file': 'mask.bin.gz', 'format': 'u8',
        'cols': int(v.shape[1]), 'rows': int(v.shape[0]), 'res': float(res * step),
        'x0': m['x0'], 'z0': m['z0'], 'lakeLevel': lake,
        'encoding': {'scale': SCALE, 'offset': OFFSET, 'note': 'signedDistanceMetres = (v - offset) / scale; + water, - land'},
        'outside': 'clamp to edge (south edge = open lake)',
        'waterCells2m': int(water.sum()), 'hollows': hollow_list,
        'channels': [[c for p in q for c in p] for q in lines],
        'ring': build_ring(out_dir),
        'source': 'flood fill of swissALTI3D heightfield (public/data/terrain) from the open lake',
    }
    json.dump(meta, open(os.path.join(out_dir, 'meta.json'), 'w'), indent=1)
    print(f'water cells {water.sum()}  hollows {hn} (largest {hollow_list[:1]})')
    print(f'grid {v.shape[1]}x{v.shape[0]} @ {res*step} m  raw {len(raw)} B  gz {len(gz)} B')
    # min distance from the hollows to the lake (for the edge threshold)
    if hn:
        print('hollow->lake min distance m', float(d_out[hollows].min()))


if __name__ == '__main__':
    main()
