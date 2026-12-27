"""Sculpts Noélie's realistic casual red summer shirtwaist dress skirt, tailored flat waist sash & folded fabric knot,
finely woven straw Chapeau with draped grosgrain bow, anatomically sculpted lower calves/ankles/insteps, and open-vamp
espresso leather ballet flats — seamlessly paired with Female_Adult_01's scanned shirtwaist bodice, face, hair, and hands.
"""
import numpy as np

from textures import uv_leather, uv_red, uv_skin, uv_straw, uv_velvet


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def sm(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def rot_x(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], float)


def rot_z(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], float)


class MeshBuilder:
    def __init__(self, nb):
        self.nb = nb
        self.pos, self.uv, self.w, self.tri = [], [], [], []
        self.n = 0

    def add_grid(self, P, UV, W, loop_u=False, flip=False):
        R, C = P.shape[:2]
        W_arr = np.broadcast_to(np.asarray(W, np.float32), (R, C, self.nb)).copy()
        i, j = np.meshgrid(np.arange(R - 1), np.arange(C if loop_u else C - 1), indexing='ij')
        a = i * C + j
        b = i * C + (j + 1) % C
        c = (i + 1) * C + (j + 1) % C
        d = (i + 1) * C + j
        t = np.stack([np.stack([a, b, c], -1), np.stack([a, c, d], -1)], 2).reshape(-1, 3)
        if flip:
            t = t[:, ::-1]
        self.pos.append(P.reshape(-1, 3).astype(np.float32))
        self.uv.append(UV.reshape(-1, 2).astype(np.float32))
        self.w.append(W_arr.reshape(-1, self.nb))
        self.tri.append(t + self.n)
        self.n += R * C

    def add_ribbon(self, path, nrm, half_w, thick, uv_fn, W, v_range=(0.0, 1.0), flip=False):
        path = np.asarray(path, float)
        N = len(path)
        tan = unit(np.gradient(path, axis=0))
        nrm = unit(nrm - tan * (nrm * tan).sum(1, keepdims=True))
        side = unit(np.cross(tan, nrm))
        hw = np.broadcast_to(np.asarray(half_w, float), (N,))
        th = np.broadcast_to(np.asarray(thick, float), (N,))
        # Closed rounded ribbon cross-section (visible thickness from every viewing angle, including edge-on)
        prof = [
            (-1.0, 0.0), (-0.98, 0.45), (-0.78, 1.0), (0.0, 1.12), (0.78, 1.0), (0.98, 0.45),
            (1.0, 0.0), (0.78, -0.35), (0.0, -0.40), (-0.78, -0.35), (-1.0, 0.0),
        ]
        P = np.stack([path + side * (hw * a)[:, None] + nrm * (th * h)[:, None] for a, h in prof], axis=1)
        u = np.broadcast_to(np.linspace(0.15, 0.85, len(prof))[None, :], (N, len(prof)))
        v = np.broadcast_to(np.linspace(v_range[0], v_range[1], N)[:, None], (N, len(prof)))
        UV = uv_fn(u, v)
        W_arr = np.broadcast_to(np.asarray(W, np.float32), (N, self.nb))[:, None, :]
        self.add_grid(P, UV, np.broadcast_to(W_arr, (N, len(prof), self.nb)), loop_u=False, flip=flip)

    def build(self):
        pos = np.concatenate(self.pos, axis=0)
        uv = np.concatenate(self.uv, axis=0)
        w = np.concatenate(self.w, axis=0)
        tri = np.concatenate(self.tri, axis=0)
        e = pos[tri]
        fn = np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0])
        ok = np.linalg.norm(fn, axis=1) > 1e-11
        tri, fn = tri[ok], fn[ok]
        _, inv = np.unique(np.round(pos / 1.5e-4).astype(np.int64), axis=0, return_inverse=True)
        vn = np.zeros((inv.max() + 1, 3), np.float64)
        for k in range(3):
            np.add.at(vn, inv[tri[:, k]], fn)
        nor = unit(vn)[inv].astype(np.float32)
        ws = w.sum(axis=1, keepdims=True)
        w = np.where(ws > 1e-6, w / np.maximum(ws, 1e-6), w)
        return dict(pos=pos, nor=nor, uv=uv, w=w, tri=tri)


def one_hot(nb, idx):
    w = np.zeros(nb, np.float32)
    w[idx] = 1.0
    return w


