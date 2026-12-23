"""City-wide counts of the building faults QA round 13 listed (reports/review-w15/buildings/README.md), read from the raw
mesh that build.py writes (chunks.bin / chunks.json), so two builds can be compared:

  .venv/bin/python pipeline/buildings/audit.py [mesh dir] [other mesh dir] [--list N]

  blind stone     m2 of windowless ashlar walls on buildings that are no church, chapel or tower (cause 4)
  tall plinth     m2 of facade more than 2.5 m high between the street and the ground-floor line (cause 3). Before wave 15
                  the shader drew nothing there; now it draws the lower storeys (facade.js, nS), one bay in seven is blank
  floating parts  welded parts that touch neither the ground nor any other part of any building (cause 8), < 60 m2
  loose bands     floating bands of wall that carry nothing (cause 8)
  eave spikes     m2 of roof reaching > 1.2 m past the outline, narrower than 1.5 m (cause 8)
  strips          m of thin eave drawn across a wall that goes on > 1.6 m above it (cause 8)
  see-through     m of facade without a ground floor where one looks at the inside of the back wall (cause 9)
  split planes    wall planes that lie within 2 cm of another one of the same building and bearing (cause 9)
  off-street shops  shop facades behind a bank or away from any way, or lower than a storey (cause 16)
  low + windows   long structures lower than a storey with rows of flats' windows (flon-w13-17)
"""
import gzip, json, os, sys, time
import multiprocessing
import numpy as np
import shapely

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build as B

BUILD = os.path.join(B.ROOT, 'data-raw', 'buildings', 'build')
G = {}


def load(d):
    J = json.load(open(os.path.join(d, 'chunks.json')))
    raw = open(os.path.join(d, 'chunks.bin'), 'rb').read()
    out = [[], [], [], []]
    for e in J['chunks']:
        n = e['verts'] * 4
        a = [np.frombuffer(raw, t, n, e[k][0]).reshape(-1, 4) for t, k in ((np.float32, 'pos'), (np.uint8, 'col'), (np.uint16, 'ext'))]
        i = np.frombuffer(raw, np.uint32, e['tris'] * 3, e['idx'][0]).reshape(-1, 3)
        b = np.zeros(len(i), int)
        for bi, s, c in e['bld']:
            b[s:s + c] = bi
        for o, v in zip(out, (a[0][i][:, :, :3].astype(float), a[1][i], a[2][i], b)):
            o.append(v)
    return [np.concatenate(o) for o in out]


def details(d):
    for p in (os.path.join(d, 'details.bin.gz'), os.path.join(d, 'details.bin')):
        if os.path.exists(p):
            return p
    return None


def near_pairs(P, T, r):
    """bool: does any vertex of the triangles P come within r of a triangle of T."""
    return len(T) and len(P) and B.point_tri_dist(np.unique(np.round(P.reshape(-1, 3), 2), axis=0), T) < r


