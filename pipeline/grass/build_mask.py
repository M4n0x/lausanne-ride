#!/usr/bin/env python3
"""Grass mask for the 3D grass layer -> public/data/grass/mask.bin.gz + meta.json.

Inputs (all already cached, nothing is downloaded):
  SWISSIMAGE 0.25 m tiles (data-raw/swissimage/27), swissSURFACE3D 0.5 m DSM (data-raw/trees/dsm),
  swissALTI3D 2 m DTM (data-raw/swissalti3d), OSM landuse/leisure (data-raw/osm/osm.json),
  roads.json (ways + pedestrian areas), building footprints, the water mask, docks.json.

Worked at 0.5 m, written at 1 m (2500 x 3000, row 0 = north, x0 = -1250, z0 = -1500), then the length grid:
  density 0..3 (1 m)     where 3D grass grows (photo greenness x low canopy height x land use, minus every
                      paved / built / wet surface; under tree crowns in parks a thinner shade lawn)
  length 0..7 (2 m grid) blade length, 0..0.6 m (mown lawns 4-7 cm, parks ~9 cm, banks/meadows 25-45 cm)
Hedges: low (0.6-2.6 m), green, narrow canopy from the nDSM, vectorised to short segments
-> public/data/grass/hedges.bin.gz (see meta.json hedgeFormat).
"""
import gzip, json, math, pathlib, struct
import numpy as np, tifffile
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from pyproj import Transformer

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/data/grass'
RES, W, H = 0.5, 5000, 6000          # working grid over x -1250..1250, z -1500..1500
E0, N0 = 2537000, 1153250            # north-west corner (LV95)
LEN_MAX = 0.6

def mosaic(pattern, res):
    out = np.full((int(3000 / res), int(2500 / res)), np.nan, np.float32)
    for e in (2537, 2538, 2539):
        for n in (1150, 1151, 1152, 1153):
            p = ROOT / pattern.format(e=e, n=n)
            if not p.exists():
                continue
            a = tifffile.imread(p).astype(np.float32)
            a[a < -1000] = np.nan
            col, row = int((e * 1000 - E0) / res), int((N0 - (n + 1) * 1000) / res)
            r0, c0 = max(row, 0), max(col, 0)
            r1, c1 = min(row + a.shape[0], out.shape[0]), min(col + a.shape[1], out.shape[1])
            if r1 > r0 and c1 > c0:
                out[r0:r1, c0:c1] = a[r0 - row:r1 - row, c0 - col:c1 - col]
    return out

def ortho():
    d = ROOT / 'data-raw/swissimage/27'
    m = json.loads((d / 'matrix.json').read_text())
    span, t = m['res'] * m['tile'], m['tile']
    big = Image.new('RGB', ((m['c1'] - m['c0'] + 1) * t, (m['r1'] - m['r0'] + 1) * t))
    for c in range(m['c0'], m['c1'] + 1):
        for r in range(m['r0'], m['r1'] + 1):
            p = d / str(c) / f'{r}.jpeg'
            if p.exists():
                big.paste(Image.open(p), ((c - m['c0']) * t, (r - m['r0']) * t))
    left = (E0 - (m['e0'] + m['c0'] * span)) / m['res']
    top = ((m['n0'] - m['r0'] * span) - N0) / m['res']
    return np.asarray(big.transform((W, H), Image.AFFINE, (RES / m['res'], 0, left, 0, RES / m['res'], top),
                                    Image.BILINEAR)).astype(np.float32)

def disk(m):
    r = int(round(m / 2 / RES))
    yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
    return xx * xx + yy * yy <= r * r

px = lambda x, z: ((x + 1250) / RES, (z + 1500) / RES)

def canvas():
    img = Image.new('L', (W, H), 0)
    return img, ImageDraw.Draw(img)

