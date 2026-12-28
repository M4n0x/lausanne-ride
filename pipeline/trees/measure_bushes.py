#!/usr/bin/env python3
"""Bushes, hedges and planted banks of the 2025 laser survey -> bushes.json.gz (committed): [x, z, angle, length, width, height, clipped, open].

    node pipeline/trees/drawn.mjs drawn.json && GREENS_RAW=<folder of rasters.py> .venv/bin/python pipeline/trees/measure_bushes.py drawn.json    # 15 s

Dense green points from 0.4 to 3 m over the ground, also under the bare crowns of April. The area they cover is filled with bodies: the widest place first,
drawn out along the growth round it. Narrow and long = a clipped hedge. Left out: houses, drawn ways, and what lies in the light and neither the photo nor a crown above calls green."""
import gzip, json, sys
import numpy as np
from multiprocessing import Pool
from scipy import ndimage as ndi
import audit
from audit import H, RAW, RES, ROOT, W

S, M = 200, 12                                     # cells of a part, and its margin
EDT = ndi.distance_transform_edt


def fit(job):
    j0, i0, m, top, real, least, pad = job; out = []; m = np.pad(m, 1); d = EDT(m)                 # (real: heights as measured, 0 under a crown; top: those with a limit)
    yy, xx = np.mgrid[-10:11, -10:11]
    while True:
        k = int(d.argmax()); j, i = divmod(k, d.shape[1]); r = d[j, i]
        if r < least: break
        a0, a1, b0, b1 = max(j - 10, 0), min(j + 11, m.shape[0]), max(i - 10, 0), min(i + 11, m.shape[1]); w = m[a0:a1, b0:b1]
        lab, _ = ndi.label(w); q = np.argwhere(lab == lab[j - a0, i - b0]) - (j - a0, i - b0); q = q[np.hypot(*q.T) <= max(5, 3 * r)]
        c = np.cov(q.T) if len(q) > 3 else np.eye(2); ev, vec = np.linalg.eigh(c); u = vec[:, 1]                    # (row, column)
        half = min(r, 3.4) + pad                                                                                    # half width in cells
        ends = []
        for s in (1, -1):                                                                                           # as far as it stays wide enough
            t = 0.
            while t < 4.5:
                y, x = int(round(j + s * u[0] * (t + .5))), int(round(i + s * u[1] * (t + .5)))
                if not (0 <= y < d.shape[0] and 0 <= x < d.shape[1]) or d[y, x] < .55 * r: break
                t += .5
            ends.append(t)
        cj, ci = j + u[0] * (ends[0] - ends[1]) / 2, i + u[1] * (ends[0] - ends[1]) / 2; L = ends[0] + ends[1]
        Y, X = np.mgrid[a0:a1, b0:b1]; al = (Y - cj) * u[0] + (X - ci) * u[1]; ac = (Y - cj) * u[1] - (X - ci) * u[0]
        body = np.hypot(np.maximum(np.abs(al) - L / 2, 0), ac) <= half + .35; own = body & w
        if own.sum() >= 3 and (least > 1 or L > 2.4):
            h = top[a0:a1, b0:b1]; t = top.shape and top[np.clip(Y - 1, 0, top.shape[0] - 1), np.clip(X - 1, 0, top.shape[1] - 1)][own]; t = t[t > .4]
            if len(t) and M <= cj - 1 < M + S and M <= ci - 1 < M + S:
                # a clipped hedge: narrow and long, of about one height; or up to three and a half metres wide (yew, thuja: w20) with a top like a table, its edges left aside
                v = real[np.clip(Y - 1, 0, top.shape[0] - 1), np.clip(X - 1, 0, top.shape[1] - 1)][own]; v = v[v > .4]
                table = L >= 4 and len(v) > .8 * len(t) and np.percentile(v, 80) - np.percentile(v, 40) < .16
                clipped = table or (half < 2.1 and ev[1] > 5 * ev[0] and len(v) > .5 * len(t) and float(np.std(v)) < .45)         # (under a crown nobody can tell)
                if table: t = v
                out.append([round((i0 + ci - 1 + .5) * RES - 1250, 2), round((j0 + cj - 1 + .5) * RES - 1500, 2), round(float(np.arctan2(u[0], u[1])) % 3.1416, 3), round(L * RES, 2),
                            round(2 * half * RES, 2), round(float(np.percentile(t, 65)), 2), int(clipped)])
        m[a0:a1, b0:b1] &= ~body; m[j, i] = False
        e = 5; A0, A1, B0, B1 = max(a0 - e, 0), min(a1 + e, m.shape[0]), max(b0 - e, 0), min(b1 + e, m.shape[1]); f = EDT(m[A0:A1, B0:B1])
        y0, x0 = a0 - A0, b0 - B0; d[a0:a1, b0:b1] = np.minimum(d[a0:a1, b0:b1], f[y0:y0 + a1 - a0, x0:x0 + b1 - b0])
    return out


