#!/usr/bin/env python3
"""How much of what grows in Lausanne stands in the game: laser of 2025 against the drawn trees, hedges and bushes, on a 2 m grid.

    node pipeline/trees/drawn.mjs drawn.json && GREENS_RAW=<folder of rasters.py> .venv/bin/python pipeline/trees/audit.py drawn.json [list.json]

Crowns: green points more than 3 m over the ground. Bushes: 0.4 to 3 m, dense. Not counted: houses (and half a metre round them), and for bushes drawn ways.
With a second name it writes the table of the test (cells.json): the laser's cover per square of 100 m."""
import json, os, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = pathlib.Path(os.environ.get('GREENS_RAW', '/nowhere'))
W, H, RES = 5000, 6000, .5
RIDE = ('primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'pedestrian', 'cycleway', 'busway', 'primary_link', 'secondary_link')
px = lambda x, z: ((x + 1250) / RES - .5, (z + 1500) / RES - .5)


def canvas():
    im = Image.new('1', (W, H)); return im, ImageDraw.Draw(im)


def fill(d, flat, v=1):
    if len(flat) >= 6: d.polygon([px(*p) for p in zip(flat[::2], flat[1::2])], fill=v)


def houses(D):
    im, d = canvas()
    for r in D['houses']: fill(d, r)
    return np.asarray(im)


def ways(D, extra=0., kinds=None):
    im, d = canvas()
    for w in D['ways']:
        if kinds and w['kind'] not in kinds: continue
        if w['area']: fill(d, w['area'])
        for x0, z0, x1, z1, h in w['p']:
            r = h + extra; L = np.hypot(x1 - x0, z1 - z0) or 1; nx, nz = -(z1 - z0) / L * r, (x1 - x0) / L * r
            fill(d, [x0 + nx, z0 + nz, x1 + nx, z1 + nz, x1 - nx, z1 - nz, x0 - nx, z0 - nz])
            u, v = px(x1, z1); d.ellipse([u - r / RES, v - r / RES, u + r / RES, v + r / RES], fill=1)
    return np.asarray(im)


def crowns(D):
    im, d = canvas()
    for x, z, h, r, *_ in D['trees']:
        u, v = px(x, z); r = r / RES
        if h > 3: d.ellipse([u - r, v - r, u + r, v + r], fill=1)
    return np.asarray(im)


def plants(D):
    im, d = canvas()
    for x0, z0, x1, z1, h, w, *_ in D['hedges'] + D['gardens'] + D['shrubs'] + D['bushes']:
        if h < .4: continue
        L = np.hypot(x1 - x0, z1 - z0) or 1; r = w / 2; e = .15; ux, uz = (x1 - x0) / L, (z1 - z0) / L
        x0, z0, x1, z1 = x0 - ux * e, z0 - uz * e, x1 + ux * e, z1 + uz * e
        fill(d, [x0 - uz * r, z0 + ux * r, x1 - uz * r, z1 + ux * r, x1 + uz * r, z1 - ux * r, x0 + uz * r, z0 - ux * r])
        for x, z in ((x0, z0), (x1, z1)) if w > 1.2 else ():
            u, v = px(x, z); d.ellipse([u - r / RES, v - r / RES, u + r / RES, v + r / RES], fill=1)
    for x, z, h, r, *_ in D['trees']:
        u, v = px(x, z); r = r / RES
        if h <= 3: d.ellipse([u - r, v - r, u + r, v + r], fill=1)
    return np.asarray(im)


def laser():
    """-> crowns, bushes (0.5 m): bare trees in April let half of the light through, so gaps up to a metre belong to the crown."""
    nhi, nlo = (np.load(RAW / f'{k}.npy', mmap_mode='r') for k in ('nhi', 'nlo'))
    c = ndi.binary_opening(ndi.binary_closing(np.asarray(nhi) >= 2, iterations=2), iterations=2)
    n = ndi.uniform_filter(np.minimum(np.asarray(nlo), 12).astype(np.float32), 3)          # over 1.5 m
    b = ndi.binary_opening((n >= 2.2) & (np.asarray(nlo) >= 1), iterations=1)
    return c, b


def zones(D):
    """0 parks and woods, 1 gardens, 2 streets and squares"""
    sys.path.insert(0, str(ROOT / 'pipeline/grass'))
    from build_mask import osm_polygons
    im, d = canvas()
    for t, rings, holes in osm_polygons():
        if t.get('leisure') in ('park', 'recreation_ground', 'playground', 'nature_reserve') or t.get('landuse') in ('forest', 'cemetery', 'recreation_ground', 'meadow') or t.get('natural') in ('wood', 'scrub'):
            for r in rings: d.polygon([px(*p) for p in r], fill=1)
    z = np.where(np.asarray(im), 0, 1).astype(np.uint8); near = ways(D, 4., RIDE[:7] + ('pedestrian', 'busway'))
    return np.where((z == 1) & near, 2, z)


def coarse(a, n=4):
    return a[:H // n * n, :W // n * n].reshape(H // n, n, W // n, n).mean((1, 3))


def main():
    D = json.load(open(sys.argv[1])); hs = ndi.binary_dilation(houses(D), iterations=1); wy = ways(D, .2)
    lc, lb = laser(); lc &= ~hs; lb = lb & ~hs & ~wy; gc = crowns(D) & ~hs; gb = plants(D) & ~hs & ~wy
    Z = zones(D)[2::4, 2::4]; A = [coarse(v) >= t for v, t in ((lc, .4), (gc, .4), (lb, .25), (gb, .25))]
    print(f"trees {len(D['trees'])} hedges {len(D['hedges'])} garden plants {len(D['gardens'])} shrubs of beds {len(D['shrubs'])} bushes {len(D['bushes'])}")
    for name, L, G in (('crowns', *A[:2]), ('bushes', *A[2:])):
        for k, where in enumerate(('parks, woods', 'gardens', 'streets, squares', 'all')):
            m = Z == k if k < 3 else Z < 9; l, g, b = (L & m).sum(), (G & m).sum(), (L & G & m).sum()
            print(f'{name:7} {where:17} laser {l * 4e-4:6.1f} ha  game {g * 4e-4:6.1f} ha  of the laser in the game {b / max(l, 1):.0%}  of the game in the laser {b / max(g, 1):.0%}')
    ride = coarse(ndi.binary_dilation(ways(D, 6., RIDE), iterations=1), 60) > .15; rows = []
    for n, L, G in (('crowns', lc, gc), ('bushes', lb, gb)):
        miss, more = coarse(L & ~G, 60) * 900, coarse(G & ~L, 60) * 900
        for j, i in zip(*np.nonzero(ride)): rows.append((max(miss[j, i], more[j, i]) * (3 if n == 'bushes' else 1), n, i * 30 - 1235, j * 30 - 1485, round(miss[j, i]), round(more[j, i])))
    rows.sort(reverse=True); print('worst places: middle x, z; m2 only in the laser; m2 only in the game')
    print('\n'.join('   '.join(f'{r[1]} {r[2]:5},{r[3]:5} -{r[4]:3} +{r[5]:3}' for r in rows[k:k + 4]) for k in range(0, 40, 4)))
    if len(sys.argv) > 2:
        a, b, h = coarse(lc, 200), coarse(lb, 200), coarse(hs, 200)
        json.dump({'about': 'cover of the 2025 laser per square of 100 m (rows from north, x from -1250): crowns over 3 m, bushes 0.4 to 3 m, in thousandths of the square', 'crowns': (a * 1000).round().astype(int).tolist(),
                   'bushes': (b * 1000).round().astype(int).tolist()}, open(sys.argv[2], 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main()
