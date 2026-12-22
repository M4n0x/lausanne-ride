"""Detect moored boats in the SWISSIMAGE orthophoto (0.25 m/px) over the water mask.
   .venv/bin/python pipeline/boats/detect.py   → data-raw/boats/detected.json + reports/boats/pipeline/*.png
Each boat: {x, z, len, beam, heading (bow direction, rad cw from north), rgb (mean cover/hull colour),
blue (share of blue cover pixels), asym (bow/stern width asymmetry, + = confident)}."""
import os, sys, json, gzip, math
import numpy as np
from scipy import ndimage as ndi
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from ortho import crop
from rows import detect_row

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MPP = 0.25
# harbour boxes (local x0, z0, x1, z1) inside the orthophoto (|x| ≤ 1250)
AREAS = {
    'port-ouchy': (-1010, 690, -700, 920),
    'cgn': (-700, 890, -470, 1100),
    'vieux-port': (-480, 800, -300, 1000),
    'bellerive': (-1250, 560, -1010, 760),
    'east': (-300, 600, 1250, 1150),
}

def water_sd():
    m = json.load(open(f'{ROOT}/public/data/water/meta.json'))
    sd = (np.frombuffer(gzip.open(f'{ROOT}/public/data/water/mask.bin.gz').read(), np.uint8)
          .reshape(m['rows'], m['cols']).astype(np.float32) - m['encoding']['offset']) / m['encoding']['scale']
    return m, sd

def piers():
    from_osm = json.load(open(f'{ROOT}/data-raw/boats/osm_harbour.json'))
    return [p['pts'] for p in from_osm['piers']]

def seg_dist(X, Z, a, b):
    ax, az = a; bx, bz = b
    dx, dz = bx - ax, bz - az
    L2 = dx * dx + dz * dz or 1e-9
    t = np.clip(((X - ax) * dx + (Z - az) * dz) / L2, 0, 1)
    return np.hypot(X - ax - t * dx, Z - az - t * dz)

def boat_mask(box, meta, sd, pier_lines):
    x0, z0, x1, z1 = box
    img = crop(x0, z0, x1, z1, MPP)
    im = np.asarray(img).astype(np.float32)
    H, W, _ = im.shape
    zz, xx = np.mgrid[0:H, 0:W]
    X = x0 + (xx + .5) * MPP; Z = z0 + (zz + .5) * MPP
    ci = np.clip(np.round((X - meta['x0']) / meta['res']).astype(int), 0, meta['cols'] - 1)
    ri = np.clip(np.round((Z - meta['z0']) / meta['res']).astype(int), 0, meta['rows'] - 1)
    water = sd[ri, ci] > -0.5
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    L = im.mean(2)
    blue = (b > r + 28) & (b > 85) & (b > g + 12)
    boat = ((L > 118) | blue) & water
    near_pier = np.zeros_like(boat)
    for pts in pier_lines:
        for a, c in zip(pts[:-1], pts[1:]):
            if max(a[0], c[0]) < x0 - 5 or min(a[0], c[0]) > x1 + 5 or max(a[1], c[1]) < z0 - 5 or min(a[1], c[1]) > z1 + 5:
                continue
            near_pier |= seg_dist(X, Z, a, c) < 1.7
    boat &= ~near_pier
    boat = ndi.binary_opening(boat, iterations=1)
    boat = ndi.binary_fill_holes(boat)
    return img, im, X, Z, boat, blue

