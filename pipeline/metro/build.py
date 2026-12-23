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
import json, math, os, sys
import numpy as np
from pyproj import Transformer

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
                h = terrain(x + nx * o, z + nz * o)
                if h is not None:
                    hs.append(h)
            if hs:
                y[i] = min(hs)
        if line['kind'] == 'tram' and f & 1:
            h = terrain(x, z)
            if h is not None:
                y[i] = h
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
    # tunnels / covered / outside the core: linear between known anchors
    known = ~np.isnan(y)
    if not known.any():
        y[:] = 400
    else:
        y = np.interp(s, s[known], y[known])
    for i in range(n):
        if not flags[i] & 1 and not flags[i] & 4:
            h = terrain(P[i][0], P[i][1])
            if h is not None:
                # depth grows from the portal: 0 at the portal, 7 m under the surface after ~60 m
                d0 = portal_dist(i, s, flags)
                cover = min(7.0, d0 * 0.12)
                y[i] = min(y[i], h - cover)
    # m2 portals need ~5 m of ground over the rails (portal box: rail + 5.2 m). Where the tunnel starts under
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
                    h = terrain(P[j][0], P[j][1])
                    if h is None or h - y[j] >= 5.0:
                        break
                    grow.append(j)
                    j += d
        for j in grow:
            flags[j] |= 1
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


# ------------------------------------------------------------------ station entrances
STATION_OF = [  # (station name, lines) for entrances by nearest station node
]


LINES_AT = {
    'Ouchy-Olympique': ['m2'], 'Jordils': ['m2'], 'Délices': ['m2'], 'Grancy': ['m2'], 'Lausanne-Gare': ['m2'],
    'Lausanne-Flon': ['m1', 'm2'], 'Riponne - Maurice Béjart': ['m2'], 'Bessières': ['m2'], 'Ours': ['m2'],
    'CHUV': ['m2'], 'Vigie': ['m1'],
}
LIFTS = {'Bessières'}  # glass lift kiosks at street level (photo Lausanne-Bessières-métro-a.jpg)
# stations whose entrances are doors in a building front: (a point on the façade, façade direction, door width).
# Lausanne-Gare: the m2 entrance nodes sit ~2 m inside the block on the north side of the Place de la Gare; the
# façade line was measured on the swissBUILDINGS3D block in the game (ray casts). The entrance becomes a glazed
# portal with a lit sign band, a glass canopy and a projecting "m" box; the totem moves out onto the pavement.
# open stairwells down to a station from the street (OSM: barrier=wall way 862089270 around steps way 315754583,
# 26 steps, level 0 → -1, onto the m2 platform under the Place de la Gare). a = open top end (mouth), b = the end
# where the stair goes on under the square; w = width between the parapets; drop = depth of the open part at b.
STAIRWELLS = [dict(name='Lausanne-Gare', lines=['m2'], a=[-351.25, -368.65], b=[-343.75, -367.05], w=4.0, drop=2.9,
                   osm=[862089270, 315754583])]
HALLS = {'Lausanne-Gare': ((-336.0, -372.53), (0.977, 0.213), 4.6)}


