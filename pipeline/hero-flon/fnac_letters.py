#!/usr/bin/env python3
"""The four letters of the Fnac logo as polygons, from the outlines of Wikimedia Commons File:Fnac_Logo.svg (public domain there; a trade mark of its owner,
drawn only where the shop itself shows it). In the file the letters are holes in a tilted square whose edge cuts the bar of the f and the back of the c: both
ends are closed here. Out: fnac_letters.json: rings [x, y] in heights of the f, x from the left end of the word, y up from the base line.
  .venv/bin/python -I pipeline/hero-flon/fnac_letters.py"""
import json, os
B = lambda p0, p1, p2, p3, n=6: [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in (i / n for i in range(1, n + 1))]


class Pen:
    def __init__(s, x, y): s.p = [(x, y)]
    def h(s, d): s.p.append((s.p[-1][0] + d, s.p[-1][1])); return s
    def v(s, d): s.p.append((s.p[-1][0], s.p[-1][1] + d)); return s
    def l(s, x, y): s.p.append((x, y)); return s
    def c(s, a, b, c, d, e, f): x, y = s.p[-1]; s.p += B((x, y), (x + a, y + b), (x + c, y + d), (x + e, y + f)); return s


fn = Pen(144.246, 137.674).h(14.207).v(13.693).h(0.625).c(7.5, -11.031, 29.25, -16.035, 41.75, -16.035).c(31.461, 0, 50, 15.846, 50, 40.188)
fn.l(fn.p[-1][0], 236).h(-29.584).v(-55.535).c(0, -16.166, -16.664, -24.465, -30.416, -24.465).c(-16.041, 0, -30.916, 8.49, -30.916, 28.459)
fn.l(fn.p[-1][0], 236).h(-29.586).v(-80.26).l(84.828, 155.74).l(84.828, 236).l(57.244, 236).l(57.244, 155.74).l(42, 155.74).l(42, 137.674).l(57.244, 137.674)
fn.v(-7.607).c(0, -17.307, 15.584, -37.4, 49.584, -37.4).c(22.668, 0, 50.668, 6, 50.668, 36).h(-26).c(0, -10.667, -16.668, -14.667, -24.668, -14.667).c(-11.332, 0, -22, 9.6, -22, 17.777).v(5.896)
a = Pen(367.074, 237.332).h(-28.92).v(-10.842).c(-10.676, 8.939, -27.674, 12.172, -42.617, 12.172).c(-23.248, 0, -41.752, -9.318, -41.752, -29.479).c(0, -22.252, 20.875, -27.578, 41.752, -29.859)
a.c(20.637, -2.473, 39.854, -1.902, 39.854, -12.934).c(0, -11.6, -9.965, -13.313, -21.826, -13.313).c(-12.809, 0, -21.111, 4.184, -22.299, 14.834).l(257.58, 167.911)
a.c(1.898, -25.293, 28.127, -32.9, 55.646, -32.9).c(24.434, 0, 53.848, 8.373, 53.848, 31.957)
bowl = Pen(287.471, 208.043).c(0, 10.078, 9.727, 12.551, 20.639, 12.551).c(11.387, 0, 31.281, -4.162, 31.281, -30.711).c(-5.695, 3.994, -21.555, 4.184, -31.992, 5.705).c(-10.44, 1.711, -19.928, 2.564, -19.928, 12.455)
c = Pen(484.6, 198.341).c(-1.2, 9.4, -4.2, 17.6, -8.892, 23.902).c(-10.248, 10.73, -26.371, 16.42, -46.297, 16.42).c(-36.232, 0, -60.619, -20.92, -60.619, -50.398).c(0, -30.621, 22.297, -53.252, 61.316, -53.252)
c.c(25.039, 0, 48.252, 9.512, 54.76, 29.045).l(486.2, 172.286).l(454.261, 172.286).c(-2.089, -11.03, -10.683, -16.925, -24.386, -16.925).c(-21.135, 0, -28.104, 17.496, -28.104, 31.951)
c.c(0, 14.072, 6.736, 31, 27.406, 31).c(15.33, 0, 24.156, -7.988, 26.246, -19.971)
H, X0 = 236 - 92.667, 42


def ring(p):
    q = [(round((x - X0) / H, 4), round((236 - y) / H, 4)) for x, y in p]
    return [list(v) for i, v in enumerate(q) if v != q[i - 1]]


letters = [{'outer': ring(p.p), 'holes': [ring(h.p) for h in hs]} for p, hs in ((fn, []), (a, [bowl]), (c, []))]
out = {'about': 'letters of the Fnac logo, heights of the f, y up: fnac_letters.py', 'source': 'https://commons.wikimedia.org/wiki/File:Fnac_Logo.svg',
       'licence': 'Public domain (Commons tag); trademark of the owner', 'retrieved': '2026-12-25', 'width': round((486.2 - X0) / H, 4), 'letters': letters}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fnac_letters.json'), 'w'), separators=(',', ':'))
print('width', out['width'], [len(q['outer']) for q in letters])
