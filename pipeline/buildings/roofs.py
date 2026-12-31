"""Buildings pipeline, step 4: roof colours per building, chimneys, dormers and skylights (render only).

    .venv/bin/python -I pipeline/buildings/roofs.py        # ~40 s, after build.py -> public/data/buildings/roofs.bin.gz

Reads the raw meshes of build.py (data-raw/buildings/build/chunks.*), swissSURFACE3D raster 2025 (data-raw/trees/dsm,
0.5 m) and the aerial photo as shipped (public/data/imagery/high, 0.25 m). It writes neither meshes nor colliders: the
runtime (src/world/buildings/roofs.js) recolours the roof vertices and adds the parts to the same draw calls.

1. Planes: the coplanar roof triangles of a building.
2. Material and colour per building (pitched and flat planes apart) from the planes facing the photo's sun.
3. What the surface raster shows above its plane in small groups: small and high = chimney; 1.2 to 5 m wide, on a slope,
   highest at its front = dormer. LOD2's own dormers are planes already, so they leave no residual.
4. Skylights: small rectangles without the tile's warmth in the photo of a tiled plane.
"""
import glob
import gzip
import json
import os
import struct
import sys
import time

import numpy as np
import tifffile
from PIL import Image
from scipy import ndimage as ndi

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.append(os.path.join(ROOT, 'pipeline', 'walls'))
import north  # noqa: E402  (roofs without a house below: w19)
RAW = os.path.join(ROOT, 'data-raw', 'buildings', 'build')
DSM = os.path.join(ROOT, 'data-raw', 'trees', 'dsm')
IMG = os.path.join(ROOT, 'public', 'data', 'imagery')
OUT = os.path.join(ROOT, 'public', 'data', 'buildings', 'roofs.bin.gz')
ORIGIN_E, ORIGIN_N = 2538250, 1151750
X0, Z0, X1, Z1, RES = -1280, -1530, 1280, 1530, 0.5
W, H = int((X1 - X0) / RES), int((Z1 - Z0) / RES)
F_SHED = 2048
SUN = np.array([0.19, 0.82, 0.54])            # the photo's sun (late morning, SSE)
# no fire, no attic: the Terrasse Jean-Monnet (its lift, trees and tents, src/world/hero-flon/terrace.js), the terrace of the eye hospital's cafe (its tables);
# read_mesh adds the roofs on posts
BARE = {800, 3531}
TILE, SLATE, METAL, GRAVEL, GREEN = 1, 2, 3, 4, 5   # = src/world/buildings/roofs.js ROOF
CHIMNEY, DORMER, SKYLIGHT, BOX = 0, 1, 2, 3
T0 = time.time()


OPEN = 5.0   # m2 of upright faces per metre of a side: a house of one storey has 12, a roof on four posts 1 to 2; the buildings below that


def log(*a):
    print(f'[{time.time() - T0:5.1f}s]', *a, flush=True)


def read_mesh():
    """Roof triangles of all buildings: corners, footprint id, era."""
    idx = json.load(open(os.path.join(RAW, 'chunks.json')))['chunks']
    raw = open(os.path.join(RAW, 'chunks.bin'), 'rb').read()
    out = [[], [], [], []]
    for c in idx:
        def get(k, t, n):
            return np.frombuffer(raw, t, c[k][1] // np.dtype(t).itemsize, c[k][0]).reshape(-1, n)
        p, col, ext, i = get('pos', '<f4', 4)[:, :3], get('col', 'u1', 4), get('ext', '<u2', 4), get('idx', '<u4', 3)
        b = np.zeros(len(i), int)
        for bi, s, n in c['bld']:
            b[s:s + n] = bi
        n = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]]) / 2
        size, is_roof = np.linalg.norm(n, axis=1), col[i[:, 0], 3] >> 6 == 0
        upright = np.bincount(b, np.where(~is_roof & (np.abs(n[:, 1]) < 0.3 * size), size, 0))
        ground = np.bincount(b, np.where(is_roof, np.abs(n[:, 1]), 0))
        BARE.update(np.flatnonzero((ground > 0) & (upright < OPEN * np.sqrt(ground))).tolist())
        keep = is_roof & (ext[i[:, 0], 1] & F_SHED == 0)
        for o, v in zip(out, (p[i[keep]].astype(float), b[keep], ext[i[keep, 0], 3] >> 13, ext[i[keep, 0], 3] >> 12 & 1)):
            o.append(v)
    return [np.concatenate(o) for o in out]