def osm_polygons():
    """-> list of (tags, [rings as [(x, z)]], [holes]) for closed landuse-ish ways / multipolygons."""
    tr = Transformer.from_crs(4326, 2056, always_xy=True)
    def loc(geom):
        lon = np.array([g['lon'] for g in geom]); lat = np.array([g['lat'] for g in geom])
        e, n = tr.transform(lon, lat)
        return list(zip((e - 2538250).tolist(), (1151750 - n).tolist()))
    out = []
    for el in json.loads((ROOT / 'data-raw/osm/osm.json').read_text())['elements']:
        t = el.get('tags', {})
        if el['type'] == 'way' and el.get('geometry') and len(el['geometry']) >= 4 \
                and el['geometry'][0] == el['geometry'][-1]:
            out.append((t, [loc(el['geometry'])], []))
        elif el['type'] == 'relation' and t.get('type') == 'multipolygon':
            outer, inner = [], []
            for m in el.get('members', []):
                if m.get('type') == 'way' and m.get('geometry'):
                    (inner if m.get('role') == 'inner' else outer).append(loc(m['geometry']))
            out.append((t, join(outer), join(inner)))
    return out

def join(parts):
    """Join open member ways into rings (greedy end matching)."""
    rings, parts = [], [p[:] for p in parts if len(p) >= 2]
    while parts:
        r = parts.pop(0)
        changed = True
        while changed and r[0] != r[-1]:
            changed = False
            for k, p in enumerate(parts):
                if p[0] == r[-1]: r += p[1:]
                elif p[-1] == r[-1]: r += p[::-1][1:]
                elif p[-1] == r[0]: r = p[:-1] + r
                elif p[0] == r[0]: r = p[::-1][:-1] + r
                else: continue
                parts.pop(k); changed = True; break
        if len(r) >= 3:
            rings.append(r)
    return rings

def fill(draw, rings, holes, v):
    for r in rings:
        draw.polygon([px(x, z) for x, z in r], fill=v)
    for r in holes:
        draw.polygon([px(x, z) for x, z in r], fill=0)