def one(b):
    ter = G['ter']
    I = G['order'][G['st'][b]:G['st'][b + 1]]
    r = {}
    if not len(I):
        return b, r
    B_ = G['all_b'][b]
    T, kind, fl, v = G['P'][I], G['kind'][I], G['fl'][I], G['v'][I]
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    A = np.linalg.norm(n, axis=1) / 2
    n = n / np.maximum(2 * A, 1e-9)[:, None]
    wall = (kind > 0) & (np.abs(n[:, 1]) < 0.3) & (A > 1e-3)
    fac = wall & ((fl & 4096) > 0)
    gr = ter.height(T[:, :, 0].ravel(), T[:, :, 2].ravel()).reshape(-1, 3)
    # stone
    if not (B_.get('style') in ('cathedral', 'church') or 'Turm' in B_['kind'] or 'akral' in B_['kind']):
        st = wall & (kind == 3)
        if b in G['church']:
            c = T.mean(axis=1)
            st &= ~shapely.contains_xy(G['church'][b].buffer(1.0), c[:, 0], c[:, 2])
        r['blind stone'] = float(A[st].sum())
    # plinth: per facade plane, the wall between the street and its floor line (v = 0), where > 2.5 m
    f = np.nonzero(fac & (kind == 1))[0]
    lower = 0.0
    for t in f:
        # 3 columns per triangle: the length of facade times its height under the line
        xz = T[t][:, [0, 2]]
        L = max(np.hypot(*(xz[i] - xz[j])) for i, j in ((0, 1), (1, 2), (2, 0)))
        if L < 0.5 or v[t].min() > -2.5 or T[t, :, 1].min() > gr[t].max() + 1:
            continue
        base = T[t, 0, 1] - v[t, 0]
        d = base - gr[t].min()
        if d > 2.5:
            # area of the triangle between the street and the line
            y = T[t, :, 1]
            cut = shapely.Polygon(np.column_stack([np.r_[0, np.hypot(*(xz[1] - xz[0])), np.dot(xz[2] - xz[0], (xz[1] - xz[0]) / max(np.hypot(*(xz[1] - xz[0])), 1e-6))], y]))
            if cut.is_valid:
                lower += cut.intersection(shapely.box(-1e3, gr[t].mean(), 1e3, base)).area
    r['tall plinth'] = lower
    # parts
    k = np.round(T.reshape(-1, 3) / 0.05).astype(int)
    vi = np.unique(k, axis=0, return_inverse=True)[1].reshape(-1, 3)
    par = np.arange(vi.max() + 1)

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for a, c, e in vi:
        ra, rc, re = find(a), find(c), find(e)
        par[rc] = ra
        par[find(e)] = ra
    comp = np.array([find(a) for a in vi[:, 0]])
    for c in np.unique(comp):
        m = comp == c
        ar = A[m].sum()
        if ar > 60 or (T[m][:, :, 1] - gr[m]).min() < 2.0:
            continue
        lo, hi = T[m].min(axis=(0, 1)) - 0.4, T[m].max(axis=(0, 1)) + 0.4
        oth = T[~m]
        oth = oth[(oth.max(axis=1) > lo).all(axis=1) & (oth.min(axis=1) < hi).all(axis=1)]
        q = T[m]
        sup = 0.0
        if len(oth):
            s = np.concatenate([q[:, i] * (1 - t) + q[:, (i + 1) % 3] * t for i in range(3) for t in (0.0, 0.5)])
            sup = np.mean([B.point_tri_dist(x[None], oth) < 0.35 for x in s[:60]]) if len(s) else 0
            if sup == 0 and near_pairs(oth, q, 0.3):
                sup = 1.0
        if sup == 0:
            # another building under or beside it?
            other = False
            for h in G['tree'].query(shapely.box(lo[0], lo[2], hi[0], hi[2])):
                if h != b:
                    J = G['order'][G['st'][h]:G['st'][h + 1]]
                    U = G['P'][J]
                    U = U[(U.max(axis=1) > lo).all(axis=1) & (U.min(axis=1) < hi).all(axis=1)]
                    if len(U) and (near_pairs(q, U, 0.35) or near_pairs(U, q, 0.35)):
                        other = True
                        break
            if not other:
                r['floating parts'] = r.get('floating parts', 0) + 1
        elif sup < 0.35 and (kind[m] > 0).all() and np.ptp(q[:, :, 1]) < 2:
            r['loose bands'] = r.get('loose bands', 0) + 1
    # roofs beyond the outline
    if B_['walls'] is not None and len(B_['walls']) and not any(x in B_['kind'] for x in ('Offenes', 'Flugdach')):
        fp = B_['fp']
        rf = T[(kind == 0) & (n[:, 1] > 0.2)]
        if len(rf):
            p = B.poly2d(rf)
            if p is not None:
                thin = [q for q in B.polys_of(p.difference(fp.buffer(B.EAVE_MAX, join_style='mitre', mitre_limit=1.6))) if q.buffer(-0.75).is_empty]
                r['eave spikes'] = float(sum(q.area for q in thin))
                r['strips'] = sum(a[1].area for a in B.eave_strips([(None, rf, None)], B_['walls'], fp).values()) / 1.2 if hasattr(B, 'eave_strips') else 0.0
        # ground floor missing: outline points with a wall 5 m up but none at 1.2 m, and no passage deeper than 1 m there
        W = T[wall]
        if len(W):
            pts, nr = [], []
            for q in B.polys_of(fp):
                c = np.asarray(q.exterior.coords)
                for a, e in zip(c[:-1], c[1:]):
                    l = np.hypot(*(e - a))
                    if l > 2:
                        t = np.arange(0.5, l - 0.4, 1.0) / l
                        pts.append(a + (e - a) * t[:, None])
                        o_ = np.array([-(e - a)[1], (e - a)[0]]) / l
                        if q.contains(shapely.Point(*((a + e) / 2 + o_ * 0.05))):
                            o_ = -o_
                        nr.append(np.repeat(o_[None], len(t), axis=0))
            if pts:
                pts = np.concatenate(pts)
                g = ter.height(pts[:, 0], pts[:, 1])
                ln = shapely.linestrings(W[:, [0, 1, 2, 0]][:, :, [0, 2]])
                pi, wi = shapely.STRtree(ln).query(shapely.points(pts), predicate='dwithin', distance=0.3)
                hi_, lo_ = np.zeros(len(pts), bool), np.zeros(len(pts), bool)
                for i, w in zip(pi, wi):
                    ys = []
                    for a, e in ((0, 1), (1, 2), (2, 0)):
                        d = W[w, e][[0, 2]] - W[w, a][[0, 2]]
                        l2 = d @ d
                        if l2 < 1e-4:
                            ys += [W[w, a, 1], W[w, e, 1]] if np.hypot(*(pts[i] - W[w, a][[0, 2]])) < 0.4 else []
                            continue
                        s = (pts[i] - W[w, a][[0, 2]]) @ d / l2
                        if -0.02 <= s <= 1.02:
                            ys.append(W[w, a, 1] + (W[w, e, 1] - W[w, a, 1]) * s)
                    if len(ys) > 1:
                        hi_[i] |= min(ys) < g[i] + 5 < max(ys) + 1.2
                        lo_[i] |= min(ys) < g[i] + 1.2 < max(ys)
                miss = hi_ & ~lo_
                if miss.any():
                    N = np.concatenate(nr)[miss]
                    n_w = np.cross(W[:, 1] - W[:, 0], W[:, 2] - W[:, 0])
                    bad = 0
                    for q, m, y in zip(pts[miss], N, g[miss] + 1.2):
                        o, d = np.array([q[0] + m[0], y, q[1] + m[1]]), np.array([-m[0], 0.0, -m[1]])
                        e1, e2 = W[:, 1] - W[:, 0], W[:, 2] - W[:, 0]
                        h = np.cross(d, e2)
                        det = (e1 * h).sum(1)
                        ok = np.abs(det) > 1e-9
                        k = np.where(ok, 1 / np.where(ok, det, 1), 0)
                        s_ = o - W[:, 0]
                        u = k * (s_ * h).sum(1)
                        q_ = np.cross(s_, e1)
                        w = k * (q_ @ d)
                        t = k * (e2 * q_).sum(1)
                        hit = ok & (u >= 0) & (w >= 0) & (u + w <= 1) & (t > 0.05) & (t < 60)
                        if hit.any():
                            j = np.nonzero(hit)[0][np.argmin(t[hit])]
                            bad += (n_w[j] @ d) > 0         # the inside of a wall
                    r['see-through'] = float(bad)
    # coplanar facade planes that are cut into several window grids
    big = np.array([t for t in f if A[t] >= 1], dtype=int)
    split = 0
    if len(big) > 1:
        c = T[big].mean(axis=1)
        same = (n[big] @ n[big].T > 0.9999) & (np.abs(((c[None] - c[:, None]) * n[big][:, None]).sum(2)) < 0.02)
        base = T[big, 0, 1] - v[big, 0]
        diff = (np.abs((fl[big] & 1023)[:, None] - (fl[big] & 1023)[None]) > 1) | (np.abs(base[:, None] - base[None]) > 0.05)
        lo, hi = T[big].min(axis=1), T[big].max(axis=1)
        touch = ((lo[:, None] <= hi[None] + 0.03) & (hi[:, None] >= lo[None] - 0.03)).all(2)
        for a, e in np.argwhere(np.triu(same & diff & touch, 1)):
            sh = [q for q in T[big[a]] if np.abs(T[big[e]] - q).max(axis=1).min() < 0.03]
            split += len(sh) >= 2           # a common edge: one wall, two grids
    r['split planes'] = split
    # shops, low structures
    shop = fac & ((fl & 1024) > 0)
    if shop.any():
        pl = {}
        for t in np.nonzero(shop)[0]:
            c = T[t].mean(axis=0)
            k_ = (int(fl[t]), round(float(n[t, 0]), 1), round(float(n[t, 2]), 1), round(float(n[t, 0] * c[0] + n[t, 2] * c[2])))
            pl.setdefault(k_, []).append(t)
        for ts in pl.values():
            t = T[max(ts, key=lambda k: np.ptp(T[k][:, [0, 2]], axis=0).max())][:, [0, 2]]
            i, j = max(((0, 1), (1, 2), (0, 2)), key=lambda e: np.hypot(*(t[e[0]] - t[e[1]])))
            if not B.faces_way(shapely.LineString([t[i], t[j]]), B_['fp'], G['ways'], ter) or G['h'][I[ts[0]]] < 2.6:
                r['off-street shops'] = r.get('off-street shops', 0) + 1
    rc = shapely.get_coordinates(B_['fp'].minimum_rotated_rectangle)
    if len(rc) > 3 and B_['roofs'] and max(np.hypot(*(rc[1] - rc[0])), np.hypot(*(rc[2] - rc[1]))) >= 18 and (fac & (kind == 1)).any():
        rv = np.concatenate([x for _, x, _ in B_['roofs']]).reshape(-1, 3)
        if float(np.median(rv[:, 1] - ter.height(rv[:, 0], rv[:, 2]))) < B.LOW_ROOF and not any(x in B_['kind'] for x in ('Offenes', 'Flugdach', 'Treibhaus')):
            r['low + windows'] = 1
    return b, r