def find_planes(T, B):
    """Plane id per triangle (coplanar within 0.15 m, same building), and the planes' [n, point, area, building]."""
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    a = np.linalg.norm(n, axis=1)
    n = n / np.maximum(a, 1e-9)[:, None]
    n[n[:, 1] < 0] *= -1
    a = a / 2
    c = T.mean(axis=1)
    pid = np.full(len(T), -1)
    planes = []
    order = np.argsort(B, kind='stable')
    for grp in np.split(order, np.flatnonzero(np.diff(B[order])) + 1):
        left = grp[np.argsort(-a[grp])]
        while len(left):
            q = left[0]
            m = (n[left] @ n[q] > 0.996) & (np.abs((T[left] - c[q]) @ n[q]).max(axis=1) < 0.15)
            m[0] = True
            pid[left[m]] = len(planes)
            planes.append((*n[q], *c[q], a[left[m]].sum(), B[q]))
            left = left[~m]
    return pid, np.array(planes)


def rasterise(T, pid):
    """Highest roof per cell: height, plane id (-1 none)."""
    hgt, pl = np.full((H, W), -1e9, np.float32), np.full((H, W), -1, np.int32)
    lo, hi = T.min(axis=1), T.max(axis=1)
    for q in range(len(T)):
        c0, c1 = max(0, int((lo[q, 0] - X0) / RES)), min(W - 1, int((hi[q, 0] - X0) / RES) + 1)
        r0, r1 = max(0, int((lo[q, 2] - Z0) / RES)), min(H - 1, int((hi[q, 2] - Z0) / RES) + 1)
        if c1 < c0 or r1 < r0:
            continue
        A, B_, C = T[q]
        bx, bz, cx, cz = B_[0] - A[0], B_[2] - A[2], C[0] - A[0], C[2] - A[2]
        d = bx * cz - bz * cx
        if abs(d) < 1e-6:
            continue
        x = X0 + (np.arange(c0, c1 + 1) + 0.5) * RES - A[0]
        z = (Z0 + (np.arange(r0, r1 + 1) + 0.5) * RES - A[2])[:, None]
        u, v = (x * cz - z * cx) / d, (bx * z - bz * x) / d
        y = A[1] + u * (B_[1] - A[1]) + v * (C[1] - A[1])
        s = hgt[r0:r1 + 1, c0:c1 + 1]
        m = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (y > s)
        s[m] = y[m]
        pl[r0:r1 + 1, c0:c1 + 1][m] = pid[q]
    return hgt, pl


def read_dsm():
    out = np.full((H, W), np.nan, np.float32)
    for f in sorted(glob.glob(os.path.join(DSM, '*.tif'))):
        page = tifffile.TiffFile(f).pages[0]
        tie, a = page.tags['ModelTiepointTag'].value, page.asarray()
        c0, r0 = int(round((tie[3] - ORIGIN_E - X0) / RES)), int(round((ORIGIN_N - tie[4] - Z0) / RES))
        ra, rb, ca, cb = max(0, r0), min(H, r0 + a.shape[0]), max(0, c0), min(W, c0 + a.shape[1])
        if rb > ra and cb > ca:
            out[ra:rb, ca:cb] = a[ra - r0:rb - r0, ca - c0:cb - c0]
    return out


