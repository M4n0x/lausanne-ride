"""Surface polish for condition_corridors.py (Wave 4c): the ground between conditioned ways.

- fit_areas: each pedestrian area / plaza polygon becomes a smooth low-order surface (robust plane,
  quadratic if the plane leaves a large residual) plus a heavily smoothed, bounded residual.
- ramp_profile / splat_ramp: a monotone, smooth longitudinal profile along a chain of ways (stairs),
  flat cross-section, blended to the sides.
- smooth_free: Jacobi (neighbour-average) smoothing of the free cells between corridors and footprints,
  anchors fixed; removes zigzag banks, pyramids and waves left between carved corridors.
- despike: single raised / lowered cells and 1-2 cell ridges or troughs are set to their neighbours.
- exact_points: nudge the three vertices of the triangle under a baked point so the surface passes
  through its height (landmark y), instead of pinning a disc of original terrain.
"""
import numpy as np
from scipy import ndimage
import shapely

N8 = [(-1, 0, 1.0), (1, 0, 1.0), (0, -1, 1.0), (0, 1, 1.0),
      (-1, -1, 0.7), (-1, 1, 0.7), (1, -1, 0.7), (1, 1, 0.7)]


def shift(A, dj, di, fill):
    """B[j, i] = A[j + dj, i + di] (fill outside)."""
    B = np.full_like(A, fill)
    rows, cols = A.shape
    js, je = max(0, -dj), min(rows, rows - dj)
    is_, ie = max(0, -di), min(cols, cols - di)
    B[js:je, is_:ie] = A[js + dj:je + dj, is_ + di:ie + di]
    return B


# ----------------------------------------------------------------------------- areas
def _design(X, Z, order):
    cols = [np.ones_like(X), X, Z]
    if order == 2:
        cols += [X * X, X * Z, Z * Z]
    return np.stack(cols, axis=-1)


def fit_surface(X, Z, h, order, iters=4):
    """Robust (trimmed) least squares; returns coefficients, inlier mask, inlier RMS."""
    A = _design(X, Z, order)
    ok = np.ones(len(h), bool)
    c = None
    for _ in range(iters):
        if ok.sum() < A.shape[1] * 3:
            break
        c, *_ = np.linalg.lstsq(A[ok], h[ok], rcond=None)
        r = h - A @ c
        mad = np.median(np.abs(r[ok] - np.median(r[ok]))) * 1.4826
        ok = np.abs(r) <= max(0.5, 2.5 * mad)
    if c is None:
        return None, ok, np.inf
    r = h - A @ c
    return c, ok, float(np.sqrt(np.mean(r[ok] ** 2))) if ok.any() else np.inf


OFF_PLANE, PATCH = 0.5, 3      # m; cells


def fit_areas(grid, H0, polys, excl, res_max=0.35, dev_max=3.0, sigma=3.0):
    """polys: shapely polygons. excl: cells never fitted (lake, decks, building interiors).
    Returns (target field, mask of fitted cells, per-polygon stats)."""
    rows, cols = H0.shape
    T = H0.copy()
    M = np.zeros((rows, cols), bool)
    stats = []
    # larger polygons first: smaller (more specific) ones overwrite where they overlap
    for pg in sorted(polys, key=lambda p: -p.area):
        x0, z0, x1, z1 = pg.bounds
        j0, j1, i0, i1 = grid.window(x0 - 2, z0 - 2, x1 + 2, z1 + 2)
        if j1 < j0 or i1 < i0:
            continue
        xs = grid.x0 + grid.res * np.arange(i0, i1 + 1)
        zs = grid.z0 + grid.res * np.arange(j0, j1 + 1)
        X, Z = np.meshgrid(xs, zs)
        sl = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        inn = shapely.contains_xy(pg, X, Z) & ~excl[sl]
        n = int(inn.sum())
        if n < 4:
            continue
        cx, cz = X[inn].mean(), Z[inn].mean()
        Xr, Zr, h = X - cx, Z - cz, H0[sl]
        order = 1
        c, ok, rms = fit_surface(Xr[inn], Zr[inn], h[inn], 1)
        if c is not None and rms > 0.5 and n >= 40:
            c2, ok2, rms2 = fit_surface(Xr[inn], Zr[inn], h[inn], 2)
            if c2 is not None and rms2 < 0.75 * rms:
                c, ok, rms, order = c2, ok2, rms2, 2
        if c is None:
            continue
        F = _design(Xr, Zr, order) @ c
        D = np.where(inn, h - F, 0.0)
        # bounded, smooth residual keeps the large-scale shape where a plane can't (normalised blur)
        wsum = ndimage.gaussian_filter(inn.astype(float), sigma / grid.res)
        Ds = ndimage.gaussian_filter(D, sigma / grid.res) / np.maximum(wsum, 1e-6)
        tgt = F + np.clip(Ds, -res_max, res_max)
        # cells far from the fit are another level (terrace wall inside the polygon): left out
        use = inn & (np.abs(h - tgt) <= dev_max)
        # (w19) and where a patch of the survey lies off the plane, the square is not plane there: a yard on two levels got a hill of 2 m between them
        patch, m = ndimage.label(use & (np.abs(h - tgt) > OFF_PLANE), np.ones((3, 3)))
        for k in range(1, m + 1):
            if (patch == k).sum() >= PATCH:
                use &= patch != k
        T[sl] = np.where(use, tgt, T[sl])
        M[sl] |= use
        stats.append((float(pg.area), n, order, round(rms, 2), int((inn & ~use).sum())))
    return T, M, stats