def sample_waist_ring(body_pos, body_tri, body_mat, y_target, theta):
    """Samples Female_Adult_01's exact scanned torso surface radius at height `y_target` along `theta`."""
    t0 = body_tri[body_mat == 0]
    k = 4
    bary = np.array([(i / k, j / k, 1 - (i + j) / k) for i in range(k + 1) for j in range(k + 1 - i)], float)
    q = np.einsum('kc,tci->tki', bary, body_pos[t0]).reshape(-1, 3)
    m = (np.abs(q[:, 1] - y_target) < 0.020) & (np.abs(q[:, 0]) < 0.22)
    pts = q[m]
    cx, cz = 0.0, 0.018
    ang = np.arctan2(pts[:, 0] - cx, -(pts[:, 2] - cz))
    rad = np.hypot(pts[:, 0] - cx, pts[:, 2] - cz)
    out = np.empty_like(theta)
    for i, th in enumerate(theta):
        da = np.abs(np.arctan2(np.sin(ang - th), np.cos(ang - th)))
        sel = da < 0.22
        out[i] = float(np.percentile(rad[sel], 88)) if sel.sum() >= 3 else 0.13
    for _ in range(5):
        out[1:-1] = 0.25 * out[:-2] + 0.5 * out[1:-1] + 0.25 * out[2:]
        out[0] = out[-1] = 0.5 * (out[1] + out[-2])
    return out