def read_photo():
    """The shipped aerial photo on a 0.25 m grid (twice the raster's)."""
    m = json.load(open(os.path.join(IMG, 'manifest.json')))
    out = np.zeros((2 * H, 2 * W, 3), np.uint8)
    g, mg = m['chunk'], m['margin']
    for cx in range(m['cols']):
        for cz in range(m['rows']):
            im = np.asarray(Image.open(os.path.join(IMG, 'high', f'{cx}_{cz}.webp')).convert('RGB'))
            k = int(g * 4)
            i = np.clip((((np.arange(k) + 0.5) / 4 + mg) * im.shape[0] / (g + 2 * mg)).astype(int), 0, im.shape[0] - 1)
            c0, r0 = int((m['xMin'] + cx * g - X0) * 4), int((m['zMin'] + cz * g - Z0) * 4)
            out[r0:r0 + k, c0:c0 + k] = im[i][:, i]
    return out


# --------------------------------------------------------------------------------------------- material and colour
def lin(c):
    return (np.asarray(c, float) / 255) ** 2.2


def srgb(c):
    return np.clip(np.asarray(c, float), 0, 1) ** (1 / 2.2) * 255


def roof_stats(pl, planes, photo):
    """Per plane: median photo colour of its lit part (linear, relative to flat ground's light), and its cell count."""
    inner = ndi.minimum_filter(pl, 3) == ndi.maximum_filter(pl, 3)
    m = (pl >= 0) & inner & (photo[0::2, 0::2].max(axis=2) > 0)      # 30 m along the edge of the area have no photo
    px = lin(photo[0::2, 0::2][m]) / 2 + lin(photo[1::2, 1::2][m]) / 2
    p = pl[m]
    lit = 0.35 + 0.65 * np.maximum(planes[:, :3] @ SUN, 0)
    px = px / lit[p][:, None] * (0.35 + 0.65 * SUN[1])
    lum = px @ [0.2126, 0.7152, 0.0722]
    order = np.lexsort((lum, p))
    p, px, lum = p[order], px[order], lum[order]
    cut = np.flatnonzero(np.diff(p)) + 1
    st, en = np.concatenate([[0], cut]), np.concatenate([cut, [len(p)]])
    out = np.full((len(planes), 4), np.nan)
    for s, e in zip(st, en):       # the brighter half: cast shadows and moss are the dark tail
        a, b = s + int((e - s) * 0.45), s + max(int((e - s) * 0.9), int((e - s) * 0.45) + 1)
        out[p[s], :3] = np.median(px[a:b], axis=0)
        out[p[s], 3] = e - s
    return out, lit


def materials(planes, st, lit, era):
    """{building: [pitched (code, sRGB), flat (code, sRGB)]}. `era` per building (build.py ERA_*)."""
    ok = st[:, 3] > 8
    B, pitched = planes[:, 7].astype(int), planes[:, 1] < FLAT_NY
    out = {}
    for b in np.unique(B):
        res = []
        for flat in (False, True):
            m = (B == b) & ok & (pitched != flat)
            if not flat and (m & (lit > 0.55)).any():
                m &= lit > 0.55
            res.append(flat_look(*mean_of(st, m)) if flat else pitched_look(*mean_of(st, m), era.get(b, 0)))
        out[b] = res
    return out


FLAT_NY = 0.97        # flatter than ~14 degrees: no tiles
L_TILE = 0.23         # the photo's median luminance of tiled roofs
TILE_LIGHT = 0.100    # their albedo in the game at that luminance
TILE_SAT = 1.25       # (w28) roofs in the street photos are a quarter warmer than on the aerial photo. It was 2.6: every old roof came out orange
CLAY = np.array([0.63, -0.15, -0.37])     # clay tile: linear colour over its luminance - 1, per unit of warmth


def mean_of(st, m):
    if not m.any():
        return None, 0
    return np.average(st[m, :3], axis=0, weights=st[m, 3]), st[m, 3].sum()


def warmth(c):
    l = c @ [0.2126, 0.7152, 0.0722]
    return (c[0] - c[2]) / max(l, 0.01), l