# ----------------------------------------------------------------------------- ramps
def isotonic(y, w=None):
    """Non-decreasing least-squares fit (pool adjacent violators)."""
    y = np.asarray(y, float)
    w = np.ones_like(y) if w is None else np.asarray(w, float)
    vals, wts, cnt = [], [], []
    for v, ww in zip(y, w):
        vals.append(v); wts.append(ww); cnt.append(1)
        while len(vals) > 1 and vals[-2] > vals[-1]:
            v2, w2, c2 = vals.pop(), wts.pop(), cnt.pop()
            v1, w1, c1 = vals.pop(), wts.pop(), cnt.pop()
            vals.append((v1 * w1 + v2 * w2) / (w1 + w2)); wts.append(w1 + w2); cnt.append(c1 + c2)
    return np.repeat(vals, cnt)


def ramp_profile(ss, raw, sigma=2.5, ds=1.0, fix=None):
    """Monotone (in the direction of the overall climb), smooth profile through the samples.
    fix: optional (s, y) the profile must pass through."""
    up = raw[-1] >= raw[0]
    r = raw if up else -raw
    p = isotonic(r)
    if fix is not None:
        fs, fy = fix
        fy = fy if up else -fy
        p = np.where(ss <= fs, np.minimum(p, fy), np.maximum(p, fy))
    k = sigma / ds
    q = ndimage.gaussian_filter1d(p, k, mode='nearest')
    q = isotonic(q)
    if fix is not None:
        # restore the fixed point exactly with a smooth local correction (monotone: correction is
        # small and spread over +-3 sigma)
        d = fy - np.interp(fs, ss, q)
        q = q + d * np.exp(-0.5 * ((ss - fs) / (2 * sigma)) ** 2)
        q = isotonic(q)
    return q if up else -q


# ----------------------------------------------------------------------------- smoothing
def smooth_free(H, domain, iters=12, brk=6.0, src=None, walls=None):
    """Neighbour-average the cells of `domain` (others fixed). Neighbours differing by more than
    brk are another level (cliff, deck) and ignored; so are cells outside `src` (building interiors:
    the ground outside a wall never follows the DTM hidden under the building), and those across a known wall
    (walls: its edges, FixedWalls.edges)."""
    H = H.copy()
    srcs = [None] * len(N8) if src is None else [shift(src, dj, di, False) for dj, di, _ in N8]
    if walls is not None and len(walls):
        srcs = [np.ones(H.shape, bool) if s is None else s for s in srcs]
        for s, (dj, di, _) in zip(srcs, N8):
            e = walls[(walls[:, 2] == dj) & (walls[:, 3] == di)]
            s[e[:, 0], e[:, 1]] = False
    for _ in range(iters):
        num = np.zeros_like(H); den = np.zeros_like(H)
        for (dj, di, w), so in zip(N8, srcs):
            Hn = shift(H, dj, di, np.nan)
            ok = np.isfinite(Hn) & (np.abs(Hn - H) <= brk)
            if so is not None:
                ok &= so
            num += np.where(ok, w * Hn, 0.0); den += np.where(ok, w, 0.0)
        avg = np.where(den > 0, num / np.maximum(den, 1e-9), H)
        H = np.where(domain, avg, H)
    return H


