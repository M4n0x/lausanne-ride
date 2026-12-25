"""Level of the street in front of a tunnel mouth, read from the survey (w15).

The 2 m survey runs straight from the street up to the hill over the tunnel, so its last 3 m before a mouth climb
the headwall. The street was smoothed through those cells, the tunnel took its road level from the smoothed street, and
both came out up to 2.2 m too high: a hump in front of the Tunnel de la Barre (Place du Tunnel) where the bike sank
into the drawn road up to the saddle. The survey 3.5 to 9 m out is clean, so both builders take their level from a straight
line through it: pipeline/walls/build.py (portals) and pipeline/terrain/condition_corridors.py (the streets' profiles).
"""
import json
import os

import numpy as np

from surface import bare

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
NEAR, FAR = 3.5, 9.0   # m in front of the mouth: the stretch the line goes through
CLIMB = 3.4            # m in front of the mouth where the survey may already climb the headwall
STEEP, ROUGH = 0.12, 0.25  # rise per m, m: steeper or bumpier is a ramp or a bank, not a street
# mouths on a ramp, and its rise per m: Tunnel de Chauderon, the slip road; the four of the Chemin de Montolivet; Parking Riponne (13 %, 501.05 m at its mouth in 2025)
RAMPS, RAMP = [(-838.9, -1096.8), (-125.3, -1066.1), (413.1, 103.8), (412.2, 113.2), (411.3, 122.5), (407.9, 159.6)], 0.22
_grid = None


def survey(x, z):
    """Surveyed ground: the half-metre survey, else the 2 m grid before any conditioning, bilinear."""
    global _grid
    if _grid is None:
        d = os.path.join(ROOT, 'data-raw', 'terrain')
        with open(os.path.join(d, 'meta.orig.json')) as f:
            m = json.load(f)
        _grid = (m, m['offset'] + m['scale'] * np.fromfile(os.path.join(d, 'height.orig.bin'), '<u2').reshape(m['rows'], m['cols']))
    m, H = _grid
    fx = np.clip((np.asarray(x, float) - m['x0']) / m['res'], 0, m['cols'] - 1.001)
    fz = np.clip((np.asarray(z, float) - m['z0']) / m['res'], 0, m['rows'] - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    fine = bare(x, z)
    return np.where(np.isfinite(fine), fine, (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v)


def mouth_line(x, z, ux, uz):
    """The street before a mouth at (x, z) that opens towards the unit vector (ux, uz):
    (level at the mouth, rise per metre outwards), or None where the survey shows no even street."""
    s = np.arange(NEAR, FAR + 0.01, 0.5)
    y = survey(x + ux * s, z + uz * s)
    k, y0 = np.polyfit(s, y, 1)
    steep = RAMP if any(np.hypot(x - a, z - b) < 2 for a, b in RAMPS) else STEEP
    if abs(k) > steep or np.abs(y - (y0 + k * s)).max() > ROUGH:
        return None
    return float(y0), float(k)


def portals():
    """The headwalls of the mapped tunnels in public/data/walls: [(x, z, ux, uz: towards the open road, half its width), ...]"""
    import gzip
    path = os.path.join(ROOT, 'public', 'data', 'walls', 'walls.json.gz')
    if not os.path.exists(path):
        return []
    with gzip.open(path) as f:
        walls = json.load(f)['walls']
    out = []
    for w in walls:
        if w.get('k') != 'portal' or not isinstance(w.get('id'), int):
            continue
        ax, az, bx, bz = w['p'][0], w['p'][1], w['p'][-4], w['p'][-3]
        L = float(np.hypot(bx - ax, bz - az)) or 1.0
        out.append(((ax + bx) / 2, (az + bz) / 2, -(bz - az) / L, (bx - ax) / L, L / 2))  # s = 1: towards the open road
    return out


def tunnel_mouths():
    """The mouths (portals) in front of which the survey shows a street:
    [(x, z, ux, uz, half width of the headwall, level at the mouth, rise per metre outwards), ...]."""
    lines = [(m, mouth_line(*m[:4])) for m in portals()]
    return [(*m, *line) for m, line in lines if line]
