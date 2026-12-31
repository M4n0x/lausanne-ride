#!/usr/bin/env python3
"""Metro pipeline: M2, M1 and tram line 5 → public/data/metro/metro.json (+ colliders.json).

Input: data-raw/metro/overpass.json (Overpass `out body geom`: the route relations of the m1, m2 and
tram 5 with member geometry, railway ways with tags, station / entrance nodes; see README.md for the
query). Heights: public/data/terrain/height.bin (DTM, §4) and public/data/roads/roads.json (bridges).

Output (all local metres, §3):
  metro.json  lines[]: {id, kind, colour, headway, dwell, vmax, tracks: [dir0, dir1]}
                track: {pts: [x, z, y, ...] (resampled), flags: [..] per point, s: total length,
                        stops: [{name, s}]}  (flags bit 1 open air, 2 bridge, 4 covered, 8 inside core)
              sections[]: open-air structures for the runtime builder (trench, bridge, viaduct,
                        surface, street, station) as a corridor centreline [x, z, y, ...] + params
              entrances[]: {x, z, y, h, name, lines, kind}
  colliders.json  walls (fences and trench parapets) + solid entrance footprints (loaded at boot).

Usage: .venv/bin/python pipeline/metro/build.py
"""
import json, math, os, subprocess, sys
import numpy as np
from pyproj import Transformer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wells import HALL_STAIRS, PLATFORM_STAIRS, STAIRWELLS, under_platforms  # noqa: E402
import profile_m2  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw/metro/overpass.json')
OUT = os.path.join(ROOT, 'public/data/metro')
T = Transformer.from_crs(4326, 2056, always_xy=True)
CORE = (-1250, -1500, 1250, 1500)


def to_local(lat, lon):
    E, N = T.transform(lon, lat)
    return E - 2538250.0, 1151750.0 - N


# ------------------------------------------------------------------ heightfield (same triangulation as §4)
H = np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), dtype='<u2').reshape(1500, 1250) * 0.01 + 300.0


def terrain(x, z):
    fi, fj = (x + 1249) / 2.0, (z + 1499) / 2.0
    if fi < 0 or fj < 0 or fi >= 1249 or fj >= 1499:
        return None
    i, j = int(fi), int(fj)
    u, v = fi - i, fj - j
    a, b, c, d = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
    if u + v <= 1:
        return float(a + (b - a) * u + (c - a) * v)
    return float(d + (c - d) * (1 - u) + (b - d) * (1 - v))


# Délices (w14, slopes-w13-02): the shipped heightfield has the terrain's metro bed baked in, and the bed follows our
# track, so the cutting crept south through the station slab, deeper with every round. There the track is read from
# the untouched swissALTI3D: slab at 412.5-413.2 m from z = 187 south, cutting floor at 408.5 m north of it.
_ORIG = os.path.join(ROOT, 'data-raw/terrain/height.orig.bin')
_orig = np.fromfile(_ORIG, '<u2').reshape(1500, 1250) * 0.01 + 300 if os.path.exists(_ORIG) else None


def terrain_m2(x, z):
    if _orig is None or not (4 < z < 240 and -475 < x < -405):   # up to the bridge over the Avenue Edouard-Dapples (w19): it had sunk 2 m there
        return terrain(x, z)
    u, v = (x + 1249) / 2, (z + 1499) / 2
    i, j = int(u), int(v)
    a, b = u - i, v - j
    q = _orig[j:j + 2, i:i + 2]
    return float((q[0, 0] * (1 - a) + q[0, 1] * a) * (1 - b) + (q[1, 0] * (1 - a) + q[1, 1] * a) * b)


# The m2 from the station Grancy to south of the bridge over the Avenue Edouard-Dapples: level of the bed (m) by z, both tracks, the median of
# the laser points of 2025 between the rails (+ 0.08 m, as further south). The track had followed the ground and the ground the track, 4 m
# down into a pit that is not there (reports 98 and 111).
BED = [(-66, 424.62), (-57.5, 424.33), (-50, 423.99), (-42.5, 423.66), (-35, 423.32), (-27.3, 422.94), (-19.6, 422.54), (-15.8, 422.39), (4.7, 421.14),
       (8.6, 420.89), (12.5, 420.63), (16.3, 420.35), (20, 420.10), (24, 419.84), (28, 419.55), (32, 419.22), (36, 418.95), (40, 418.68), (44, 418.4), (48, 418.1)]


def in_core(x, z, m=0):
    return CORE[0] - m <= x <= CORE[2] + m and CORE[1] - m <= z <= CORE[3] + m


# ------------------------------------------------------------------ lines
LINES = [
    # id, relation dir0, relation dir1, kind, colour, headway s, dwell s, vmax m/s
    dict(id='m2', rel=(79743, 4250695), kind='m2', colour='#e2007a', headway=240, dwell=20, vmax=13.0,
         name='m2 Ouchy-Olympique – Croisettes'),
    dict(id='m1', rel=(79742, 7664061), kind='m1', colour='#e2007a', headway=360, dwell=25, vmax=15.0,
         name='m1 Lausanne-Flon – Renens-Gare'),
    dict(id='t5', rel=('way:1265864958', 'way:1265864957'), kind='tram', colour='#2b39c4', headway=600, dwell=25, vmax=10.0,
         name='5 Lausanne-Flon – Renens-Gare'),
]

# Bessières: the m2 crosses the Flon valley on its own deck below the Pont Charles-Bessières (photos:
# Pont_Bessières_M2.jpg). The road deck is at 509.5–510 m (roads/bridges); the metro deck sits ~9 m lower.
BRIDGE_Y = {32643740: (500.6, 500.2)}


def chain(rel, ways):
    """Ordered polyline of a route relation: [(lat, lon, wayId)], member ways flipped as needed."""
    segs = []
    for m in rel['members']:
        if m['type'] == 'way' and m['role'] == '' and m.get('geometry'):
            segs.append((m['ref'], [(p['lat'], p['lon']) for p in m['geometry']]))
    out = []
    for k, (wid, g) in enumerate(segs):
        if not out:
            if len(segs) > 1:
                n0, n1 = segs[1][1][0], segs[1][1][-1]
                if g[0] in (n0, n1):
                    g = g[::-1]
            out = [(p[0], p[1], wid) for p in g]
            continue
        last = out[-1][:2]
        if g[-1] == last or (dist2(g[-1], last) < dist2(g[0], last)):
            g = g[::-1]
        out += [(p[0], p[1], wid) for p in g[1:]]
    return out


