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
EXACT_LIFT = 0.2    # a surveyed deck is lifted over the ground by no more than this
FLUSH_DY, FLUSH_REACH = 0.4, 12.0    # ground this close to a surveyed deck's edge near an open end: no railing there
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
    # stairs nobody rides (`closed`): the decks beside them keep their railings
    closed = {i for i, s in enumerate(S) if s.d.get('closed')}
    closed_ways = {wid for i in closed for wid in S[i].d['ways']}
    # the straight legs of one surveyed deck: a railing opens only well inside the next leg, so that they meet at the corners
    def base(s):
        return s.d['id'].rsplit('-', 1)[0] if s.d.get('exact') else s.d['id']
    legs = {}
    for i, s in enumerate(S):
        if s.d.get('exact'):
            legs.setdefault(base(s), []).append(i)
    for si, st in enumerate(S):
        own = legs.get(base(st), []) if st.d.get('exact') else []
        own_ways = {wid for i in own for wid in S[i].d['ways']} if len(own) > 1 else set()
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
                if (wh.id in closed_ways and si not in closed) or wh.id in own_ways:
                    continue
                # a footbridge's own path runs along it (w17: where it bends near the end, that end counted as a crossing, and the
                # railing was missing for up to 6 m)
                if not st.d.get('outline') and wh.id in st.d['ways']:
                    continue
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
                    # keep only the part of that opening that leads somewhere: next to the way itself or
                    # onto another deck (an acute crossing would otherwise open the railing past the
                    # footbridge corner, over the air)
                    sub = []
                    for sv in np.arange(s - half, s + half + 1e-6, 0.25):
                        q = Point(*st.edge_pt(side, min(max(sv, 0.0), st.L)))
                        if wh.line.distance(q) < wh.hw + 0.5 or any(
                                S[oi].poly.distance(q) < 0.15 for oi in stree.query(q.buffer(0.4)) if oi != si):
                            sub.append(sv)
                    if sub:
                        gaps[side].append((min(sub) - 0.15, max(sub) + 0.15))
                    why.append(('way', wh.id))
            # 2) railing lying on another structure's deck at about the same height
            n = max(2, int(st.L / 0.25) + 1)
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
                    if oi == si or (oi in closed) != (si in closed):
                        continue
                    o = S[oi]
                    if o.poly.distance(p) > 0.15 or (oi in own and not o.poly.buffer(-0.2).contains(p)):
                        continue
                    so = o.s_of(px, pz)
                    if abs(o.y_at(so) - st.y_at(s)) < OVERLAP_DY:
                        # ±0.15 m: samples are ≤ 0.25 m apart, so runs on a deck stay contiguous without
                        # opening the railing past the other deck's corner
                        gaps[side].append((s - 0.15, s + 0.15))
                        why.append(('deck', o.d['id']))
                        break
        # 2b) surveyed decks: no railing at an open end where the street is level beside it (it stood across the pavement)
        # (where the photos show how the bridge is made, its railing runs from end to end)
        if st.d.get('exact') and not st.d.get('finish') and si not in closed:
            shut = st.d.get('ends') or ['', '']
            for side in (-1, 1):
                for k in (0, 1):
                    if shut[k]:
                        continue
                    run = 0.0
                    while run < min(FLUSH_REACH, st.L * 0.8):
                        s = run if k == 0 else st.L - run
                        x0, z0 = st.edge_pt(side, s)
                        i = int(np.clip(np.searchsorted(st.s, s), 0, len(st.s) - 1))
                        if any(abs(float(hf.h(x0 + st.nx[i] * side * o, z0 + st.nz[i] * side * o)) - st.y_at(s)) > dy
                               for o, dy in ((0.4, FLUSH_DY), (1.2, 2 * FLUSH_DY))):
                            break
                        run += 0.25
                    if run > 0:
                        gaps[side].append((-0.1, run) if k == 0 else (st.L - run, st.L + 0.1))
        if st.d.get('notch'):                   # the stair starts there
            side, a, _, _ = st.d['notch']
            gaps[side].append((a - 0.12, a + 0.14))
        for a, b, *only in st.d.pop('open', []):       # the deck lies on solid ground there (on this side of it)
            for side in only or (-1, 1):
                gaps[side].append((a, b))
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

        # 3a) ground ways passing under the deck (for the named bridges, whose piers are laid out at
        # runtime by src/world/roads/bridges.js: it cuts them the same way, QA robot: a Grand-Pont pier
        # stood across Ruelle 934480368)
        under = []
        zone = st.poly.buffer(3.0)
        cand = []   # (way, in-zone geometry, crosses the axis)
        for wi in wtree.query(zone):
            wh = W[wi]
            if wh.bridge:
                continue
            inter = wh.line.intersection(zone)
            pieces = []
            for g in getattr(inter, 'geoms', [inter]):
                if g.is_empty or g.geom_type != 'LineString' or g.length < 0.5:
                    continue
                gx, gz = g.interpolate(0.5, normalized=True).coords[0]
                if wh.y_at(gx, gz) > st.y_at(st.s_of(gx, gz)) - PIER_CLEAR:
                    continue
                pieces.append(g)
            # (a way running along under the deck, |cos| > 0.8 to the axis, is not one an arch opening can
            # take: the arcade keeps its piers)
            def along(g):
                c = np.asarray(g.coords)
                d = c[-1] - c[0]
                L_ = float(np.hypot(*d))
                if L_ < 1e-6:
                    return False
                sm = st.s_of(*g.interpolate(0.5, normalized=True).coords[0])
                i = int(np.clip(np.searchsorted(st.s, sm), 1, len(st.s) - 1))
                tx_, tz_ = st.x[i] - st.x[i - 1], st.z[i] - st.z[i - 1]
                tl_ = float(np.hypot(tx_, tz_)) or 1.0
                return abs(d[0] * tx_ + d[1] * tz_) / (L_ * tl_) > 0.8
            pieces = [g for g in pieces if not along(g)]
            if pieces:
                cand.append((wh, pieces, inter.intersects(st.axis)))
        # only ways crossing under the deck, and the ways continuing from them (a ruelle turning along
        # under the arches); a sidewalk along the deck edge, on the deck's level before the terrain carve
        # lowered the DTM under it, does not count
        ends = [Point(c) for wh, _, x in cand if x for c in (wh.line.coords[0], wh.line.coords[-1])]
        for wh, pieces, x in cand:
            if not x and not any(Point(c).distance(e) < 0.5 for e in ends
                                 for c in (wh.line.coords[0], wh.line.coords[-1])):
                continue
            for g in pieces:
                under.append([round(wh.hw, 2)] + [round(v, 2) for c in g.coords for v in c])
        if under:
            st.d['under'] = under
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