def despike(H, editable, tau=0.35, passes=3):
    """Single cells above / below all 8 neighbours by more than tau, and cells forming 1-2 cell
    ridges or troughs (above / below both neighbours on an axis or diagonal) -> neighbour level."""
    H = H.copy()
    total = 0
    for _ in range(passes):
        nb = np.stack([shift(H, dj, di, np.nan) for dj, di, _ in N8])
        med = np.nanmedian(nb, axis=0)
        mx = np.nanmax(nb, axis=0); mn = np.nanmin(nb, axis=0)
        spike = (H > mx + tau) | (H < mn - tau)
        new = np.where(spike, med, H)
        # ridges / troughs: H above (below) both opposite neighbours by > tau, those two similar,
        # one cell wide, or two cells wide (pairs along the axis)
        fix = np.zeros_like(H, bool); val = new.copy()
        for (dj, di) in [(0, 1), (1, 0), (1, 1), (1, -1)]:
            a = shift(H, dj, di, np.nan); b = shift(H, -dj, -di, np.nan)
            mid = 0.5 * (a + b)
            sim = np.abs(a - b) <= max(tau, 0.5)
            r1 = sim & (((H - a) > tau) & ((H - b) > tau) | ((a - H) > tau) & ((b - H) > tau))
            # two-cell: H and its +d neighbour both above (below) the cells beyond them
            a2 = shift(H, 2 * dj, 2 * di, np.nan)
            h2 = a
            r2 = (np.abs(H - h2) <= tau) & (np.abs(a2 - b) <= max(tau, 0.5)) & (
                ((H - b) > tau) & ((h2 - a2) > tau) | ((b - H) > tau) & ((a2 - h2) > tau))
            mid2 = (2 * b + a2) / 3.0   # this cell is 1/3 of the way from b to a2
            add1 = r1 & ~fix
            val = np.where(add1, mid, val); fix |= add1
            add2 = r2 & ~fix
            val = np.where(add2, mid2, val); fix |= add2
            # the partner cell of a 2-cell ridge is fixed by its own (mirrored) test
        r2b = np.zeros_like(fix)
        for (dj, di) in [(0, 1), (1, 0), (1, 1), (1, -1)]:
            a = shift(H, -dj, -di, np.nan); b = shift(H, dj, di, np.nan)
            a2 = shift(H, -2 * dj, -2 * di, np.nan)
            r2 = (np.abs(H - a) <= tau) & (np.abs(a2 - b) <= max(tau, 0.5)) & (
                ((H - b) > tau) & ((a - a2) > tau) | ((b - H) > tau) & ((a2 - a) > tau))
            add = r2 & ~fix & ~r2b
            val = np.where(add, (2 * b + a2) / 3.0, val); r2b |= add
        fix |= r2b
        sel = editable & (spike | fix) & np.isfinite(val)
        n = int(sel.sum())
        total += n
        if not n:
            break
        H = np.where(sel, val, H)
    return H, total


def exact_points(grid, H, pts, max_fix=0.6):
    """For each (x, z, y): shift the three vertices of the triangle containing (x, z) so the
    triangle-interpolated surface passes through y. Skipped (returned) if the error exceeds max_fix."""
    bad = []
    for x, z, y in pts:
        e = float(y - grid.height(x, z, H))
        if abs(e) < 0.005:
            continue
        if abs(e) > max_fix:
            bad.append((x, z, y, e))
            continue
        gx = (x - grid.x0) / grid.res; gz = (z - grid.z0) / grid.res
        i, j = int(np.floor(gx)), int(np.floor(gz))
        fx, fz = gx - i, gz - j
        tri = [(j, i), (j, i + 1), (j + 1, i)] if fx + fz <= 1 else [(j + 1, i + 1), (j + 1, i), (j, i + 1)]
        for (a, b) in tri:
            H[a, b] += e
    return bad