def detect(name, box, meta, sd, pier_lines):
    img, im, X, Z, boat, blue = boat_mask(box, meta, sd, pier_lines)
    # split touching boats: seeds from the distance transform (watershed-lite)
    dist = ndi.distance_transform_edt(boat)
    seeds = dist > 2.2  # ≥ 0.55 m from the edge
    lab_seed, n_seed = ndi.label(seeds)
    # grow seeds back over the boat mask (nearest seed)
    _, (iz, ix) = ndi.distance_transform_edt(lab_seed == 0, return_indices=True)
    lab = np.where(boat, lab_seed[iz, ix], 0)
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None: continue
        mk = lab[sl] == i
        n = mk.sum()
        area = n * MPP * MPP
        if area < 5 or area > 70: continue
        vz, vx = np.nonzero(mk)
        px = X[sl][mk]; pz = Z[sl][mk]
        cx, cz = px.mean(), pz.mean()
        cov = np.cov(np.vstack([px - cx, pz - cz]))
        ev, evec = np.linalg.eigh(cov)
        ax = evec[:, 1]  # major axis
        u = (px - cx) * ax[0] + (pz - cz) * ax[1]
        v = -(px - cx) * ax[1] + (pz - cz) * ax[0]
        length = np.percentile(u, 99.5) - np.percentile(u, 0.5) + MPP
        beam = np.percentile(v, 99) - np.percentile(v, 1) + MPP
        if not (4.0 <= length <= 16 and 1.4 <= beam <= 5.2 and length / beam >= 1.7): continue
        if area / (length * beam) < 0.5: continue
        # bow = the narrower end: compare width near each end (outer 25 %)
        lo, hi = np.percentile(u, 0.5), np.percentile(u, 99.5)
        def width(sel):
            if sel.sum() < 4: return 0
            return np.percentile(v[sel], 95) - np.percentile(v[sel], 5)
        wA = width(u < lo + 0.22 * (hi - lo)); wB = width(u > hi - 0.22 * (hi - lo))
        # heading of +ax
        hd = math.atan2(ax[0], -ax[1])
        if wB < wA: bow = hd
        else: bow = hd + math.pi
        asym = abs(wA - wB) / max(beam, 1e-3)
        cols = im[sl][mk]
        out.append({
            'x': round(float(cx) + (lo + hi) / 2 * float(ax[0]), 2) if False else round(float(cx), 2),
            'z': round(float(cz), 2), 'len': round(float(length), 2), 'beam': round(float(beam), 2),
            'heading': round(math.atan2(math.sin(bow), math.cos(bow)), 3), 'asym': round(float(asym), 2),
            'rgb': [int(c) for c in np.median(cols, 0)], 'blue': round(float(blue[sl][mk].mean()), 2),
            'area': name,
        })
    return img, out

def osm_pier(ref):
    for p in json.load(open(f'{ROOT}/data-raw/boats/osm_harbour.json'))['piers']:
        if p.get('ref') == ref: return p['pts']
    raise KeyError(ref)

# Dense rows (Port d'Ouchy). Pontoons from OSM; breakwater / quay lines traced on the orthophoto.
ROW_AREA = (-1000, 700, -560, 1000)
def rows():
    r = []
    for ref in 'LKIH':
        pts = osm_pier(ref)
        r.append({'id': f'pier-{ref}-w', 'pts': pts, 'side': 1, 'd0': 1.4, 'depth': 14})
        r.append({'id': f'pier-{ref}-e', 'pts': pts, 'side': -1, 'd0': 1.4, 'depth': 14})
    # roots of the boats (walkway / quay edge), traced on the orthophoto
    r.append({'id': 'breakwater', 'side': -1, 'd0': 0.0, 'depth': 15, 'pts': [
        (-957, 832), (-947.5, 850), (-935, 866.3), (-917.5, 882.5), (-900, 893.8), (-885, 903.8), (-865, 912.5),
        (-845, 917.5), (-815, 922.5), (-785, 923.8), (-755, 926.3), (-732.5, 932)]})
    r.append({'id': 'east-quay', 'side': 1, 'd0': 0.0, 'depth': 14, 'maxAngle': 60, 'pts': [
        (-792.5, 741), (-773.8, 762.5), (-750, 783.8), (-727.5, 800), (-705, 817.5), (-685, 838.8), (-667.5, 857.5), (-657.5, 865)]})
    r.append({'id': 'cgn-west', 'side': 1, 'd0': 0.0, 'depth': 12, 'pts': [(-639.5, 900), (-651, 972)]})
    return r

