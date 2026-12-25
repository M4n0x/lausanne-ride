#!/usr/bin/env python3
"""The class of the ground, 0.25 m cells -> COVER_WORK/label.u8 (0 = nothing to see there: under a street or house, water, court)

    COVER_WORK=<folder> .venv/bin/python pipeline/cover/label.py [cells|clean|all]

cells: what photo, laser, map and neighbourhood say, 250 m squares side by side.  clean: no scraps, no slivers, whole map.
"""
import json, os, pathlib, sys
import numpy as np
from multiprocessing import Pool
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from known import CODES                                        # noqa: E402
from train import OPEN, UNDER, features, predict               # noqa: E402

WORK = os.environ.get('COVER_WORK', '')
RES, W, H, T, E = .25, 10000, 12000, 1000, 60
NONE, GRASS, BED, LOOSE, SOIL, ASPHALT, PAVING = range(7)
MIN_AREA = {GRASS: 6., BED: 2.5, LOOSE: 8., SOIL: 10., ASPHALT: 10., PAVING: 12.}      # m2: smaller ones join their neighbour
mm = lambda n, mode='r': np.memmap(f'{WORK}/{n}.u8', np.uint8, mode, shape=(H, W))
G = lambda a, m: ndi.gaussian_filter(a.astype(np.float32), m / RES)
# what the map's areas make likelier: (grass, loose, hard), natural logarithms
PRIOR = {'grass': (1.6, -.4, -.8), 'park': (.8, .1, -.4), 'garden': (.9, 0, -.3), 'rough': (1., .2, -.8), 'wood': (.6, .3, -1.6), 'bed': (.5, .5, -1.),
         'loose': (-1., 2.6, -.5), 'asphalt': (-1.2, -.8, 1.4), 'paving': (-1.2, -.5, 1.8), 'play': (0, .8, .2), 'pitch': (2.5, -.5, -1.), 'site': (-.5, 1.2, 0)}


def promenade(a0, a1, b0, b1, reach=8.):
    """Within some metres of a pedestrian street: a square that is mapped as a line only (Place Chauderon)."""
    img = Image.new('L', (b1 - b0, a1 - a0)); d = ImageDraw.Draw(img); q = lambda x, z: ((x + 1250) / RES - b0, (z + 1500) / RES - a0); m = reach / RES
    for w in json.loads((HERE.parents[1] / 'public/data/roads/roads.json').read_text())['ways']:
        if w['kind'] == 'pedestrian' and not (w.get('area') or w.get('tunnel') or w.get('bridge') or w.get('indoor')):
            p = [q(*v) for v in zip(w['pts'][::2], w['pts'][1::2])]
            d.line(p, fill=1, width=int(2 * m))
            for u, v in p: d.ellipse([u - m, v - m, u + m, v + m], fill=1)
    return np.asarray(img, bool)