def dist2(a, b):
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2


def resample(xs, zs, wids, step_open, step_far, flagfn):
    """Uniform-ish resampling: step_open where the track is visible or in the core, coarser elsewhere."""
    P = [(xs[0], zs[0], wids[0])]
    for i in range(len(xs) - 1):
        x0, z0, x1, z1 = xs[i], zs[i], xs[i + 1], zs[i + 1]
        L = math.hypot(x1 - x0, z1 - z0)
        st = step_open if flagfn(wids[i], x0, z0) or flagfn(wids[i], x1, z1) else step_far
        n = max(1, int(math.ceil(L / st)))
        for k in range(1, n + 1):
            t = k / n
            P.append((x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, wids[i] if k < n else wids[min(i + 1, len(wids) - 1)]))
    # the way id of a point = the way of the segment that starts there; keep segment ids instead
    return P


def build_track(rel, ways, line):
    g = chain(rel, ways)
    loc = [to_local(lat, lon) for lat, lon, _ in g]
    xs = [p[0] for p in loc]; zs = [p[1] for p in loc]
    seg_w = [g[i + 1][2] for i in range(len(g) - 1)] + [g[-1][2]]  # way of segment i (i → i+1)

    def tags(w):
        return (ways.get(w) or {}).get('tags', {})

    def is_open(w):
        t = tags(w)
        return t.get('tunnel') in (None, 'no') and t.get('covered') in (None, 'no')

    def visible(w, x, z):
        return in_core(x, z, 150) and (is_open(w) or tags(w).get('covered') == 'yes')

    P = resample(xs, zs, seg_w, 4.0, 25.0, visible)
    # flags per point (segment starting at the point)
    n = len(P)
    flags = []
    for i in range(n):
        w = P[i][2]
        t = tags(w)
        f = 0
        if is_open(w):
            f |= 1
        if t.get('bridge') not in (None, 'no'):
            f |= 2
        if t.get('covered') == 'yes' and t.get('tunnel') in (None, 'no'):
            f |= 4
        if in_core(P[i][0], P[i][1]):
            f |= 8
        flags.append(f)
    # arc length
    s = [0.0]
    for i in range(1, n):
        s.append(s[-1] + math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
    s = np.array(s)
    # heights: open ground = DTM (min across a 2.4 m band, smoothed); bridges = linear between ends; tunnels =
    # linear between anchors, kept ≥ 7 m under the surface where the DTM is known.
    y = np.full(n, np.nan)
    for i in range(n):
        x, z, w = P[i]
        f = flags[i]
        if f & 1 and not f & 2:
            hs = []
            if i + 1 < n:
                dx, dz = P[i + 1][0] - x, P[i + 1][1] - z
            else:
                dx, dz = x - P[i - 1][0], z - P[i - 1][1]
            L = math.hypot(dx, dz) or 1
            nx, nz = -dz / L, dx / L
            for o in (-1.2, 0, 1.2):
                h = (terrain_m2 if line['kind'] == 'm2' else terrain)(x + nx * o, z + nz * o)
                if h is not None:
                    hs.append(h)
            if hs:
                y[i] = min(hs)
        if line['kind'] == 'tram' and f & 1:
            h = terrain(x, z)
            if h is not None:
                y[i] = h
    # m1: on its bench along the slope the 2 m ground cells mix the bed with the bank below it (3 m steps from one
    # point to the next, rails under the asphalt). The bed is as high as the ground on its uphill side, and the
    # line climbs at most 6.5 %; structures.js puts a wall under the low side.
    if line['kind'] == 'm1':
        free = [bool(flags[k] & 1 and not flags[k] & 2 and not np.isnan(y[k])) for k in range(n)]
        up = y.copy()
        for k in range(n):
            if free[k]:
                a, b = P[max(k - 1, 0)], P[min(k + 1, n - 1)]
                L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
                nx, nz = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
                up[k] = max([y[k]] + [h for h in (terrain(P[k][0] + nx * o, P[k][1] + nz * o) for o in (-1.6, -.8, 0, .8, 1.6)) if h is not None])
        for k in range(n):
            if free[k]:
                near = [up[j] for j in range(max(k - 2, 0), min(k + 3, n)) if free[j]]
                y[k] = np.median(near)
        for rng in (range(1, n), range(n - 2, -1, -1)):
            for k in rng:
                j = k - 1 if rng.step == 1 else k + 1
                if free[k] and free[j]:
                    y[k] = max(y[k], y[j] - 0.065 * abs(s[k] - s[j]))
    # bridges: ends from neighbours (or the fixed Bessières deck)
    i = 0
    while i < n:
        if flags[i] & 2:
            j = i
            while j + 1 < n and flags[j + 1] & 2:
                j += 1
            mx, mz = (P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2
            if line['kind'] == 'm2' and math.hypot(mx + 410, mz + 5) < 25:
                # over the Avenue Edouard-Dapples, beside the footbridge (roads: deck 422.5 → 421.3)
                ya, yb = (422.3, 421.2) if P[i][1] < P[j][1] else (421.2, 422.3)
            elif line['kind'] == 'm2' and math.hypot(mx - 198, mz + 768) < 40:
                # the Bessières deck: 500.6 at the east (Bessières station) end, 500.2 at the west end
                ya, yb = (500.6, 500.2) if P[i][0] > P[j][0] else (500.2, 500.6)
            else:
                ya = y[i - 1] if i > 0 and not np.isnan(y[i - 1]) else (terrain(P[i][0], P[i][1]) or 0)
                yb = y[j + 1] if j + 1 < n and not np.isnan(y[j + 1]) else (terrain(P[j + 1][0], P[j + 1][1]) if j + 1 < n else ya)
                if yb is None or np.isnan(yb):
                    yb = ya
            for k in range(i, min(j + 2, n)):
                t = (s[k] - s[i]) / max(s[min(j + 1, n - 1)] - s[i], 1e-6)
                y[k] = ya + (yb - ya) * t
            i = j + 2
        else:
            i += 1
    # approaches climb to the bridge ends at ≤ 10 % (only ever raises the at-grade profile)
    ends = [(s[k], y[k]) for k in range(n) if flags[k] & 2 and not np.isnan(y[k])]
    for k in range(n):
        if flags[k] & 1 and not flags[k] & 2 and not np.isnan(y[k]):
            for se, ye in ends:
                d = abs(s[k] - se)
                if d < 40:
                    y[k] = max(y[k], ye - 0.1 * d)
    # smooth open ground (DTM noise, kerbs): 3-tap median then a light box filter on open runs
    yo = y.copy()
    for i in range(1, n - 1):
        if flags[i] & 1 and not flags[i] & 2 and not np.isnan(y[i - 1]) and not np.isnan(y[i + 1]):
            yo[i] = np.median([y[i - 1], y[i], y[i + 1]])
    y = yo
    # m2 at grade: the rack-free line climbs at most 12 %; DTM kinks (bridge abutments, kerbs) gave 30 % steps.
    # Lower envelope with that grade (only lowers, so the track stays at or under the ground; the trench walls
    # and the terrain's metro bed follow). Bridge decks and their approach ramps are left alone.
    if line['kind'] == 'm2':
        G = 0.125
        near_bridge = [any(abs(s[k] - se) < 12 for se, _ in ends) for k in range(n)]
        free = [bool(flags[k] & 1 and not flags[k] & 2 and not near_bridge[k] and not np.isnan(y[k])) for k in range(n)]
        for rng in (range(1, n), range(n - 2, -1, -1)):
            for k in rng:
                j = k - 1 if rng.step == 1 else k + 1
                if free[k] and not np.isnan(y[j]) and flags[j] & 1:
                    y[k] = min(y[k], y[j] + G * abs(s[k] - s[j]))
        # Délices: the 2 m DTM cells under the edge of the slab mix slab and cutting; the rails are on the floor
        for k in range(n):
            if flags[k] & 1 and _orig is not None and 180 < P[k][1] < 192 and -475 < P[k][0] < -425:
                y[k] = min(y[k], 408.5)
        for k in range(n):
            if flags[k] & 1 and not flags[k] & 2 and -460 < P[k][0] < -390 and BED[0][0] <= P[k][1] <= BED[-1][0]:
                y[k] = np.interp(P[k][1], *zip(*BED))
    # tunnels / covered / outside the core: linear between known anchors
    known = ~np.isnan(y)
    if not known.any():
        y[:] = 400
    else:
        y = np.interp(s, s[known], y[known])
    for i in range(n):
        if line['kind'] == 'm2' and -400 < P[i][0] < -375 and -135 < P[i][1] < BED[0][0]:
            continue                 # the station Grancy stands in the open, its floor is the ground: nothing lies over the rails but its roof
        if not flags[i] & 1 and not flags[i] & 4:
            h = (terrain_m2 if line['kind'] == 'm2' else terrain)(P[i][0], P[i][1])
            if h is not None:
                # depth grows from the portal: 0 at the portal, 7 m under the surface after ~60 m
                d0 = portal_dist(i, s, flags)
                cover = min(7.0, d0 * 0.12)
                y[i] = min(y[i], h - cover)
    # m2 portals need ~4 m of ground over the rails. Where the tunnel starts under
    # shallower ground (Délices south: 0–2 m for the first 15 m), the cutting runs on until the cover is there:
    # those tunnel points become open (heights kept), the terrain's metro bed cuts them as trench.
    if line['kind'] == 'm2':
        grow = []
        for k in range(n):
            if not (flags[k] & 1 and flags[k] & 8) or flags[k] & 2:
                continue
            for d in (-1, 1):
                j = k + d
                if not (0 <= j < n) or flags[j] & (1 | 4) or not flags[j] & 8:
                    continue
                while 0 <= j < n and not flags[j] & (1 | 4) and flags[j] & 8 and abs(s[j] - s[k]) < 45:
                    h = terrain_m2(P[j][0], P[j][1])
                    if h is None or h - y[j] >= 3.8:
                        break
                    grow.append(j)
                    j += d
        for j in grow:
            flags[j] |= 1
        # Délices: a flag covers the segment that starts at its point, so on the southbound track the last open
        # point carried the opening 14 m under the station slab; both tracks go in at the slab's north edge.
        for i in range(n - 1):
            if flags[i] & 1 and not flags[i + 1] & 1 and 184 < P[i][1] < 190 and -475 < P[i][0] < -425:
                flags[i] &= ~1
        if grow:
            print(f'  {line["id"]}: {len(grow)} shallow tunnel points opened at portals', file=sys.stderr)
    # stops
    stops = []
    for m in rel['members']:
        if m['type'] == 'node' and m['role'].startswith('stop') and 'lat' in m:
            sx, sz = to_local(m['lat'], m['lon'])
            best, bs = 1e18, 0
            for i in range(n - 1):
                ax, az, bx, bz = P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]
                dx, dz = bx - ax, bz - az
                L2 = dx * dx + dz * dz or 1e-9
                t = max(0, min(1, ((sx - ax) * dx + (sz - az) * dz) / L2))
                d = (ax + dx * t - sx) ** 2 + (az + dz * t - sz) ** 2
                if d < best:
                    best, bs = d, s[i] + math.sqrt(L2) * t
            stops.append(dict(name=node_name(m['ref']), s=round(float(bs), 1)))
    # terminus stops exactly at the ends (the train stops with its front at the buffer)
    stops.sort(key=lambda q: q['s'])
    pts = []
    for i in range(n):
        pts += [round(P[i][0], 2), round(P[i][1], 2), round(float(y[i]), 2)]
    return dict(pts=pts, flags=flags, s=round(float(s[-1]), 1), stops=stops)


def portal_dist(i, s, flags):
    n = len(flags)
    best = 1e9
    for j in range(max(0, i - 80), min(n, i + 80)):
        if flags[j] & 1:
            best = min(best, abs(s[j] - s[i]))
    return best


NODES = {}


def tram_rel(wid, ways, els):
    """The tram 5 relations carry no ways yet: one way per direction + the tram_stop stop positions on it."""
    w = ways[wid]
    g = w['geometry']
    members = [dict(type='way', ref=wid, role='', geometry=g)]
    loc = [to_local(p['lat'], p['lon']) for p in g]
    for e in els:
        t = e.get('tags', {})
        if e['type'] == 'node' and t.get('railway') == 'tram_stop':
            x, z = to_local(e['lat'], e['lon'])
            dmin = min(seg_dist(x, z, loc[i], loc[i + 1]) for i in range(len(loc) - 1))
            if dmin < 1.0:
                members.append(dict(type='node', ref=e['id'], role='stop', lat=e['lat'], lon=e['lon']))
    return dict(members=members)


def seg_dist(x, z, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    L2 = dx * dx + dz * dz or 1e-9
    t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2))
    return math.hypot(a[0] + dx * t - x, a[1] + dz * t - z)


