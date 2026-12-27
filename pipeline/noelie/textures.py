"""Procedural 2048x2048 PBR texture atlas (color, tangent-space normal, roughness) for Noélie's
realistic casual red cotton-linen dress skirt + flat waist sash, finely woven straw chapeau,
bare calves/insteps, grosgrain ribbon, and espresso leather ballet flats.

Atlas layout (2048 x 2048, u left->right, v top->bottom in image space):
  (0..1024,    0..1024)    Casual Swiss red cotton-linen skirt fabric (matched in hue, luminance and matte finish
                           to dyed Female_Adult_01 shirtwaist bodice, with crisp waist gathers, deep drape fold AO,
                           and subtle stitched hem strictly at v=0.968)
  (1024..2048, 0..1024)    Horizontally seamless finely braided golden wheat-straw chapeau + underside brim AO
  (0..1024,    1024..2048) Natural warm lower-leg & instep skin matched to Female_Adult_01's calibrated forearm tone
  (1024..1536, 1024..2048) Fine dark grosgrain hat ribbon
  (1536..2048, 1024..2048) Smooth espresso-brown calfskin leather upper + darker matte outsole band (v < 0.14)
"""
import numpy as np
from scipy.ndimage import gaussian_filter


S = 2048
# Shared linear target albedo for the casual Swiss red cotton-linen dress (both scanned bodice & draped skirt)
DRESS_RED_HEX = 0xb02731


def _srgb(lin):
    c = np.clip(lin, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)