def footprints(draw):
    buf = gzip.decompress((ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes())
    o = 8
    for _ in range(struct.unpack_from('<I', buf, 4)[0]):
        n = struct.unpack_from('<I', buf, o + 12)[0]
        ring = np.frombuffer(buf, '<f4', 2 * n, o + 16).reshape(-1, 2)
        draw.polygon([px(x, z) for x, z in ring], fill=1)
        o += 16 + 8 * n

def paved_areas(draw):
    """The roads layer's rendered squares (areas.bin.gz: int32 groups, (mat, nVerts, nTris) each, then per
    group int16 x,z x20 (padded to 4 B) and uint32 indices): grass would poke through them."""
    p = ROOT / 'public/data/roads/areas.bin.gz'
    if not p.exists():
        return
    buf = p.read_bytes()
    try:
        buf = gzip.decompress(buf)
    except OSError:
        pass
    groups = struct.unpack_from('<i', buf, 0)[0]
    heads = [struct.unpack_from('<3i', buf, 4 + g * 12) for g in range(groups)]
    off = 4 + groups * 12
    for _, nv, nt in heads:
        xz = np.frombuffer(buf, '<i2', nv * 2, off).reshape(-1, 2) / 20.0
        off += nv * 4
        off += (-off) % 4
        idx = np.frombuffer(buf, '<u4', nt * 3, off).reshape(-1, 3)
        off += nt * 12
        for tri in idx:
            draw.polygon([px(*xz[k]) for k in tri], fill=1)

def water_land_mask():
    """True where the water layer draws the lake (signed distance > -1.6 m: keep grass off the quay lip)."""
    meta = json.loads((ROOT / 'public/data/water/meta.json').read_text())
    a = np.frombuffer(gzip.decompress((ROOT / 'public/data/water/mask.bin.gz').read_bytes()), np.uint8)
    sd = (a.reshape(meta['rows'], meta['cols']).astype(np.float32) - meta['encoding']['offset']) / meta['encoding']['scale']
    # 2 m vertex grid (x0 -1249) -> 0.5 m cells: cell centre x = -1250 + 0.5 (i + 0.5)
    xs = -1250 + RES * (np.arange(W) + 0.5); zs = -1500 + RES * (np.arange(H) + 0.5)
    gi = np.clip((xs - meta['x0']) / meta['res'], 0, meta['cols'] - 1)
    gj = np.clip((zs - meta['z0']) / meta['res'], 0, meta['rows'] - 1)
    out = ndi.map_coordinates(sd, np.meshgrid(gj, gi, indexing='ij'), order=1, mode='nearest')
    return out > -1.6

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    print('ortho...')
    rgb = ortho()
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    print('dsm/dtm...')
    dsm = mosaic('data-raw/trees/dsm/swisssurface3d-raster_2025_{e}-{n}_0.5_2056_5728.tif', 0.5)
    dtm2 = mosaic('data-raw/swissalti3d/alti_2_{e}_{n}.tif', 2.0)
    dtm = ndi.zoom(np.nan_to_num(dtm2, nan=372.13), 4, order=1)
    chm = np.nan_to_num(dsm - dtm, nan=0.0)
    gy, gx = np.gradient(dtm, RES)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))

    # ---- land use classes
    print('osm...')
    cls_img, cd = canvas()      # 1 lawn (grass/garden), 2 park, 3 meadow/rough, 4 pitch grass, 5 wild (wood/scrub)
    bad_img, bd = canvas()      # hard exclusions from OSM areas
    LAWN, PARK, ROUGH, PITCH, WILD = 1, 2, 3, 4, 5
    polys = osm_polygons()
    order = []
    for t, rings, holes in polys:
        lu, le, na = t.get('landuse'), t.get('leisure'), t.get('natural')
        surf = t.get('surface', '')
        underground = t.get('parking') in ('underground', 'multi-storey') or t.get('location') == 'underground' \
            or str(t.get('layer', '0')).lstrip('-').isdigit() and int(t.get('layer', '0')) < 0
        if underground:
            continue
        if le in ('swimming_pool', 'track') or t.get('amenity') in ('parking',) or lu in ('construction', 'railway') \
                or t.get('man_made') in ('bridge', 'pier') or na == 'water' \
                or (le == 'pitch' and surf not in ('grass', '')) or (le == 'pitch' and t.get('sport') in ('tennis', 'basketball', 'boules')):
            fill(bd, rings, [], 1); continue
        if surf in ('asphalt', 'paving_stones', 'concrete', 'sett', 'gravel', 'fine_gravel', 'compacted', 'sand',
                    'tartan', 'artificial_turf', 'rubber', 'woodchips', 'paved', 'clay', 'pebblestone', 'wood'):
            if lu or le or na:
                fill(bd, rings, [], 1)
            continue
        c = None
        if le == 'pitch': c = PITCH
        elif lu in ('grass', 'flowerbed', 'village_green') or le == 'garden': c = LAWN
        elif le in ('park', 'recreation_ground', 'playground') or lu in ('recreation_ground', 'cemetery'): c = PARK
        elif lu in ('meadow', 'allotments') or na in ('grassland', 'heath'): c = ROUGH
        elif lu == 'forest' or na in ('wood', 'scrub'): c = WILD
        if c:
            area = sum(abs(sum(a[0] * b_[1] - b_[0] * a[1] for a, b_ in zip(rg, rg[1:] + rg[:1]))) for rg in rings) / 2
            order.append((-area, c, rings, holes))
    for _, c, rings, holes in sorted(order, key=lambda o: o[0]):   # big first, small (more specific) on top
        fill(cd, rings, holes, c)
    cls = np.asarray(cls_img, np.uint8)

    # ---- exclusions: buildings, roads, squares, water, docks
    print('exclusions...')
    ex_img, ed = canvas()
    footprints(ed)
    roads = json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']
    for w in roads:
        p = w['pts']
        pts = [px(p[i], p[i + 1]) for i in range(0, len(p), 2)]
        if w.get('tunnel') or w.get('indoor'):
            continue
        if w.get('area') and len(pts) >= 3:
            ed.polygon(pts, fill=1)
        else:
            wd = max(1.0, w.get('width', 2)) + 0.4          # + kerb / trodden edge
            ed.line(pts, fill=1, width=max(1, int(round(wd / RES))), joint='curve')
            r_ = wd / 2 / RES
            for u, v in pts:                                  # round caps / joints
                ed.ellipse([u - r_, v - r_, u + r_, v + r_], fill=1)
    paved_areas(ed)
    for d in json.loads((ROOT / 'public/data/docks/docks.json').read_text())['docks']:
        u, v = px(d['x'], d['z']); r_ = 7 / RES
        ed.ellipse([u - r_, v - r_, u + r_, v + r_], fill=1)
    excl = np.asarray(ex_img, bool) | np.asarray(bad_img, bool) | water_land_mask()
    excl = ndi.binary_dilation(excl, iterations=1)           # 0.5 m margin: kerbs, wall feet

    # ---- vegetation from the photo
    print('classify...')
    s = r + g + b + 1
    exg = (2 * g - r - b) / s
    exg_s = ndi.uniform_filter(exg, 3)
    lum = (0.3 * r + 0.6 * g + 0.1 * b)
    landuse_green = (cls > 0) & (cls != WILD)
    # dry lawns read yellow-olive: allow a lower greenness inside mapped green areas
    thr_lo = np.where(landuse_green, -0.005, 0.02)
    thr_hi = np.where(landuse_green, 0.04, 0.07)
    veg = np.clip((exg_s - thr_lo) / (thr_hi - thr_lo), 0, 1)
    # bright, grey, unsaturated -> paving/gravel even if mapped as park
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1)
    veg *= np.clip((sat - 0.06) / 0.08, 0, 1)
    veg *= np.clip((235 - lum) / 40, 0, 1)

    # object height two ways: over the DTM, and over a 12 m grey opening of the DSM itself (lawns on
    # esplanades / garage roofs sit above the bare-earth DTM but are flat in the DSM); tree crowns are rough
    dsm_f = np.nan_to_num(dsm, nan=372.13)
    chm_open = dsm_f - ndi.grey_opening(dsm_f, footprint=disk(12))
    rough = np.sqrt(np.maximum(ndi.uniform_filter(dsm_f ** 2, 5) - ndi.uniform_filter(dsm_f, 5) ** 2, 0))
    low = np.clip((0.9 - chm) / 0.5, 0, 1)                    # grass is (almost) ground level
    low = np.maximum(low, np.clip((0.7 - chm_open) / 0.4, 0, 1) * np.clip((0.22 - rough) / 0.1, 0, 1))
    canopy = (chm > 2.2)
    canopy_s = ndi.uniform_filter(canopy.astype(np.float32), 5)
    # under tree crowns: photo shows leaves; parks and lawns keep a thinner shade lawn
    # ... but only where the open ground around the crowns (12 m) is lawn too (gravel under plane trees isn't)
    open_ = veg * low * (1 - canopy_s)
    around = ndi.uniform_filter(open_, 25) / np.maximum(ndi.uniform_filter(1 - canopy_s, 25), 0.05)
    shade = np.where(np.isin(cls, (LAWN, PARK, PITCH)), 0.6, np.where(cls == ROUGH, 0.45, 0.2)) * canopy_s
    floor = np.where(np.isin(cls, (LAWN, PARK)), 0.55, 0.0)      # mapped parks: lawn under the trees anyway
    dens = np.maximum(veg * low, shade * np.maximum(np.clip(around * 1.6 - 0.2, 0, 1), floor))
    dens[cls == WILD] *= 0.5
    dens[excl] = 0
    # shrubs / hedges (0.9-2.2 m, green): no grass under them
    shrub = (chm > 0.9) & (chm < 2.2) & (exg_s > 0.02)
    dens[shrub] *= 0.2
    dens = ndi.median_filter(dens, 5)

    # ---- blade length
    L = np.full(dens.shape, 0.11, np.float32)                 # private gardens, verges
    L[cls == LAWN] = 0.06
    L[cls == PARK] = 0.085
    L[cls == PITCH] = 0.04
    L[cls == ROUGH] = 0.32
    L[cls == WILD] = 0.30
    # unmown banks: steep slopes outside formal lawns grow long
    steep = np.clip((slope - 18) / 14, 0, 1)
    L = np.maximum(L, np.where(cls == LAWN, 0.06 + 0.12 * steep, 0.11 + 0.3 * steep))
    # dry, yellow photo patches in unmapped green: longer, seeded grass
    dry = np.clip((r - g * 0.92) / 20, 0, 1) * (cls == 0)
    L = np.maximum(L, 0.11 + 0.2 * dry)
    L = ndi.gaussian_filter(L, 2.0)

    # ---- hedges from the nDSM: narrow green low canopy, not mapped trees, not buildings
    print('hedges...')
    hmask = (chm > 0.7) & (chm < 2.8) & (exg_s > 0.015) & ~excl
    hmask = ndi.binary_opening(hmask, iterations=1)
    hedges = vectorise_hedges(hmask, chm)
    # the low skirts of tree crowns read as 'hedges' too: drop segments under a LiDAR crown
    lid = ROOT / 'data-raw/trees/lidar.json'
    if lid.exists():
        from scipy.spatial import cKDTree
        t = np.array(json.loads(lid.read_text()), np.float64)
        kd = cKDTree(t[:, :2])
        keep = []
        for sgm in hedges:
            mx_, mz_ = (sgm[0] + sgm[2]) / 2, (sgm[1] + sgm[3]) / 2
            ok = True
            for k in kd.query_ball_point([mx_, mz_], 25):
                if math.hypot(t[k, 0] - mx_, t[k, 1] - mz_) < t[k, 3] * 0.9 + sgm[5] / 2:
                    ok = False; break
            if ok:
                keep.append(sgm)
        print('hedge segments under crowns dropped', len(hedges) - len(keep))
        hedges = keep

    # ---- 1 m output
    d1 = dens.reshape(3000, 2, 2500, 2).mean(axis=(1, 3))
    l1 = L.reshape(3000, 2, 2500, 2).mean(axis=(1, 3))
    # density: 4 levels at 1 m (bilinear at runtime smooths the steps); length: 8 levels at 2 m
    dq = np.round(np.clip(d1, 0, 1) * 3).astype(np.uint8)
    lab, n = ndi.label(dq > 0)                                   # drop specks (< 6 m2): photo noise
    sizes = ndi.sum_labels(np.ones_like(dq), lab, np.arange(1, n + 1))
    dq[np.isin(lab, np.nonzero(sizes < 6)[0] + 1)] = 0
    lq = np.round(np.clip(l1.reshape(1500, 2, 1250, 2).mean(axis=(1, 3)) / LEN_MAX, 0, 1) * 7).astype(np.uint8)
    lq[dq.reshape(1500, 2, 1250, 2).max(axis=(1, 3)) == 0] = 0
    d1, l1 = dq * 85.0, np.repeat(np.repeat(lq, 2, 0), 2, 1) * (255 / 7)   # debug overlays
    gz = gzip.compress(dq.tobytes() + lq.tobytes(), 9, mtime=0)
    (OUT / 'mask.bin.gz').write_bytes(gz)
    hq = np.array([[s[0] * 10, s[1] * 10, s[2] * 10, s[3] * 10] for s in hedges], np.float32).round().astype('<i2')
    hb = np.concatenate([hq.view(np.uint8).reshape(-1, 8),
                         np.array([[round(s[4] * 50), round(s[5] * 100)] for s in hedges], np.uint8)], 1).tobytes()
    (OUT / 'hedges.bin.gz').write_bytes(gzip.compress(hb, 9, mtime=0))
    meta = {
        'version': 1, 'mask': 'mask.bin.gz', 'cols': 2500, 'rows': 3000, 'res': 1.0, 'x0': -1250, 'z0': -1500,
        'format': 'u8 density 0..3 (x/3), cols x rows at 1 m; then u8 length 0..7 (x lengthMax/7 m), cols/2 x rows/2 at 2 m',
        'lengthMax': LEN_MAX,
        'hedges': 'hedges.bin.gz', 'hedgeCount': len(hedges), 'hedgeFormat': '10 B: i16 x0,z0,x1,z1 (dm); u8 height (x0.02 m), width (x0.01 m)',
        'bytes': {'mask': len(gz), 'hedges': (OUT / 'hedges.bin.gz').stat().st_size},
        'grassAreaM2': int((d1 > 0).sum()),
        'source': 'SWISSIMAGE, swissSURFACE3D, swissALTI3D (c) swisstopo; OpenStreetMap contributors (ODbL)',
    }
    (OUT / 'meta.json').write_text(json.dumps(meta, indent=1))
    print(json.dumps(meta, indent=1))
    debug(rgb, d1, l1, hedges)