def node_name(nid):
    t = (NODES.get(nid) or {}).get('tags', {})
    return t.get('name') or ''


# ------------------------------------------------------------------ station entrances (w14)
# Every m2 entrance inside the core, one by one. Position, type and direction come from the OSM ways that end on the
# `subway_entrance` / `elevator` nodes (ids in `osm`), looks and signs from the Commons photos named in README.md.
#   x, z = middle of the door on the ground, n = (nx, nz) outward, W = opening. Kinds:
#   door     glazed doors in a building front or a retaining wall (plate = [width, height] of cladding round them)
#   edicule  the same in a free-standing concrete frame, depth = its length behind the doors
#   lift     lift kiosk (style glass: Bessières; white: Riponne), size = [across, deep], roof = height of its top (m, laser), low = lower
#            canopy round it [across from, to, out from, to, height]
#            style tower: the public lift at the Pont Bessières, foot = street at its lower door (at its back), edge = {rail, post, glass} beside it
#   station  a whole building of its own (ring; side = glass | white, deck = sedum | white | dark, thick = roof edge, over = eaves,
#            solid = 1: has a collider of its own); its doors are separate `door` entries
#   shelter  open roof over lifts (ring: 1-2 and 0-3 are the long sides; lifts [x, z, turn from n]; posts per side), awning = lower glass canopy beside it [four corners, height]
# roof of station and shelter = its top as measured: [height at (x, z) of the entry, rise per metre east, per metre south]
#   below    the hall at the top of the stairs from the Rue Saint-Martin to Bessières (one place, src/world/metro/bessieres.js)
#   totem    only the sign column
# totem = [across, out] in the door's frame, or None. hide / open: footprint ids whose generic model / collider goes.
V = lambda dx, dz: (dx / math.hypot(dx, dz), dz / math.hypot(dx, dz))
M2 = ['m2']
ENTRANCES = [
    dict(name='Ouchy-Olympique', kind='door', x=-589.3, z=784.4, n=V(-.23, .97), W=3.2, sign='ouchy', totem=None, osm=[3218892759, 796231203]),
    dict(name='Ouchy-Olympique', kind='door', x=-581.9, z=744.6, n=V(-.977, -.212), W=2.6, totem=[-2.6, 1.0], osm=[3218893366, 796231201]),
    # the lift's house: white, flat roof rising to the north, closed but for the doors in its west wall (laser 2025: roof 400.4-400.9 m)
    dict(name='Jordils', kind='station', x=-514.7, z=492.0, n=V(-.98, -.198), osm=[44781669], totem=None, solid=1, side='white', deck='white', thick=.3, over=.27,
         roof=[400.63, .0158, -.0344], ring=[[-517.82, 497.94], [-513.85, 498.74], [-511.52, 487.22], [-515.49, 486.42]]),
    dict(name='Jordils', kind='door', x=-516.34, z=490.6, n=V(-.98, -.198), W=2.2, totem=[4.2, 1.4], osm=[12376293248]),
    dict(name='Grancy', kind='station', x=-394.4, z=-88.5, n=V(-.977, -.212), roof=[430.76, .0108, -.0443], hide_at=[[-394.4, -88.5]], osm=[303529830], totem=None,
         ring=[[-402.3, -66.1], [-395, -64.5], [-393.5, -71.2], [-391.1, -70.6], [-384.4, -100.4], [-387.2, -101], [-384.34, -114.15],
               [-391.64, -115.55], [-395.2, -99.2], [-397.9, -99.8], [-404.2, -70.4], [-401.6, -69.4]]),
    dict(name='Grancy', kind='door', x=-401.08, z=-85.2, n=V(-.977, -.212), W=2.4, totem=None, osm=[673613202, 957931313]),
    dict(name='Grancy', kind='door', x=-387.72, z=-85.5, n=V(.977, .212), W=2.4, totem=None, osm=[673613132, 957931312]),
    dict(name='Lausanne-Gare', kind='door', x=-347.3, z=-374.99, n=V(-.213, .977), W=3.4, canopy=1.6, totem=None, osm=[8498045911, 883870853]),
    dict(name='Lausanne-Gare', kind='door', x=-338.0, z=-372.97, n=V(-.213, .977), W=2.4, canopy=1.6, totem=None, osm=[3218862499, 1225364496]),
    dict(name='Lausanne-Gare', kind='door', x=-325.6, z=-370.27, n=V(-.213, .977), W=3.4, canopy=1.6, totem=[-3.0, 2.2], osm=[8220208766, 883870846]),
    dict(name='Lausanne-Flon', kind='door', x=-265.8, z=-685.5, n=V(.218, -.976), W=4.6, sign='metro', totem=[4.0, 1.4], osm=[1420431313, 128555670]),
    dict(name='Lausanne-Flon', kind='door', x=-242.6, z=-708.1, n=V(.978, .21), W=3.2, plate=[13.3, 3.3], totem=[-3.4, 2.0], osm=[1420431456, 918230619]),
    dict(name='Lausanne-Flon', kind='door', x=-266.45, z=-716.2, n=V(-.967, -.255), W=2.6, totem=[-3.0, 1.0], osm=[3368237799, 864196552]),
    dict(name='Lausanne-Flon', kind='edicule', x=-283.6, z=-786.7, n=V(-.71, .70), W=2.2, depth=1.8, totem=[2.4, 0.5], osm=[3224975670, 938961587]),
    dict(name='Riponne - Maurice Béjart', kind='lift', style='white', x=-80.23, z=-956.01, n=V(.974, .228), size=[2.8, 4.2], roof=503.35, totem=None, osm=[431520555, 342270997]),
    dict(name='Riponne - Maurice Béjart', kind='lift', style='white', x=-77.38, z=-967.36, n=V(.974, .228), size=[2.8, 4.1], roof=503.35, totem=None, osm=[431520556, 342270998]),
    dict(name='Riponne - Maurice Béjart', kind='door', x=-113.1, z=-951.06, n=V(-.4, .917), W=2.8, totem=None,
         osm=[3491832610, 126797959, 53013896]),
    # platform-level door at the top of the steps 340412366, under the south end of the bridge
    dict(name='Bessières', kind='door', x=221.81, z=-731.16, n=V(-.674, .738), W=2.0, plate=[2.9, 4.2], totem=None, osm=[2377810782, 340412366]),
    dict(name='Bessières', kind='lift', style='glass', x=227.81, z=-724.87, n=V(.735, -.678), size=[6.0, 3.0], roof=519.7, low=[-3.2, 4.2, -1.8, 1.75, 518.17], totem=None, osm=[366998091, 1086374546]),
    dict(name='Bessières', kind='lift', style='glass', x=241.86, z=-737.1, n=V(-.735, .678), size=[6.0, 3.0], roof=519.7, low=[-4.2, 3.2, -1.8, 1.75, 518.17], totem=None, osm=[366998096, 1086374541]),
    # the public lift beside the obelisk, down to the Rue Saint-Martin (photos of the lift house and of the tower from the street; place: its roof in the laser
    # points of 2025, 519.8 m, 3.0 x 3.4 m, its canopy at 518.1 m on the bridge's side). foot = the street at its lower door, on the other side; edge = what stands round the pit between it and the
    # bridge: a railing, a stone post, glass on a low wall
    dict(name='Bessières', kind='lift', style='tower', x=238.1, z=-745.78, n=V(.678, .735), size=[3.0, 3.4], roof=520.0, foot=492.6,
         edge=dict(rail=[[233.31, -744.49], [235.55, -742.07]], post=[235.75, -741.9], glass=[[235.95, -742.15], [237.58, -744.14]]), totem=None, osm=[]),
    # the stairs from the Rue Saint-Martin beside it (pipeline/stairs/by_hand.json, 114) end in a hall under the pavement: src/world/metro/bessieres.js. x, z = before their
    # lowest step, heading out to the street
    dict(name='Bessières', kind='below', x=230.89, z=-749.26, n=V(-.677, -.735), totem=None, osm=[]),
    dict(name='Ours', kind='shelter', x=517.2, z=-776.3, n=V(.32, -.947), roof=[538.92, 0, 0], hide_at=[[517, -776]], open=True, totem=[-15.0, 2.0],
         awning=[[508.31, -781.82], [531.35, -774.42], [532.02, -776.52], [508.98, -783.92], 537.25],
         ring=[[506.75, -776.65], [508.45, -782.0], [529.2, -775.35], [527.5, -770.0]], lifts=[[524.1, -774.0], [512.0, -778.0]],
         osm=[239714490, 9954230621, 9954230617, 2474920350, 3476351510]),
    # the hospital entrance (bicycle=yes) leads through the west wing to the two lifts inside: one door on the Rue du Bugnon, where the path
    # from the street goes in under the tower, south of the wall of the terrace (laser, photo, OSM 914189478)
    dict(name='CHUV', kind='door', x=574.15, z=-1320.6, n=V(-.99, -.141), W=4.2, sign='metro', totem=[-3.6, 1.6],
         osm=[14184660814, 2490059822, 2498456320, 2498456323]),
    # (the house there was what the laser sees of the hall; since the terrace on it is ground (terrain/tops_places.json h198) there is none)
    # the hall over the tracks on the north side: glass front to the sunken forecourt, flat dark roof with a white edge at 583.1 m
    dict(name='CHUV', kind='station', x=596.5, z=-1378.0, n=V(.0506, -.9987), solid=1, deck='dark', thick=.45, over=.12, roof=[583.16, 0, 0],
         totem=None, osm=[315778170, 315778171], ring=[[588.08, -1381.45], [606.23, -1380.03], [605.43, -1372.39], [587.72, -1374.25]]),
    dict(name='CHUV', kind='door', x=590.27, z=-1381.28, n=V(.078, -.997), W=2.6, totem=None, osm=[14184618331, 1559271783]),
    dict(name='CHUV', kind='door', x=601.44, z=-1380.41, n=V(.078, -.997), W=2.6, totem=[-3.4, 0.45], osm=[14184618334, 1559273834]),
    # m1 only (sign columns, positions of the w7 build)
    dict(name='Vigie', kind='totem', lines=['m1'], x=-743.94, z=-818.74, n=(-.43, .903), osm=[380845836]),
    dict(name='Vigie', kind='totem', lines=['m1'], x=-804.16, z=-846.58, n=(-.441, .897), osm=[973818111]),
]
# Open stairs and ramps cut into the ground (metro and underpasses): wells.py