def _lin(hex_col):
    r, g, b = ((hex_col >> 16) & 255) / 255.0, ((hex_col >> 8) & 255) / 255.0, (hex_col & 255) / 255.0
    c = np.array([r, g, b], np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


DRESS_RED_LIN = _lin(DRESS_RED_HEX)


def _height_to_normal(h, strength=1.0):
    gx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    gy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx, ny, nz = -gx, -gy, np.ones_like(h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    return np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)


def _noise(h, w, seed, sigma=2.0):
    rng = np.random.default_rng(seed)
    n = rng.standard_normal((h, w)).astype(np.float32)
    if sigma:
        n = gaussian_filter(n, sigma, mode='wrap')
        n /= max(float(n.std()), 1e-5)
    return n


def _red_linen_skirt():
    """1024x1024 realistic casual red cotton-linen skirt matched to the dyed bodice's warmth, fold crispness and matte roughness."""
    H = W = 1024
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u, v = x / W, y / H
    th = (u - 0.5) * 2.0 * np.pi  # matches skirt theta (-pi..+pi)

    # Fine cotton-linen plain weave + subtle yarn slub (no blotchy horizontal bands)
    warp = np.sin(x * (2.0 * np.pi / 3.2))
    weft = np.sin(y * (2.0 * np.pi / 3.2))
    weave = 0.5 * warp + 0.5 * weft
    slub = _noise(H, W, 11, (1.2, 10.0)) * 0.011 + _noise(H, W, 12, (10.0, 1.2)) * 0.011
    fine_grain = _noise(H, W, 14, 3.0) * 0.010

    # Synchronized multi-scale vertical drapery folds (matches 3D skirt folds in costume.py)
    drape = (
        0.54 * np.cos(th * 7.0 + 0.35)
        + 0.34 * np.sin(th * 11.0 - 0.55)
        + 0.24 * np.cos(th * 4.0 + 1.15)
        + 0.16 * np.sin(th * 17.0 + 0.25)
    )
    # Crisp radiating waist gather creases falling from beneath the sash (v = 0.0..0.38)
    waist_k = np.exp(-((v - 0.02) / 0.26) ** 2)
    gathers = waist_k * (
        0.48 * np.sin(th * 28.0 + 1.2 * v)
        + 0.32 * np.cos(th * 46.0 - 0.9 * v)
        + 0.18 * np.sin(th * 18.0 + 0.5 * v)
    )
    # Soft vertical gravity tension lines extending gently down the skirt length
    v_creases = np.clip(v / 0.25, 0.2, 1.0) * (0.28 * np.sin(th * 23.0 + 0.4 * np.sin(v * 3.0)) + 0.18 * np.cos(th * 37.0))

    # Balanced fold shading centered near 1.0 so skirt luminance matches the dyed bodice cleanly
    waist_ao = 1.0 - 0.18 * np.exp(-((v - 0.0) / 0.036) ** 2)
    fold_ao = 1.0 + 0.19 * drape * np.clip(v / 0.40, 0.20, 1.0) + 0.13 * gathers + 0.045 * v_creases
    # Slight warm deepening in valleys (like real dyed cotton subsurface bounce inside folds)
    valley = np.clip(-drape * np.clip(v / 0.4, 0.15, 1.0), 0.0, 1.2)
    warm_valley = np.stack([1.0 + 0.03 * valley, 1.0 - 0.05 * valley, 1.0 - 0.06 * valley], axis=-1)

    # Slight luminance lift (+5%) compensates waist_ao so overall visual value equals the dyed bodice
    col = (DRESS_RED_LIN * 1.05)[None, None, :] * waist_ao[..., None] * fold_ao[..., None] * warm_valley
    col = col * (1.0 + 0.024 * weave[..., None] + slub[..., None] + fine_grain[..., None])

    # Subtle stitched hem strictly at v = 0.968 (never sampled by belt or sash ties at v = 0.30..0.58)
    stitch = np.clip(1.0 - np.abs(v - 0.968) / 0.0020, 0, 1) * (0.5 + 0.5 * np.sin(u * 2.0 * np.pi * 192.0))
    hem_fold = np.exp(-((v - 0.974) / 0.0055) ** 2)
    col *= (1.0 - 0.12 * stitch[..., None] - 0.045 * hem_fold[..., None])

    # Crisp textile normal map matching the bodice's rich cloth fold micro-relief
    height = (
        0.075 * weave
        + 0.08 * slub
        + 0.95 * gathers
        + 0.55 * drape * np.clip(v, 0.12, 1.0)
        + 0.24 * v_creases
        - 0.14 * stitch
        + 0.14 * hem_fold
    )
    rough = np.full((H, W), 0.84, np.float32) - 0.025 * weave - 0.02 * fine_grain

    return np.clip(col, 0.005, 0.78), _height_to_normal(height, 2.05), np.clip(rough, 0.62, 0.96)


def _woven_straw():
    """1024x1024 horizontally seamless finely braided golden wheat-straw (refined summer hat, not coarse rope)."""
    H = W = 1024
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u, v = x / W, y / H

    # Fine 54-row sewn wheat-straw plaiting
    n_bands = 54.0
    band_v = v * n_bands
    band_id = np.floor(band_v)
    bf = band_v - band_id

    ridge = np.sin(bf * np.pi) ** 0.62
    plait_dir = np.where((band_id % 2) == 0, 1.0, -1.0)
    chevron = np.sin((u * 168.0 + plait_dir * bf * 1.35) * 2.0 * np.pi)
    fine_fiber = np.sin((u * 384.0 + bf * 1.8) * 2.0 * np.pi) * 0.18

    rng = np.random.default_rng(41)
    band_tone = rng.uniform(0.93, 1.07, int(n_bands) + 4).astype(np.float32)
    bt = band_tone[np.clip(band_id.astype(int), 0, len(band_tone) - 1)]
    fleck = _noise(H, W, 42, (1.2, 8.0)) * 0.045 + _noise(H, W, 43, 3.0) * 0.025

    straw_light = _lin(0xe8d3a0)
    straw_mid = _lin(0xd1b070)
    straw_groove = _lin(0x9e7d43)

    mix = np.clip(ridge * 0.72 + 0.14 * chevron + 0.18, 0, 1)
    col = straw_groove[None, None, :] * (1 - mix[..., None]) + (straw_mid * 0.54 + straw_light * 0.46)[None, None, :] * mix[..., None]
    col = col * bt[..., None] * (1.0 + fleck[..., None])

    # Realistic baked AO: softly shadowed inner underside brim (v < 0.36) + crown-brim crease shadow (v ~ 0.69)
    under_ao = 0.75 + 0.25 * np.clip(v / 0.38, 0, 1)
    crease_ao = 1.0 - 0.18 * np.exp(-((v - 0.69) / 0.028) ** 2)
    col *= (under_ao * crease_ao)[..., None]

    height = 0.42 * ridge + 0.22 * chevron * ridge + 0.07 * fine_fiber
    rough = 0.76 - 0.10 * ridge - 0.03 * chevron

    return np.clip(col, 0.01, 0.82), _height_to_normal(height, 1.15), np.clip(rough, 0.54, 0.92)


def _skin_patch(skin_lin_rgb):
    """1024x1024 natural warm lower-leg & instep skin with anatomical shading & soft skirt-hem shadow."""
    H = W = 1024
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u, v = x / W, y / H
    th = (u - 0.5) * 2.0 * np.pi

    pore = _noise(H, W, 61, 1.5) * 0.012 + _noise(H, W, 62, 12.0) * 0.020
    # Soft shadow cast under the midi skirt hem (v > 0.62) + subtle ankle-to-instep warmth + gentle shin modeling
    hem_shadow = 1.0 - 0.32 * np.clip((v - 0.60) / 0.38, 0, 1) ** 1.25
    shoe_ao = 0.88 + 0.12 * np.clip(v / 0.09, 0, 1)
    shin_mod = 1.0 + 0.035 * np.clip(np.cos(th), 0, 1) - 0.04 * np.clip(-np.cos(th), 0, 1)
    col = (skin_lin_rgb * 0.90)[None, None, :] * (1.0 + pore[..., None]) * (hem_shadow * shoe_ao * shin_mod)[..., None]
    height = 0.045 * _noise(H, W, 63, 1.6)
    rough = np.full((H, W), 0.58, np.float32)
    return np.clip(col, 0.01, 0.78), _height_to_normal(height, 0.55), rough


def _ribbon_and_leather():
    """512x1024 fine dark grosgrain hat ribbon + 512x1024 espresso calfskin leather with distinct sole & piped collar edge."""
    H, W = 1024, 512
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    v = y / H

    # Fine horizontal grosgrain rib weave
    rib = np.sin(x * (2.0 * np.pi / 2.8)) * 0.32 + _noise(H, W, 51, 2.0) * 0.05
    gros = _lin(0x1e1d22)
    vc = gros[None, None, :] * (1.0 + 0.10 * rib[..., None])
    vn = _height_to_normal(0.16 * rib, 1.1)
    vr = np.full((H, W), 0.72, np.float32)

    # Warm dark espresso calfskin upper (v = 0.14..0.90), darker matte outsole (v < 0.14), neat piped collar rim (v > 0.90)
    leather_upper = _lin(0x3a261d)
    leather_sole = _lin(0x1b1411)
    leather_lining = _lin(0x16110e)
    lgrain = _noise(H, W, 52, 1.6) * 0.07 + _noise(H, W, 53, 7.0) * 0.04

    sole_m = np.clip((0.15 - v) / 0.025, 0.0, 1.0)
    line_m = np.clip((v - 0.90) / 0.025, 0.0, 1.0)
    welt = np.exp(-((v - 0.155) / 0.008) ** 2)
    piping = np.exp(-((v - 0.89) / 0.010) ** 2)

    base = (
        leather_upper[None, None, :] * (1.0 - sole_m[..., None]) * (1.0 - line_m[..., None])
        + leather_sole[None, None, :] * sole_m[..., None]
        + leather_lining[None, None, :] * line_m[..., None]
    )
    lc = base * (1.0 + 0.12 * lgrain[..., None] - 0.18 * welt[..., None] + 0.12 * piping[..., None])
    ln = _height_to_normal(0.09 * lgrain - 0.25 * welt + 0.28 * piping, 1.35)
    lr = (
        0.44 * (1.0 - sole_m) * (1.0 - line_m)
        + 0.76 * sole_m
        + 0.82 * line_m
        + 0.03 * lgrain
    )

    return (np.clip(vc, 0.004, 0.85), vn, np.clip(vr, 0.35, 0.95)), (np.clip(lc, 0.004, 0.85), ln, np.clip(lr, 0.25, 0.90))


def build_costume_atlas(skin_lin_rgb=None):
    if skin_lin_rgb is None:
        skin_lin_rgb = np.array([0.48, 0.29, 0.20], np.float32)
    col = np.zeros((S, S, 3), np.float32)
    nrm = np.full((S, S, 3), (0.5, 0.5, 1.0), np.float32)
    rgh = np.full((S, S), 0.75, np.float32)

    c1, n1, r1 = _red_linen_skirt()
    col[0:1024, 0:1024], nrm[0:1024, 0:1024], rgh[0:1024, 0:1024] = c1, n1, r1

    c2, n2, r2 = _woven_straw()
    col[0:1024, 1024:2048], nrm[0:1024, 1024:2048], rgh[0:1024, 1024:2048] = c2, n2, r2

    c3, n3, r3 = _skin_patch(skin_lin_rgb)
    col[1024:2048, 0:1024], nrm[1024:2048, 0:1024], rgh[1024:2048, 0:1024] = c3, n3, r3

    (vc, vn, vr), (lc, ln, lr) = _ribbon_and_leather()
    col[1024:2048, 1024:1536], nrm[1024:2048, 1024:1536], rgh[1024:2048, 1024:1536] = vc, vn, vr
    col[1024:2048, 1536:2048], nrm[1024:2048, 1536:2048], rgh[1024:2048, 1536:2048] = lc, ln, lr

    rgba = np.empty((S, S, 4), np.uint8)
    rgba[..., :3] = np.clip(_srgb(col) * 255.0 + 0.5, 0, 255).astype(np.uint8)
    rgba[..., 3] = 255

    nrm_rgh = np.empty((S, S, 3), np.uint8)
    nrm_rgh[..., 0] = np.clip(nrm[..., 0] * 255.0 + 0.5, 0, 255).astype(np.uint8)
    nrm_rgh[..., 1] = np.clip(nrm[..., 1] * 255.0 + 0.5, 0, 255).astype(np.uint8)
    nrm_rgh[..., 2] = np.clip(rgh * 255.0 + 0.5, 0, 255).astype(np.uint8)

    return rgba, nrm_rgh


def uv_red(u, v):
    return np.stack([0.004 + u * 0.492, 0.004 + v * 0.492], axis=-1)


def uv_straw(u, v):
    return np.stack([0.504 + u * 0.492, 0.004 + v * 0.492], axis=-1)


def uv_skin(u, v):
    return np.stack([0.004 + u * 0.492, 0.504 + v * 0.492], axis=-1)


def uv_velvet(u, v):
    return np.stack([0.504 + u * 0.242, 0.504 + v * 0.492], axis=-1)


def uv_leather(u, v):
    return np.stack([0.754 + u * 0.242, 0.504 + v * 0.492], axis=-1)
