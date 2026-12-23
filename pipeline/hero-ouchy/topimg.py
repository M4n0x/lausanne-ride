# Dev helper: render topmap JSON with colour bands + 10 m grid labels. args: in.json out.png ymin ymax
import sys, json, colorsys
import numpy as np
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1])); lo, hi = float(sys.argv[3]), float(sys.argv[4])
h = np.array(d['h'], dtype=np.float32).reshape(d['H'], d['W'])
t = np.clip((h - lo) / (hi - lo), 0, 1)
rgb = np.zeros(h.shape + (3,), np.uint8)
for j in range(h.shape[0]):
  for i in range(h.shape[1]):
    if h[j, i] <= 0: continue
    r, g, b = colorsys.hsv_to_rgb(0.7 * (1 - t[j, i]), 0.9, 0.55 + 0.45 * ((h[j, i] % 2) < 1))
    rgb[j, i] = (int(r * 255), int(g * 255), int(b * 255))
img = Image.fromarray(rgb).resize((h.shape[1] * 2, h.shape[0] * 2), Image.NEAREST)
dr = ImageDraw.Draw(img); S = 2 / d['step']
for gx in range(int(np.ceil(d['x0'] / 10)) * 10, int(d['x0'] + d['W'] * d['step']), 10):
  X = (gx - d['x0']) * S; dr.line([(X, 0), (X, img.height)], fill=(80, 80, 80)); dr.text((X + 2, 2), str(gx), fill=(255, 255, 255))
for gz in range(int(np.ceil(d['z0'] / 10)) * 10, int(d['z0'] + d['H'] * d['step']), 10):
  Z = (gz - d['z0']) * S; dr.line([(0, Z), (img.width, Z)], fill=(80, 80, 80)); dr.text((2, Z + 2), str(gz), fill=(255, 255, 255))
img.save(sys.argv[2])