def main():
    D = json.load(open(sys.argv[1])); _, low = audit.laser(); T, Mlo, nhi = (np.load(RAW / f'{k}.npy') for k in ('T', 'Mlo', 'nhi'))
    from lidar import ortho
    a = ortho().astype(np.float32); s = a.sum(2) + 1; green = ndi.uniform_filter((2 * a[..., 1] - a[..., 0] - a[..., 2]) / s, 5)
    # In the shade of a house or a tree the photo has no colour left: there the laser's word holds (w20: it called 0.5 % of the 4,468 parking bays growth, whether a car stood in them or not,
    # and the photo refused 14,000 m2 of hedges and shrubs in dark places)
    dark = ndi.uniform_filter(s / 3, 5) < 80
    ok = (green > .012) | dark | (ndi.uniform_filter((nhi > 0).astype(np.float32), 5) > .3)
    # free: as high as its highest point. Under a crown: by the middle of its low points; those near 3 m are boughs of the tree
    mid = ndi.median_filter(Mlo, 3); free = T < 4.2; high = np.where(free, np.minimum(T, 3.), np.clip(mid * 1.5, .6, 2.2)); ok &= free | (mid < 1.9)
    m = low & ok & ~ndi.binary_dilation(audit.houses(D), iterations=1) & ~audit.ways(D, .25)
    m = ndi.binary_opening(ndi.binary_closing(m, iterations=1) & ~audit.ways(D, .25), structure=np.ones((2, 2)))
    print('low growth', round(low.sum() * .25e-4, 1), 'ha, of it plants off ways and houses', round(m.sum() * .25e-4, 1))
    real = np.where(free, T, 0)
    with Pool(8) as pool:
        def bodies(m, least, pad):
            P, Q, V = (np.pad(a, M) for a in (m, high, real)); jobs = []
            for j in range(0, H, S):
                for i in range(0, W, S):
                    s = np.s_[j:j + S + 2 * M, i:i + S + 2 * M]
                    if P[s].any(): jobs.append((j - M, i - M, P[s].copy(), Q[s].copy(), V[s].copy(), least, pad))
            return [b for part in pool.imap(fit, jobs, chunksize=4) for b in part]
        out = bodies(m, 1.4, .15)
        # Hedges less than 1.4 m wide (w20): what is left in the open
        thin = audit.strips(audit.laser()[0], m, ~(free & ok) | ndi.binary_dilation(audit.houses(D), iterations=1) | audit.ways(D, .2))
        more = bodies(thin, .9, -.35); print('thin hedges', len(more), 'clipped', sum(b[6] for b in more), 'm', round(sum(b[3] for b in more)))
        out += more
    # open: no crown over it. What grows there has soil under it, whatever colour the photo shows between two shadows (pipeline/cover/install.mjs)
    over = ndi.median_filter(T, 3); sky = lambda b: int(over[int((b[1] + 1500) / RES), int((b[0] + 1250) / RES)] < 4.2)
    out = [[*b, sky(b)] for b in out if abs(b[0]) < 1245 and abs(b[1]) < 1495 and b[5] >= .45]; f = ROOT / 'pipeline/trees/bushes.json.gz'
    f.write_bytes(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
    A = np.array(out); print('bodies', len(out), 'clipped', int(A[:, 6].sum()), 'open', int(A[:, 7].sum()), 'm2', round(float((A[:, 3] * A[:, 4] + .785 * A[:, 4] ** 2).sum())), 'height', np.percentile(A[:, 5], [10, 50, 90]), 'width', np.percentile(A[:, 4], [10, 50, 90]), 'length', np.percentile(A[:, 3], [10, 50, 90]), 'bytes', f.stat().st_size)


if __name__ == '__main__':
    main()
