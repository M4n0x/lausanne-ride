"""Shared helpers for the roads pipeline: paths, projection, heightfield sampling, rounding."""
import json
import os

import numpy as np
from pyproj import Transformer

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW_OSM = os.path.join(ROOT, 'data-raw', 'osm', 'osm.json')
RAW_OVT = os.path.join(ROOT, 'data-raw', 'overture')
OUT = os.path.join(ROOT, 'public', 'data', 'roads')
REPORT = os.path.join(ROOT, 'reports', 'roads')
TERRAIN = os.path.join(ROOT, 'public', 'data', 'terrain')

ORIGIN_E, ORIGIN_N = 2538250, 1151750
BOUNDS = dict(xMin=-1250, xMax=1250, zMin=-1500, zMax=1500)

_T = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)


def to_local(lons, lats):
    """WGS84 -> local game frame (x east, z south), exact via pyproj."""
    e, n = _T.transform(np.asarray(lons, dtype=float), np.asarray(lats, dtype=float))
    return np.asarray(e) - ORIGIN_E, ORIGIN_N - np.asarray(n)


def r1(v):
    """Round to 0.1 m and keep JSON short (ints without '.0')."""
    v = round(float(v), 1)
    return int(v) if v.is_integer() else v


def r2(v):
    v = round(float(v), 2)
    return int(v) if v.is_integer() else v


class Heightfield:
    """Same triangle interpolation as src/core/heightfield.js (NE-SW diagonal split)."""

    def __init__(self):
        meta = json.load(open(os.path.join(TERRAIN, 'meta.json')))
        raw = np.fromfile(os.path.join(TERRAIN, meta.get('file', 'height.bin')), dtype='<u2')
        self.cols, self.rows, self.res = meta['cols'], meta['rows'], meta['res']
        self.x0, self.z0 = meta['x0'], meta['z0']
        self.data = (meta['offset'] + raw.astype(np.float64) * meta['scale']).reshape(self.rows, self.cols)
        self.lake = meta.get('lakeLevel', 372.13)

    def h(self, x, z):
        x = np.asarray(x, dtype=float)
        z = np.asarray(z, dtype=float)
        gx = np.clip((x - self.x0) / self.res, 0, self.cols - 1)
        gz = np.clip((z - self.z0) / self.res, 0, self.rows - 1)
        i = np.minimum(np.floor(gx).astype(int), self.cols - 2)
        j = np.minimum(np.floor(gz).astype(int), self.rows - 2)
        fx, fz = gx - i, gz - j
        d = self.data
        hA, hB, hC, hD = d[j, i], d[j, i + 1], d[j + 1, i], d[j + 1, i + 1]
        lower = hA + (hB - hA) * fx + (hC - hA) * fz
        upper = hD + (hC - hD) * (1 - fx) + (hB - hD) * (1 - fz)
        return np.where(fx + fz <= 1, lower, upper)

    def vertex(self, i, j):
        return self.x0 + i * self.res, self.z0 + j * self.res


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        json.dump(obj, f, separators=(',', ':'), ensure_ascii=False)
    return os.path.getsize(path)