def read_footprints(b, struct):
    """[(id, ring)] of footprints.bin (format: src/world/buildings/colliders.js)"""
    assert b[:4] == b'CMF1'
    out, o = [], 8
    for _ in range(struct.unpack_from('<I', b, 4)[0]):
        i, _lo, _hi, n = struct.unpack_from('<IffI', b, o)
        q = struct.unpack_from(f'<{2 * n}f', b, o + 16)
        out.append((i, list(zip(q[::2], q[1::2]))))
        o += 16 + 8 * n
    return out


def house_at(x, z, _f={}):
    """footprint id of the generic house over (x, z): the numbers move with every build of the houses"""
    if not _f:
        import gzip
        import struct
        b = gzip.open(os.path.join(ROOT, 'public/data/buildings/footprints.bin.gz')).read()
        _f['rings'] = read_footprints(b, struct)
    for i, ring in _f['rings']:
        c = False
        for (ax, az), (bx, bz) in zip(ring, ring[1:] + ring[:1]):
            if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
                c = not c
        if c:
            return i
    return None


def houses(e, d):
    """hide_at (places) -> hide (numbers), open=True -> the same without collider"""
    ids = [i for i in (house_at(*q) for q in e.get('hide_at', [])) if i is not None]
    if len(ids) < len(e.get('hide_at', [])):   # an outline changed: name a place well inside the house (test/metro.test.js looks for it)
        print(f"  {e['name']}: no house at {e['hide_at']}", file=sys.stderr)
    if ids:
        d['hide'] = ids
        if e.get('open'):
            d['open'] = ids