def build_chapeau(G, bones):
    """Finely woven golden wheat-straw Chapeau with softly curved sun-hat brim, dark grosgrain hatband, and
    compact folded bow whose soft tails rest naturally along the brim (never sticking out like wire)."""
    nb = len(bones)
    W_HEAD = one_hot(nb, bones.index('Head'))

    hat_origin = np.array([0.002, 1.694, 0.050])
    hat_R = rot_z(-np.radians(4.0)) @ rot_x(np.radians(9.5))

    def hat_world(local_pts):
        return local_pts @ hat_R.T + hat_origin

    # Seam strictly at back (+z), non-looped C_hat=73 -> zero UV seam on front/sides
    C_hat = 73
    ang = np.linspace(-np.pi, np.pi, C_hat)
    ex, ez = 0.96, 1.05
    # Graceful feminine organic brim undulation (gentle upward front sweep, soft side dip)
    brim_wave = (
        0.013 * np.cos(ang)
        - 0.009 * np.cos(2 * ang)
        + 0.004 * np.sin(3 * ang + 0.5)
        + 0.002 * np.cos(5 * ang - 0.3)
    )
    brim_r_var = 1.0 + 0.014 * np.sin(3 * ang + 0.4) + 0.009 * np.cos(5 * ang - 0.8)

    # Softly curved sun-hat brim profile (gently arches down toward the outer rim instead of a flat disc)
    prof = [
        (0.082, -0.026, 0.00, 0.02),
        (0.096, -0.009, 0.05, 0.08),
        (0.134, -0.004, 0.35, 0.16),
        (0.172, -0.014, 0.72, 0.26),
        (0.203, -0.031, 1.00, 0.36),
        # Softly rounded braided edge
        (0.210, -0.030, 1.00, 0.40),
        (0.212, -0.025, 1.00, 0.42),
        (0.208, -0.020, 1.00, 0.44),
        # Upper brim sloping smoothly from crown base down to curved rim
        (0.174, -0.006, 0.75, 0.52),
        (0.136,  0.004, 0.38, 0.60),
        (0.102,  0.008, 0.08, 0.67),
        # Crown join
        (0.094,  0.014, 0.00, 0.70),
        # Softly tapered rounded straw crown (~8.0 cm)
        (0.091,  0.033, 0.00, 0.75),
        (0.086,  0.055, 0.00, 0.81),
        (0.078,  0.075, 0.00, 0.86),
        (0.067,  0.086, 0.00, 0.90),
        (0.049,  0.091, 0.00, 0.94),
        (0.024,  0.092, 0.00, 0.97),
        (0.002,  0.091, 0.00, 1.00),
    ]
    R_hat = len(prof)
    P_hat = np.empty((R_hat, C_hat, 3), float)
    UV_hat = np.empty((R_hat, C_hat, 2), float)
    for r_i, (rad, yl, ww, vv) in enumerate(prof):
        rv = rad * (1.0 + (brim_r_var - 1.0) * ww)
        P_hat[r_i, :, 0] = rv * ex * np.sin(ang)
        P_hat[r_i, :, 2] = -rv * ez * np.cos(ang)
        P_hat[r_i, :, 1] = yl + brim_wave * ww
        UV_hat[r_i, :, 0] = np.linspace(0, 1.0, C_hat)
        UV_hat[r_i, :, 1] = vv

    G.add_grid(hat_world(P_hat), uv_straw(UV_hat[..., 0], UV_hat[..., 1]), W_HEAD, loop_u=False, flip=False)

    # Dark grosgrain hatband seated snugly around crown base
    R_band = 7
    y_band = np.linspace(0.010, 0.041, R_band)
    r_band = np.interp(y_band, [0.008, 0.014, 0.033, 0.055], [0.099, 0.096, 0.093, 0.088])
    r_band += 0.0016 * np.sin(np.linspace(0, np.pi, R_band))
    P_band = np.empty((R_band, C_hat, 3), float)
    for r_i in range(R_band):
        P_band[r_i, :, 0] = r_band[r_i] * ex * np.sin(ang)
        P_band[r_i, :, 2] = -r_band[r_i] * ez * np.cos(ang)
        P_band[r_i, :, 1] = y_band[r_i]
    u_b = np.broadcast_to(np.linspace(0, 1, C_hat)[None, :], (R_band, C_hat))
    v_b = np.broadcast_to(np.linspace(0, 1, R_band)[:, None], (R_band, C_hat))
    G.add_grid(hat_world(P_band), uv_velvet(u_b, v_b), W_HEAD, loop_u=False, flip=False)

    # Compact classic grosgrain bow on the left side + short tails draped directly on the brim
    bow_ang = -0.58 * np.pi
    bow_c = np.array([0.094 * ex * np.sin(bow_ang), 0.025, -0.094 * ez * np.cos(bow_ang)])
    out_b = unit(np.array([np.sin(bow_ang), 0.0, -np.cos(bow_ang)]))
    up_b = np.array([0.0, 1.0, 0.0])
    tan_b = unit(np.cross(up_b, out_b))

    # Solid pinched grosgrain center knot (closed rounded cloth pillow)
    n_ku, n_kv = 13, 15
    ku = np.linspace(-1.0, 1.0, n_ku)
    kv = np.linspace(-np.pi, np.pi, n_kv)
    Pk = np.empty((n_ku, n_kv, 3), float)
    for i, a in enumerate(ku):
        rad_k = np.sqrt(max(0.02, 1.0 - 0.85 * a * a))
        Pk[i] = (
            bow_c[None, :]
            + out_b[None, :] * (0.005 + 0.007 * rad_k * np.cos(kv))[:, None]
            + tan_b[None, :] * (0.0075 * rad_k * np.sin(kv))[:, None]
            + up_b[None, :] * (0.013 * a)
        )
    uk = np.broadcast_to(np.linspace(0, 1, n_kv)[None, :], (n_ku, n_kv))
    vk = np.broadcast_to(np.linspace(0, 1, n_ku)[:, None], (n_ku, n_kv))
    G.add_grid(hat_world(Pk), uv_velvet(uk, vk), W_HEAD, loop_u=False, flip=False)

    # Two soft folded grosgrain bow loops
    for side in (-1.0, 1.0):
        n_lu, n_lv = 18, 7
        t = np.linspace(0, 1, n_lu)
        s_t = np.sin(t * np.pi)
        lc = (
            bow_c[None, :]
            + tan_b[None, :] * (side * 0.048 * (s_t ** 0.85))[:, None]
            + out_b[None, :] * (0.004 + 0.018 * s_t + 0.006 * np.sin(t * 2 * np.pi))[:, None]
            + up_b[None, :] * (0.004 * side * s_t + 0.002 * np.cos(t * np.pi))[:, None]
        )
        wl = 0.009 + 0.009 * (s_t ** 0.7)
        sv = np.linspace(-1.0, 1.0, n_lv)
        Pl = lc[:, None, :] + up_b[None, None, :] * (wl[:, None] * sv[None, :])[:, :, None]
        Pl += out_b[None, None, :] * (0.0022 * (1 - sv ** 2))[None, :, None]
        ul = np.broadcast_to(np.linspace(0, 1, n_lv)[None, :], (n_lu, n_lv))
        vl = np.broadcast_to(t[:, None], (n_lu, n_lv))
        G.add_grid(hat_world(Pl), uv_velvet(ul, vl), W_HEAD, loop_u=False, flip=(side < 0))
        G.add_grid(hat_world(Pl - out_b[None, None, :] * 0.0024), uv_velvet(ul, vl), W_HEAD, loop_u=False, flip=(side > 0))

    # Two short flat-draped tails resting snugly ON the upper brim (never sticking out in mid-air!)
    for idx_t, (shift, span) in enumerate(((-0.014, 0.095), (0.016, 0.110))):
        n_rt = 16
        t = np.linspace(0, 1, n_rt)
        r_out = 0.006 + span * t
        sway = shift + 0.018 * (idx_t * 2 - 1) * (t ** 1.15)
        tl = bow_c[None, :] + out_b[None, :] * r_out[:, None] + tan_b[None, :] * sway[:, None]
        rr = np.hypot(tl[:, 0] / ex, tl[:, 2] / ez)
        a_tl = np.arctan2(tl[:, 0] / ex, -(tl[:, 2] / ez))
        bw_tl = 0.013 * np.cos(a_tl) - 0.009 * np.cos(2 * a_tl) + 0.004 * np.sin(3 * a_tl + 0.5)
        ww_tl = np.interp(rr, [0.094, 0.102, 0.136, 0.174, 0.208], [0.0, 0.08, 0.38, 0.75, 1.0])
        brim_y = np.interp(rr, [0.094, 0.102, 0.136, 0.174, 0.208], [0.014, 0.009, 0.005, -0.005, -0.019]) + bw_tl * ww_tl
        tl[:, 1] = np.maximum(brim_y + 0.0025, 0.020 * (1 - sm(0.0, 0.28, t)) + (brim_y + 0.0025) * sm(0.0, 0.28, t))
        # Normal perpendicular to the brim surface so the flat ribbon face sits nicely up and thick enough edge-on
        nrm_t = unit(np.tile(up_b, (n_rt, 1)) * 0.94 + out_b[None, :] * 0.34) @ hat_R.T
        G.add_ribbon(hat_world(tl), nrm_t, 0.0135 + 0.002 * t, 0.0026, uv_velvet, W_HEAD)


