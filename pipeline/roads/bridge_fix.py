"""Bridge post-processing (after deck heights + structures are solved), shared rules:

- railing gaps: no railing (or abutment wall) may stand inside a walkable surface. A structure side is
  opened where a walkable way crosses it at deck height (± way width), and where it lies on another
  structure's deck at about the same height (parallel chains, ramps joining a road deck);
- piers are cut where a way passes under the deck through them (pier pieces stay on both sides);
- the report lists deck-end seams (deck height vs terrain at the end of each bridge way).

Gaps are stored per structure as `gaps: [[side, s0, s1], ...]` (side −1 = uL edge, +1 = uR edge; s = arc
length along the stations, same metric as src/world/roads/build.js stationChain). The renderer and the
colliders both read them.
"""
import math

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

GAP_DY = 1.2        # a way crossing a railing within this height of the deck is "on" the deck
OVERLAP_DY = 1.5    # railing on another deck within this height → inside a walkable surface
PIER_CLEAR = 1.8    # a way at least this far below the deck passes under it (cuts piers)


def _cum(x, z):
    return np.concatenate([[0.0], np.cumsum(np.hypot(np.diff(x), np.diff(z)))])


class Struct:
    def __init__(self, s):
        st = np.array(s['stations'], dtype=float).reshape(-1, 5)
        self.d = s
        self.x, self.z, self.y, self.uL, self.uR = st.T
        self.s = _cum(self.x, self.z)
        n = len(self.x)
        tx = np.array([self.x[min(n - 1, i + 1)] - self.x[max(0, i - 1)] for i in range(n)])
        tz = np.array([self.z[min(n - 1, i + 1)] - self.z[max(0, i - 1)] for i in range(n)])
        tl = np.hypot(tx, tz) + 1e-12
        self.nx, self.nz = -tz / tl, tx / tl
        self.axis = LineString(list(zip(self.x, self.z)))
        self.edge = {}
        for side, u in ((-1, self.uL), (1, self.uR)):
            self.edge[side] = LineString(list(zip(self.x + self.nx * u, self.z + self.nz * u)))
        ring = list(zip(self.x + self.nx * self.uL, self.z + self.nz * self.uL)) + \
            list(zip(self.x + self.nx * self.uR, self.z + self.nz * self.uR))[::-1]
        self.poly = Polygon(ring).buffer(0)
        self.L = float(self.s[-1])

    def s_of(self, px, pz):
        """Arc length of the station point nearest to (px, pz) (projected on the axis)."""
        return float(self.axis.project(Point(px, pz)))

    def y_at(self, s):
        return float(np.interp(s, self.s, self.y))

    def edge_pt(self, side, s):
        u = np.interp(s, self.s, self.uL if side < 0 else self.uR)
        return (float(np.interp(s, self.s, self.x) + np.interp(s, self.s, self.nx) * u),
                float(np.interp(s, self.s, self.z) + np.interp(s, self.s, self.nz) * u))


class WayH:
    """Walkable way with a height profile (deck ys for bridges, terrain otherwise)."""

    def __init__(self, w, hf):
        self.w = w
        self.id = w['osm']['id']
        self.x, self.z = np.asarray(w['x'], float), np.asarray(w['z'], float)
        self.line = LineString(list(zip(self.x, self.z)))
        self.s = _cum(self.x, self.z)
        self.bridge = bool(w['bridge']) and w.get('ys') is not None
        self.ys = np.asarray(w['ys'], float) if self.bridge else None
        self.hw = float(w['width']) / 2
        self.hf = hf

    def y_at(self, px, pz):
        if self.bridge:
            return float(np.interp(self.line.project(Point(px, pz)), self.s, self.ys))
        return float(self.hf.h(px, pz))


