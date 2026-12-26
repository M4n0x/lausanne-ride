"""Encode Blender Cycles RGBA float16 Alpine Giga-Panorama strips into clean, interior-dilated
linear HDR WebP files in public/data/horizon/alps_{front,back}.webp.

    .venv/bin/python -I pipeline/horizon/alps_encode.py
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ALPS_DIR = os.path.join(ROOT, 'data-raw', 'horizon', 'alps')
OUT = os.path.join(ROOT, 'public', 'data', 'horizon')
os.makedirs(OUT, exist_ok=True)

HDR_SCALE = 2.0


def encode_strip(name, quality=86):
    npy = os.path.join(ALPS_DIR, f'{name}.npy')
    px = np.load(npy).astype(np.float32)
    alpha = np.clip(px[..., 3], 0.0, 1.0)
    # Unpremultiply cleanly & dilate solid interior (alpha > 0.78) across soft edges to kill any dark bilinear fringe
    rgb_lin = np.where(alpha[..., None] > 0.05, px[..., :3] / np.maximum(alpha[..., None], 0.05), 0.0)
    valid = alpha > 0.78
    if valid.any() and (~valid).any():
        _, nearest = ndimage.distance_transform_edt(~valid, return_indices=True)
        rgb_dil = rgb_lin[nearest[0], nearest[1]]
        w_int = np.clip((alpha - 0.55) / 0.30, 0.0, 1.0)[..., None]
        rgb_lin = rgb_lin * w_int + rgb_dil * (1.0 - w_int)

    rgb8 = (np.clip(rgb_lin / HDR_SCALE, 0.0, 1.0) ** (1.0 / 2.2) * 255.0 + 0.5).astype(np.uint8)
    a8 = (alpha * 255.0 + 0.5).astype(np.uint8)
    rgba8 = np.concatenate([rgb8, a8[..., None]], axis=-1)
    out_p = os.path.join(OUT, f'{name}.webp')
    Image.fromarray(rgba8, 'RGBA').save(out_p, 'WEBP', quality=quality, method=6)
    sz = os.path.getsize(out_p)
    p95 = float(np.percentile(rgb_lin[valid].mean(-1), 95)) if valid.any() else 0.0
    print(f"Encoded {name}.webp ({px.shape[1]}x{px.shape[0]}): {sz/1024:.0f} KB | opaque={100*valid.mean():.1f}% | p95_lum={p95:.2f}")
    os.remove(npy)
    return dict(file=f'{name}.webp', width=int(px.shape[1]), height=int(px.shape[0]), bytes=sz)


def main():
    f_info = encode_strip('alps_front', quality=86)
    b_info = encode_strip('alps_back', quality=86)
    info = json.load(open(os.path.join(ALPS_DIR, 'alps_build.json')))
    info['hdrScale'] = HDR_SCALE
    info['frontTex'] = f_info
    info['backTex'] = b_info
    json.dump(info, open(os.path.join(ALPS_DIR, 'alps_build.json'), 'w'), indent=2)
    print(f"Total Alps Giga-Panorama WebP: {(f_info['bytes'] + b_info['bytes'])/1024:.0f} KB")


if __name__ == '__main__':
    main()