def end_lips(recs, decks, hf, motor, report, steep=0.06, longest=8.0):
    """Where a carriageway leaves a bridge the two surfaces are up to 0.3 m apart: a surveyed deck is level across and ends where it ends, and the
    terrain grid (2 m cells) falls off into the valley under its last metre. A lip ran across the street there, and cut through crossings painted on it (Pont
    Chauderon). The street beyond the deck rises to it instead, over as many metres as keep it under `steep`:
    [x, z, ux, uz, m to the left, m to the right, height of the deck, run] for the roads and the traffic (build.js mouthField), and a collision
    deck of the same shape. recs: the ways as they go into roads.json."""
    at = {}
    for w in recs:
        if w['kind'] in motor and not w['tunnel']:
            for k in (0, -1):
                at.setdefault(w['nodes'][k], []).append((w, k))
    out, report['deckLipsOpen'] = [], []
    for w in recs:
        if w['kind'] not in motor or not w['bridge'] or w['tunnel'] or not w.get('ys'):
            continue
        P = np.array(w['pts'], float).reshape(-1, 2)
        for k in (0, -1):
            beyond = [q for q in at[w['nodes'][k]] if q[0] is not w]
            if not beyond or any(q[0]['bridge'] for q in beyond):
                continue
            (x, z), y = P[k], float(w['ys'][k])
            if not (hf.x0 < x < hf.x0 + (hf.cols - 1) * hf.res and hf.z0 < z < hf.z0 + (hf.rows - 1) * hf.res):
                continue
            ux, uz = P[k] - P[1 if k == 0 else -2]
            n = math.hypot(ux, uz)
            if n < 0.1:
                continue
            ux, uz = ux / n, uz / n
            left, right = [w['width'] / 2], [w['width'] / 2]
            for q, j in [(w, k)] + beyond:      # the widest of the ways that meet here, with its pavements
                if not q.get('e'):
                    continue
                _, l, r, pl, pr = q['e'][:5] if j == 0 else q['e'][-5:]
                l, r = (l + max(pl, 0)) / 100, (r + max(pr, 0)) / 100
                if (j == 0) == (q is w):        # it runs against the way out
                    l, r = r, l
                left.append(l), right.append(r)
            # (measured on the carriageway of the deck: beside it the ground may fall into the valley)
            e = w.get('e')
            across = [w['width'] / 2] * 2 if not e else [e[2] / 100, e[1] / 100] if k == 0 else [e[-4] / 100, e[-3] / 100]
            left, right = max(left) + 0.3, max(right) + 0.3
            across = np.linspace(-across[0], across[1], 9)

            def fall(t):
                return y - hf.h(x + ux * t - uz * across, z + uz * t + ux * across)

            def steepest(t):        # as steep as the street itself runs on there, and a little more
                return max(steep, abs(float(hf.h(x + ux * (t + 6), z + uz * (t + 6)) - hf.h(x + ux * t, z + uz * t))) / 6 + 0.05)
            if float(np.max([fall(0.0), fall(0.5), fall(1.0)])) < 0.03:
                continue
            run = next((t for t in np.arange(1.5, longest + 0.1, 0.5) if float(np.max(np.abs(fall(t)))) <= steepest(t) * t
                        and float(np.max(np.abs(fall(t + 0.5) - fall(t)))) < 0.15), None)
            if run is None:
                report['deckLipsOpen'].append([w['id'], 'start' if k == 0 else 'end'])
                continue
            out.append([round(float(x), 1), round(float(z), 1), round(float(ux), 4), round(float(uz), 4), round(left, 2), round(right, 2), round(y, 2),
                        float(run)])
            m = (right - left) / 2
            ex, ez = x - uz * m, z + ux * m
            fx, fz = ex + ux * run, ez + uz * run
            decks.append({'id': f"approach/lip/{w['id']}/{'start' if k == 0 else 'end'}", 'name': None, 'railings': False, 'width': round(left + right, 2),
                          'pts': [[round(float(ex), 2), round(float(ez), 2), round(y, 2)],
                                  [round(float(fx), 2), round(float(fz), 2), round(float(hf.h(fx, fz)), 2)]], 'approach': True})
    return out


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