def game_ground(points):
    """Ground heights as the game has them: cut along the walls, unlike the bare grid of `terrain` (a door beside a wall stood 3 m up)"""
    r = subprocess.run(['node', os.path.join(ROOT, 'pipeline/metro/ground.mjs')], input=json.dumps(points), capture_output=True, text=True, cwd=ROOT, check=True)
    return json.loads(r.stdout)


SILL_AT = (0, 1.0, 1.5, 2.0)


def sill(y):
    """Height of a threshold from the ground SILL_AT m further out than the pavement in front of the door. Where a wall's grid cell still leaks
    through there (more than 1.5 m over the ground 2 to 3 m out: report 20, a door 3 m up in the front) the ground further out counts."""
    far = sorted(y[1:])[1]
    return far if y[0] > far + 1.5 else y[0]


def entrances():
    out = []
    far_out = lambda e: {'lift': e.get('size', [0, 0])[1] / 2 + 1.0, 'door': 1.0, 'edicule': 1.0}.get(e['kind'], 0)
    ground = game_ground([[e['x'] + e['n'][0] * d, e['z'] + e['n'][1] * d] for e in ENTRANCES for d in ([far_out(e) + q for q in SILL_AT] if far_out(e) else [0] * 4)])
    for k, e in enumerate(ENTRANCES):
        nx, nz = e['n']
        x, z = e['x'], e['z']
        d = dict(name=e['name'], lines=e.get('lines') or (['m1', 'm2'] if e['name'] == 'Lausanne-Flon' else M2), kind=e['kind'],
                 x=x, z=z, heading=round(math.atan2(nx, -nz), 3))
        d['y'] = round(sill(ground[4 * k:4 * k + 4]), 2)
        for k in ('W', 'size', 'depth', 'style', 'plate', 'canopy', 'sign', 'totem', 'ring', 'lifts', 'posts', 'roof', 'low', 'awning', 'side', 'deck',
                  'thick', 'over', 'solid', 'osm', 'foot', 'edge'):
            if e.get(k) is not None:
                d[k] = e[k]
        houses(e, d)
        out.append(d)
    return out