def cells(k):
    M = json.loads((HERE / 'weights.json').read_text())
    a, b = k // (W // T) * T, k % (W // T) * T
    a0, a1, b0, b1 = max(a - E, 0), min(a + T + E, H), max(b - E, 0), min(b + T + E, W)
    get = lambda n: np.array(mm(n)[a0:a1, b0:b1]).astype(np.float32)
    osm, drawn, square, built, wet = (np.array(mm(n)[a0:a1, b0:b1]) for n in ('osm', 'drawn', 'square', 'built', 'wet'))
    off = (drawn > 0) | (built > 0) | (wet > 0) | np.isin(osm, [CODES['sport'], CODES['pool']])
    F, top, seen = features(get)
    three = lambda P: np.log(np.stack([P[..., 0], P[..., 1], P[..., 2] + P[..., 3]], -1) + 1e-3)
    po, pu = predict(M['open'], np.stack([F[n] for n in OPEN], -1)), predict(M['under'], np.stack([F[n] for n in UNDER], -1))
    tall = top > 1.8
    lum = np.exp(F['lum']) / 3
    wo = np.clip(seen * 1.4, 0, 1) * ~tall * np.clip((lum - 28) / 45, .25, 1)       # the photo: not under crowns, little in deep shade
    wu = np.where(tall, .4, .15)
    on = (~off).astype(np.float32)
    L = three(po) * wo[..., None] + three(pu) * wu[..., None]
    L[tall, 2] -= 1.1; L[tall & (osm > 0) & (osm < 6), 2] -= .7                     # a crown dims the laser: that looks like asphalt
    # what holds under a crown and in deep shade: a crown only takes light away, so bright ground is lawn; asphalt is never rough
    ii, ro = G(get('int'), .6), G(get('rough'), .9)
    sure = np.clip((ii - 200) / 20, 0, 1) * (1 - wo); bumpy = np.clip((ro - 24) / 14, 0, 1) * (1 - wo * .7)
    L += sure[..., None] * np.array([2.6, -.6, -2.2], np.float32) + bumpy[..., None] * np.array([.5, .2, -2.2], np.float32)
    # green is alive: no asphalt, no gravel. (Shade turns the photo blue: there the lack of green says as much.)
    r, g, b_ = (G(get(c), .4) for c in 'rgb'); s = r + g + b_ + 6
    green, warm = (2 * g - r - b_) / s, (r - b_) / s
    alive = np.clip((green - .014) / .022, -1, 1) * np.where(tall, 0., 1.) * np.where((osm == CODES['wood']) & (green < .014), .2, 1.)
    L += alive[..., None] * np.array([1.9, -1.1, -1.9], np.float32)
    conf = np.clip(np.maximum(wo, .06) + .5 * np.abs(alive) + .6 * np.maximum(sure, bumpy * .5), 0, 1) * on
    out = np.zeros(L.shape, np.float32)
    for c in range(3):                                          # the cell and its half metre; what is unsure asks further round
        n1, w1 = G(L[..., c] * on, .45), G(on, .45) + 1e-3
        n5, w5 = G(L[..., c] * conf, 4.), G(conf, 4.) + 1e-3
        out[..., c] = n1 / w1 + np.clip(.75 - conf, 0, .75) * 3. * n5 / w5
    for name, p in PRIOR.items():
        m = osm == CODES[name]
        if m.any():
            out[m] += np.array(p, np.float32)
    out[(osm == 0) & (square == 0), 1] -= .7                      # a yard is paved more often than gravelled
    out[square > 0] += np.array([-1., 0, .9], np.float32)
    best = out.argmax(-1)
    lab = np.array([GRASS, LOOSE, ASPHALT], np.uint8)[best]
    crown = G(tall & (top > 2.5), 2.5)
    # the floor of a wood, and beds under trees: no lawn, no gravel
    wood = osm == CODES['wood']
    open_ = (~tall & ~off).astype(np.float32); lawn = G((lab == GRASS) * open_, 5.) / (G(open_, 5.) + .04)      # a tree on a lawn stands on the lawn
    lab[((crown > .72) & (lawn < .5) & ~np.isin(osm, [CODES[n] for n in ('grass', 'park', 'pitch', 'loose')]) | (wood & (crown > .35))) & (lab != ASPHALT)] = SOIL
    # the green of a crown says nothing about a paved place: its paving or gravel runs on under the trees, unless the laser sees lawn there (bright)
    # or the open ground round them is lawn (w19: Place Chauderon, the esplanades)
    stone = G(open_ * (lab == LOOSE), 5.), G(open_ * (lab == ASPHALT), 5.)
    under = (crown > .3) & np.isin(lab, (GRASS, SOIL)) & (ii < 175) & (ro < 32) & (square > 0) & (lawn < .6)
    # ... or the laser reads the same there as on the ways under the same crowns: as dim, as even
    way = (tall & (top > 2.5) & (drawn > 0) & (built == 0)).astype(np.float32); here = (tall & (top > 2.5) & ~off).astype(np.float32)
    ww, hw = G(way, 8.), G(here, .9) + 1e-3; ways = G(way * get('int'), 8.) / (ww + 1e-3); flat = G(here * get('rough'), .9) / hw
    maybe = (crown > .3) & (ww > .03) & np.isin(lab, (GRASS, SOIL)) & ~np.isin(osm, (CODES['grass'], CODES['wood'], CODES['pitch']))
    dim = G(here * get('int'), .9) / hw / (ways + 1e-3)
    under |= maybe & (dim < 1.1) & (flat < np.where(square > 0, 20, 17))
    under |= maybe & (dim < 1.3) & (flat < 24) & (G(under | (lab == LOOSE) | (lab == ASPHALT), 1.5) > .5)          # scraps between
    under |= maybe & (dim < 1.25) & (flat < 40) & promenade(a0, a1, b0, b1)
    lab[under] = np.where(stone[0] > stone[1], LOOSE, ASPHALT)[under]
    # bare earth is brown, gravel is pale
    lab[(lab == LOOSE) & (G(warm, .8) > .085) & (G(green, .8) < .05) & ~np.isin(osm, [CODES['loose'], CODES['play']]) & ~tall] = SOIL
    floor = (lab == LOOSE) & (G(tall, 1.5) > .5) & (ro > 17) & ~np.isin(osm, [CODES['loose'], CODES['play']]) & (square == 0)
    lab[floor] = np.where(np.isin(osm, (CODES['grass'], CODES['park'])), GRASS, SOIL)[floor]         # a park's trees stand on its lawn
    # low planting: knee to chest high, green or in the middle of green ground
    h = np.array(mm('top')[a0:a1, b0:b1]).astype(np.float32) / 10
    near = G(lab == GRASS, 2.)
    h -= np.minimum(ndi.grey_opening(ndi.minimum_filter(h, 5), 33), .9)       # over what lies round it: a raised lawn is no planting
    plant = (h > .3) & (h < 1.9) & ((green > .035) | (near > .45)) & ((green > .015) | (get('std') > 48)) & ~off & (ndi.maximum_filter(h, 9) < 2.6)
    lab[G(plant, .4) > .5] = BED
    # hard ground: paving where the map says so or where it is pale and even over some metres
    pale = G((po[..., 3] + .3 * po[..., 1]) * on * ~tall, 3.) / (G(on * ~tall, 3.) + .02)
    hard = lab == ASPHALT
    lab[hard & ((osm == CODES['paving']) | (pale > .36) & (osm != CODES['asphalt']))] = PAVING
    lab[off] = NONE
    f = mm('label0', 'r+')
    f[a:a + T, b:b + T] = lab[a - a0:a - a0 + T, b - b0:b - b0 + T]
    return k


