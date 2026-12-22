# usage: .venv/bin/python -I reports/perf-boot/imgdiff.py dirA dirB [outdir]  -> mean abs diff, PSNR, % pixels > 24
import sys, os
import numpy as np
from PIL import Image
a, b = sys.argv[1], sys.argv[2]
out = sys.argv[3] if len(sys.argv) > 3 else None
for n in sorted(os.listdir(a)):
    if not n.endswith('.png') or not os.path.exists(os.path.join(b, n)): continue
    x = np.asarray(Image.open(os.path.join(a, n)).convert('RGB')).astype(float)
    y = np.asarray(Image.open(os.path.join(b, n)).convert('RGB')).astype(float)
    d = np.abs(x - y)
    mse = (d ** 2).mean()
    psnr = 10 * np.log10(255 ** 2 / max(mse, 1e-9))
    big = (d.max(axis=2) > 24).mean() * 100
    print(f'{n}: mean |d| {d.mean():.2f}  PSNR {psnr:.1f} dB  pixels >24: {big:.2f} %')
    if out:
        os.makedirs(out, exist_ok=True)
        Image.fromarray(np.clip(d.max(axis=2) * 4, 0, 255).astype(np.uint8)).save(os.path.join(out, n))
