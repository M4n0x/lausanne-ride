#!/usr/bin/env python3
"""Where bare terrain is drawn as vegetation from the orthophoto -> data-raw/trees/green.bin (u8 0/1, 1 m, 2500 x 3000,
row 0 = north). build.mjs gives no grate or pit to a tree standing on it."""
import pathlib, sys
import numpy as np
from scipy import ndimage as ndi

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'pipeline/grass'))
from build_mask import ortho  # noqa: E402  (0.5 m RGB over the core area)

# the terrain shader's own test (ground-shader.js, "classification"): the texel blended with its 6 m
# neighbourhood; visibly vegetation when excess green 2g-r-b nears the top of smoothstep(0.025, 0.09)
a = ortho() / 255.0
q = 0.5 * a + 0.5 * ndi.uniform_filter(a, (12, 12, 1))
exg = (2 * q[..., 1] - q[..., 0] - q[..., 2]).reshape(3000, 2, 2500, 2).mean((1, 3))
green = ((exg > 0.085) & ((q[..., 1] - q[..., 2]).reshape(3000, 2, 2500, 2).mean((1, 3)) > 0)).astype(np.uint8)
(ROOT / 'data-raw/trees/green.bin').write_bytes(green.tobytes())
print(f'{green.mean():.2f} green')