def corner(hf, x, z):
    """Level of the corner of the ground's grid nearest to (x, z). Where the top of a wall beside the deck's end pulls the 2 m cell up, the cell is drawn
    cut along that wall, with this level up to it: a ramp to the cell's mean lay half a metre over the path (369.6, -1117.2) (w20)."""
    return float(hf.data[int(round((z - hf.z0) / hf.res)), int(round((x - hf.x0) / hf.res))])


def fix_ends(ways, approaches, hf, report, max_d=26.0):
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
        # (a surveyed deck also where a path joins it halfway)
        for k in (range(len(w['nodes'])) if w.get('survey') else (0, len(w['nodes']) - 1)):
            n = w['nodes'][k]
            if on_bridge.get(n, 0) > 1 or n not in street_at:
                continue
            ye = float(w['ys'][k])
            x, z = float(w['x'][k]), float(w['z'][k])
            if n in appr and abs(appr[n]['pts'][-1][2] - ye) <= 0.3:
                continue
            here = float(hf.h(x, z))
            if abs(here - ye) <= 0.3 or here > ye and abs(corner(hf, x, z) - ye) <= 0.3:
                out.pop(n, None)  # meets the ground at the node: a stale chain-stage approach is not needed
                continue
            best = None
            for grade in (0.10, 0.35):      # (the steep one only where the path is too short for the other)
                if best is not None:
                    break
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
                            if abs(h - ye) <= 0.3 + grade * d or (h - ye) * prev < 0:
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
    # (a surveyed deck stays on its line: condition_corridors.py takes the ground down there; only the last centimetres
    # where it runs out onto the street are lifted)
    exact = {s['id'] for s in structures if s.get('exact')} | {d['id'] for d in decks if d.get('exact')}
    for s in structures:
        max_b = EXACT_LIFT if s['id'] in exact else max_below
        st = s['stations']
        for i in range(0, len(st), 5):
            g = float(hf.h(st[i], st[i + 1]))
            if st[i + 2] < g + lift and g - st[i + 2] < max_b:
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
            if p[2] < g + lift and g - p[2] < (EXACT_LIFT if d['id'] in exact else max_below):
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
        if not st.d['id'].startswith('chain/') or st.d.get('exact'):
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