def vectorise_hedges(hmask, chm):
    """Thin elongated components -> polyline segments along their principal axis (pieces of <= 6 m)."""
    lab, n = ndi.label(hmask, structure=np.ones((3, 3)))
    segs = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None:
            continue
        m = lab[sl] == i
        cnt = m.sum()
        area = cnt * RES * RES
        if area < 3 or area > 400:
            continue
        ij = np.argwhere(m).astype(np.float64) + (sl[0].start, sl[1].start)
        c = ij.mean(0)
        cov = np.cov((ij - c).T) if len(ij) > 2 else np.eye(2)
        ev, evec = np.linalg.eigh(cov)
        major = evec[:, 1]
        proj = (ij - c) @ major
        length = (proj.max() - proj.min() + 1) * RES
        width = area / max(length, 0.5)
        if length < 4.0 or width > 2.6 or length / width < 2.5:
            continue
        hts = chm[sl][m]
        h = float(np.clip(np.percentile(hts, 75), 0.8, 2.6))
        # split along the axis into pieces, each centred on its own pixels (follows gentle curves)
        k = max(1, int(math.ceil(length / 5.0)))
        edges = np.linspace(proj.min(), proj.max() + 1e-6, k + 1)
        for a0, a1 in zip(edges[:-1], edges[1:]):
            sel = (proj >= a0) & (proj < a1)
            if sel.sum() < 4:
                continue
            cc = ij[sel].mean(0)
            pa, pb = cc + major * (a0 - (cc - c) @ major), cc + major * (a1 - (cc - c) @ major)
            # (row, col) -> (x, z) at cell centres
            z0, x0 = (pa + 0.5) * RES; z1, x1 = (pb + 0.5) * RES
            segs.append([x0 - 1250, z0 - 1500, x1 - 1250, z1 - 1500, h, float(np.clip(width, 0.6, 1.6))])
    print('hedge segments', len(segs))
    return segs