def stairwells(cuts):
    out, base = [], {}
    for w in cuts:
        (ax, az), (bx, bz) = w['a'], w['b']
        L = math.hypot(bx - ax, bz - az)
        tx, tz = (bx - ax) / L, (bz - az) / L
        ya, yb = terrain(ax - tx * .3, az - tz * .3), terrain(bx + tx * .3, bz + tz * .3)
        ya = w.get('y', ya)
        ya = base.setdefault(w.get('group', id(w)), ya)  # cuts that join share the level of the first one's top
        prof = [[u, round(yb if q == 'b' else ya - q, 2)] for u, q in w['prof']]
        # ground beside the cut (guards, wall tops, hole ceiling), every ~2 m on both sides
        n = max(2, math.ceil(L / 2))
        rim = [[0, ya, ya], [round(L, 2), ya, ya]] if 'y' in w else [[round(L * k / n, 2)] + [round(terrain(ax + tx * L * k / n - tz * sd * (w['w'] / 2 + .5), az + tz * L * k / n + tx * sd * (w['w'] / 2 + .5)), 2)
                for sd in (-1, 1)] for k in range(n + 1)]
        d = dict(name=w['name'], lines=[] if w.get('underpass') else w.get('lines') or M2, a=w['a'], b=w['b'], w=w['w'], y=round(ya, 2),
                 drop=round(ya - min(p[1] for p in prof), 2), prof=prof, rim=rim)
        for k in ('underpass', 'platform', 'hall', 'group', 'part', 'steps', 'cover', 'head', 'ends', 'guard', 'gh', 'bar', 'wall', 'gaps', 'doors', 'pass', 'rails', 'esc', 'lane', 'enter', 'cut', 'canopy',
                  'roof', 'skylight', 'totem', 'glaze', 'ways', 'osm'):
            if w.get(k) is not None:
                d[k] = w[k]
        houses(w, d)
        # the ground dips below the ceiling inside the covered end (Riponne: the DTM has the old ramp): cut it too
        if d.get('cover', L) < L and any(
                terrain(ax + tx * u - tz * v, az + tz * u + tx * v) < prof[-1][1] + w.get('head', 2.7)
                for u in np.linspace(d['cover'], L, 4) for v in np.linspace(-w['w'] / 2 + .2, w['w'] / 2 - .2, 4)):
            d['under'] = True
        out.append(d)
    return out


# Track mouths whose terrain cell climbs inside or right before the opening (Grancy: a spike on the east track;
# glass = the station's glass wall starts there, over the trains): Délices, where the slab edge rises 4.5 m within one
# grid cell. a -> b into the tunnel, w clear width, top / h ceiling and height of the opening (top below the
# ground behind the headwall, or the cut opens a hole in it; back = ceiling behind the headwall, where the ground
# there is lower than top; under a station the floor of structures.js, STATION_FLOOR long, closes the cut), out = m before a.
HOLES = [dict(name='Délices', a=[-452.6, 186.3], b=[-453.2, 189.2], w=7.8, top=412.6, h=4.1, out=1.2),
         dict(name='Grancy', a=[-398.65, -65.34], b=[-397.0, -74.2], w=7.8, top=428.9, back=429.0, h=4.4, out=3.6, glass=429.05)]