def _merge(iv, L):
    iv = sorted((max(0.0, a), min(L, b)) for a, b in iv if b > 0 and a < L)
    out = []
    for a, b in iv:
        if out and a <= out[-1][1] + 0.3:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def postprocess(structures, ways, hf, report):
    S = [Struct(s) for s in structures]
    W = [WayH(w, hf) for w in ways if not w['hidden'] and not w['area'] and len(w['x']) >= 2]
    wtree = shapely.STRtree([w.line for w in W])
    stree = shapely.STRtree([s.poly for s in S])
    rep = {'gaps': 0, 'gapLength': 0.0, 'piersCut': 0, 'piersRemoved': 0, 'byStructure': {}}

    nodes_of = {w['osm']['id']: set(w['nodes']) for w in ways}
    for si, st in enumerate(S):
        gaps = {-1: [], 1: []}
        mnodes = set()
        for wid in st.d.get('ways', []):
            mnodes |= nodes_of.get(wid, set())
        why = []
        for side in (-1, 1):
            edge = st.edge[side]
            # 1) ways crossing (or ending on) the edge at deck height
            for wi in wtree.query(edge.buffer(3.0)):
                wh = W[wi]
                cand = []
                inter = wh.line.intersection(edge)
                for g in getattr(inter, 'geoms', [inter]):
                    if g.is_empty:
                        continue
                    if g.geom_type == 'Point':
                        cand.append((g.x, g.y))
                    else:  # collinear piece: take its coordinates
                        cand += list(g.coords)
                # ends close to the edge (OSM end node a bit outside the deck, stairs touching the side)
                for k in (0, -1):
                    p = Point(wh.x[k], wh.z[k])
                    if edge.distance(p) < wh.hw + 0.3 and not st.poly.buffer(-0.2).contains(p):
                        q = edge.interpolate(edge.project(p))
                        cand.append((q.x, q.y))
                for (px, pz) in cand:
                    s = st.s_of(px, pz)
                    # ways joining the deck by topology (ramps/stairs whose end node is on the deck; their
                    # deck is joined to this one by join_hanging) open the railing even if their own
                    # interpolated height differs a bit at the edge
                    lim = 3.0 if (mnodes & set(wh.w['nodes'])) and wh.bridge else GAP_DY
                    if abs(wh.y_at(px, pz) - st.y_at(s)) > lim:
                        continue
                    # crossing angle → extent along the edge
                    d = wh.line.project(Point(px, pz))
                    a = wh.line.interpolate(max(0.0, d - 1.0))
                    b = wh.line.interpolate(min(wh.line.length, d + 1.0))
                    vx, vz = b.x - a.x, b.y - a.y
                    vl = math.hypot(vx, vz) or 1.0
                    k = int(np.clip(np.searchsorted(st.s, s), 0, len(st.s) - 1))
                    tx, tz = st.nz[k], -st.nx[k]
                    sin = abs((vx * tz - vz * tx) / vl)
                    if sin < 0.25:
                        continue  # running along the edge (a member sidewalk): not a crossing
                    half = (wh.hw + 0.8) / max(sin, 0.5)
                    gaps[side].append((s - half, s + half))
                    why.append(('way', wh.id))
            # 2) railing lying on another structure's deck at about the same height
            n = max(2, int(st.L / 0.5) + 1)
            for s in np.linspace(0, st.L, n):
                px, pz = st.edge_pt(side, s)
                p = Point(px, pz)
                # self-overlap: inner edge of a sharp bend (hairpin ramps) cuts across the deck
                hu = min(abs(np.interp(s, st.s, st.uL)), abs(np.interp(s, st.s, st.uR)))
                if st.axis.distance(p) < hu - 0.3:
                    gaps[side].append((s - 0.75, s + 0.75))
                    why.append(('self', 'bend'))
                    continue
                for oi in stree.query(p.buffer(0.4)):
                    if oi == si:
                        continue
                    o = S[oi]
                    if o.poly.distance(p) > 0.35:
                        continue
                    so = o.s_of(px, pz)
                    if abs(o.y_at(so) - st.y_at(s)) < OVERLAP_DY:
                        gaps[side].append((s - 0.5, s + 0.5))
                        why.append(('deck', o.d['id']))
                        break
        out = []
        for side in (-1, 1):
            for a, b in _merge(gaps[side], st.L):
                if b - a < 0.2:
                    continue
                out.append([side, round(a, 2), round(b, 2)])
                rep['gaps'] += 1
                rep['gapLength'] += b - a
        if out:
            st.d['gaps'] = out
            rep['byStructure'][st.d['id']] = {'gaps': out, 'by': sorted({f'{a}/{b}' for a, b in why})}

        # 3) piers: cut where a way passes under the deck through them
        new_piers = []
        for p in st.d.get('piers') or []:
            nx, nz = -p['tz'], p['tx']
            h = p['t'] / 2
            cut = []
            span = Polygon([(p['x'] + nx * u + p['tx'] * v, p['z'] + nz * u + p['tz'] * v)
                            for u, v in ((p['u0'] - 3, -h - 3), (p['u1'] + 3, -h - 3), (p['u1'] + 3, h + 3), (p['u0'] - 3, h + 3))])
            for wi in wtree.query(span):
                wh = W[wi]
                strip_h = h + wh.hw + 0.4
                strip = Polygon([(p['x'] + nx * u + p['tx'] * v, p['z'] + nz * u + p['tz'] * v)
                                 for u, v in ((p['u0'] - 5, -strip_h), (p['u1'] + 5, -strip_h),
                                              (p['u1'] + 5, strip_h), (p['u0'] - 5, strip_h))])
                inter = wh.line.intersection(strip)
                if inter.is_empty:
                    continue
                us = []
                for g in getattr(inter, 'geoms', [inter]):
                    for (gx, gz) in (g.coords if g.geom_type != 'Point' else [(g.x, g.y)]):
                        if wh.y_at(gx, gz) > p['y1'] - PIER_CLEAR:
                            continue  # on the deck, not under it
                        us.append((gx - p['x']) * nx + (gz - p['z']) * nz)
                if us:
                    cut.append((min(us) - wh.hw - 0.4, max(us) + wh.hw + 0.4))
            if not cut:
                new_piers.append(p)
                continue
            pieces = [(p['u0'], p['u1'])]
            for a, b in cut:
                nxt = []
                for u0, u1 in pieces:
                    if b <= u0 or a >= u1:
                        nxt.append((u0, u1))
                        continue
                    if a - u0 > 0.6:
                        nxt.append((u0, a))
                    if u1 - b > 0.6:
                        nxt.append((b, u1))
                pieces = nxt
            rep['piersCut'] += 1
            if not pieces:
                rep['piersRemoved'] += 1
            for u0, u1 in pieces:
                q = dict(p)
                q['u0'], q['u1'] = round(u0, 2), round(u1, 2)
                new_piers.append(q)
        st.d['piers'] = new_piers
    rep['gapLength'] = round(rep['gapLength'], 1)
    report['bridgeFix'] = rep
    return rep