def chain_ways(roads_ways, ids):
    """Join the listed ways (in order) into one polyline, orienting each by its shared node."""
    by = {w['id']: w for w in roads_ways}
    pts, last = [], None
    for wid in ids:
        w = by.get(wid)
        if w is None:
            continue
        p = np.asarray(w['pts'], float).reshape(-1, 2)
        n0, n1 = w['nodes'][0], w['nodes'][-1]
        if last is not None and n1 == last:
            p = p[::-1]; n0, n1 = n1, n0
        elif last is None and len(ids) > 1:
            nxt = by.get(ids[1])
            if nxt and n0 in (nxt['nodes'][0], nxt['nodes'][-1]):
                p = p[::-1]; n0, n1 = n1, n0
        pts.extend(p.tolist() if not pts else p[1:].tolist() if np.allclose(p[0], pts[-1]) else p.tolist())
        last = n1
    return np.asarray(pts, float)


def project_polyline(grid, pts, R):
    """Vertices within R of the polyline: window slice, distance, arc length of the foot point."""
    x0, z0 = pts.min(0) - R; x1, z1 = pts.max(0) + R
    j0, j1, i0, i1 = grid.window(x0, z0, x1, z1)
    xs = grid.x0 + grid.res * np.arange(i0, i1 + 1)
    zs = grid.z0 + grid.res * np.arange(j0, j1 + 1)
    X, Z = np.meshgrid(xs, zs)
    dist = np.full(X.shape, np.inf); S = np.zeros(X.shape)
    s0 = 0.0
    for k in range(len(pts) - 1):
        ax, az = pts[k]; bx, bz = pts[k + 1]
        L = float(np.hypot(bx - ax, bz - az))
        if L < 1e-6:
            continue
        dx, dz = (bx - ax) / L, (bz - az) / L
        t = np.clip((X - ax) * dx + (Z - az) * dz, 0, L)
        d = np.hypot(X - ax - t * dx, Z - az - t * dz)
        b = d < dist
        dist = np.where(b, d, dist); S = np.where(b, s0 + t, S)
        s0 += L
    return (slice(j0, j1 + 1), slice(i0, i1 + 1)), dist, S, s0


