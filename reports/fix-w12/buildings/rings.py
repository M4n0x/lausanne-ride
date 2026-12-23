# rings.py a.bin.gz b.bin.gz: collider rings that differ between two footprints files (id, area, centroid)
import gzip, struct, sys, numpy as np
from shapely.geometry import Polygon
def load(f):
    raw = gzip.open(f).read(); n, = struct.unpack_from('<I', raw, 4); o = 8; out = []
    for _ in range(n):
        i, y0, y1, k = struct.unpack_from('<IffI', raw, o); o += 16
        xy = np.frombuffer(raw, '<f4', 2 * k, o).reshape(-1, 2); o += 8 * k
        p = Polygon(xy); out.append((i, round(abs(p.area), 1), round(p.centroid.x, 1), round(p.centroid.y, 1)))
    return out
a, b = load(sys.argv[1]), load(sys.argv[2])
sa, sb = set(a), set(b)
print('rings', len(a), '->', len(b))
print('removed', sorted(sa - sb)); print('added', sorted(sb - sa))
