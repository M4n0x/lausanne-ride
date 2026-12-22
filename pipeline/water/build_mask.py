"""Lake Geneva water mask for the water layer.

Flood-fills the open lake on the terrain heightfield (cells <= lakeLevel + 0.05 that are
4-connected to the southern grid edge, i.e. the open lake), so harbour basins connected to the
lake are water and inland hollows at/below lake level (e.g. the one by Ouchy chateau) are not.
Then stores a signed distance to the shoreline (metres, + in water, - on land) on a coarser grid.

Output public/data/water/:
  mask.bin.gz  u8, rows x cols, row-major (j north->south, i west->east);
               sd = (v - OFFSET) / SCALE metres; sample (i, j) at x = x0 + i*res, z = z0 + j*res
  meta.json    grid + encoding + stats

Usage: .venv/bin/python pipeline/water/build_mask.py [--res 4]
"""
import argparse, gzip, json, os
import numpy as np
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
EPS = 0.05
SCALE = 2.0    # 0.5 m steps
OFFSET = 32    # v = 32 -> shoreline; covers -16 m .. +111.5 m


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--res', type=int, default=4, help='output grid spacing in metres (multiple of 2)')
    a = ap.parse_args()
    m = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
    rows, cols, res = m['rows'], m['cols'], m['res']
    h = np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), '<u2').reshape(rows, cols)
    h = m['offset'] + h * m['scale']
    lake = m['lakeLevel']

    low = h <= lake + EPS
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