def build_skirt_and_belt(G, bones, body_pos, body_tri, body_mat):
    """Realistically draped casual red midi skirt seamlessly integrated with Female_Adult_01's scanned bodice,
    with a flat tailored self-fabric waist sash, a solid pinched fabric knot, and soft sash ties."""
    nb = len(bones)
    i_pel, i_sp = bones.index('Pelvis'), bones.index('Spine')
    i_lt, i_rt = bones.index('L Thigh'), bones.index('R Thigh')
    i_lcf, i_rcf = bones.index('L Calf'), bones.index('R Calf')

    R_sk, C_sk = 36, 97
    th_s = np.linspace(-np.pi, np.pi, C_sk)  # -pi/+pi = back (+z), 0 = front (-z)
    cs, ss = np.cos(th_s), np.sin(th_s)
    r_waist_raw = sample_waist_ring(body_pos, body_tri, body_mat, 1.092, th_s)
    r_waist = r_waist_raw + 0.0025

    s_row = np.linspace(0.0, 1.0, R_sk)
    y_top, y_hem = 1.096, 0.315  # classic casual summer midi skirt
    y_sk = y_top * (1 - s_row) + y_hem * s_row

    # Refined, flattering A-line midi silhouette (hem radius 0.242 x 0.222 m -> graceful & clears gallery columns/walls!)
    r_hip_ell = np.hypot(0.186 * ss, 0.160 * cs)
    r_hem_ell = np.hypot(0.242 * ss, 0.222 * cs)
    cz_sk = 0.018 + 0.008 * sm(0.0, 0.36, s_row) - 0.006 * sm(0.45, 1.0, s_row)

    # Rich asymmetric organic cotton-linen drapery folds (phase-locked to textures.py fold AO!)
    drape = (
        0.54 * np.cos(th_s * 7.0 + 0.35)
        + 0.34 * np.sin(th_s * 11.0 - 0.55)
        + 0.24 * np.cos(th_s * 4.0 + 1.15)
        + 0.16 * np.sin(th_s * 17.0 + 0.25)
    )
    # Fine waist gather ripples immediately below the sash
    gathers = 0.45 * np.sin(th_s * 28.0) + 0.28 * np.cos(th_s * 46.0)

    P_sk = np.empty((R_sk, C_sk, 3), float)
    UV_sk = np.empty((R_sk, C_sk, 2), float)
    W_sk = np.zeros((R_sk, C_sk, nb), np.float32)

    for r_i in range(R_sk):
        s = s_row[r_i]
        w0 = (1.0 - sm(0.0, 0.38, s)) ** 1.15
        w2 = sm(0.16, 1.0, s) ** 1.18
        w1 = np.maximum(0.0, 1.0 - w0 - w2)
        r_base = r_waist * w0 + r_hip_ell * w1 + r_hem_ell * w2
        # Soft waist gathers fade into deep flowing vertical drapery folds down to the undulating hem
        fd = (0.0015 + 0.0215 * (s ** 1.05)) * drape + 0.0028 * np.exp(-((s - 0.06) / 0.12) ** 2) * gathers
        y_mod = y_sk[r_i] + 0.013 * (s ** 1.65) * drape
        P_sk[r_i, :, 0] = (r_base + fd) * ss
        P_sk[r_i, :, 1] = y_mod
        P_sk[r_i, :, 2] = cz_sk[r_i] - (r_base + fd) * cs
        UV_sk[r_i, :, 0] = np.linspace(0, 1.0, C_sk)
        UV_sk[r_i, :, 1] = 0.01 + s * 0.98

        w_sp = 0.35 * (1.0 - sm(0.0, 0.14, s))
        leg_k = sm(0.18, 0.72, s) * 0.36
        calf_k = sm(0.65, 0.98, s) * 0.12
        side_R = 0.5 + 0.5 * np.tanh(ss * 2.2)
        side_L = 1.0 - side_R
        W_sk[r_i, :, i_sp] = w_sp
        W_sk[r_i, :, i_pel] = np.maximum(0.30, 1.0 - w_sp - leg_k)
        W_sk[r_i, :, i_rt] = leg_k * (1.0 - calf_k) * side_R
        W_sk[r_i, :, i_lt] = leg_k * (1.0 - calf_k) * side_L
        W_sk[r_i, :, i_rcf] = leg_k * calf_k * side_R
        W_sk[r_i, :, i_lcf] = leg_k * calf_k * side_L
    W_sk /= W_sk.sum(-1, keepdims=True)

    G.add_grid(P_sk, uv_red(UV_sk[..., 0], UV_sk[..., 1]), W_sk, loop_u=False, flip=False)

    # Enclosed turned-under inner hem lining (solid from cathedral square below)
    R_lin = 5
    P_lin = np.empty((R_lin, C_sk, 3), float)
    for r_i in range(R_lin):
        f = r_i / (R_lin - 1)
        scale = 1.0 - 0.03 * (f ** 0.5) - 0.48 * (f ** 1.8)
        P_lin[r_i, :, 0] = P_sk[-1, :, 0] * scale
        P_lin[r_i, :, 2] = cz_sk[-1] + (P_sk[-1, :, 2] - cz_sk[-1]) * scale
        P_lin[r_i, :, 1] = P_sk[-1, :, 1] + 0.12 * (f ** 1.1)
    u_ln = np.broadcast_to(np.linspace(0, 1, C_sk)[None, :], (R_lin, C_sk))
    v_ln = np.broadcast_to(np.linspace(0.55, 0.78, R_lin)[:, None], (R_lin, C_sk))
    G.add_grid(P_lin, uv_red(u_ln, v_ln), np.broadcast_to(W_sk[-1:], (R_lin, C_sk, nb)), loop_u=False, flip=True)

    # Flat, tailored self-fabric waist sash hugging the bodice-to-skirt join (zero puffy tube / zero hard top ledge!)
    r_above = sample_waist_ring(body_pos, body_tri, body_mat, 1.116, th_s)
    r_below = r_waist + 0.002
    R_wb = 9
    P_wb = np.empty((R_wb, C_sk, 3), float)
    for r_i in range(R_wb):
        f = r_i / (R_wb - 1)
        yy = 1.076 + 0.034 * f
        # Gently taper top edge right into the bodice surface and bottom edge smoothly onto the skirt top
        edge = np.sin(f * np.pi) ** 0.55
        r_base_f = r_below * (1.0 - f) + r_above * f
        r_b = r_base_f + 0.0028 * edge + 0.0008 * np.sin(th_s * 14.0 + f * 2.5) * edge
        P_wb[r_i, :, 0] = r_b * ss
        P_wb[r_i, :, 1] = yy
        P_wb[r_i, :, 2] = 0.018 - r_b * cs
    W_wb = np.zeros((R_wb, C_sk, nb), np.float32)
    W_wb[..., i_pel] = 0.65
    W_wb[..., i_sp] = 0.35
    u_wb = np.broadcast_to(np.linspace(0, 1, C_sk)[None, :], (R_wb, C_sk))
    v_wb = np.broadcast_to(np.linspace(0.30, 0.44, R_wb)[:, None], (R_wb, C_sk))
    G.add_grid(P_wb, uv_red(u_wb, v_wb), W_wb, loop_u=False, flip=False)

    # Real solid folded cloth knot (NOT a hollow ring!) + two soft hanging fabric sash ties
    tie_ang = -0.22 * np.pi
    r_ti = float(np.interp(tie_ang, th_s, r_waist)) + 0.0055
    tx, tz = r_ti * np.sin(tie_ang), 0.018 - r_ti * np.cos(tie_ang)
    W_tie = np.zeros(nb, np.float32)
    W_tie[i_pel] = 0.72
    W_tie[i_sp] = 0.28
    out_t = unit(np.array([np.sin(tie_ang), 0.0, -np.cos(tie_ang)]))
    tan_t = np.array([np.cos(tie_ang), 0.0, np.sin(tie_ang)])
    up_t = np.array([0.0, 1.0, 0.0])
    knot_c = np.array([tx, 1.092, tz])

    # Sculpted closed soft cloth knot pillow (cinched across middle like real knotted cotton-linen)
    n_ku, n_kv = 13, 17
    ku = np.linspace(-1.0, 1.0, n_ku)
    kv = np.linspace(-np.pi, np.pi, n_kv)
    Pk = np.empty((n_ku, n_kv, 3), float)
    for i, a in enumerate(ku):
        # Soft pinched cloth envelope: slightly indented horizontally across the knot fold
        pinch = 1.0 - 0.14 * np.exp(-((a - 0.05) / 0.28) ** 2)
        env = np.sqrt(max(0.015, 1.0 - 0.90 * a * a)) * pinch
        # Slightly flatter radially (depth ~9 mm) and wider tangentially (~13 mm half-width)
        Pk[i] = (
            knot_c[None, :]
            + out_t[None, :] * (0.003 + 0.0075 * env * np.cos(kv))[:, None]
            + tan_t[None, :] * (0.0125 * env * np.sin(kv))[:, None]
            + up_t[None, :] * (0.0125 * a + 0.0018 * np.sin(kv * 2.0) * env)[:, None]
        )
    uk = np.broadcast_to(np.linspace(0.20, 0.45, n_kv)[None, :], (n_ku, n_kv))
    vk = np.broadcast_to(np.linspace(0.32, 0.46, n_ku)[:, None], (n_ku, n_kv))
    G.add_grid(Pk, uv_red(uk, vk), W_tie, loop_u=False, flip=False)

    # Two soft flat fabric sash ties hanging naturally along the skirt folds (clean mid-atlas UVs, zero hem stitch dots!)
    for sg, length in ((-1.0, 0.18), (1.0, 0.22)):
        n_t = 16
        t = np.linspace(0, 1, n_t)
        yy = 1.086 - length * t
        sk_f = np.clip((y_top - yy) / (y_top - y_hem), 0, 1)
        ang_i = tie_ang + sg * (0.045 + 0.11 * t)
        r_w_i = np.interp(ang_i, th_s, r_waist)
        w0_t = (1.0 - sm(0.0, 0.38, sk_f)) ** 1.15
        w2_t = sm(0.16, 1.0, sk_f) ** 1.18
        w1_t = np.maximum(0.0, 1.0 - w0_t - w2_t)
        drape_i = (
            0.54 * np.cos(ang_i * 7.0 + 0.35)
            + 0.34 * np.sin(ang_i * 11.0 - 0.55)
            + 0.24 * np.cos(ang_i * 4.0 + 1.15)
            + 0.16 * np.sin(ang_i * 17.0 + 0.25)
        )
        r_surf = (
            r_w_i * w0_t
            + np.hypot(0.186 * np.sin(ang_i), 0.160 * np.cos(ang_i)) * w1_t
            + np.hypot(0.242 * np.sin(ang_i), 0.222 * np.cos(ang_i)) * w2_t
            + (0.0015 + 0.0215 * (sk_f ** 1.05)) * drape_i
            + 0.0085
        )
        cz_i = 0.018 + 0.008 * sm(0.0, 0.36, sk_f) - 0.006 * sm(0.45, 1.0, sk_f)
        path_t = np.stack([r_surf * np.sin(ang_i), yy, cz_i - r_surf * np.cos(ang_i)], 1)
        nrm_t = unit(np.stack([np.sin(ang_i), np.full(n_t, 0.15), -np.cos(ang_i)], 1))
        W_t = np.zeros((n_t, nb), np.float32)
        W_t[:, i_pel] = 0.78 - 0.20 * t
        W_t[:, i_lt] = 0.22 + 0.20 * t
        hw_t = 0.009 + 0.0055 * np.sin(np.clip(t * 1.15, 0, 1) * np.pi * 0.55) * (1.0 - 0.25 * sm(0.85, 1.0, t))
        G.add_ribbon(path_t, nrm_t, hw_t, 0.0018, uv_red, W_t, v_range=(0.34, 0.58))


