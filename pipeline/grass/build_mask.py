#!/usr/bin/env python3
"""Grass mask for the 3D grass layer -> public/data/grass/mask.bin.gz + meta.json.

Inputs (all already cached, nothing is downloaded):
  SWISSIMAGE 0.25 m tiles (data-raw/swissimage/27), swissSURFACE3D 0.5 m DSM (data-raw/trees/dsm),
  swissALTI3D 2 m DTM (data-raw/swissalti3d), OSM landuse/leisure (data-raw/osm/osm.json),
  roads.json (ways + pedestrian areas), building footprints, the water mask, docks.json.

tiles.bin.gz is what the game loads (4 m cells: which tiles have grass, how dense, how long; the lawns' outlines cut the blades, terrain/cover.js).
mask.bin.gz (1 m) is for the other build steps and the tests. Worked at 0.5 m, written at 1 m (2500 x 3000, row 0 = north, x0 = -1250, z0 = -1500), then the length grid:
  density 0..3 (1 m)     where 3D grass grows (photo greenness x low canopy height x land use, minus every
                      paved / built / wet surface; under tree crowns in parks a thinner shade lawn)
  length 0..7 (2 m grid) blade length, 0..0.6 m (mown lawns 4-7 cm, parks ~9 cm, banks/meadows 25-45 cm)
Hedges: low (0.6-2.6 m), green, narrow canopy from the nDSM, vectorised to short segments
-> public/data/grass/hedges.bin.gz (see meta.json hedgeFormat).
"""
import gzip, json, math, pathlib, struct, subprocess, sys
import numpy as np, tifffile
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from pyproj import Transformer

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'metro'))
from wells import STAIRWELLS, UNDERPASSES, footprint  # noqa: E402
sys.path.append(str(pathlib.Path(__file__).resolve().parents[1] / 'trees'))
from trees_file import columns  # noqa: E402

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
    kerb_img, kd = canvas()      # their outlines: a kerb stays bare
    sq_img, sd = canvas()        # squares by their mapped outline: lawns lie in them (areas.bin.gz has those cut out)
    footprints(ed)
    roads = json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']
    for w in roads:
        p = w['pts']
        pts = [px(p[i], p[i + 1]) for i in range(0, len(p), 2)]
        if w.get('tunnel') or w.get('indoor'):
            continue
        if w.get('area') and len(pts) >= 3:
            sd.polygon(pts, fill=1); kd.line(pts + pts[:1], fill=1, width=2)
        elif not (w.get('e') and not w.get('bridge')):       # (a surveyed street is in paved.bin, with its pavements and corners)
            wd = max(1.0, w.get('width', 2)) + 0.4          # + kerb / trodden edge
            ed.line(pts, fill=1, width=max(1, int(round(wd / RES))), joint='curve')
            r_ = wd / 2 / RES
            for u, v in pts:                                  # round caps / joints
                ed.ellipse([u - r_, v - r_, u + r_, v + r_], fill=1)
    ex_img.paste(1, (0, 0), Image.frombytes('L', (W, H), (ROOT / 'data-raw/grass/paved.bin').read_bytes()).point(lambda v: v * 255))
    for o in json.loads((ROOT / 'public/data/buildings/openings.json').read_text())['openings']:     # (w15) passages through a house
        ed.polygon([px(*q) for q in zip(o['p'][::2], o['p'][1::2])], fill=1)
    for w in STAIRWELLS:  # (w15, w19: those of the metro too) no blades in or against an open stairwell
        ed.polygon([px(x, z) for x, z in footprint(w, 0.3)], fill=1)
    pa_img, pd = canvas()
    paved_areas(pd)
    shore = json.loads((ROOT / 'public/data/shore/shore.json').read_text())   # (w19) no blade in a basin or on its steps
    c = shore['basin']['curve']
    wet = [[(c[i] + c[i + 2] * 3.4, c[i + 1] + c[i + 3] * 3.4) for i in range(0, len(c), 5)] + [*zip(shore['basin']['edge'][2:-2:2], shore['basin']['edge'][3:-2:2])]]
    wet += json.loads(subprocess.run(['node', str(ROOT / 'pipeline/props/fountain_rings.mjs')], capture_output=True, text=True, check=True).stdout)   # (w28) nor in one of the others
    for ring in wet + [[*zip(f['ring'][::2], f['ring'][1::2])] for f in shore['fountains']]:
        ed.polygon([px(x, z) for x, z in ring], fill=1)
    for d in json.loads((ROOT / 'public/data/docks/docks.json').read_text())['docks']:
        u, v = px(d['x'], d['z']); r_ = 7 / RES
        ed.ellipse([u - r_, v - r_, u + r_, v + r_], fill=1)
    built = np.asarray(ex_img, bool) | np.asarray(pa_img, bool) | np.asarray(sq_img, bool)      # ways (+ 0.4 m), footprints, docks, squares
    # drivable lanes get a wider berth (+ 1 m each side, + 2 m around every node: junction fillets, driveways)
    drive_img, dd = canvas()
    for w in roads:
        if w.get('tunnel') or w.get('indoor') or w.get('area') or w['kind'] in (
                'footway', 'path', 'steps', 'cycleway', 'bridleway', 'track', 'pedestrian', 'corridor') or (w.get('e') and not w.get('bridge')):
            continue
        p = w['pts']; pts = [px(p[i], p[i + 1]) for i in range(0, len(p), 2)]
        wd = w.get('width', 3) + 2.0
        dd.line(pts, fill=1, width=max(1, int(round(wd / RES))), joint='curve')
        r_ = (w.get('width', 3) / 2 + 2.0) / RES
        for u, v in (pts[0], pts[-1]):
            dd.ellipse([u - r_, v - r_, u + r_, v + r_], fill=1)
    # rail and tram tracks (+ platforms): 1.435 m gauge, sleepers and the swept train ~3 m, plus 1 m
    rail = json.loads(gzip.decompress((ROOT / 'public/data/rail/rail.json.gz').read_bytes()))
    def dec(arr):
        q = np.cumsum(np.array(arr[:len(arr) // 3 * 3], np.float64).reshape(-1, 3), 0) / 100
        return [px(x, z) for x, z, _ in q]
    for t in rail.get('tracks', []):
        pts = dec(t['p'])
        if len(pts) > 1:
            dd.line(pts, fill=1, width=int(round(5.0 / RES)), joint='curve')
    for pl in rail.get('platforms', []):
        for side in ('L', 'R'):
            if side in pl and len(pl[side]) >= 6:
                pts = dec(pl[side])
                dd.line(pts, fill=1, width=int(round(4.0 / RES)), joint='curve')
    # metro m1 / m2 and tram 5 where they run in the open (metro.json flags: 1 open air, 2 bridge)
    for line in json.loads((ROOT / 'public/data/metro/metro.json').read_text())['lines']:
        for t in line['tracks']:
            q, fl = t['pts'], t['flags']
            run = []
            for i in range(len(fl)):
                if fl[i] & 1 and not fl[i] & 2:
                    run.append(px(q[3 * i], q[3 * i + 1]))
                    continue
                if len(run) > 1:
                    dd.line(run, fill=1, width=int(round(5.0 / RES)), joint='curve')
                run = []
            if len(run) > 1:
                dd.line(run, fill=1, width=int(round(5.0 / RES)), joint='curve')
    built = built | np.asarray(drive_img, bool)
    excl_hard = np.asarray(ex_img, bool) | np.asarray(sq_img, bool) | np.asarray(bad_img, bool) | water_land_mask()
    excl = ndi.binary_dilation(excl_hard | np.asarray(pa_img, bool), iterations=1)  # 0.5 m margin: kerbs, wall feet

    # ---- where: the lawns of the ground cover (pipeline/cover, clean outlines). The runtime cuts the blades at the outline itself; this
    # grid only says which tiles have grass and how dense it stands: thin where crowns keep the light away
    print('classify...')
    cover = np.frombuffer((ROOT / 'data-raw/grass/cover.bin').read_bytes(), np.uint8).reshape(H, W)
    s = r + g + b + 1
    exg = (2 * g - r - b) / s
    exg_s = ndi.uniform_filter(exg, 3)
    canopy_s = ndi.uniform_filter((chm > 2.2).astype(np.float32), 9)
    dens = np.where(cover == 1, np.where(canopy_s > .6, .67, 1.), 0).astype(np.float32)
    # the outlines run on under the drawn ways (no gap at the kerb): nothing grows there. (What the map calls paved is weighed in pipeline/cover.)
    dens[ndi.binary_dilation(np.asarray(ex_img, bool), iterations=1) | np.asarray(kerb_img, bool) | np.asarray(pa_img, bool) | water_land_mask()] = 0

    # ---- blade length
    L = np.full(dens.shape, 0.11, np.float32)                 # private gardens, verges
    L[cls == LAWN] = 0.06
    L[cls == PARK] = 0.085
    L[cls == PITCH] = 0.04
    L[cls == ROUGH] = 0.32
    L[cls == WILD] = 0.30
    # unmown banks: steep slopes outside formal lawns grow long
    steep = np.clip((slope - 18) / 14, 0, 1)
    L = np.maximum(L, np.where(cls == LAWN, 0.06 + 0.08 * steep, 0.11 + 0.14 * steep))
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
    lid = ROOT / 'pipeline/trees/measured.json.gz'
    if lid.exists():
        from scipy.spatial import cKDTree
        t = np.array(json.loads(gzip.decompress(lid.read_bytes())), np.float64)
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
    hedges = drop_crown_edges(hedges, chm)
    ground = np.where(np.asarray(ex_img, bool) | np.asarray(pa_img, bool), 0, cover)           # as one sees it: the outlines run on under ways and houses
    hedges = off_fences(on_beds(drop_on_ways(hedges, built), ground), ground)
    from shapely import LineString, Point, Polygon, union_all
    by_hand = union_all([Polygon(g['area']).buffer(1) for g in json.loads((ROOT / 'pipeline/cover/gardens.json').read_text())['gardens']])
    hedges = [h for h in hedges if not by_hand.contains(Point((h[0] + h[2]) / 2, (h[1] + h[3]) / 2))]      # their hedges are measured (garden.py)
    drives = union_all([Polygon(q['p']).buffer(-.6) for q in json.loads((ROOT / 'pipeline/cover/drives.json').read_text())['pieces']])
    hedges = [h for h in hedges if LineString([h[:2], h[2:4]]).intersection(drives).length < .3 * math.hypot(h[2] - h[0], h[3] - h[1])]      # crowns over a street that goes on (one on its edge: on_beds)
    n = len(hedges); hedges = [h for h in hedges if bare_share(h) <= .75]; print('hedge segments on bare ground dropped', n - len(hedges))
    rows = [e for e in json.loads((ROOT / 'pipeline/props/edges.json').read_text())['lines'] if e['kind'] == 'hedge']      # (w19) clipped hedges measured by hand
    hedges = [h for h in hedges if all(LineString([h[:2], h[2:4]]).distance(LineString(e['p'])) > 1.0 for e in rows)]      # (all of them first: two rows may meet)
    hedges += [[*p, *q, e['h'], e['w']] for e in rows for p, q in zip(e['p'], e['p'][1:])]
    for w in UNDERPASSES:  # (w15) the planted strip on the slab over a stairwell's mouth, across its whole width
        if not w.get('hedge'):
            continue
        (ax, az), (bx, bz) = w['a'], w['b']
        L_ = math.hypot(bx - ax, bz - az); tx, tz = (bx - ax) / L_, (bz - az) / L_
        q = [(ax + tx * (w['cover'] + 0.3 + w['hedge'] / 2) - tz * v, az + tz * (w['cover'] + 0.3 + w['hedge'] / 2) + tx * v) for v in (-w['w'] / 2, 0, w['w'] / 2)]
        hedges += [[*q[k], *q[k + 1], 1.0, w['hedge']] for k in (0, 1)]

    # ---- 1 m output
    q4 = dens.reshape(3000, 2, 2500, 2)
    d1 = np.where((q4 > 0).sum(axis=(1, 3)) >= 2, q4.max(axis=(1, 3)), 0)   # half the square metre is lawn: the outline cuts the blades
    l1 = L.reshape(3000, 2, 2500, 2).mean(axis=(1, 3))
    # density: 4 levels at 1 m (bilinear at runtime smooths the steps); length: 8 levels at 2 m
    dq = np.round(np.clip(d1, 0, 1) * 3).astype(np.uint8)
    lq = np.round(np.clip(l1.reshape(1500, 2, 1250, 2).mean(axis=(1, 3)) / LEN_MAX, 0, 1) * 7).astype(np.uint8)
    lq[dq.reshape(1500, 2, 1250, 2).max(axis=(1, 3)) == 0] = 0
    d1, l1 = dq * 85.0, np.repeat(np.repeat(lq, 2, 0), 2, 1) * (255 / 7)   # debug overlays
    gz = gzip.compress(dq.tobytes() + lq.tobytes(), 9, mtime=0)
    (OUT / 'mask.bin.gz').write_bytes(gz)
    hq = np.array([[s[0] * 10, s[1] * 10, s[2] * 10, s[3] * 10] for s in hedges], np.float32).round().astype('<i2')
    hb = np.concatenate([hq.view(np.uint8).reshape(-1, 8),
                         np.array([[round(s[4] * 50), round(s[5] * 100)] for s in hedges], np.uint8)], 1).tobytes()
    (OUT / 'hedges.bin.gz').write_bytes(gzip.compress(hb, 9, mtime=0))
    # what the game loads: 4 m cells (one column more, so that both grids halve), the densest and longest grass in each
    d4 = np.pad(dq, ((0, 0), (0, 4))).reshape(750, 4, 626, 4).max(axis=(1, 3))
    lp = np.pad(lq, ((0, 0), (0, 2))).astype(np.float32).reshape(375, 4, 313, 4)
    l8 = np.round(lp.sum(axis=(1, 3)) / np.maximum((lp > 0).sum(axis=(1, 3)), 1)).astype(np.uint8)
    tz = gzip.compress(d4.tobytes() + l8.tobytes(), 9, mtime=0)
    (OUT / 'tiles.bin.gz').write_bytes(tz)
    sys.path.insert(0, str(ROOT / 'pipeline/cover'))
    from garden import plants
    gb = b''.join(struct.pack('<4h3B', *(round(v * 10) for v in p[:4]), round(p[4] * 50), min(255, round(p[5] * 100)), p[6] + 1) for p in plants())
    (OUT / 'gardens.bin.gz').write_bytes(gzip.compress(gb, 9, mtime=0))
    meta = {
        'gardens': 'gardens.bin.gz', 'gardenPlants': len(gb) // 11, 'gardenFormat': '11 B: a hedge record, then u8 kind (1 box, 2 rose, 3 shrub, 4 dome, 5 flowers, 6 perennials, 7 pale grasses)',
        'tiles': {'mask': 'tiles.bin.gz', 'cols': 626, 'rows': 750, 'res': 4.0, 'x0': -1250, 'z0': -1500, 'lengthMax': LEN_MAX, 'bytes': len(tz)},      # loaded by the game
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

# trees layer (public/data/trees/trees.bin.gz): crown bottom / height per species (src/world/trees/format.js CROWN_BASE)
CROWN_BASE = [0.4, 0.2, 0.22, 0.24, 0.3, 0.08, 0.1, 0.52, 0.18, 0.36, 0.04]

def load_trees():
    a = columns(ROOT / 'public/data/trees/trees.bin.gz')
    xz = a[:, :4].copy().view('<i2').astype(np.float64) / 10
    h = a[:, 4] / 4.0
    cb = np.where(a[:, 11] > 0, a[:, 11] / 100, np.array(CROWN_BASE)[np.minimum(a[:, 6], 10)])
    return xz, h, a[:, 5] / 10.0 * 1.1, h * cb - np.where(a[:, 11] > 0, 0, 0.9)  # xz, top, crownR, crownBase (format.js)

def seg_dist(px, pz, s):
    ax, az, bx, bz = s[:4]
    dx, dz = bx - ax, bz - az
    t = np.clip(((px - ax) * dx + (pz - az) * dz) / max(dx * dx + dz * dz, 1e-6), 0, 1)
    return np.hypot(px - ax - t * dx, pz - az - t * dz)

def drop_crown_edges(hedges, chm):
    """The low skirts of tree crowns pass the hedge test (green, 0.7-2.8 m, elongated). Two checks:
    (1) the trees layer's colliders: inside a crown's footprint (crownR) whose bottom (crownBase) hangs at
        hedge height -> crown skirt, not a hedge (a real hedge under a high crown stays);
    (2) LiDAR: a trimmed hedge stands free; a crown edge rises into taller canopy right beside it. Drop when
        > 45 % of a 1.2 m band around the segment is canopy at least 1.5 m above the 'hedge' top."""
    from scipy.spatial import cKDTree
    txz, top, cr, cb = load_trees()
    kd = cKDTree(txz)
    keep, drop = [], []
    why = {'collider': 0, 'lidar': 0}
    for sgm in hedges:
        h, w = sgm[4], sgm[5]
        mx_, mz_ = (sgm[0] + sgm[2]) / 2, (sgm[1] + sgm[3]) / 2
        bad = None
        for k in kd.query_ball_point([mx_, mz_], 30):
            d = seg_dist(txz[k, 0], txz[k, 1], sgm)
            if d < cr[k] + w / 2 - 0.3 and cb[k] < h + 0.3:
                bad = 'collider'; break
        if bad is None:
            # band w/2 .. w/2 + 1.2 m around the axis (0.5 m grid)
            x0, x1 = min(sgm[0], sgm[2]) - w / 2 - 1.5, max(sgm[0], sgm[2]) + w / 2 + 1.5
            z0, z1 = min(sgm[1], sgm[3]) - w / 2 - 1.5, max(sgm[1], sgm[3]) + w / 2 + 1.5
            i0, i1 = int((x0 + 1250) / RES), int((x1 + 1250) / RES) + 1
            j0, j1 = int((z0 + 1500) / RES), int((z1 + 1500) / RES) + 1
            if i0 >= 0 and j0 >= 0 and i1 < W and j1 < H:
                jj, ii = np.mgrid[j0:j1, i0:i1]
                d = seg_dist((ii + 0.5) * RES - 1250, (jj + 0.5) * RES - 1500, sgm)
                band = (d > w / 2) & (d < w / 2 + 1.2)
                if band.sum() and (chm[j0:j1, i0:i1][band] > max(3.0, h + 1.5)).mean() > 0.45:
                    bad = 'lidar'
        if bad:
            why[bad] += 1; drop.append(sgm)
        else:
            keep.append(sgm)
    print('crown-edge "hedges" dropped', len(drop), why)
    rep = ROOT / 'reports/grass/pipeline'
    rep.mkdir(parents=True, exist_ok=True)
    (rep / 'crown-edges.json').write_text(json.dumps([[round(v, 1) for v in s] for s in drop]))
    return keep

def drop_on_ways(hedges, built):
    """A hedge never stands on a carriageway, footway, square or building (visual QA gare-13: Avenue
    Eglantine). The LiDAR blob is often wider than the hedge (overhanging leaves, parked cars): trim the
    segment's width until its footprint (+ the leaves' ~0.3 m overhang) is clear of the ways; drop it if even
    a 0.6 m hedge would touch them."""
    keep, n_drop, n_trim = [], 0, 0
    for sgm in hedges:
        x0, x1 = min(sgm[0], sgm[2]) - 2.5, max(sgm[0], sgm[2]) + 2.5
        z0, z1 = min(sgm[1], sgm[3]) - 2.5, max(sgm[1], sgm[3]) + 2.5
        i0, i1 = max(0, int((x0 + 1250) / RES)), min(W, int((x1 + 1250) / RES) + 1)
        j0, j1 = max(0, int((z0 + 1500) / RES)), min(H, int((z1 + 1500) / RES) + 1)
        jj, ii = np.mgrid[j0:j1, i0:i1]
        d = seg_dist((ii + 0.5) * RES - 1250, (jj + 0.5) * RES - 1500, sgm)
        b = built[j0:j1, i0:i1]
        clear = float(d[b].min()) if b.any() else 9.0                  # m from the axis to the nearest way pixel
        w = min(sgm[5], 2 * (clear - 0.3 - RES / 2))
        if w < 0.6:
            n_drop += 1; continue
        if w < sgm[5]:
            n_trim += 1; sgm = sgm[:5] + [w]
        keep.append(sgm)
    print('hedges on ways: dropped', n_drop, 'narrowed', n_trim)
    return keep

def fence_lines():
    """[(ax, az, bx, bz)] of the walls and fences of the props layer and of the retaining walls."""
    out = []
    props = json.loads((ROOT / 'public/data/props/props.json').read_text())
    for row in props['walls'] + props['fences']:
        p = np.array(row[1:len(row) // 2 * 2 + 1], float).reshape(-1, 2) / 10
        out += [(*a, *b) for a, b in zip(p[:-1], p[1:])]
    for w in json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls']:
        if w['k'] == 'osm':
            p = np.array(w['p'], float).reshape(-1, 4)[:, :2]      # x, z, foot, top (`b` is one number where a stair cut the wall)
            out += [(*a, *b) for a, b in zip(p[:-1], p[1:])]
    return np.array(out)

def fence_gap(s, F):
    """Least distance between hedge axis s and the fence lines near it, and the push (x, z) that leads away from the nearest one."""
    t = np.linspace(0, 1, 7)
    x, z = s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t
    d = F[:, 2:] - F[:, :2]
    u = np.clip(((x[:, None] - F[:, 0]) * d[:, 0] + (z[:, None] - F[:, 1]) * d[:, 1]) / np.maximum((d ** 2).sum(1), 1e-6), 0, 1)
    ex, ez = x[:, None] - F[:, 0] - u * d[:, 0], z[:, None] - F[:, 1] - u * d[:, 1]
    D = np.hypot(ex, ez); i, k = np.unravel_index(D.argmin(), D.shape)
    return D[i, k], d[k] / max(np.hypot(*d[k]), 1e-6), (ex.mean(0)[k], ez.mean(0)[k])

def on_way(s, cover):
    """The share of a hedge's footprint over ground that is not seen (cover 0): a drawn way, a house, water."""
    t, L = np.linspace(0, 1, 9), math.hypot(s[2] - s[0], s[3] - s[1]) or 1.
    o = np.array([-.5, -.25, 0, .25, .5])[:, None] * s[5]
    x, z = s[0] + (s[2] - s[0]) * t - (s[3] - s[1]) / L * o, s[1] + (s[3] - s[1]) * t + (s[2] - s[0]) / L * o
    return (cover[np.clip(((z + 1500) / RES).astype(int), 0, H - 1), np.clip(((x + 1250) / RES).astype(int), 0, W - 1)] == 0).mean()

_bare = []


def bare_share(h):
    """(w19) How much of the ground under a hedge the laser of 2025 saw bare (pipeline/trees/bare.py, as bare.mjs reads it)."""
    if not _bare:
        _bare.append(np.unpackbits(np.frombuffer(gzip.decompress((ROOT / 'pipeline/trees/bare.bin.gz').read_bytes()), np.uint8)).reshape(6000, 5000))
    l = math.hypot(h[2] - h[0], h[3] - h[1]) or .01; ux, uz = (h[2] - h[0]) / l, (h[3] - h[1]) / l
    u, v = np.meshgrid(np.linspace(0, l, max(3, math.ceil(l / .25) + 1)), np.linspace(-h[5] / 2, h[5] / 2, max(3, math.ceil(h[5] / .25) + 1)))
    i = np.floor((h[0] + ux * u - uz * v + 1250) * 2).astype(int); j = np.floor((h[1] + uz * u + ux * v + 1500) * 2).astype(int)
    return float(np.where((i >= 0) & (j >= 0) & (i < 5000) & (j < 6000), _bare[0][np.clip(j, 0, 5999), np.clip(i, 0, 4999)], 0).mean())


def on_beds(hedges, cover):
    """(w19) A hedge that stands for the most part on paving, asphalt or gravel moves sideways onto the bed or lawn beside it, up to 1.5 m.
    Without one it stays: the laser saw it there (tubs, slits in a yard)."""
    t, keep, n = np.linspace(.05, .95, 7), [], dict(hard=0, moved=0)
    def soft(s, m):
        L = math.hypot(s[2] - s[0], s[3] - s[1]) or 1.; nx, nz = -(s[3] - s[1]) / L, (s[2] - s[0]) / L
        o = m + np.array([-.4, 0, .4])[:, None] * s[5]
        x, z = s[0] + (s[2] - s[0]) * t + nx * o, s[1] + (s[3] - s[1]) * t + nz * o
        c = cover[np.clip(((z + 1500) / RES).astype(int), 0, H - 1), np.clip(((x + 1250) / RES).astype(int), 0, W - 1)]
        return np.isin(c, (1, 2, 4)).mean(), (nx * m, nz * m)
    for s in hedges:
        if soft(s, 0)[0] < .5:
            n['hard'] += 1
            for m in sorted(np.arange(-1.5, 1.51, .25), key=abs):
                share, (dx, dz) = soft(s, m)
                q = [s[0] + dx, s[1] + dz, s[2] + dx, s[3] + dz, *s[4:]]
                if share > .8 and on_way(q, cover) < .05:
                    s = q; n['moved'] += 1; break
        keep.append(s)
    print('hedges on hard ground', n)
    return keep

def off_fences(hedges, cover):
    """(w19) A hedge stands beside a fence, a railing or a wall, never in it: the map draws both on the edge of the bed. It moves to the
    side its bed is on (ground cover: planted, lawn or earth), or gets narrower; where neither helps it goes."""
    F, keep, n = fence_lines(), [], dict(moved=0, narrower=0, dropped=0)
    soft = lambda x, z: cover[min(max(int((z + 1500) / RES), 0), H - 1), min(max(int((x + 1250) / RES), 0), W - 1)] in (1, 2, 4)
    mid = np.c_[(F[:, 0] + F[:, 2]) / 2, (F[:, 1] + F[:, 3]) / 2]; half = np.hypot(F[:, 2] - F[:, 0], F[:, 3] - F[:, 1]) / 2
    for s in hedges:
        near = np.hypot(mid[:, 0] - (s[0] + s[2]) / 2, mid[:, 1] - (s[1] + s[3]) / 2) < half + 5
        need = lambda w: w / 2 + .3                            # leaves hang out by a hand
        if not near.any() or fence_gap(s, F[near])[0] >= need(s[5]):
            keep.append(s); continue
        ok = None
        for w in (s[5], max(.6, s[5] * .75), .6):
            gap, along, away = fence_gap(s, F[near])
            nx, nz = -along[1], along[0]
            mx, mz = (s[0] + s[2]) / 2, (s[1] + s[3]) / 2
            bed = [sum(soft(mx + e * nx * m, mz + e * nz * m) for m in (.5, .9, 1.3, 1.7)) for e in (1, -1)]
            order = (1, -1) if (bed[0], away[0] * nx + away[1] * nz) >= (bed[1], 0) else (-1, 1)
            for e in order:
                for m in np.arange(0, 2.01, .25):
                    q = [s[0] + e * nx * m, s[1] + e * nz * m, s[2] + e * nx * m, s[3] + e * nz * m, s[4], w]
                    if fence_gap(q, F[near])[0] >= need(w) and soft((q[0] + q[2]) / 2, (q[1] + q[3]) / 2) and on_way(q, cover) <= max(.05, on_way(s, cover)):
                        ok = q; break
                if ok: break
            if ok: break
        if ok:
            keep.append(ok); n['moved'] += 1; n['narrower'] += ok[5] < s[5]
        else:
            n['dropped'] += 1
    print('hedges on fences and walls', n)
    return keep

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
                         'cathedral': (80, -880), 'elysee': (-20, 440), 'navigation': (-380, 800)}.items():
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
        ce = rep / 'crown-edges.json'
        for s in (json.loads(ce.read_text()) if ce.exists() else []):   # dropped crown edges: red
            u0, v0 = (s[0] - (x - 150)) * 2, (s[1] - (z - 150)) * 2
            u1, v1 = (s[2] - (x - 150)) * 2, (s[3] - (z - 150)) * 2
            if 0 <= u0 < 600 and 0 <= v0 < 600:
                dr.line([u0, v0, u1, v1], fill=(255, 40, 0), width=2)
        im.save(rep / f'mask_{name}.png')

if __name__ == '__main__':
    main()