def majority(lab, off, size):
    """Every cell takes the class most of its surroundings have: no single cells, no one-cell fingers."""
    best, out = np.zeros(lab.shape, np.float32), lab.copy()
    for c in range(1, 7):
        v = ndi.uniform_filter((lab == c).astype(np.float32), size)
        m = v > best
        best[m], out[m] = v[m], c
    out[off] = NONE
    return out


def rims(lab, off):
    """Where green meets asphalt the photo mixes both and looks like gravel: strips under 1.25 m of these classes go, also along a drawn edge."""
    gone = np.zeros(lab.shape, bool)
    for c in (LOOSE, SOIL, PAVING, ASPHALT):
        m = lab == c
        gone |= m & ~ndi.binary_dilation(ndi.binary_erosion(m, np.ones((5, 5))), np.ones((7, 7)))
    return fill(lab, gone, off)


def fill(lab, gone, off):
    i = ndi.distance_transform_edt(gone | off, return_distances=False, return_indices=True)
    return np.where(off, NONE, np.where(gone, lab[i[0], i[1]], lab))


def clean(lab):
    off = lab == NONE
    lab = rims(majority(lab, off, 3), off)
    for turn in range(2):
        gone = np.zeros(lab.shape, bool)
        for c, least in MIN_AREA.items():
            m = lab == c
            # nothing thinner than half a metre: what an opening takes away, unless it lies along a drawn edge
            thin = m & ~ndi.binary_dilation(ndi.binary_erosion(m | off, np.ones((3, 3))), np.ones((3, 3)))
            m &= ~thin; gone |= thin
            L, n = ndi.label(m)
            size = np.bincount(L.ravel(), minlength=n + 1) * RES * RES
            size[0] = 1e9
            gone |= size[L] < least
        lab = fill(lab, gone & ~off, off)
    return lab