def tile_tone(c, l):
    """(w15) Every tiled roof in its own tone: the photo's hue, between weathered grey-brown and fresh orange, and the photo's
    light and dark. (w28) How warm: measured on 20 roofs in the street photos (warmth 0.13 to 0.98, most of them 0.35 to 0.5)."""
    off = TILE_SAT * (c / l - 1)
    w = off[0] - off[2]
    off = (0.5 * off / w + 0.5 * CLAY) * np.clip(w, 0.15, 1.25)      # (the haze takes red first: half way to clay's own hue)
    return srgb((1 + off) * TILE_LIGHT * float(np.clip(l / L_TILE, 0.55, 1.7)) ** 0.85)


# (w28) slate in the street photos that looks as warm as tile from above: a point on each roof
SLATES = [(782.0, -252.6), (-24.0, -197.9), (-161.1, -578.4), (548.5, -805.5), (-532.6, 272.0), (474.7, -79.0)]


# flat roofs a tree covers on the photo, by hand from the part that is seen: a point on it, its look
SEEN = [((-560.5, -1121.0), (GRAVEL, np.array([82, 79, 76.])))]      # (w19, report 38) the garages under the Rue du Maupas: dark grey, not green


def pitched_look(c, n, era):
    """Tile from brown (old) to orange (new), slate, sheet metal or patina. Checked by eye on 150 roofs sorted by warmth
    in the photo: under 0.1 grey (slate, fibre cement, zinc), over 0.2 tile, from 0.5 on the orange of the last decades.
    (w28) In between the red decides: on 50 roofs seen from the street slate goes yellowish on the aerial photo, but not red.
    Light: measured from above against the photo (w15): slate, metal and patina were twice as bright, now like the tile."""
    if c is None:
        return TILE, np.array([99, 88, 82.])
    w, l = warmth(c)
    if c[1] > c[0] * 1.03 and w > -0.05:
        return GREEN, srgb(c * [0.53, 0.60, 0.56])
    if w < (0.08 if 1 <= era <= 3 else 0.12):
        g = 0.5 * np.array([0.97, 1.0, 1.05]) * l + 0.5 * (l + 1.2 * (c - l))
        return (METAL, srgb(g * 0.66)) if l > 0.28 else (SLATE, srgb(g * 0.55))
    if w < 0.24 and c[0] < c[1] * 1.075:
        return SLATE, srgb((0.5 * l + 0.5 * c) * 0.55)
    return TILE, tile_tone(c, l)


def slate(look):
    """The same roof in slate: its light, a trace of its colour."""
    l = lin(look[1]) @ [0.2126, 0.7152, 0.0722]
    return SLATE, srgb(1.2 * (0.85 * l + 0.15 * lin(look[1])))


def houses_at(T, B, x, z):
    """The buildings with a roof over this point."""
    A, C, D = T[:, 0][:, [0, 2]], T[:, 1][:, [0, 2]], T[:, 2][:, [0, 2]]
    side = lambda p, q: (q[:, 0] - p[:, 0]) * (z - p[:, 1]) - (q[:, 1] - p[:, 1]) * (x - p[:, 0])
    s = np.stack([side(A, C), side(C, D), side(D, A)])
    return np.unique(B[((s > 0).all(0) | (s < 0).all(0))]).tolist()


def flat_look(c, n):
    if c is None:
        return GRAVEL, np.array([142, 139, 133.])
    w, l = warmth(c)
    if c[1] > c[0] * 1.03 and w > 0.05:
        return GREEN, srgb(l + (c - l) * 1.3) * 0.85
    return GRAVEL, srgb(np.maximum(l + (c - l) * 1.25, 0) * 0.74)


