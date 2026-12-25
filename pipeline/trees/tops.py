#!/usr/bin/env python3
"""Adds the trees on gardens over garages (pipeline/terrain/tops.json) to measured.json.gz: measure.py took them for things on a roof.

    GREENS_RAW=<folder of rasters.py> .venv/bin/python pipeline/trees/tops.py       # about 40 s; the trees that are there stay as they are"""
import gzip, json, pathlib, sys, tempfile
import numpy as np
import shapely
from PIL import Image, ImageDraw
import measure
from lidar import H, RES, ROOT, W
sys.path.insert(0, str(ROOT / 'pipeline/terrain'))
import tops                                                     # noqa: E402

PLACES = shapely.union_all([tops.outline(a) for a in tops.records()])
real = measure.mask_polys


def opened(grow=2):
    m = np.array(real(grow)); img = Image.new('1', (W, H)); d = ImageDraw.Draw(img)
    for p in shapely.get_parts(PLACES):
        d.polygon([((x + 1250) / RES, (z + 1500) / RES) for x, z in p.exterior.coords], fill=1)
        for r in p.interiors: d.polygon([((x + 1250) / RES, (z + 1500) / RES) for x, z in r.coords], fill=0)
    return m & ~np.array(img)


if __name__ == '__main__':
    file = ROOT / 'pipeline/trees/measured.json.gz'; have = json.loads(gzip.decompress(file.read_bytes()))
    with tempfile.TemporaryDirectory() as t:
        measure.ROOT, measure.mask_polys = pathlib.Path(t), opened; (measure.ROOT / 'pipeline/trees').mkdir(parents=True); measure.main()
        all_ = json.loads(gzip.decompress((measure.ROOT / 'pipeline/trees/measured.json.gz').read_bytes()))
    old = np.array([q[:2] for q in have])
    new = [q for q in all_ if PLACES.contains(shapely.Point(q[:2])) and np.hypot(*(old - q[:2]).T).min() > 1.5]
    file.write_bytes(gzip.compress(json.dumps(have + new, separators=(',', ':')).encode(), 9, mtime=0))
    print(len(new), 'trees more, height', np.percentile([q[2] for q in new] or [0], [0, 50, 100]))
