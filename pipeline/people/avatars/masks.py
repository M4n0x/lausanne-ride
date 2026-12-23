"""Step 3: garment masks and real albedos. work/<avatar>.tex.npz -> <avatar>.color.png, <avatar>.mask.png, <avatar>.json

  .venv/bin/python pipeline/people/avatars/masks.py <work dir> [avatar ...]

One mask channel: hair cards = opacity; elsewhere 255 = recolourable top, 0 = recolourable trousers / skirt, 128 = leave alone
(skin, hair, shoes, collars): both garments fade to "leave alone", so filtering never mixes them up.
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

from build import ATLAS, LUM, lin, srgb
from people import AVATARS

WORK, *only = sys.argv[1:]


def fill(img, ok):
    """Push-pull: colour of the nearest covered texels everywhere else (no black to bleed in, and it compresses well)."""
    levels = [(img * ok[..., None], ok.astype(np.float32))]
    while levels[-1][0].shape[0] > 1:
        c, w = levels[-1]
        c = c.reshape(c.shape[0] // 2, 2, c.shape[1] // 2, 2, 3).sum((1, 3)); w = w.reshape(w.shape[0] // 2, 2, w.shape[1] // 2, 2).sum((1, 3))
        k = np.maximum(w, 1)
        levels.append((c / k[..., None], w / k))
    c = levels[-1][0] / np.maximum(levels[-1][1], 1e-6)[..., None]
    for cc, w in reversed(levels[:-1]):
        up = c.repeat(2, 0).repeat(2, 1)
        c = cc + up * (1 - w)[..., None]
    return c


def run(name, cfg):
    d = np.load(f'{WORK}/{name}.tex.npz')
    img, alpha, card, G = d['atlas'], d['alpha'], d['card'], d['G']
    ok = ~np.isnan(G[..., 0])
    y, foot, leg, hand, body = (np.nan_to_num(G[..., i], nan=0) for i in (1, 3, 4, 5, 6))
    x = np.abs(np.nan_to_num(G[..., 0]))
    L = lin(img)
    lum = L @ LUM
    if cfg.get('mute'):
        hi, lo = L.max(-1), L.min(-1)
        g, r, b = L[..., 1], L[..., 0], L[..., 2]
        neon = ok & ((hi - lo) / np.maximum(hi, 1e-4) > 0.55) & (hi > 0.05) & ((g > 1.4 * r) | (b > 1.15 * r) & (r > 1.5 * g)) & (leg < 0.5)
        neon = ndimage.binary_dilation(neon, iterations=1) & ok & ~card
        L = np.where(neon[..., None], np.minimum(lum, 0.06)[..., None], L)
        lum = L @ LUM
    isbody = ok & (body > 0.5) & ~card
    # skin: the chroma of the hands (median), within a tolerance that follows its own spread
    c = L / np.maximum(L.sum(-1, keepdims=True), 1e-4)
    h = isbody & (hand > 0.9)
    ref = np.median(c[h], 0); hl = np.median(lum[h])
    dist = np.linalg.norm(c - ref, axis=-1)
    skin = (dist < cfg.get('skin', 0.055)) & (lum > hl * 0.25)
    skin = ndimage.median_filter(skin, 7)
    cloth = isbody & ~skin
    top, bottom = np.zeros_like(cloth), np.zeros_like(cloth)
    isl = np.where(ok, np.nan_to_num(G[..., 7]) + 0.5, -1).astype(int)
    # a UV island is one garment (torso, sleeve, trouser leg ...) or bare skin: it votes as a whole
    for i in np.unique(isl[isbody]):
        s = (isl == i) & isbody
        my, ml = y[s].mean(), leg[s].mean()
        if foot[s].mean() > 0.4 or hand[s].mean() > 0.4 or s.sum() < 400:
            continue
        if skin[s].mean() > (0.25 if my < 0.55 else 0.5):
            continue
        part = bottom if ml > 0.45 or my < cfg.get('waist', 0.86) else top
        part |= s & cloth & (hand < 0.5) & (foot < 0.6)
    for part, m in (('top', top), ('bottom', bottom)):
        for y0, y1, x1 in cfg.get('not_' + part, []):  # boxes left alone: belts, collars, shirts under a jacket
            m &= ~((y > y0) & (y < y1) & (x < x1))
        rng = cfg.get(part + '_lum')
        if rng:  # keep to the cloth's own brightness (white shirt under a dark jacket, belts, prints)
            sm = ndimage.gaussian_filter(lum, 1.2)
            m &= (sm > rng[0]) & (sm < rng[1])
        hue = cfg.get(part + '_chroma')
        if hue:  # keep to one cloth colour: linear rgb chroma and tolerance
            m &= np.linalg.norm(ndimage.gaussian_filter(c, (1, 1, 0)) - np.array(hue[:3]), axis=-1) < hue[3]
        n = ndimage.binary_opening(m, iterations=2)
        m[:] = ndimage.binary_closing(n, iterations=3) & ok
        lab, k = ndimage.label(m)
        if k:
            size = ndimage.sum(m, lab, np.arange(1, k + 1))
            m &= np.isin(lab, 1 + np.flatnonzero(size > 300))
    if cfg.get('one'):  # suit or dress: one garment
        top |= bottom; bottom[:] = False

    # albedo: the library's textures are photographs with their own exposure
    gain = np.ones(img.shape[:2])
    info = {}
    face = ok & ~card & skin & (body > 0.5)
    skinL = float(np.median(lum[h]))
    info['skin'] = skinL
    for part, m in (('top', top), ('bottom', bottom)):
        if m.sum() < 500:
            continue
        mean = float(np.exp(np.log(np.maximum(lum[m], 1e-3)).mean()))
        want = cfg.get(part + '_albedo', mean)
        gain[ndimage.binary_dilation(m, iterations=2)] = want / mean
        info[part] = dict(mean=round(want, 4), rgb=[round(float(v), 4) for v in np.median(L[m], 0) * want / mean], share=round(float(m.sum() / isbody.sum()), 3))
    L = L * ndimage.gaussian_filter(gain, 1.0)[..., None]
    skin_gain = cfg.get('skin_gain', 1.0)
    rest = ok & ~top & ~bottom
    L = np.where(rest[..., None] & (skin | (body < 0.5))[..., None], L * skin_gain, L)
    # nothing in the street is whiter than a fresh white shirt
    l2 = L @ LUM
    L = L * (np.where(l2 > 0.6, 0.6 + 0.15 * np.tanh((l2 - 0.6) / 0.15), l2) / np.maximum(l2, 1e-5))[..., None]
    use = ndimage.binary_dilation(ok & (~card | (alpha > 0.35)), iterations=1)
    out = fill(srgb(L).astype(np.float32), use)
    Image.fromarray((out * 255 + 0.5).clip(0, 255).astype(np.uint8)).save(f'{WORK}/{name}.color.png')

    m = np.full(img.shape[:2], 0.5, np.float32)
    near = ndimage.distance_transform_edt(~(top | bottom | (ok & ~card)), return_indices=True)[1]
    m[top] = 1; m[bottom] = 0
    m = np.where(card, m, m[near[0], near[1]])  # outside the triangles: like the nearest texel
    m = np.where(card, m, ndimage.gaussian_filter(m, 0.8))
    m = np.where(card, alpha, m)
    Image.fromarray((m * 255 + 0.5).clip(0, 255).astype(np.uint8)).save(f'{WORK}/{name}.mask.png')
    info['size'] = ATLAS
    json.dump(info, open(f'{WORK}/{name}.json', 'w'))
    print(name, json.dumps(info))


if __name__ == '__main__':
    for n, c in AVATARS.items():
        if not only or n in only:
            run(n, c)