def quay_promenade(grid, Hn, quays, sd_water, keep_out, lake, level_to=15.0, blend_to=20.0,
                   ref=(8.0, 20.0), sigma=6.0, soft=None, soft_tol=0.4, bed=2.5, protect=None):
    """Land side of every quay wall: a level promenade up to the wall. The level is the smooth
    (normalised Gaussian) local ground of the band `ref` metres inland; cells up to `level_to` take it,
    blended back to the ground by `blend_to`. quays: [x0, z0, x1, z1] rows, land on the right.
    Returns (new H, mask of changed cells)."""
    from scipy.spatial import cKDTree
    rows, cols = Hn.shape
    P, N = [], []
    for x0, z0, x1, z1 in quays:
        L = float(np.hypot(x1 - x0, z1 - z0))
        if L < 1e-6:
            continue
        n = max(2, int(np.ceil(L / 0.5)) + 1)
        t = np.linspace(0, 1, n)
        P.append(np.stack([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t], 1))
        N.append(np.tile([-(z1 - z0) / L, (x1 - x0) / L], (n, 1)))
    if not P:
        return Hn, np.zeros_like(Hn, bool)
    P = np.concatenate(P); N = np.concatenate(N)
    tree = cKDTree(P)
    xs = grid.x0 + grid.res * np.arange(cols); zs = grid.z0 + grid.res * np.arange(rows)
    X, Z = np.meshgrid(xs, zs)
    d, k = tree.query(np.stack([X.ravel(), Z.ravel()], 1), distance_upper_bound=blend_to + 2)
    d = d.reshape(rows, cols)
    near = np.isfinite(d)
    kk = np.where(near.ravel(), k, 0)
    side = ((X.ravel() - P[kk, 0]) * N[kk, 0] + (Z.ravel() - P[kk, 1]) * N[kk, 1]).reshape(rows, cols)
    # land side of the drawn wall (the wall line is smoothed, so it cuts the corners of the 2 m mask)
    land = near & (side > 0.3) & (sd_water <= 0.5) & ~keep_out
    outside = near & (side <= 0.3) & (d <= 3.0) & (sd_water <= 0.5) & ~keep_out
    refm = land & (d >= ref[0]) & (d <= ref[1]) & (Hn > lake + 0.5)
    s = sigma / grid.res
    num = ndimage.gaussian_filter(np.where(refm, Hn, 0.0), s)
    den = ndimage.gaussian_filter(refm.astype(float), s)
    ok = land & (den > 0.02) & (d <= blend_to)
    R = num / np.maximum(den, 1e-9)
    w = np.clip((blend_to - d) / (blend_to - level_to), 0, 1)
    w = w * w * (3 - 2 * w)
    tgt = np.maximum(R, lake + 0.6)
    if soft is not None:
        # way cores: only small corrections (a path ramping down to the water stays a ramp)
        ok &= ~(soft & (np.abs(tgt - Hn) > soft_tol))
    out = np.where(ok, Hn + w * (tgt - Hn), Hn)
    changed = ok & (np.abs(out - Hn) > 0.01)
    # the first lake vertices in front of a raised quay edge go down to the drawn lake bed, so the
    # shore triangles dive under the water right at the wall face instead of showing as a sloped
    # apron (teeth) in front of it
    # Per lake vertex v next to a raised land vertex u, the depth that puts the u-v edge at lake level
    # exactly where it crosses the sd = 0 line (the wall face): D = (H_u - lake) * sd_v / -sd_u.
    raised = changed & (out > lake + 0.5) & (sd_water < 0)
    cand = ndimage.binary_dilation(raised, structure=np.ones((3, 3), bool)) & (sd_water > 0) & near & (d <= 3.0)
    D = np.zeros_like(out)
    for dj, di, _ in N8:
        Hu = shift(out, dj, di, np.nan); su = shift(sd_water, dj, di, np.nan); ru = shift(raised, dj, di, False)
        req = np.where(ru & (su < -0.05), (Hu - lake) * sd_water / np.maximum(-su, 0.05), 0.0)
        D = np.maximum(D, np.nan_to_num(req))
    D = np.minimum(D, bed)
    # a lake vertex next to a low shore vertex that stays low (beach, slipway, kept path) is left alone
    low_land = (sd_water < 0) & ~raised & (out <= lake + 0.5) & ~outside
    ring = cand & (D > 0.02) & ~ndimage.binary_dilation(low_land, structure=np.ones((3, 3), bool))
    # (mask-land vertices in front of the wall face are left as they are: never raised, never lowered)
    if protect is not None:
        ring &= ~protect   # e.g. vertices under trees standing at the water's edge
    out = np.where(ring, np.minimum(out, lake - D), out)
    return out, changed | ring


