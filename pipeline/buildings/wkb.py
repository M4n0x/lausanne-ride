"""Minimal WKB reader for swissBUILDINGS3D multipatch geometries as GDAL exposes them
(MultiPolygon Z, TIN Z, PolyhedralSurface Z, GeometryCollection Z; ISO or EWKB Z flags).
Returns a list of polygons; each polygon is a list of rings (numpy (n,3) float64, closing point dropped)."""
import struct
import numpy as np

_Z_FLAG = 0x80000000


def _type(t):
    has_z = bool(t & _Z_FLAG)
    t &= 0xFFFF
    if t >= 3000:
        return t - 3000, 4
    if t >= 2000:
        return t - 2000, 3
    if t >= 1000:
        return t - 1000, 3
    return t, 3 if has_z else 2


def _read(buf, off, out):
    bo = buf[off]
    end = '<' if bo == 1 else '>'
    (t,) = struct.unpack_from(end + 'I', buf, off + 1)
    off += 5
    gt, dim = _type(t)
    if gt in (3, 17):  # Polygon, Triangle
        (nr,) = struct.unpack_from(end + 'I', buf, off)
        off += 4
        rings = []
        for _ in range(nr):
            (n,) = struct.unpack_from(end + 'I', buf, off)
            off += 4
            a = np.frombuffer(buf, dtype=end + 'f8', count=n * dim, offset=off).reshape(n, dim)
            off += 8 * n * dim
            a = a[:, :3] if dim >= 3 else np.column_stack([a, np.zeros(n)])
            if n > 1 and np.all(a[0] == a[-1]):
                a = a[:-1]
            rings.append(np.array(a, dtype=np.float64))
        if rings and len(rings[0]) >= 3:
            out.append(rings)
        return off
    if gt in (6, 7, 15, 16):  # MultiPolygon, GeometryCollection, PolyhedralSurface, TIN
        (n,) = struct.unpack_from(end + 'I', buf, off)
        off += 4
        for _ in range(n):
            off = _read(buf, off, out)
        return off
    raise ValueError(f'unsupported WKB type {t}')


def polygons(wkb):
    out = []
    if wkb is not None:
        _read(memoryview(wkb).cast('B') if not isinstance(wkb, bytes) else wkb, 0, out)
    return out