def wall_gaps(lines, roads):
    """Where a road/footbridge crosses an open at-grade metro corridor: [x, z, r] (fences are cut there), and
    level crossings of the m1: [x, z, r, 1] (fence open, rails flush with the road)."""
    segs = []
    for L in lines:
        for tr in L['tracks']:
            p, f = tr['pts'], tr['flags']
            for i in range(len(f) - 1):
                if f[i] & 1 and f[i] & 8 and not f[i] & 2:
                    segs.append((p[3 * i], p[3 * i + 1], p[3 * i + 3], p[3 * i + 4]))
    gaps = []
    for w in roads['ways']:
        if not w.get('bridge'):
            continue
        q = w['pts']
        for i in range(0, len(q) - 2, 2):
            for a in segs:
                hit = seg_x(a, (q[i], q[i + 1], q[i + 2], q[i + 3]))
                if hit and not any(math.hypot(g[0] - hit[0], g[1] - hit[1]) < 2 for g in gaps):
                    gaps.append([round(hit[0], 2), round(hit[1], 2), round((w.get('width') or 2) / 2 + 1.2, 2)])
    # level crossings of the m1: a way on the ground that meets the open track at its own height
    for L in lines:
        if L['id'] != 'm1':
            continue
        p, f = L['tracks'][0]['pts'], L['tracks'][0]['flags']
        for w in roads['ways']:
            if w.get('bridge') or w.get('tunnel') or w.get('steps'):
                continue
            q = w['pts']
            for i in range(0, len(q) - 2, 2):
                for k in range(len(f) - 1):
                    if not (f[k] & 1 and f[k] & 8) or f[k] & 2:
                        continue
                    hit = seg_x((p[3 * k], p[3 * k + 1], p[3 * k + 3], p[3 * k + 4]), (q[i], q[i + 1], q[i + 2], q[i + 3]))
                    g = hit and terrain(*hit)
                    if hit and g is not None and abs(g - p[3 * k + 2]) < 1.2:
                        gaps.append([round(hit[0], 2), round(hit[1], 2), round((w.get('width') or 2) / 2 + 0.6, 2), 1])
    return gaps


MAST_EVERY, MAST_NEAR, MAST_FAR, MAST_KERB = 32, 2.1, 12.5, .35    # m: along the track; from its middle (a tram is 1.33 m wide on each side); behind a kerb


def tram_masts(lines, roads):
    """track['masts'] = [[s, m to the right], ...]: on the outer side of its track, at the first place clear of every carriageway and house, up to 12 m
    along the track from where it is due. At a fixed 3.3 m from the track 53 of 57 stood in a lane (w19)."""
    sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'roads'))
    import street
    from shapely import STRtree
    from shapely.geometry import Point, Polygon
    NO = ('footway', 'path', 'steps', 'pedestrian', 'platform', 'elevator', 'cycleway')
    solid = [street.outline(w) for w in roads['ways'] if w['kind'] not in NO and not w.get('area') and not w.get('tunnel') and not w.get('bridge')]
    for el in json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))['elements']:
        if el['type'] == 'way' and 'building' in el.get('tags', {}) and len(el.get('geometry', [])) > 3:
            solid.append(Polygon([to_local(p['lat'], p['lon']) for p in el['geometry']]).buffer(0))
    tree = STRtree(solid)
    free = lambda x, z: not len(tree.query(Point(x, z), predicate='dwithin', distance=MAST_KERB))
    for L in lines:
        if L['kind'] != 'tram':
            continue
        P = [np.array(t['pts']).reshape(-1, 3) for t in L['tracks']]
        for k, t in enumerate(L['tracks']):
            p, o = P[k], P[1 - k]
            s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
            seen = np.array(t['flags']) & 9 == 9
            t['masts'], left = [], 0
            for due in np.arange(math.ceil(s[seen][0] / MAST_EVERY) * MAST_EVERY, s[seen][-1], MAST_EVERY):
                best = None
                for d in (0, 4, -4, 8, -8, 12, -12):
                    if not s[seen][0] <= due + d < s[seen][-1] - 1:
                        continue
                    (x, z), (u, v) = [[np.interp(due + d + e, s, p[:, c]) for c in (0, 1)] for e in (0, 1)]
                    rx, rz = z - v, u - x
                    rx, rz = rx / math.hypot(rx, rz), rz / math.hypot(rx, rz)
                    q = o[np.argmin(np.hypot(o[:, 0] - x, o[:, 1] - z))]
                    side = -1 if (q[0] - x) * rx + (q[1] - z) * rz > 0 else 1
                    for a in np.arange(MAST_NEAR, MAST_FAR if best is None else best[0] - abs(d) / 4, .1):
                        if free(x + rx * side * a, z + rz * side * a):
                            best = (a + abs(d) / 4, float(due + d), round(float(side * a), 2))
                            break
                if best:
                    t['masts'].append([best[1], best[2]])
                else:
                    left += 1
            print(L['id'], k, 'masts', len(t['masts']), 'no place for', left, 'across', [m[1] for m in t['masts']])


BED_EVERY, BED_FAR, BED_MOUTH = 4, 9., .7      # m along the line; how far to its sides a carriageway counts; a side street that only grazes the tracks


# Where a tram stands: the middle of its platforms (src/world/metro/stops-plan.js); the map's stop positions lie up to 19 m from there.
STOP_AT = {'Port-Franc': (-551.0, -901.35), 'EPSIC': (-1002.98, -1032.21)}


def tram_stops(lines):
    for t in (t for L in lines if L['kind'] == 'tram' for t in L['tracks']):
        p = np.array(t['pts']).reshape(-1, 3)[:, :2]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        for q in t['stops']:
            if q['name'] in STOP_AT:
                at = np.arange(max(0, q['s'] - 60), q['s'] + 60, .1)
                q['s'] = round(float(at[np.argmin(np.hypot(np.interp(at, s, p[:, 0]) - STOP_AT[q['name']][0], np.interp(at, s, p[:, 1]) - STOP_AT[q['name']][1]))]), 1)