def end_seams(ways, hf, report, approaches=()):
    """Deck height vs the surface it meets at each bridge way end (terrain unless another bridge)."""
    bridge_nodes = {}
    for w in ways:
        if w['bridge'] and not w['tunnel'] and w.get('ys'):
            for n, y in zip(w['nodes'], w['ys']):
                bridge_nodes.setdefault(n, []).append(y)
    appr = {a['node']: a for a in approaches}
    out = []
    for w in ways:
        if not w['bridge'] or w['tunnel'] or not w.get('ys'):
            continue
        for k in (0, -1):
            n = w['nodes'][k]
            ys = bridge_nodes.get(n, [])
            if n in appr:  # flat approach deck over the DTM cliff: it meets the street 3 m back
                a0, a = appr[n]['pts'][0], appr[n]['pts'][-1]
                d0, d1 = w['ys'][k] - a0[2], a[2] - float(hf.h(a[0], a[1]))
                d = d0 if abs(d0) > abs(d1) else d1
                ref = 'approach'
            elif len(ys) > 1:
                d = max(ys) - min(ys)
                ref = 'bridge'
            else:
                d = w['ys'][k] - float(hf.h(w['x'][k], w['z'][k]))
                ref = 'terrain'
            if abs(d) > 0.3:
                out.append({'way': w['osm']['id'], 'node': n, 'x': round(float(w['x'][k]), 1),
                            'z': round(float(w['z'][k]), 1), 'dy': round(float(d), 2), 'ref': ref})
    out.sort(key=lambda r: -abs(r['dy']))
    report['endSeams'] = out
    return out


def crossing_pins(P, s, y, ground, tree, lines, hf, max_clear=4.0):
    """Height pins for a low deck chain: where a non-bridge way crosses or joins the chain centreline
    with the deck 0.3-2.5 m above it (or below it), the deck takes that way's ground height."""
    if len(P) < 2 or float(np.max(y - ground)) > max_clear:
        return []
    line = LineString([(float(a), float(b)) for a, b in P])
    L = float(s[-1])
    pins = []
    for i in tree.query(line):
        inter = lines[i].intersection(line)
        for g in getattr(inter, 'geoms', [inter]):
            if g.is_empty:
                continue
            pts = [(g.x, g.y)] if g.geom_type == 'Point' else list(g.coords)
            for px, pz in pts:
                sc = line.project(Point(px, pz))
                if sc < 1.0 or sc > L - 1.0:
                    continue
                h = float(hf.h(px, pz))
                d = float(np.interp(sc, s, y)) - h
                if abs(d) > 0.3 and d < 2.5:
                    pins.append((sc, h))
    pins.sort()
    out = []
    for q in pins:  # one pin per 2 m
        if out and q[0] - out[-1][0] < 2.0:
            continue
        out.append(q)
    return out