def entrances(els, roads):
    stations = []
    for e in els:
        t = e.get('tags', {})
        if e['type'] == 'node' and t.get('railway') in ('halt', 'station') and t.get('name') in LINES_AT:
            x, z = to_local(e['lat'], e['lon'])
            stations.append((t['name'], x, z))
    stations.append(('Lausanne-Flon', -262.0, -700.0))  # m2 Flon hall (no station node with the subway tag)
    raw = []
    for e in els:
        t = e.get('tags', {})
        if e['type'] == 'node' and t.get('railway') == 'subway_entrance':
            x, z = to_local(e['lat'], e['lon'])
            if not in_core(x, z):
                continue
            st = min(stations, key=lambda q: (q[1] - x) ** 2 + (q[2] - z) ** 2)
            if math.hypot(st[1] - x, st[2] - z) > 120:
                continue  # e.g. the LEB at Chauderon
            raw.append([x, z, st[0], e['id']])
    # one totem per group of entrances closer than 14 m
    groups = []
    for r in raw:
        g = next((g for g in groups if g[2] == r[2] and math.hypot(g[0] - r[0], g[1] - r[1]) < 14), None)
        if g is None:
            groups.append(r[:3] + [[r[3]], 1])
        else:
            n = g[4]
            g[0] = (g[0] * n + r[0]) / (n + 1); g[1] = (g[1] * n + r[1]) / (n + 1); g[3].append(r[3]); g[4] += 1
    # orientation: panel faces the nearest street; keep out of the carriageway
    segs = []
    for w in roads['ways']:
        if w.get('tunnel') or w.get('bridge') or w['kind'] in ('footway', 'steps', 'path', 'corridor', 'platform', 'elevator'):
            continue
        p = w['pts']
        for i in range(0, len(p) - 2, 2):
            segs.append((p[i], p[i + 1], p[i + 2], p[i + 3], w.get('width') or 6))
    feet = []
    for w in roads['ways']:
        if w.get('tunnel') or w.get('bridge') or w['kind'] not in ('footway', 'steps', 'path', 'pedestrian', 'cycleway'):
            continue
        p = w['pts']
        for i in range(0, len(p) - 2, 2):
            feet.append((p[i], p[i + 1], p[i + 2], p[i + 3], w.get('width') or 2))
    out = []
    for x, z, name, ids, n in groups:
        gx, gz = x, z
        best = None
        for ax, az, bx, bz, wd in segs:
            if abs(ax - x) > 60 and abs(bx - x) > 60:
                continue
            dx, dz = bx - ax, bz - az
            L2 = dx * dx + dz * dz or 1e-9
            t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L2))
            px, pz = ax + dx * t, az + dz * t
            d = math.hypot(px - x, pz - z)
            if best is None or d - wd / 2 < best[0]:
                best = (d - wd / 2, px, pz, wd, dx, dz)
        heading = 0.0
        if best:
            dd, px, pz, wd, dx, dz = best
            vx, vz = x - px, z - pz
            L = math.hypot(vx, vz) or 1
            # face the street: the panel's front (−forward) looks at the road → forward points away from it
            heading = math.atan2(vx / L, -vz / L)
            if dd < 0.9:  # inside the carriageway: push to the kerb + 0.9 m
                k = (wd / 2 + 0.9) / L
                x, z = px + vx * k, pz + vz * k
        # off footpaths too: the totem stands beside the path, not in it
        for _ in range(3):
            for ax, az, bx, bz, wd in feet:
                if abs(ax - x) > 30 and abs(bx - x) > 30:
                    continue
                dx, dz = bx - ax, bz - az
                L2 = dx * dx + dz * dz or 1e-9
                t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L2))
                px, pz = ax + dx * t, az + dz * t
                d = math.hypot(px - x, pz - z)
                need = wd / 2 + 0.7
                if d < need:
                    if d < 1e-3:
                        vx, vz = -dz, dx; L = math.hypot(vx, vz) or 1
                    else:
                        vx, vz = x - px, z - pz; L = d
                    x, z = px + vx / L * need, pz + vz / L * need
        if name in HALLS:
            (fx0, fz0), (tx, tz), width = HALLS[name]
            t = (gx - fx0) * tx + (gz - fz0) * tz
            nx, nz = -tz, tx  # outward normal (towards the square)
            main_group = max((g for g in groups if g[2] == name), key=lambda g: len(g[3]))
            if len(ids) < len(main_group[3]) or (len(ids) == len(main_group[3]) and ids != main_group[3]):
                # one glazed portal per station; the other door just gets a totem out on the pavement
                out.append(dict(x=round(fx0 + tx * t + nx * 2.4, 2), z=round(fz0 + tz * t + nz * 2.4, 2), name=name,
                                lines=LINES_AT[name], heading=round(math.atan2(-nx, nz), 3), kind='totem', osm=ids))
                continue
            out.append(dict(x=round(fx0 + tx * t, 2), z=round(fz0 + tz * t, 2), name=name, lines=LINES_AT[name],
                            heading=round(math.atan2(nx, -nz), 3), kind='hall', width=width, osm=ids))
            continue
        out.append(dict(x=round(x, 2), z=round(z, 2), name=name, lines=LINES_AT[name], heading=round(heading, 3),
                        kind='lift' if name in LIFTS else 'totem', osm=ids))
    return out


def wall_gaps(lines, roads):
    """Where a road/footbridge crosses an open at-grade metro corridor: [x, z, r] (fences are cut there)."""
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
    return gaps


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
        out_lines.append(dict(id=L['id'], name=L['name'], kind=L['kind'], colour=L['colour'], headway=L['headway'],
                              dwell=L['dwell'], vmax=L['vmax'], tracks=tracks))
        for k, tr in enumerate(tracks):
            print(L['id'], k, 'len %.0f m' % tr['s'], 'pts', len(tr['flags']), 'stops', [q['name'] for q in tr['stops']][:4], '…')
    roads = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))
    ent = entrances(els, roads)
    gaps = wall_gaps(out_lines, roads)
    print('wall gaps (bridges over open track):', gaps)
    for e in ent:
        e['y'] = round(terrain(e['x'], e['z']) or 0, 2)
    wells = []
    for w in STAIRWELLS:
        (ax, az), (bx, bz) = w['a'], w['b']
        L = math.hypot(bx - ax, bz - az)
        tx, tz = (bx - ax) / L, (bz - az) / L
        # plaza level: ground 3 m outside the well on both sides (the pit itself may already be carved)
        hs = [terrain((ax + bx) / 2 + sd * -tz * (w['w'] / 2 + 3), (az + bz) / 2 + sd * tx * (w['w'] / 2 + 3)) for sd in (-1, 1)]
        hs = [h for h in hs if h is not None]
        wells.append(dict(w, y=round(sum(hs) / len(hs), 2)))
    os.makedirs(OUT, exist_ok=True)
    data = dict(version=1, source='OpenStreetMap contributors (ODbL), Overpass ' + d['osm3s']['timestamp_osm_base'],
                lines=out_lines, entrances=ent, gaps=gaps, stairwells=wells)
    p = os.path.join(OUT, 'metro.json')
    json.dump(data, open(p, 'w'), separators=(',', ':'))
    print('wrote', p, os.path.getsize(p), 'bytes;', len(ent), 'entrances')


if __name__ == '__main__':
    main()