def debug(rgb, d1, l1, hedges):
    rep = ROOT / 'reports/grass/pipeline'
    rep.mkdir(parents=True, exist_ok=True)
    for name, (x, z) in {'ouchy': (-450, 830), 'montbenon': (-480, -620), 'olympic': (-40, 720),
                         'cathedral': (80, -880)}.items():
        i0, j0 = int(x - 150 + 1250), int(z - 150 + 1500)
        ph = Image.fromarray(rgb[j0 * 2:(j0 + 300) * 2, i0 * 2:(i0 + 300) * 2].astype(np.uint8))
        ov = np.zeros((300, 300, 3), np.uint8)
        dd = d1[j0:j0 + 300, i0:i0 + 300]; ll = l1[j0:j0 + 300, i0:i0 + 300]
        ov[..., 1] = dd; ov[..., 0] = ll; ov[..., 2] = 0
        ovi = Image.fromarray(ov).resize((600, 600), Image.NEAREST)
        im = Image.blend(ph, ovi, 0.55)
        dr = ImageDraw.Draw(im)
        for s in hedges:
            u0, v0 = (s[0] - (x - 150)) * 2, (s[1] - (z - 150)) * 2
            u1, v1 = (s[2] - (x - 150)) * 2, (s[3] - (z - 150)) * 2
            if 0 <= u0 < 600 and 0 <= v0 < 600:
                dr.line([u0, v0, u1, v1], fill=(255, 0, 255), width=2)
        im.save(rep / f'mask_{name}.png')

if __name__ == '__main__':
    main()