def build_legs_and_shoes(G, bones, joints):
    """Anatomically sculpted lower calves, distinct ankle malleoli, Achilles tendon, bare foot insteps seated
    strictly inside classic open-vamp espresso leather ballet flats with a crisp separate flat outsole."""
    nb = len(bones)
    for side_name, sg in (('L', -1.0), ('R', 1.0)):
        calf = joints[f'{side_name} Calf']
        foot = joints[f'{side_name} Foot']
        toe = joints[f'{side_name} Toe0']
        i_cf = bones.index(f'{side_name} Calf')
        i_ft = bones.index(f'{side_name} Foot')
        i_to = bones.index(f'{side_name} Toe0')

        f_dir = unit(np.array([toe[0] - foot[0], 0.0, toe[2] - foot[2]]))
        r_dir = np.array([-f_dir[2], 0.0, f_dir[0]])  # right (+x) vector in foot plane
        heel_c = np.array([foot[0], 0.0, foot[2]]) - f_dir * 0.048
        L_shoe = float(np.hypot(toe[0] - foot[0], toe[2] - foot[2])) + 0.105

        # ---- 1. Anatomically sculpted lower leg, ankle bones (malleoli), Achilles & bare instep
        # Tapers cleanly inside the shoe below y=0.068 so ZERO skin ever pokes through the heel or side walls!
        R_lg, C_lg = 28, 33
        ang = np.linspace(-np.pi, np.pi, C_lg)  # 0 = front (f_dir), +pi/2 = r_dir, ±pi = back (-f_dir)
        ys = np.concatenate([
            np.linspace(0.020, 0.125, 14, endpoint=False),
            np.linspace(0.125, 0.460, 14),
        ])
        P_lg = np.empty((R_lg, C_lg, 3), float)
        W_lg = np.zeros((R_lg, C_lg, nb), np.float32)

        for r_i, y in enumerate(ys):
            f = np.clip((y - foot[1]) / max(calf[1] - foot[1], 0.1), 0.0, 1.0)
            cx = foot[0] * (1 - f) + calf[0] * f
            cz = foot[2] * (1 - f) + calf[2] * f

            # Inside shoe cavity (y < 0.068): tuck heel & sides cleanly inside the leather counter!
            in_shoe = 1.0 - sm(0.028, 0.072, y)
            instep_t = 1.0 - sm(0.024, 0.088, y)

            calf_s = np.sin(sm(0.12, 0.48, y) * np.pi * 0.80)
            supra_pinch = 1.0 - 0.11 * np.exp(-((y - 0.118) / 0.036) ** 2)
            rad_x = (0.0265 + 0.0235 * calf_s) * supra_pinch * (1.0 - 0.18 * in_shoe)
            rad_z = (0.0305 + 0.0200 * calf_s) * supra_pinch * (1.0 - 0.16 * in_shoe)

            # Distinct anatomical ankle bones: medial (inner, slightly higher y=0.090) & lateral (outer, y=0.077)
            in_sin = np.clip(-sg * np.sin(ang), 0.0, 1.0)
            out_sin = np.clip(sg * np.sin(ang), 0.0, 1.0)
            med_mall = 0.0056 * np.exp(-((y - 0.090) / 0.014) ** 2) * (in_sin ** 2.4)
            lat_mall = 0.0050 * np.exp(-((y - 0.077) / 0.014) ** 2) * (out_sin ** 2.4)

            back_cos = np.clip(-np.cos(ang), 0.0, 1.0)
            front_cos = np.clip(np.cos(ang), 0.0, 1.0)
            back_bulge = 0.0095 * calf_s * (back_cos ** 1.4)
            achilles_env = np.exp(-((y - 0.118) / 0.052) ** 2)
            achilles_ridge = 0.0044 * achilles_env * (back_cos ** 6.0)
            achilles_hollow = -0.0052 * achilles_env * ((np.sin(2.0 * ang) ** 2) * back_cos)
            shin_crest = 0.0030 * sm(0.09, 0.22, y) * (front_cos ** 3.5)

            # Bare dorsal instep slopes smoothly forward into the open vamp (strictly inside vamp width & toe box!)
            instep_fwd = 0.056 * (instep_t ** 1.4) * (front_cos ** 2.0)

            lat_loc = (rad_x + med_mall + lat_mall + achilles_hollow) * np.sin(ang)
            fwd_loc = (rad_z + back_bulge + achilles_ridge + shin_crest + instep_fwd) * np.cos(ang)
            center = np.array([cx, y, cz])
            P_lg[r_i] = center[None, :] + r_dir[None, :] * lat_loc[:, None] + f_dir[None, :] * fwd_loc[:, None]

            w_ft = 1.0 - sm(0.072, 0.145, y)
            W_lg[r_i, :, i_ft] = w_ft
            W_lg[r_i, :, i_cf] = 1.0 - w_ft

        u_l = np.broadcast_to(np.linspace(0, 1, C_lg)[None, :], (R_lg, C_lg))
        v_l = np.broadcast_to(np.linspace(0.03, 0.97, R_lg)[:, None], (R_lg, C_lg))
        G.add_grid(P_lg, uv_skin(u_l, v_l), W_lg, loop_u=False, flip=False)

        # ---- 2. Classic espresso leather ballet flats: crisp separate outsole + supportive heel + scooped vamp
        def shoe_half_width(s):
            # Full, realistic shoe last that cleanly encloses the heel, midfoot, and forefoot
            heel_w = 0.0355 * np.sin(np.clip(s / 0.15, 0, 1) * np.pi * 0.5)
            waist_dip = -0.0038 * np.exp(-((s - 0.38) / 0.12) ** 2)
            ball_w = 0.0120 * np.exp(-((s - 0.68) / 0.18) ** 2)
            toe_taper = 1.0 - sm(0.74, 1.0, s) ** 1.65
            return np.maximum((heel_w + waist_dip + ball_w) * toe_taper, 0.0030)

        n_per = 53
        t_per = np.linspace(-np.pi, np.pi, n_per)  # 0 = toe, ±pi = heel, +pi/2 = right, -pi/2 = left
        s_per = 0.5 * (1.0 + np.cos(t_per))  # 0 at heel, 1 at toe
        hw_up = shoe_half_width(s_per)
        hw_sole = hw_up + 0.0024  # crisp 2.4 mm sole welt ledge visible on gallery stones
        side_s = np.sin(t_per)
        curve_x = sg * 0.0035 * np.sin(s_per * np.pi)
        arch_y = 0.0045 * np.exp(-((s_per - 0.38) / 0.10) ** 2)
        toe_spring = 0.0040 * sm(0.84, 1.0, s_per) ** 1.4
        heel_lift = 0.006 * (1.0 - sm(0.18, 0.32, s_per))
        y_sole_bot = arch_y + toe_spring
        y_sole_top = 0.010 + heel_lift + toe_spring + 0.0015 * arch_y

        sole_prof = [
            (0.05, 0.00, 0.03),
            (0.96, 0.00, 0.05),
            (1.00, 0.25, 0.07),
            (1.00, 0.85, 0.10),
            (0.95, 1.00, 0.13),
            (0.05, 1.00, 0.94),  # dark interior insole bed
        ]
        P_so = np.empty((len(sole_prof), n_per, 3), float)
        UV_so = np.empty((len(sole_prof), n_per, 2), float)
        W_so = np.zeros((len(sole_prof), n_per, nb), np.float32)
        w_to_per = sm(0.56, 0.78, s_per)
        for r_i, (r_sc, y_sc, vv) in enumerate(sole_prof):
            lat = hw_sole * side_s * r_sc + curve_x * (0.5 + 0.5 * r_sc)
            lon = 0.50 * L_shoe + (s_per * L_shoe - 0.50 * L_shoe) * (0.20 + 0.80 * r_sc)
            yy = y_sole_bot * (1.0 - y_sc) + y_sole_top * y_sc
            P_so[r_i] = heel_c[None, :] + f_dir[None, :] * lon[:, None] + r_dir[None, :] * lat[:, None] + np.array([0, 1, 0])[None, :] * yy[:, None]
            UV_so[r_i, :, 0] = np.linspace(0, 1, n_per)
            UV_so[r_i, :, 1] = vv
            W_so[r_i, :, i_to] = w_to_per
            W_so[r_i, :, i_ft] = 1.0 - w_to_per
        G.add_grid(P_so, uv_leather(UV_so[..., 0], UV_so[..., 1]), W_so, loop_u=False, flip=True)

        # (b) Sculpted leather upper: full supportive heel counter (6.8 cm) -> scooped midfoot collar (4.0 cm) -> closed almond toe box
        collar_h = (
            0.068 * (1.0 - sm(0.10, 0.36, s_per))
            + 0.041 * sm(0.10, 0.36, s_per) * (1.0 - sm(0.50, 0.68, s_per))
            + 0.044 * sm(0.50, 0.68, s_per) * (1.0 - 0.50 * sm(0.80, 1.0, s_per))
        )
        open_scale = 0.85 * (1.0 - sm(0.54, 0.72, s_per))

        up_steps = [
            (0.00, 1.00, 0.0000, 0.16),  # welt join at sole top
            (0.24, 1.02, 0.0020, 0.28),  # lower leather quarter swell
            (0.50, 1.00, 0.0024, 0.44),  # mid wall
            (0.75, 0.96, 0.0016, 0.62),  # upper curve toward collar/vamp
            (0.92, 0.91, 0.0006, 0.78),  # approach collar edge
            (0.98, 0.88, 0.0012, 0.87),  # piped collar outer bead
            (1.00, 0.86, 0.0010, 0.89),  # collar top crest
            (0.97, 0.84, 0.0000, 0.91),  # collar inner lip
            (0.80, 0.83, 0.0000, 0.94),  # inner lining wall
            (0.52, 0.83, 0.0000, 0.95),
            (0.26, 0.82, 0.0000, 0.96),
            (0.04, 0.80, 0.0000, 0.98),  # meets dark insole floor
        ]
        R_up = len(up_steps)
        P_up = np.empty((R_up, n_per, 3), float)
        UV_up = np.empty((R_up, n_per, 2), float)
        W_up = np.zeros((R_up, n_per, nb), np.float32)

        for r_i, (hf, rs, bulge, vv) in enumerate(up_steps):
            toe_close = sm(0.54, 0.74, s_per)
            # Over closed toe box (s > 0.54), arch smoothly to midline to form a solid rounded toe dome
            eff_rs = rs * (1.0 - toe_close * sm(0.32, 1.0, hf))
            eff_rs = np.where(s_per < 0.54, np.maximum(eff_rs, open_scale), eff_rs)
            lat = (hw_up * eff_rs + bulge) * side_s + curve_x
            lon_pull = np.where(s_per > 0.52, 0.032 * toe_close * (hf ** 1.25), -0.005 * (1.0 - sm(0.0, 0.22, s_per)) * hf)
            lon = np.clip(s_per * L_shoe - lon_pull, 0.002, L_shoe)
            y_cur = y_sole_top + (collar_h - y_sole_top) * hf + 0.006 * toe_close * np.sin(hf * np.pi)
            P_up[r_i] = heel_c[None, :] + f_dir[None, :] * lon[:, None] + r_dir[None, :] * lat[:, None] + np.array([0, 1, 0])[None, :] * y_cur[:, None]
            UV_up[r_i, :, 0] = np.linspace(0, 1, n_per)
            UV_up[r_i, :, 1] = vv
            W_up[r_i, :, i_to] = w_to_per
            W_up[r_i, :, i_ft] = 1.0 - w_to_per

        G.add_grid(P_up, uv_leather(UV_up[..., 0], UV_up[..., 1]), W_up, loop_u=False, flip=True)


def build_costume(bones, joints, body_pos, body_tri, body_w, body_mat):
    G = MeshBuilder(len(bones))
    build_chapeau(G, bones)
    build_skirt_and_belt(G, bones, body_pos, body_tri, body_mat)
    build_legs_and_shoes(G, bones, joints)
    return G.build()