def quay_shore(grid, Hn, quays, sd_water, keep_out, lake, reach=2.9, half=3, pct=75, pad=0.5, raise_max=2.0,
               lower_max=1.0, bed=2.5, protect=None, cross=1.0):
    """(w13, ouchy-w13-01) The land vertices under a quay's coping slab sit at the promenade level. On
    narrow jetties (Quai de la Nautique, Jetee d'Osches) quay_promenade finds no reference ground 8-20 m
    inland (it is the far side's water), so their shore vertices kept the DTM's 0.2-1.2 m slope and the
    coping had to be raised over it, above the path riders use. Every vertex within `reach` of a quay
    line on the land side of the water mask (sd <= 0.5) takes the `pct` percentile of the land ground
    (> lake + pad, outside keep_out) in its (2 half + 1)^2 window; raised by at most raise_max, lowered by
    at most lower_max and never to the shoreline pad. The first lake vertices in front of a raised one go
    down so the shore edge crosses the lake level at sd = cross.
    Returns (new H, mask of changed land vertices)."""
    from scipy.spatial import cKDTree
    rows, cols = Hn.shape
    P = []
    for x0, z0, x1, z1 in quays:
        L = float(np.hypot(x1 - x0, z1 - z0))
        if L < 1e-6:
            continue
        n = max(2, int(np.ceil(L / 0.5)) + 1)
        t = np.linspace(0, 1, n)
        P.append(np.stack([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t], 1))
    if not P:
        return Hn, np.zeros_like(Hn, bool)
    tree = cKDTree(np.concatenate(P))
    xs = grid.x0 + grid.res * np.arange(cols); zs = grid.z0 + grid.res * np.arange(rows)
    X, Z = np.meshgrid(xs, zs)
    d, _ = tree.query(np.stack([X.ravel(), Z.ravel()], 1), distance_upper_bound=reach + 0.01)
    d = d.reshape(rows, cols)
    shore = np.isfinite(d) & (sd_water <= 0.5) & ~keep_out
    top = (sd_water <= 0.5) & ~keep_out & (Hn > lake + pad)
    jj, ii = np.nonzero(shore)
    vals = np.full((len(jj), (2 * half + 1) ** 2), np.nan)
    c = 0
    for dj in range(-half, half + 1):
        for di in range(-half, half + 1):
            j2 = np.clip(jj + dj, 0, rows - 1); i2 = np.clip(ii + di, 0, cols - 1)
            vals[:, c] = np.where(top[j2, i2], Hn[j2, i2], np.nan); c += 1
    with np.errstate(all='ignore'):
        ok = np.isfinite(vals).sum(1) >= 4
        lvl = np.nanpercentile(np.where(ok[:, None], vals, 0.0), pct, axis=1)
    h = Hn[jj, ii]
    tgt = np.clip(lvl, h - lower_max, h + raise_max)
    tgt = np.where(tgt < h, np.maximum(tgt, np.maximum(lake + pad + 0.03, h - lower_max)), tgt)
    if protect is not None:   # trees at the water's edge: their ground is never lowered
        tgt = np.where(protect[jj, ii], np.maximum(tgt, h), tgt)
    mv = ok & (np.abs(tgt - h) > 0.05)
    out = Hn.copy()
    out[jj[mv], ii[mv]] = tgt[mv]
    changed = np.zeros_like(Hn, bool); changed[jj[mv], ii[mv]] = True
    raised = changed & (out > lake + 0.5) & (sd_water < 0)
    cand = ndimage.binary_dilation(raised, structure=np.ones((3, 3), bool)) & (sd_water > 0) & ~keep_out
    D = np.zeros_like(out)
    for dj, di, _ in N8:
        Hu = shift(out, dj, di, np.nan); su = shift(sd_water, dj, di, np.nan); ru = shift(raised, dj, di, False)
        # the edge crosses the lake level at sd = cross (seaward of the line: quays.js moves the face out
        # up to 1.2 m to cover terrain above the lake), so less of the slope is left under the slab
        req = np.where(ru & (su < -0.05), (Hu - lake) * (sd_water - cross) / np.maximum(cross - su, 0.05), 0.0)
        D = np.maximum(D, np.nan_to_num(req))
    D = np.minimum(D, bed)
    ring = cand & (D > 0.02) & (out <= lake + 0.01)   # only real lake vertices go down
    out = np.where(ring, np.minimum(out, lake - D), out)
    return out, changed


SEEN_SHARE = 0.25     # of a piece of ground close under a deck: seen by the laser that far, all of it is ground (w19)