def draw(img, box, boats):
    dr = ImageDraw.Draw(img)
    x0, z0 = box[0], box[1]
    for b in boats:
        hx, hz = math.sin(b['heading']), -math.cos(b['heading'])
        L2, B2 = b['len'] / 2, b['beam'] / 2
        pts = [(b['x'] + hx * s * L2 - hz * t * B2, b['z'] + hz * s * L2 + hx * t * B2) for s, t in ((1, 0), (-1, 1), (-1, -1))]
        dr.polygon([((p[0] - x0) / MPP, (p[1] - z0) / MPP) for p in pts], outline=(255, 0, 0) if b['asym'] > 0.12 else (255, 220, 0))

def main():
    meta, sd = water_sd()
    pl = piers()
    os.makedirs(f'{ROOT}/reports/boats/pipeline', exist_ok=True)
    img, im, X, Z, mask, blue = boat_mask(ROW_AREA, meta, sd, pl)
    rb = []
    def sd_at(x, z):
        c = int(round((x - meta['x0']) / meta['res'])); r = int(round((z - meta['z0']) / meta['res']))
        return float(sd[min(max(r, 0), meta['rows'] - 1), min(max(c, 0), meta['cols'] - 1)])
    for row in rows():
        if row.get('snap'):
            # move each vertex along the row normal onto the shoreline (water mask sd = 0)
            pts = row['pts']; new = []
            for i, (x, z) in enumerate(pts):
                a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
                tx, tz = b[0] - a[0], b[1] - a[1]; L = math.hypot(tx, tz); tx /= L; tz /= L
                nx, nz = -tz * row['side'], tx * row['side']
                best = None
                for k in range(-60, 61):
                    d = k * 0.25
                    if sd_at(x + nx * d, z + nz * d) > 0.25 and sd_at(x + nx * (d - 0.25), z + nz * (d - 0.25)) <= 0.25:
                        if best is None or abs(d) < abs(best): best = d
                new.append((x + nx * (best or 0), z + nz * (best or 0)))
            row['pts'] = new
        bs = detect_row(row, mask, im, blue, ROW_AREA[:2], MPP)
        conf = [b for b in bs if b['asym'] > 0.12]
        out_share = (sum(b['bowOut'] for b in conf) / len(conf)) if conf else 0.5
        # moorings are uniform along a row: apply the row's majority (confident boats only)
        for b in bs:
            if (out_share >= 0.5) != b['bowOut']:
                b['heading'] = round(math.atan2(math.sin(b['heading'] + math.pi), math.cos(b['heading'] + math.pi)), 3)
                b['bowOut'] = out_share >= 0.5
        print(row['id'], len(bs), 'confident', len(conf), 'bowOut share', round(out_share, 2))
        rb += bs
    allb = list(rb)
    for name, box in AREAS.items():
        im2, boats = detect(name, box, meta, sd, pl)
        boats = [b for b in boats if min([math.hypot(b['x'] - r['x'], b['z'] - r['z']) for r in rb] + [99]) > 4]
        allb += boats
        print(name, len(boats))
        draw(im2, box, boats)
        im2.save(f'{ROOT}/reports/boats/pipeline/detect-{name}.png')
    draw(img, ROW_AREA, rb)
    img.save(f'{ROOT}/reports/boats/pipeline/detect-rows.png')
    os.makedirs(f'{ROOT}/data-raw/boats', exist_ok=True)
    json.dump({'source': 'SWISSIMAGE (c) swisstopo, detected by pipeline/boats/detect.py', 'boats': allb},
              open(f'{ROOT}/data-raw/boats/detected.json', 'w'))
    print('total', len(allb))

if __name__ == '__main__':
    main()