# --------------------------------------------------------------------------------------------- parts
def step_mask(hgt, pl, planes):
    """Cells within 1 m of a higher roof (or wall): the raster rises there, nothing stands on this one."""
    n, d = planes[:, :3], (planes[:, :3] * planes[:, 3:6]).sum(axis=1)
    ny = np.maximum(n[:, 1], 0.05)
    gx, gz, on = (-n[:, 0] / ny)[pl], (-n[:, 2] / ny)[pl], pl >= 0
    out = np.zeros_like(on)
    for r in (1, 2):
        for dr in (-r, 0, r):
            for dc in (-r, 0, r):
                if dr or dc:
                    nb = np.roll(hgt, (-dr, -dc), (0, 1))
                    out |= nb - (hgt + gx * dc * RES + gz * dr * RES) > 0.7
    return out & on


def baseline(res, pl, n):
    """Median of the residual per plane (survey offset of the model)."""
    m = pl >= 0
    p, v = pl[m], res[m]
    o = np.lexsort((v, p))
    p, v = p[o], v[o]
    cut = np.concatenate([[0], np.flatnonzero(np.diff(p)) + 1, [len(p)]])
    med = np.zeros(n)
    med[p[cut[:-1]]] = v[(cut[:-1] + cut[1:]) // 2]
    return med


def axis_of(T, tris):
    """Horizontal direction of a flat roof's longest edge."""
    E = np.concatenate([T[tris][:, [1, 2, 0]] - T[tris]]).reshape(-1, 3)[:, [0, 2]]
    e = E[np.argmax((E ** 2).sum(axis=1))]
    return e / max(np.hypot(*e), 1e-6)


def find_parts(T, pid, planes, hgt, pl, dsm, photo, looks):
    """[kind, x, y (top), z, heading, w, d, h, building]; heading = outward (downslope) direction (sin h, -cos h)."""
    res = dsm - hgt
    res[pl < 0] = np.nan
    med = baseline(np.nan_to_num(res), pl, len(planes))
    res -= np.clip(med, -0.7, 0.7)[pl]
    sound = np.abs(med) < 1.5                        # else rebuilt or under a tree
    ph = lin(photo[0::2, 0::2]) + lin(photo[1::2, 1::2])
    green = (ph[..., 1] > ph[..., 0] * 1.12) & (ph[..., 1] > ph[..., 2] * 1.15)
    free = (pl >= 0) & sound[pl] & ~step_mask(hgt, pl, planes)
    # within 1 m of the open air: parapets, gutters, balustrades
    edge = (pl >= 0) & (ndi.minimum_filter(hgt, 5) < hgt - 2.5)
    order = np.argsort(pid, kind='stable')
    tris_of = np.split(order, np.cumsum(np.bincount(pid, minlength=len(planes)))[:-1])
    parts, why = [], {}

    def frame(p):
        n = planes[p, :3]
        s = np.hypot(n[0], n[2])
        if s > 0.12:
            return np.array([n[0], n[2]]) / s, s / n[1]
        e = axis_of(T, tris_of[p])
        return np.array([e[1], -e[0]]), 0.0

    def blobs(level):
        lab, k = ndi.label(free & (res > level), np.ones((3, 3)))
        return lab, ndi.find_objects(lab)

    done = np.zeros_like(free)
    for level in (0.45, 0.8, 1.3):                   # low first; what is too big there falls apart higher up
        lab, obj = blobs(level)
        size = np.bincount(lab.ravel())
        for i, sl in enumerate(obj, 1):
            n = int(size[i])
            if n > 400:
                continue
            m = lab[sl] == i
            if done[sl][m].any():
                continue
            rr, cc = np.nonzero(m)
            v, q = res[sl][m], pl[sl][m]
            p = np.bincount(q).argmax()
            peak = np.sort(v)[-2:].mean() if n > 1 else v[0]
            if green[sl][m].mean() > 0.35 or peak > 6:
                why['tree'] = why.get('tree', 0) + 1
                continue
            out, slope = frame(p)
            x, z = X0 + (cc + sl[1].start + 0.5) * RES, Z0 + (rr + sl[0].start + 0.5) * RES
            along, down = x * -out[1] + z * out[0], x * out[0] + z * out[1]
            w, d = np.ptp(along) + RES, np.ptp(down) + RES
            bld = int(planes[p, 7])

            def add(kind, a, dn, w_, d_, h_):
                px, pz = a * -out[1] + dn * out[0], a * out[0] + dn * out[1]
                N, c0 = planes[p, :3], planes[p, 3:6]
                if bld in BARE or north.gallery(px, pz):            # (no fire, no attic, no light well under a roof on posts)
                    why['on posts'] = why.get('on posts', 0) + 1
                    return
                y = c0[1] - (N[0] * (px - c0[0]) + N[2] * (pz - c0[2])) / N[1]
                parts.append((kind, px, y, pz, float(np.arctan2(out[0], -out[1])), w_, d_, h_, slope, bld))

            def fits(a, dn, w_, h_):
                """The slope goes on behind a dormer as far as its roof reaches back (roofs.js), over its whole width. Else its
                box stood on the ridge or hung out over the other side (w17: 2686's flat attic, two towers on 1574)."""
                back = h_ / (slope - min(0.3 * slope, 0.35)) + 0.1
                for e in (-0.45, 0, 0.45):
                    for f in (0.35, 0.7, 1.0):
                        a_, d_ = a + e * w_, dn - f * back
                        px, pz = a_ * -out[1] + d_ * out[0], a_ * out[0] + d_ * out[1]
                        r_, c_ = int((pz - Z0) / RES), int((px - X0) / RES)
                        if not (0 <= r_ < H and 0 <= c_ < W) or pl[r_, c_] < 0 or planes[pl[r_, c_], 7] != bld:
                            return False
                        N, c0 = planes[p, :3], planes[p, 3:6]
                        if hgt[r_, c_] < c0[1] - (N[0] * (px - c0[0]) + N[2] * (pz - c0[2])) / N[1] - 0.4:
                            return False
                return True

            def dormer(a, dn, w_, h_):
                """Adds it as high as it fits; False where not even a low one does."""
                while h_ >= 0.9 and not fits(a, dn, w_, h_):
                    h_ -= 0.2
                if h_ < 0.9:
                    why['dormer past the ridge'] = why.get('dormer past the ridge', 0) + 1
                    return False
                add(DORMER, a, dn, w_, h_ / slope, h_)
                return True

            if slope > 0.3 and w >= 1.4 and n >= 5 and peak > 0.6:
                front = down > down.max() - 0.35 * d
                fr = np.corrcoef(v, down)[0, 1] if np.ptp(down) > 0 else 0
                # the wedge between a flat roof and the slope: highest at the front, gone at the back
                if fr > 0.3 and (d >= 1.0) and w <= 14 and v[front].max() > 0.7:
                    prof = np.array([v[(along >= a) & (along < a + RES)].max(initial=0) for a in np.arange(along.min(), along.max() + 0.01, RES) - RES / 2])
                    runs, k = ndi.label(prof > max(0.55 * prof.max(), 0.55))
                    got = 0
                    for s, in ndi.find_objects(runs):
                        wd = (s.stop - s.start) * RES
                        if wd < 1.0:
                            continue
                        a0 = along.min() - RES / 2 + (s.start + s.stop) / 2 * RES
                        sel = np.abs(along - a0) <= wd / 2
                        hf = float(np.clip(np.percentile(v[sel], 92) * 1.15, 0.9, 2.3))
                        dormer(a0, float(np.percentile(down[sel], 97)), float(min(wd - 0.1, 9)), hf)
                        got += 1
                    if got:
                        done[sl] |= m
                        continue
            rim = edge[sl][m].mean() > 0.5
            if rim and (peak < 1.5 or max(w, d) > 2.0 or slope < 0.3):
                why['rim'] = why.get('rim', 0) + 1
                done[sl] |= m
                continue
            if n <= 24 and slope < 1.9 and w <= 4.5 and d <= 4.5 and min(w, d) <= 2.0 and peak > 0.75:
                w_, d_ = (float(np.clip(q_ - 0.4, 0.55, 3.4)) for q_ in (w, d))
                if min(w_, d_) > 0.9:
                    w_, d_ = (w_, 0.9) if w_ >= d_ else (0.9, d_)
                a0, d0, h0 = (along * v).sum() / v.sum(), (down * v).sum() / v.sum(), float(np.clip(peak * 1.1 + 0.1, 0.95, 3.4))
                # wide, low on the slope and lower than the ridge: a dormer or the head of a bay, not a white slab of a chimney
                up = hgt[max(0, sl[0].start - 12):sl[0].stop + 12, max(0, sl[1].start - 12):sl[1].stop + 12]
                own = planes[pl[max(0, sl[0].start - 12):sl[0].stop + 12, max(0, sl[1].start - 12):sl[1].stop + 12], 7] == bld
                roof_y = float(np.median(hgt[sl][m]))
                if slope > 0.3 and w_ >= 1.1 and roof_y + h0 < up[own].max() - 0.5:
                    why['slab is a dormer'] = why.get('slab is a dormer', 0) + 1
                    dormer(a0, float(down.max()) - 0.2, float(max(w - 0.1, 0.9)), float(min(h0, 2.2)))
                else:
                    add(CHIMNEY, a0, d0, w_, d_, h0)
                done[sl] |= m
            elif slope < 0.3 and n >= 12 and n / (w * d * 4) > 0.55 and max(w, d) < 16 and np.median(v) > 0.7:
                add(BOX, (along.min() + along.max()) / 2, (down.min() + down.max()) / 2, float(w), float(d), float(np.clip(np.median(v), 0.8, 5)))
                done[sl] |= m
            else:
                why['other'] = why.get('other', 0) + 1
    parts += find_skylights(planes, pl, res, photo, looks, frame)
    return parts, done, why


def find_skylights(planes, pl, res, photo, looks, frame):
    tiled = np.array([looks[int(b)][0][0] in (TILE, SLATE) for b in planes[:, 7]]) & (planes[:, 1] < FLAT_NY) & (planes[:, 1] > 0.5)
    big = lambda a: np.repeat(np.repeat(a, 2, 0), 2, 1)
    on = ndi.binary_erosion((pl >= 0) & tiled[pl] & (np.nan_to_num(res, nan=9) < 0.4), iterations=1)
    c = lin(photo)
    l = c @ [0.2126, 0.7152, 0.0722]
    # colour against its surroundings (3.25 m), not against the building's mean: moss and old repairs are larger
    base = ndi.uniform_filter(l, 13)
    wa = (c[..., 0] - c[..., 2])
    wb = ndi.uniform_filter(wa, 13)
    m = big(on) & (wa / np.maximum(l, 0.01) < 0.35 * wb / np.maximum(base, 0.01)) & (wb / np.maximum(base, 0.01) > 0.15)
    lab, k = ndi.label(m)
    size, out = np.bincount(lab.ravel()), []
    for i, sl in enumerate(ndi.find_objects(lab), 1):
        n = int(size[i])
        if n < 7 or n > 48:
            continue
        s = lab[sl] == i
        rr, cc = np.nonzero(s)
        r0, c0 = rr + sl[0].start, cc + sl[1].start
        p = np.bincount(pl[r0 // 2, c0 // 2]).argmax()
        if p < 0 or not tiled[p]:
            continue
        o, slope = frame(p)
        x, z = X0 + (c0 + 0.5) / 4, Z0 + (r0 + 0.5) / 4
        a, d = x * -o[1] + z * o[0], x * o[0] + z * o[1]
        w, h = np.ptp(a) + 0.25, np.ptp(d) + 0.25
        if n / 16 / (w * h) < 0.6 or max(w, h) > 2.2 or min(w, h) < 0.5:
            continue
        am, dm = (a.min() + a.max()) / 2, (d.min() + d.max()) / 2
        px, pz = am * -o[1] + dm * o[0], am * o[0] + dm * o[1]
        N, q = planes[p, :3], planes[p, 3:6]
        y = q[1] - (N[0] * (px - q[0]) + N[2] * (pz - q[2])) / N[1]
        out.append((SKYLIGHT, px, y, pz, float(np.arctan2(o[0], -o[1])), float(w - 0.05), float(h - 0.05), 0.0, slope, int(planes[p, 7])))
    return out


def write(looks, parts):
    """'CMR1', u32 buildings, u32 parts, then columns: buildings u16 id, u8 codes (pitched | flat << 4), u8 rgb x 2; parts
    u16 x, z (5 cm from the grid's corner), u16 y (2 cm above 360 m), u8 heading, kind, w, d, h, slope (5 cm; tan x 50),
    u16 building."""
    ids = sorted(looks)
    P = sorted(parts, key=lambda p: (p[9], p[0], p[1]))
    buf = b'CMR1' + struct.pack('<II', len(ids), len(P))

    def col(v, t):
        v = np.round(np.asarray(v, float))
        lim = np.iinfo(t)
        return np.clip(v, lim.min, lim.max).astype(t).tobytes()
    rgb = np.array([[*looks[b][0][1], *looks[b][1][1]] for b in ids])
    buf += col(ids, '<u2') + col([looks[b][0][0] | looks[b][1][0] << 4 for b in ids], 'u1')
    for k in range(6):
        buf += col(rgb[:, k], 'u1')
    A = np.array([p for p in P])
    buf += b'\0' * (-len(buf) % 2)
    buf += col((A[:, 1] - X0) * 20, '<u2') + col((A[:, 3] - Z0) * 20, '<u2') + col((A[:, 2] - 360) * 50, '<u2') + col(A[:, 9], '<u2')
    buf += col((A[:, 4] / (2 * np.pi) % 1) * 256 % 256, 'u1') + col(A[:, 0], 'u1')
    buf += col(A[:, 5] * 20, 'u1') + col(A[:, 6] * 20, 'u1') + col(A[:, 7] * 20, 'u1') + col(A[:, 8] * 50, 'u1')
    with open(OUT, 'wb') as f:
        f.write(gzip.compress(buf, 9, mtime=0))
    log('written', os.path.getsize(OUT), 'B')


def main():
    T, B, ERA, _ = read_mesh()
    pid, planes = find_planes(T, B)
    log('roof triangles', len(T), 'planes', len(planes), 'buildings', len(np.unique(B)))
    hgt, pl = rasterise(T, pid)
    dsm, photo = read_dsm(), read_photo()
    log('rasters')
    st, lit = roof_stats(pl, planes, photo)
    looks = materials(planes, st, lit, dict(zip(B.tolist(), ERA.tolist())))
    for (x, z), look in SEEN:
        for b in houses_at(T, B, x, z):
            looks[b][1] = look
    for x, z in SLATES:
        for b in houses_at(T, B, x, z):
            looks[b][0] = slate(looks[b][0])
    log('materials', {n: sum(v[0][0] == k for v in looks.values()) for n, k in (('tile', TILE), ('slate', SLATE), ('metal', METAL), ('green', GREEN))})
    parts, done, why = find_parts(T, pid, planes, hgt, pl, dsm, photo, looks)
    parts = [p for p in parts if p[-1] not in BARE]
    log('parts', {n: sum(p[0] == k for p in parts) for n, k in (('chimneys', CHIMNEY), ('dormers', DORMER), ('skylights', SKYLIGHT), ('boxes', BOX))}, 'left out', why)
    write(looks, parts)
    if os.environ.get('ROOFS_DEBUG'):
        np.savez(os.environ['ROOFS_DEBUG'], hgt=hgt, pl=pl, dsm=dsm, photo=photo, parts=np.array(parts), pn=planes)


if __name__ == '__main__':
    main()