def carve_under_decks(Hn, deck_m, deck_y, keep, hard, anchor_m, lake_floor, clear=2.5, slope=1.0, reach=12, tol=0.3, band=3, seen=None):
    """Wave 8: lower the bare earth swissALTI3D interpolated across bridges (fill stuffed into the arches).

    Domain: deck cells (deck_m) outside `keep` (buildings, lake, riding cells of at-grade ways at deck
    level: OSM keeps those on the ground). `hard` (buildings, lake) is never a ring cell. A domain cell is 'stuffed' if the ground is within `clear` of the deck above it.
    The true ground there is a harmonic (Laplace) fill of the stuffed cells, Dirichlet on
      - domain cells already open under the deck (ground > clear below it),
      - `anchor_m` cells (riding cells of ways passing under the deck, already on their profile),
      - the ring of cells just outside the deck whose ground lies > clear below the deck (valley floor,
        streets and squares beside the bridge);
    ring cells near deck level (abutments, ways and plateaus meeting the deck) are no Dirichlet value
    but bound the fill from below by an embankment cone (height - slope * distance; slope may be a
    per-cell array), so the ground
    still meets the deck at the abutments. Cells are only ever lowered (by more than `tol`).
    `seen` cells (a survey saw the ground there, from the side) are no fill, nor is a piece of stuffed ground of which they are a quarter.
    Returns (H, carved mask, target G)."""
    from scipy import sparse
    from scipy.sparse.linalg import spsolve
    rows, cols = Hn.shape
    D = deck_m & ~keep
    # deck height over every cell near a deck (nearest deck cell's), for the ring tests
    idx = ndimage.distance_transform_edt(~deck_m, return_distances=False, return_indices=True)
    dy = deck_y[idx[0], idx[1]]
    if seen is not None:
        near = D & (Hn > dy - clear)
        lab, n = ndimage.label(near, np.ones((3, 3)))
        share = np.bincount(lab.ravel(), (near & seen).ravel(), n + 1) / np.maximum(np.bincount(lab.ravel(), minlength=n + 1), 1)
        D = D & ~(near & (seen | (share >= SEEN_SHARE)[lab]))
    S = D & (Hn > dy - clear)
    # the DTM's transition from the fill to the open ground (a slope inside the next arch) goes too
    S = S | (D & ndimage.binary_dilation(S, structure=np.ones((3, 3), bool), iterations=band))
    ring = ndimage.binary_dilation(D, structure=np.ones((3, 3), bool), iterations=2) & ~D & ~hard
    lowR = ring & (Hn < dy - clear)
    highR = ring & ~lowR
    fixed = (D & ~S) | (anchor_m & D) | lowR
    S = S & ~(anchor_m & D)
    # components of stuffed cells touching at least one fixed cell
    lab, n = ndimage.label(S)
    touch = ndimage.binary_dilation(fixed, structure=np.ones((3, 3), bool)) & S
    good = np.zeros(n + 1, bool); good[np.unique(lab[touch])] = True; good[0] = False
    S = good[lab]
    G = Hn.copy()
    if S.any():
        sid = -np.ones((rows, cols), int)
        J, I = np.nonzero(S)
        sid[J, I] = np.arange(len(J))
        r_, c_, v_ = [], [], []
        b = np.zeros(len(J))
        deg = np.zeros(len(J))
        for dj, di in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            jn, in_ = J + dj, I + di
            ok = (jn >= 0) & (jn < rows) & (in_ >= 0) & (in_ < cols)
            k = np.nonzero(ok)[0]
            jn, in_ = jn[k], in_[k]
            nb_s = S[jn, in_]
            nb_f = fixed[jn, in_] & ~nb_s
            deg[k[nb_s | nb_f]] += 1
            r_ += list(k[nb_s]); c_ += list(sid[jn[nb_s], in_[nb_s]]); v_ += [-1.0] * int(nb_s.sum())
            np.add.at(b, k[nb_f], Hn[jn[nb_f], in_[nb_f]])
        deg = np.maximum(deg, 1e-9)
        A = sparse.coo_matrix((v_ + list(deg), (r_ + list(range(len(J))), c_ + list(range(len(J))))),
                              shape=(len(J), len(J))).tocsr()
        G[J, I] = spsolve(A, b)
    # embankment cone from the high ring (abutments): the fill never goes below it
    C = np.where(highR, Hn, -np.inf)
    reg = S | highR
    for _ in range(reach):
        Cn = C.copy()
        for dj, di, w in N8:
            d = 2.0 if w == 1.0 else 2.0 * np.sqrt(2.0)
            Cn = np.maximum(Cn, shift(C, dj, di, -np.inf) - slope * d)   # slope: scalar or per cell
        C = np.where(reg, Cn, -np.inf)
    T = np.maximum(np.maximum(G, C), lake_floor)
    carved = S & (Hn - T > tol)
    H = np.where(carved, T, Hn)
    return H, carved, T