def setup(d, church):
    P, C, X, Bi = load(d)
    G.update(P=P, kind=C[:, 0, 3] >> 6, fl=X[:, 0, 1].astype(int), v=X[:, :, 0] * 0.01 - 100, church=church)
    G['h'] = (X[:, 0, 2].astype(int) & (2047 if G['new'] else 8191)) / 20
    G['order'] = np.argsort(Bi, kind='stable')
    G['st'] = np.searchsorted(Bi[G['order']], np.arange(len(G['all_b']) + 1))


def main():
    t0 = time.time()
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    top = int(sys.argv[sys.argv.index('--list') + 1]) if '--list' in sys.argv else 0
    if top:
        args = [a for a in args if a != str(top)]
    dirs = args or [BUILD]
    os.environ.setdefault('BLD_CACHE', '1')
    G['ter'] = B.Terrain()
    G['all_b'], G['church'], _, G['ways'] = B.audit_inputs(G['ter'])
    G['tree'] = shapely.STRtree([b['fp'] for b in G['all_b']])
    rows = {}
    for d in dirs:
        G['new'] = os.path.abspath(d) == os.path.abspath(BUILD)
        setup(d, G['church'])
        with multiprocessing.get_context('fork').Pool(min(6, max(1, (os.cpu_count() or 4) // 2))) as p:
            R = p.map(one, range(len(G['all_b'])), chunksize=16)
        for b, r in R:
            for k, v in r.items():
                if v:
                    rows.setdefault(k, {}).setdefault(d, []).append((v, b))
    print(f"{'':18s}" + ''.join(f'{os.path.basename(os.path.normpath(d))[-24:]:>28s}' for d in dirs))
    for k in rows:
        print(f'{k:18s}' + ''.join(f"{sum(v for v, _ in rows[k].get(d, [])):>14,.0f} in {len(rows[k].get(d, [])):>4d} bld" for d in dirs))
        if top:
            for d in dirs:
                print('   ', os.path.basename(os.path.normpath(d)), [(b, round(v, 1)) for v, b in sorted(rows[k].get(d, []), reverse=True)[:top]])
    print(f'{time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