def under(lab, off):
    """The ground goes on for 1.25 m under what is drawn on it, so nothing shows where a kerb or a wall stands a little further back."""
    d, i = ndi.distance_transform_edt(off, return_indices=True)
    return np.where(off & (d <= 5), lab[i[0], i[1]], lab)


def gardens(lab, z0):
    """Gardens measured by hand (gardens.json): floor, then lawn between the beds as seen, then the beds."""
    from PIL import Image, ImageDraw
    from garden import beds
    names = dict(loose=LOOSE, grass=GRASS, bed=BED, soil=SOIL, paving=PAVING)
    px = lambda ring: [((x + 1250) / RES - .5, (z - z0) / RES - .5) for x, z in ring]
    img = Image.fromarray(lab.astype(np.uint8)); d = ImageDraw.Draw(img)
    for g in json.loads((HERE / 'gardens.json').read_text())['gardens']:
        d.polygon(px(g['area']), fill=GRASS)
        for ring in g.get('floors', []): d.polygon(px(ring), fill=names[g['floor']])
        for q in g['paths']:
            (ax, az), (bx, bz) = q['axis']; w = q['half']; n = np.hypot(bx - ax, bz - az); sx, sz = -(bz - az) / n * w, (bx - ax) / n * w
            ux, uz = (bx - ax) / n, (bz - az) / n
            d.polygon(px([(ax + sx - ux * 2, az + sz - uz * 2), (bx + sx + ux * 2, bz + sz + uz * 2), (bx - sx + ux * 2, bz - sz + uz * 2), (ax - sx - ux * 2, az - sz - uz * 2)]), fill=names[g['floor']])
        for ring in beds(g): d.polygon(px(ring), fill=BED)
    return np.array(img)


def clean_band(k):
    """A band of the map with 40 m of its neighbours; a piece that reaches over the band's edge is larger than any scrap."""
    B, P = 1500, 160
    a, b = max(k * B - P, 0), min((k + 1) * B + P, H)
    out = clean(np.array(mm('label0')[a:b]))
    out[np.array(mm('wet')[a:b]) == 0] = under(out, out == NONE)[np.array(mm('wet')[a:b]) == 0]
    out = gardens(out, a * RES - 1500)
    f = mm('label', 'r+'); f[k * B:(k + 1) * B] = out[k * B - a:(k + 1) * B - a]
    return k


if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else 'all'
    for n in ('label0', 'label'):
        with open(f'{WORK}/{n}.u8', 'ab') as h:
            h.truncate(W * H)
    BANDS = [int(v) for v in sys.argv[3].split(',')] if len(sys.argv) > 3 else None
    only = [int(v) for v in sys.argv[2].split(',')] if len(sys.argv) > 2 else None
    with Pool(int(os.environ.get('COVER_PROCS', 5))) as pool:
        if what in ('cells', 'all'):
            pool.map(cells, only or range(W // T * (H // T)), chunksize=2)
        if what in ('clean', 'all'):
            pool.map(clean_band, BANDS or range(8), chunksize=1)
    a = mm('label')
    print({n: round(float(v) / 16e4, 1) for n, v in zip(('none', 'grass', 'bed', 'loose', 'soil', 'asphalt', 'paving'), np.bincount(a.ravel(), minlength=7))}, 'ha')