def tram_bed(lines, roads):
    """line['bed'] = [[x, z, north, south, kind], ...]: along the middle between the two tracks, how far it is to the carriageway on each side
    (0 = none within BED_FAR). kind 0: a bed of its own between two lanes; 1: a street of concrete from kerb to kerb, the distances are those to its kerbs;
    2: a carriageway of asphalt crosses the tracks (src/world/metro/bed.js)."""
    sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'roads'))
    import street
    from shapely import STRtree
    from shapely.geometry import LineString, Point
    NO = ('footway', 'path', 'steps', 'pedestrian', 'platform', 'elevator', 'cycleway')
    ways = [w for w in roads['ways'] if w['kind'] not in NO and not w.get('area') and not w.get('tunnel') and not w.get('bridge')]
    shape = [street.outline(w) for w in ways]
    tree = STRtree(shape)
    for L in lines:
        if L['kind'] != 'tram':
            continue
        p, o = [np.array(t['pts']).reshape(-1, 3)[:, :2] for t in L['tracks']]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        seen = np.array(L['tracks'][0]['flags']) & 9 == 9
        L['bed'] = []
        for at in np.arange(s[seen][0], s[seen][-1], BED_EVERY):
            a, b = [np.array([np.interp(at + e, s, p[:, c]) for c in (0, 1)]) for e in (0, 1)]
            d = (b - a) / math.hypot(*(b - a))
            south = np.array([d[1], -d[0]])                     # track 0 runs west
            q = o[np.argmin(np.hypot(*(o - a).T))]
            mid = a + south * ((q - a) @ south) / 2
            sides, concrete, over = [], False, []
            for m in (-1, 1):
                ray, near, far = LineString([mid, mid + south * m * BED_FAR]), 0, 0
                for i in tree.query(ray, predicate='intersects'):
                    g = shape[i].intersection(ray)
                    for h in getattr(g, 'geoms', [g]):
                        if h.length < .3:
                            continue
                        c = [Point(mid).distance(Point(v)) for v in h.coords]
                        if ways[i]['surface'] == 'concrete' or ways[i]['id'] == 550836252:      # (at Port-Franc the map does not name the surface; photos of December 2026)
                            concrete = concrete or min(c) < .1
                            far = max(far, max(c))
                        elif min(c) < .1:
                            over.append(m if max(c) > BED_MOUTH else 0)
                        else:
                            near = min(near or 99, min(c))
                sides.append((near, far))
            kind = 1 if concrete else 2 if {-1, 1} <= set(over) else 0
            L['bed'].append([*[round(float(v), 2) for v in mid], *[round(float(f if kind == 1 else n), 2) for n, f in sides], kind])
        # where one walks over the tracks: the painted crossings of the survey that lead to them, m along the bed
        line, L['cross'], L['platforms'] = LineString([b[:2] for b in L['bed']]), [], [list(v) for v in STOP_AT.values()]
        for z in json.load(open(os.path.join(ROOT, 'pipeline', 'roads', 'street_survey.json')))['zebras']:
            a, b = np.array(z[2:4]), np.array(z[4:6])
            d = (b - a) / math.hypot(*(b - a)) * 3
            hit = LineString([a - d, b + d]).intersection(line)
            if hit.geom_type == 'Point' and all(abs(line.project(hit) - c) > 6 for c in L['cross']):
                L['cross'].append(round(line.project(hit), 1))
        print(L['id'], 'crossings at', L['cross'])
        print(L['id'], 'bed', len(L['bed']), 'kinds', [sum(b[4] == k for b in L['bed']) for k in (0, 1, 2)])


def seg_x(a, b):
    x1, z1, x2, z2 = a; x3, z3, x4, z4 = b
    d = (x1 - x2) * (z3 - z4) - (z1 - z2) * (x3 - x4)
    if abs(d) < 1e-9:
        return None
    t = ((x1 - x3) * (z3 - z4) - (z1 - z3) * (x3 - x4)) / d
    u = -((x1 - x2) * (z1 - z3) - (z1 - z2) * (x1 - x3)) / d
    if 0 <= t <= 1 and 0 <= u <= 1:
        return (x1 + t * (x2 - x1), z1 + t * (z2 - z1))
    return None


def main():
    d = json.load(open(RAW))
    els = d['elements']
    ways = {e['id']: e for e in els if e['type'] == 'way'}
    rels = {e['id']: e for e in els if e['type'] == 'relation'}
    for e in els:
        if e['type'] == 'node':
            NODES[e['id']] = e
    out_lines = []
    for L in LINES:
        tracks = [build_track(rels[r] if isinstance(r, int) else tram_rel(int(r[4:]), ways, els), ways, L) for r in L['rel']]
        if L['kind'] == 'm2':
            profile_m2.lay(tracks)          # tunnels and stations: the line as built
        out_lines.append(dict(id=L['id'], name=L['name'], kind=L['kind'], colour=L['colour'], headway=L['headway'],
                              dwell=L['dwell'], vmax=L['vmax'], tracks=tracks))
        for k, tr in enumerate(tracks):
            print(L['id'], k, 'len %.0f m' % tr['s'], 'pts', len(tr['flags']), 'stops', [q['name'] for q in tr['stops']][:4], '…')
    roads = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))
    tram_masts(out_lines, roads)
    tram_bed(out_lines, roads)
    tram_stops(out_lines)
    ent = entrances()
    gaps = wall_gaps(out_lines, roads)
    print('wall gaps (bridges over open track):', gaps)
    wells, quays = stairwells(STAIRWELLS), stairwells(PLATFORM_STAIRS + HALL_STAIRS)
    os.makedirs(OUT, exist_ok=True)
    data = dict(version=1, source='OpenStreetMap contributors (ODbL), Overpass ' + d['osm3s']['timestamp_osm_base'],
                lines=out_lines, entrances=ent, gaps=gaps, stairwells=wells, platformStairs=quays, holes=HOLES, platformHoles=under_platforms())
    p = os.path.join(OUT, 'metro.json')
    json.dump(data, open(p, 'w'), separators=(',', ':'))
    print('wrote', p, os.path.getsize(p), 'bytes;', len(ent), 'entrances')


if __name__ == '__main__':
    main()