def fix_ends(ways, approaches, hf, report, max_d=20.0):
    """Deck ends must meet the street within 0.3 m. Where a bridge way's end node (not shared with another
    bridge) sits higher/lower than the street it joins (DTM cliffs at abutments, ways snapped onto a
    structure deck), extend the deck along that street as a ramped approach deck (≤ ~10 % plus 0.3 m)
    until it meets the ground. Replaces the chain-stage approach of that node. Returns the approaches."""
    bridge_nodes = set()
    for w in ways:
        if w['bridge'] and not w['tunnel']:
            bridge_nodes.update(w['nodes'])
    on_bridge = {}
    for w in ways:
        if w['bridge'] and not w['tunnel'] and w.get('ys'):
            for n in w['nodes']:
                on_bridge[n] = on_bridge.get(n, 0) + 1
    street_at = {}
    for w in ways:
        if w['bridge'] or w['hidden'] or w['area']:
            continue
        for k, n in enumerate(w['nodes']):
            street_at.setdefault(n, []).append((w, k))
    appr = {a['node']: a for a in approaches}
    out = dict(appr)
    fixed, unresolved = [], []
    for w in ways:
        if not w['bridge'] or w['tunnel'] or not w.get('ys'):
            continue
        for k in (0, len(w['nodes']) - 1):
            n = w['nodes'][k]
            if on_bridge.get(n, 0) > 1 or n not in street_at:
                continue
            ye = float(w['ys'][k])
            x, z = float(w['x'][k]), float(w['z'][k])
            if n in appr and abs(appr[n]['pts'][-1][2] - ye) <= 0.3:
                continue
            if abs(float(hf.h(x, z)) - ye) <= 0.3:
                out.pop(n, None)  # meets the ground at the node: a stale chain-stage approach is not needed
                continue
            best = None
            for sw, sk in street_at[n]:
                for step in (-1, 1):
                    path = [(x, z)]
                    j = sk + step
                    while 0 <= j < len(sw['nodes']):
                        path.append((float(sw['x'][j]), float(sw['z'][j])))
                        j += step
                    if len(path) < 2:
                        continue
                    line = LineString(path)
                    prev = float(hf.h(x, z)) - ye
                    for d in np.arange(0.25, min(max_d, line.length) + 1e-6, 0.25):
                        p = line.interpolate(d)
                        h = float(hf.h(p.x, p.y))
                        q = line.interpolate(min(line.length, d + 0.75))
                        smooth = abs(float(hf.h(q.x, q.y)) - h) < 0.45  # not ending on a cliff face
                        if abs(h - ye) <= 0.3 + 0.10 * d or (h - ye) * prev < 0:
                            pri = (0 if smooth else 1,) + (0 if (sw['kind'] in ('footway', 'path', 'steps', 'cycleway', 'pedestrian'))
                                   == (w['kind'] in ('footway', 'path', 'steps', 'cycleway', 'pedestrian')) else 1, d)
                            if best is None or pri < best[0]:
                                best = (pri, line, d, h, sw)
                            if smooth:
                                break
                        prev = h - ye
            if best is None:
                unresolved.append({'way': w['osm']['id'], 'node': n, 'x': round(x, 1), 'z': round(z, 1),
                                   'deck': round(ye, 2), 'ground': round(float(hf.h(x, z)), 2)})
                continue
            _, line, d, h, sw = best
            ss = [0.0] + [line.project(Point(c)) for c in list(line.coords)[1:-1] if line.project(Point(c)) < d] + [d]
            pts = []
            for sv in ss:
                p = line.interpolate(sv)
                pts.append([round(p.x, 2), round(p.y, 2), round(ye + (h - ye) * sv / d, 2)])
            out[n] = {'node': n, 'pts': pts, 'width': round(min(float(sw['width']), float(w['width'])), 2), 'ramp': True}
            fixed.append({'way': w['osm']['id'], 'node': n, 'deck': round(ye, 2), 'ground': round(h, 2),
                          'length': round(float(d), 1)})
    report['endRamps'] = fixed
    report['endUnresolved'] = unresolved
    return list(out.values())


