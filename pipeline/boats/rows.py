"""Row-based boat detection along pontoons / quays (dense rows that blob detection cannot split).
Used by detect.py. A row = polyline (local x, z) + side (+1: boats on the left of the travel
direction, i.e. normal = (-dz, dx); −1 the other side) + max depth."""
import math
import numpy as np
from scipy import ndimage as ndi

def polyline_samples(pts, step):
    out = []  # (x, z, tx, tz)
    for (ax, az), (bx, bz) in zip(pts[:-1], pts[1:]):
        L = math.hypot(bx - ax, bz - az)
        tx, tz = (bx - ax) / L, (bz - az) / L
        n = max(1, int(L / step))
        for i in range(n):
            t = i / n
            out.append((ax + (bx - ax) * t, az + (bz - az) * t, tx, tz))
    return out

def detect_row(row, mask, rgb, blue, frame, mpp):
    """mask: bool image of boat pixels; frame: (x0, z0). Returns boats."""
    x0, z0 = frame
    H, W = mask.shape
    step = 0.25
    S = polyline_samples(row['pts'], step)
    side = row['side']
    dmax = row.get('depth', 15.0)
    ds = np.arange(0.25, dmax, 0.25)
    nS, nD = len(S), len(ds)
    PX = np.zeros((nS, nD)); PZ = np.zeros((nS, nD)); NX = np.zeros(nS); NZ = np.zeros(nS)
    for i, (x, z, tx, tz) in enumerate(S):
        nx, nz = -tz * side, tx * side
        NX[i], NZ[i] = nx, nz
        PX[i] = x + nx * ds; PZ[i] = z + nz * ds
    u = np.clip(((PX - x0) / mpp).astype(int), 0, W - 1)
    v = np.clip(((PZ - z0) / mpp).astype(int), 0, H - 1)
    B = mask[v, u].astype(float)
    d0 = row.get('d0', 0.5)
    def band(a, b):
        sel = (ds >= d0 + a) & (ds < d0 + b)
        return ndi.uniform_filter1d(B[:, sel].mean(1), 3)
    f1, f2, f3 = band(0.3, 3), band(3, 6), band(6, 9)
    g = np.minimum(np.maximum(f1, f2), np.maximum(f2, f3))
    g = np.minimum(g, np.minimum(f1, f2) + 0.25)
    on = g > row.get('thr', 0.42)
    lab, n = ndi.label(on)
    boats = []
    for k in range(1, n + 1):
        idx = np.nonzero(lab == k)[0]
        w = (idx[-1] - idx[0] + 1) * step
        if w < 1.5: continue
        parts = max(1, int(round(w / row.get('pitch', 3.3)))) if w > 4.4 else 1
        edges = np.linspace(idx[0], idx[-1] + 1, parts + 1).astype(int)
        for a, b in zip(edges[:-1], edges[1:]):
            seg = B[a:b]
            prof = seg.mean(0)  # occupancy vs depth
            occ = prof > 0.3
            if occ.sum() < 8: continue
            # contiguous run starting nearest the row line
            lab2, n2 = ndi.label(occ)
            first = lab2[np.nonzero(occ)[0][0]]
            run = np.nonzero(lab2 == first)[0]
            # allow small holes: merge runs separated by < 1 m
            for j in range(first + 1, n2 + 1):
                r = np.nonzero(lab2 == j)[0]
                if (r[0] - run[-1]) * 0.25 < 1.0: run = np.concatenate([run, r])
            da, db = ds[run[0]], ds[run[-1]] + 0.25
            length = db - da
            beam = (b - a) * step
            if not (3.5 <= length <= 16): continue
            sm = seg[:, run[0]:run[-1] + 1] > 0.5
            if sm.sum() < 20: continue
            # PCA on pixels of this boat in world coordinates
            px = PX[a:b, run[0]:run[-1] + 1][sm]; pz = PZ[a:b, run[0]:run[-1] + 1][sm]
            cx, cz = px.mean(), pz.mean()
            cov = np.cov(np.vstack([px - cx, pz - cz]))
            ev, evec = np.linalg.eigh(cov)
            ax_ = evec[:, 1]
            mid = (a + b) // 2
            nx, nz = NX[mid], NZ[mid]
            if ax_[0] * nx + ax_[1] * nz < 0: ax_ = -ax_
            cosang = ax_[0] * nx + ax_[1] * nz
            if cosang < math.cos(math.radians(row.get('maxAngle', 25))) or ev[1] < 2.0 * ev[0]:
                ax_ = np.array([nx, nz])
            # width near (pontoon) end vs far end → the narrow end is the bow
            q = max(2, (run[-1] - run[0]) // 4)
            wnear = seg[:, run[0]:run[0] + q].mean(); wfar = seg[:, run[-1] - q + 1:run[-1] + 1].mean()
            asym = (wnear - wfar)  # > 0: far end narrower → bow points away from the pontoon
            # centre along the axis = midpoint of the run
            sx, sz = S[mid][0], S[mid][1]
            dm = (da + db) / 2
            ccx, ccz = sx + nx * dm, sz + nz * dm
            out_dir = (ax_[0], ax_[1])
            bow_out = asym > 0
            hx, hz = out_dir if bow_out else (-out_dir[0], -out_dir[1])
            uu = np.clip(((px - x0) / mpp).astype(int), 0, W - 1); vv = np.clip(((pz - z0) / mpp).astype(int), 0, H - 1)
            boats.append({
                'x': round(float(ccx), 2), 'z': round(float(ccz), 2), 'len': round(float(length), 2),
                'beam': round(float(min(beam, 4.6)), 2), 'heading': round(math.atan2(hx, -hz), 3),
                'asym': round(float(abs(asym)), 2), 'bowOut': bool(bow_out),
                'rgb': [int(c) for c in np.median(rgb[vv, uu], 0)], 'blue': round(float(blue[vv, uu].mean()), 2),
                'row': row['id'],
                'pier': [round(float(sx), 2), round(float(sz), 2)],
            })
    return boats
