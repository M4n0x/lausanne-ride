"""The models made by hand against the laser of 2025, model by model: roofs at another level, and outlines that stand out or fall short (w19).

  node tools/drawn-roofs.mjs <roofs.f32> && node tools/drawn-ground.mjs <ground.f32>
  .venv/bin/python -W ignore tools/models-off-laser.py <folder with pts.npy and cls.npy> <roofs.f32> <ground.f32> [--lines 10] [--only key,key] [--places]

level     share of the model's roof more than 1.5 m over or under the points (nothing within a metre on the plan fits: edges and eaves do not count)
outside   share of its roof where the laser has no building and nothing solid within 1.5 m of its height
short     building points beside the model (3 m), over 2.5 m high, where the game draws no roof at all, as a share of its area
--places lists the spots of 12 m2 and more: middle, area, how far off (+ = the model is too low), laser and model height."""
import argparse
import importlib.util
import json
import os

import numpy as np
from scipy import ndimage as nd

_s = importlib.util.spec_from_file_location('roofs_off_laser', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'roofs-off-laser.py'))
R = importlib.util.module_from_spec(_s)
_s.loader.exec_module(R)
OFF, LEAST = 1.5, 12


def audit(folder, roofs, ground):
    n6, y6, n, top = R.laser(folder)
    M, own = np.fromfile(roofs, 'f4').reshape(2, R.H, R.W)
    g = np.full((R.H, R.W), np.nan, 'f4')
    g[1:-1, 1:-1] = np.fromfile(ground, 'f4').reshape(R.H - 2, R.W - 2)
    b, r = n6 >= 2, M > 0
    solid = np.where(n > 0, top, 0)
    low = b & (nd.maximum_filter(M, 3) < y6 - OFF) & (y6 - g > 2)
    high = r & (n > 0) & (M - g > 2) & (nd.maximum_filter(solid, 3) < nd.minimum_filter(np.where(r, M, 0), 3) - OFF)
    low, high = nd.binary_opening(low), nd.binary_opening(high)
    names, out = json.load(open(roofs + '.json'))['models'], []
    boxes = nd.find_objects(np.where(own < 0, -own, 0).astype(int))
    for k, key in enumerate(names):
        if k >= len(boxes) or boxes[k] is None:
            continue
        s = tuple(slice(max(0, q.start - 5), q.stop + 5) for q in boxes[k])
        me = (own[s] == -1 - k) & (M[s] - g[s] > 2)
        area = int(me.sum())
        if not area:
            continue
        hi, lo = high[s] & me, low[s] & me
        out_ = hi & ~nd.maximum_filter(b[s], 3)
        short = nd.binary_opening(b[s] & (y6[s] - g[s] > 2.5) & ~nd.maximum_filter(M[s] > 0, 3)) & nd.binary_dilation(me, np.ones((3, 3)), 4)
        spots = []
        for mask in (hi, lo, short):
            L, _ = nd.label(mask, np.ones((3, 3)))
            for i, q in enumerate(nd.find_objects(L), 1):
                c = L[q] == i
                if c.sum() < LEAST:
                    continue
                z, x = np.argwhere(c).mean(0) + (s[0].start + q[0].start - R.H / 2, s[1].start + q[1].start - R.W / 2)
                las = np.where(b, y6, np.where(n > 0, top, np.nan))[s][q][c]
                spots.append((int(c.sum()), round(float(x)), round(float(z)), float(np.nanmedian(las)), float(np.median(M[s][q][c]))))
        out.append(dict(key=key, area=area, level=float((hi | lo).sum()) / area, outside=float(out_.sum()) / area, short=float(short.sum()) / area, spots=sorted(spots, reverse=True)))
    return out


def main():
    A = argparse.ArgumentParser()
    A.add_argument('laser'), A.add_argument('roofs'), A.add_argument('ground'), A.add_argument('--lines', type=int, default=99), A.add_argument('--only'), A.add_argument('--places', action='store_true')
    a = A.parse_args()
    q = [m for m in audit(a.laser, a.roofs, a.ground) if not a.only or m['key'] in a.only.split(',')]
    for m in sorted(q, key=lambda m: -(m['level'] + m['short']) * m['area'] ** 0.5)[:a.lines]:
        print(f"{m['key']:17s} {m['area']:6d} m2  level {100 * m['level']:5.1f} %  outside {100 * m['outside']:5.1f} %  short {100 * m['short']:5.1f} %")
        if a.places:
            for s in m['spots'][:14]:
                print(f"      {s[0]:5d} m2 ({s[1]}, {s[2]})  laser {s[3]:.1f}  model {s[4]:.1f}  {s[3] - s[4]:+.1f}")


if __name__ == '__main__':
    main()