def clamp_decks(structures, decks, hf, report, step=1.0, lift=0.05, max_below=1.5):
    """A deck may not dip below the ground it crosses (the terrain would stick up through it as a
    ledge): structure stations and collision decks are densified (≤ step) and raised to terrain + lift
    wherever the terrain is up to max_below above them. Renderer and colliders both use these."""
    n_st = n_dk = 0
    for s in structures:
        st = s['stations']
        for i in range(0, len(st), 5):
            g = float(hf.h(st[i], st[i + 1]))
            if st[i + 2] < g + lift and g - st[i + 2] < max_below:
                st[i + 2] = round(g + lift, 2)
                n_st += 1
    for d in decks:
        pts = d['pts']
        if len(pts) < 2:
            continue
        out = []
        for a, b in zip(pts[:-1], pts[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            n = max(1, int(math.ceil(L / step)))
            for k in range(n):
                f = k / n
                out.append([a[j] + (b[j] - a[j]) * f for j in range(len(a))])
        out.append(list(pts[-1]))
        changed = False
        for p in out:
            g = float(hf.h(p[0], p[1]))
            if p[2] < g + lift and g - p[2] < max_below:
                p[2] = g + lift
                changed = True
        if changed:
            # keep only the points needed (drop collinear densified points where nothing moved)
            d['pts'] = [[round(v, 2) for v in p] for p in out]
            n_dk += 1
    report['decksClamped'] = {'stations': n_st, 'decks': n_dk}


def join_hanging(structures, decks, report, grade=0.12):
    """A chain deck that runs onto another structure's deck (stairs/ramps whose OSM end node sits on the
    carriageway centre) takes that deck's height inside its footprint and ramps away from its edge at
    ≤ `grade`, so there is no step where the ramp leaves the main deck. Applied to the chain structure's
    stations and to its member ways' collision decks."""
    S = [Struct(s) for s in structures]
    by_way = {d['id']: d for d in decks}
    done = []
    for st in S:
        if not st.d['id'].startswith('chain/'):
            continue
        for o in S:
            if o is st or not o.poly.intersects(st.axis):
                continue
            hosts = []
            for i in range(len(st.x)):
                p = Point(st.x[i], st.z[i])
                if o.poly.contains(p) and abs(st.y[i] - o.y_at(o.s_of(st.x[i], st.z[i]))) < 3.0:
                    hosts.append(i)
            if not hosts or len(hosts) == len(st.x):
                continue
            hs = st.s[hosts]
            s0, s1 = float(hs.min()), float(hs.max())

            def along(sv):  # arc-length distance from the hosted part of the chain
                return 0.0 if s0 <= sv <= s1 else min(abs(sv - s0), abs(sv - s1))

            dists = [along(sv) for sv in st.s]
            kf = int(np.argmax(dists))
            yf, df = st.d['stations'][5 * kf + 2], max(dists[kf], 1.0)
            yo_f = o.y_at(o.s_of(st.x[kf], st.z[kf]))
            g = max(grade, abs(yf - yo_f) / df)
            # host height where the chain leaves the footprint

            def target(px, pz, y):
                sv = st.s_of(px, pz)
                dist = along(sv)
                yo = o.y_at(o.s_of(float(np.interp(min(max(sv, s0), s1), st.s, st.x)),
                                   float(np.interp(min(max(sv, s0), s1), st.s, st.z))))
                if dist == 0.0:
                    return yo
                return min(max(y, yo - g * dist), yo + g * dist)

            dmax = 0.0
            for i in range(len(st.x)):
                y0 = st.d['stations'][5 * i + 2]  # noqa
                y1 = target(st.x[i], st.z[i], y0)
                if abs(y1 - y0) > 0.02:
                    st.d['stations'][5 * i + 2] = round(float(y1), 2)
                    dmax = max(dmax, abs(y1 - y0))
            if dmax < 0.3 or dmax > 1.8:
                # > 1.8 m: other ways hang off the ramp (Lucy-Dutoit + its stairs) — leave it, the joint
                # would just move to them
                if dmax > 1.8:
                    for i in range(len(st.x)):
                        st.d['stations'][5 * i + 2] = round(float(st.y[i]), 2)
                continue
            for key in [st.d['id']] + [f"way/{w}" for w in st.d.get('ways', [])]:
                d = by_way.get(key)
                if not d:
                    continue
                for p in d['pts']:
                    p[2] = round(float(target(p[0], p[1], p[2])), 2)
            done.append({'chain': st.d['id'], 'onto': o.d['id'], 'maxShift': round(dmax, 2)})
    report['hangingJoined'] = done