def split_notched(structures, decks):
    """The collision deck of a structure with an opening in it (`notch`): one piece before it, beside it and after it, so that nothing
    lies over the stair that comes up there. Its ways' own decks go: they are as wide as the whole deck."""
    for st in structures:
        if not st.get('notch'):
            continue
        _, a, b, _ = st['notch']
        q = np.array(st['stations'], dtype=float).reshape(-1, 5)
        s = _cum(q[:, 0], q[:, 1])
        d = next(d for d in decks if d['id'] == st['id'])
        i, j = int(np.searchsorted(s, a + 0.01)), int(np.searchsorted(s, b - 0.01))   # first station beside the opening, first after it
        pts = d['pts']
        d['pts'] = pts[:i]
        k = decks.index(d) + 1
        decks[k:k] = [{**d, 'id': f"{d['id']}/{n}", 'railings': False, 'pts': P} for n, P in ((2, pts[i:j]), (3, pts[j:]))]
        own = {f'way/{w}' for w in st['ways']}
        decks[:] = [e for e in decks if e['id'] not in own]


OWN = {44647283, 909930463, 44385864}      # drawn from their own plan (src/world/europe/bridge-plan.js): Passerelle Lucy-Dutoit, its stair, its lift hall


def flare_joints(structures, decks, report, dy_max=0.6, max_ext=5.0, max_fill=4.5):
    """Footbridges leaving another deck sideways at an angle (outline/934480365 off the Grand-Pont): the
    two slabs only touch along part of the joint and leave holes — a triangle on the acute side between
    the two edges, and the corner of the end line poking past the host's edge on the obtuse side. The end
    structure is (1) extended back along its axis until its whole end line lies on the host deck, and
    (2) widened on each side over the narrow wedge until its edge reaches the host deck; the railings
    (postprocess) then open where it lies on the host and close where it leaves it, so they meet at the
    corners. Stations, piers and the collision deck of the end structure are updated. Run before
    postprocess.
    Not those with a plan of their own (OWN): what this rule adds is never drawn there, only the railing of the street's bridge opened for it, 2.5 m too far (w20)."""
    S = [Struct(s) for s in structures]
    by_id = {d['id']: d for d in decks}
    rep = []
    for st in S:
        if OWN & set(st.d['ways']):
            continue
        for end in (0, -1):
            pe = Point(st.x[end], st.z[end])
            for o in S:
                if o is st or o.poly.distance(pe) > 1.5:
                    continue
                so = o.s_of(pe.x, pe.y)
                if abs(o.y_at(so) - st.y[end]) > dy_max or so < 1.0 or so > o.L - 1.0:
                    continue
                # it starts well inside a third deck that is no leg of its own: that is where it joins, not here (w17: the stair on the
                # Passerelle Lucy-Dutoit was stretched over to the Grand-Pont beside it, and both railings opened for 6 m)
                if not o.poly.contains(pe) and any(
                        q is not st and q is not o and not (set(q.d['ways']) & set(st.d['ways'])) and q.poly.buffer(-0.5).contains(pe)
                        and abs(q.y_at(q.s_of(pe.x, pe.y)) - st.y[end]) < 0.3 for q in S):
                    continue
                inner = o.poly.buffer(-0.2)
                corners = [Point(*st.edge_pt(side, 0.0 if end == 0 else st.L)) for side in (-1, 1)]
                if all(inner.contains(c) for c in corners):
                    continue
                # side joint only: the end structure leaves the host's edge, it does not run along it
                k1 = 1 if end == 0 else -2
                tx, tz = st.x[end] - st.x[k1], st.z[end] - st.z[k1]
                tl = math.hypot(tx, tz) or 1.0
                tx, tz = tx / tl, tz / tl  # outward (towards the host)
                stn = np.array(st.d['stations'], dtype=float).reshape(-1, 5)
                if end == -1:
                    stn = stn[::-1].copy()
                    stn[:, 3], stn[:, 4] = -stn[:, 4].copy(), -stn[:, 3].copy()
                # (1) extend back onto the host
                uL0, uR0 = stn[0, 3], stn[0, 4]
                ext = 0.0
                while ext < max_ext:
                    ext += 0.5
                    cx, cz = stn[0, 0] + tx * ext, stn[0, 1] + tz * ext
                    nx, nz = -(-tz), -tx  # left normal of the forward direction (−t)
                    ok = all(inner.contains(Point(cx + nx * u, cz + nz * u)) for u in (uL0, uR0))
                    if ok:
                        break
                else:
                    continue
                add = []
                for e_ in np.arange(ext, 0.0, -1.25):
                    cx, cz = stn[0, 0] + tx * e_, stn[0, 1] + tz * e_
                    add.append([cx, cz, o.y_at(o.s_of(cx, cz)), uL0, uR0])
                stn = np.vstack([np.array(add), stn])
                # (2) widen over the narrow wedge on each side
                n = len(stn)
                ss = _cum(stn[:, 0], stn[:, 1])
                filled = {-1: 0, 1: 0}
                for side, col in ((-1, 3), (1, 4)):
                    for k in range(n):
                        if ss[k] > ext + 16:
                            break
                        kn = min(n - 1, k + 1)
                        kp = max(0, k - 1)
                        fx, fz = stn[kn, 0] - stn[kp, 0], stn[kn, 1] - stn[kp, 1]
                        fl = math.hypot(fx, fz) or 1.0
                        nx, nz = -fz / fl, fx / fl
                        u = stn[k, col]
                        p0 = Point(stn[k, 0] + nx * u, stn[k, 1] + nz * u)
                        if o.poly.buffer(0.05).contains(p0):
                            continue
                        ray = LineString([(p0.x, p0.y), (p0.x + nx * side * max_fill, p0.y + nz * side * max_fill)])
                        hit = ray.intersection(o.poly)
                        if hit.is_empty:
                            if ss[k] > ext + 1.0:
                                break
                            continue
                        dist = p0.distance(hit)
                        stn[k, col] = u + side * (dist + 0.3)
                        filled[side] += 1
                if end == -1:
                    stn = stn[::-1].copy()
                    stn[:, 3], stn[:, 4] = -stn[:, 4].copy(), -stn[:, 3].copy()
                st.d['stations'] = [round(float(v), 2) for v in stn.reshape(-1)]
                if end == 0:
                    for pr in st.d.get('piers') or []:
                        pr['s'] = round(pr['s'] + ext, 2)
                    st.d['arches'] = [[round(a + ext, 2), round(b + ext, 2)] for a, b in st.d.get('arches') or []]
                d = by_id.get(st.d['id'])
                if d is not None:
                    ss = _cum(stn[:, 0], stn[:, 1])
                    pts = []
                    for k in range(len(stn)):
                        kn, kp = min(len(stn) - 1, k + 1), max(0, k - 1)
                        fx, fz = stn[kn, 0] - stn[kp, 0], stn[kn, 1] - stn[kp, 1]
                        fl = math.hypot(fx, fz) or 1.0
                        nx, nz = -fz / fl, fx / fl
                        c = (stn[k, 3] + stn[k, 4]) / 2
                        pts.append([round(stn[k, 0] + nx * c, 2), round(stn[k, 1] + nz * c, 2),
                                    round(stn[k, 2] - 0.02, 2), round(stn[k, 4] - stn[k, 3], 2)])
                    d['pts'] = pts
                rep.append({'id': st.d['id'], 'host': o.d['id'], 'end': end, 'extended': ext,
                            'widened': {'L': filled[-1], 'R': filled[1]}})
                st = Struct(st.d)
    report['flaredJoints'] = rep
    return rep
