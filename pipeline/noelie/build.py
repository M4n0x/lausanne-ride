"""Builds public/data/noelie/noelie.bin.gz: Noélie on Lausanne Cathedral tower — realistic Rocketbox Female_Adult_01
dressed in a simple, classic casual red Swiss summer dress (photogrammetry-scanned shirtwaist bodice + organically
draped midi skirt + flat tailored self-fabric waist sash) and a finely woven straw Chapeau.

  .venv/bin/python pipeline/noelie/build.py <rocketbox dir> <people work dir> <out dir>
"""
import glob
import gzip
import io
import json
import os
import shutil
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'people', 'avatars'))
sys.path.insert(0, os.path.join(HERE, '..', 'rider'))

from build import BONES as BODY_BONES, LUM, PARENT, TO_GAME, full_parents, islands, lin, load, locals_of, pack, srgb, unscale  # noqa: E402
from fit import subdivide, smooth_normals  # noqa: E402
from costume import build_costume  # noqa: E402
from textures import DRESS_RED_LIN, build_costume_atlas  # noqa: E402

SRC, WORK, OUT = sys.argv[1:4]
NAME = 'Female_Adult_01'
ATLAS = 2048
PAD = 4
FINGERS = [f'{s} Finger{f}{j}' for s in 'LR' for f in range(5) for j in ('', '1', '2')]
TWIST = [f'{s} {b}Twist' for s in 'LR' for b in ('Upper', 'Fore')]
LIDS = ['L Lid', 'R Lid']
EYES = ['LEye', 'REye']
BONES = BODY_BONES + FINGERS + TWIST + LIDS + EYES  # 60 bones
EYEBALL = 0.0155


def smoothstep(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3.0 - 2.0 * x)


def mat_to_quat(R):
    m = R
    tr = m[0, 0] + m[1, 1] + m[2, 2]
    if tr > 0:
        s = 2.0 * np.sqrt(tr + 1.0)
        return np.array([(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s])
    if m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = 2.0 * np.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2])
        return np.array([0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s])
    if m[1, 1] > m[2, 2]:
        s = 2.0 * np.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2])
        return np.array([(m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s])
    s = 2.0 * np.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1])
    return np.array([(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s, (m[1, 0] - m[0, 1]) / s])


def extract_relaxed_fingers(a, par):
    rest = unscale(a['rest'])
    loc0, _ = locals_of(a['names'], par, rest)
    c = load(f'{WORK}/clip_f_idle_neutral_01.npz')
    cl, _ = locals_of(c['names'], par, unscale(c['world'][40]))
    idx_a = {n: i for i, n in enumerate(a['names'])}
    R_game = {n: TO_GAME @ rest[idx_a[n]][:3, :3] for n in a['names']}

    relaxed = {}
    for s in 'LR':
        for f in range(5):
            for j in ('', '1', '2'):
                bn = f'{s} Finger{f}{j}'
                if bn in cl and bn in loc0:
                    d_loc = loc0[bn].T @ cl[bn]
                    d_w = R_game[bn] @ d_loc @ R_game[bn].T
                    q = mat_to_quat(d_w)
                    q /= np.linalg.norm(q)
                    relaxed[bn] = [round(float(v), 6) for v in q]
    return relaxed


def build_body(a, par):
    """Keeps Female_Adult_01's REAL photogrammetry-scanned head, face, hair, shirtwaist bodice, open collar,
    rolled short sleeves, bare forearms, bare hands, and eyelashes — dyeing the scanned rose shirt to matte
    casual Swiss red (matching the skirt's tone & sheen), erasing the raw Rocketbox wrist color seam, baking
    a warm welcoming smile, and preserving LEye / REye bones for lively downward eye contact."""
    names, rest = a['names'], unscale(a['rest'])
    joint = {n: TO_GAME @ rest[i][:3, 3] for i, n in enumerate(names)}
    pos = (a['pos'] @ TO_GAME.T).copy()
    nor = (a['nor'] @ TO_GAME.T).copy()
    tri, uv, mat = a['tri'].copy(), a['uv'].copy(), a['mat'].copy()
    kinds = [m.split('_')[1] for m in a['mats']]
    src_w = a['weight'] / np.maximum(a['weight'].sum(1, keepdims=True), 1e-6)

    # Genuine, warm closed-lip welcoming smile (mouth corners + cheek/caninus lift + happy lower eyelids + lifted brows)
    for fb, delta in (
        ('LMouthCorner',    np.array([-0.0046, 0.0064,  0.0052])),
        ('RMouthCorner',    np.array([ 0.0046, 0.0064,  0.0052])),
        ('LCaninus',        np.array([-0.0024, 0.0046,  0.0018])),
        ('RCaninus',        np.array([ 0.0024, 0.0046,  0.0018])),
        ('LCheek',          np.array([-0.0028, 0.0042, -0.0016])),
        ('RCheek',          np.array([ 0.0028, 0.0042, -0.0016])),
        ('LUpperlip',       np.array([-0.0005, 0.0016,  0.0008])),
        ('RUpperlip',       np.array([ 0.0005, 0.0016,  0.0008])),
        ('MUpperLip',       np.array([ 0.0000, 0.0010, -0.0004])),
        ('MBottomLip',      np.array([ 0.0000, 0.0005,  0.0008])),
        ('LEyeBlinkBottom', np.array([ 0.0000, 0.0028,  0.0000])),
        ('REyeBlinkBottom', np.array([ 0.0000, 0.0028,  0.0000])),
        ('LOuterEyebrow',   np.array([ 0.0000, 0.0020,  0.0000])),
        ('ROuterEyebrow',   np.array([ 0.0000, 0.0020,  0.0000])),
        ('LInnerEyebrow',   np.array([ 0.0000, 0.0016,  0.0000])),
        ('RInnerEyebrow',   np.array([ 0.0000, 0.0016,  0.0000])),
    ):
        if fb in names:
            bi = names.index(fb)
            pos += src_w[:, bi:bi + 1] * delta[None, :]

    # Gently lower & tuck ponytail slightly so it exits cleanly beneath the back brim of the straw Chapeau
    pony_t = smoothstep((pos[:, 2] - 0.132) / 0.032) * smoothstep((pos[:, 1] - 1.32) / 0.10)
    if pony_t.max() > 0:
        piv = np.array([0.0, 1.565, 0.138])
        ang = np.radians(20.0) * pony_t
        c, s = np.cos(ang), np.sin(ang)
        rel = pos - piv
        pos[:, 1] = piv[1] + rel[:, 1] * c - rel[:, 2] * s - 0.038 * pony_t
        pos[:, 2] = piv[2] + rel[:, 1] * s + rel[:, 2] * c - 0.014 * pony_t

    # 80 -> 60 bones (Body + Fingers + Arm Twists + Eyelids + Eyeballs)
    w = np.zeros((len(pos), len(BONES)), np.float32)
    for i, n in enumerate(names):
        bn = {'LEyeBlinkTop': 'L Lid', 'REyeBlinkTop': 'R Lid'}.get(n, n)
        while bn not in BONES:
            bn = par[bn]
        w[:, BONES.index(bn)] += src_w[:, i]

    for s in 'LR':
        for bone, end, tw, lo, hi in (('UpperArm', 'Forearm', 'Upper', 0.05, 0.75), ('Forearm', 'Hand', 'Fore', 0.12, 0.92)):
            p0, q0 = joint[f'{s} {bone}'], joint[f'{s} {end}']
            t = (pos - p0) @ (q0 - p0) / ((q0 - p0) @ (q0 - p0))
            k = smoothstep((t - lo) / (hi - lo))
            bi, bj = BONES.index(f'{s} {bone}'), BONES.index(f'{s} {tw}Twist')
            w[:, bj] = w[:, bi] * k
            w[:, bi] *= 1.0 - k

    # Keep head/face/hair/eyes, real scanned shirtwaist bodice + collar + rolled sleeves + bare arms/hands, and eyelashes.
    # Drop unseen mouth interior, blue jeans (y < 0.99), old shoes, and shirt tail strictly tucked inside skirt (y < 1.07).
    isl = islands(uv + mat[:, None, None] * 4, tri)
    keep_body = np.zeros(len(tri), bool)
    keep_lash = np.zeros(len(tri), bool)
    tri_y_max = pos[tri][..., 1].max(1)
    for iid in np.unique(isl):
        s = isl == iid
        k = kinds[mat[s][0]]
        p = pos[tri[s]].reshape(-1, 3)
        uu = uv[s].reshape(-1, 2)
        if k == 'head':
            if uu[:, 0].max() < 0.215 and uu[:, 1].max() < 0.42:
                continue
            keep_body |= s
        elif k == 'body':
            if p[:, 1].max() < 0.99:
                continue
            is_tail = s & (tri_y_max < 1.07) & (np.abs(pos[tri][..., 0].mean(1)) < 0.25)
            keep_body |= (s & ~is_tail)
        elif k == 'opacity':
            keep_lash |= s

    # Pack 2048x2048 Color + Normal atlas
    b_tri, b_uv, b_mat, b_nor = tri[keep_body], uv[keep_body], mat[keep_body], nor[keep_body]
    b_isl = islands(b_uv + b_mat[:, None, None] * 4, b_tri)
    img = {k: Image.open(glob.glob(f'{SRC}/{NAME}/*_{m}_color.tga')[0]).convert('RGB') for k, m in enumerate(kinds) if m != 'opacity'}
    nrm = {k: Image.open(glob.glob(f'{SRC}/{NAME}/*_{m}_normal.tga')[0]).convert('RGB') for k, m in enumerate(kinds) if m != 'opacity'}

    P3 = pos[b_tri]
    area3 = np.linalg.norm(np.cross(P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0]), axis=1) / 2.0
    e1, e2 = b_uv[:, 1] - b_uv[:, 0], b_uv[:, 2] - b_uv[:, 0]
    area2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2.0
    boxes = []
    for iid in np.unique(b_isl):
        s = b_isl == iid
        m_id = int(b_mat[s][0])
        W_im, H_im = img[m_id].size
        lo, hi = b_uv[s].reshape(-1, 2).min(0), b_uv[s].reshape(-1, 2).max(0)
        dens = np.sqrt(area2[s].sum() * W_im * H_im / max(area3[s].sum(), 1e-8))
        want = 2200.0 if kinds[m_id] == 'head' else 1900.0
        boxes.append(dict(id=iid, m=m_id, lo=lo, hi=hi, W=W_im, H=H_im, src=dens, want=min(want, dens), kind=kinds[m_id]))

    lo_s, hi_s, best = 0.1, 3.0, None
    for _ in range(16):
        g = (lo_s + hi_s) / 2.0
        sizes = []
        for b in boxes:
            r = min(1.0, g * b['want'] / b['src'])
            ext = (b['hi'] - b['lo']) * (b['W'], b['H']) * r
            sizes.append((int(np.ceil(ext[0])) + 2 * PAD, int(np.ceil(ext[1])) + 2 * PAD))
        at = pack(sizes, ATLAS, ATLAS)
        if at:
            best, lo_s = (g, sizes, at), g
        else:
            hi_s = g
    g, sizes, at = best

    color = np.full((ATLAS, ATLAS, 3), 0.30, np.float32)
    normal = np.full((ATLAS, ATLAS, 3), (0.5, 0.5, 1.0), np.float32)
    shirt_mask = np.zeros((ATLAS, ATLAS), bool)
    skin_arm_mask = np.zeros((ATLAS, ATLAS), bool)
    hand_boxes = []
    arm_boxes = []
    new_uv = np.empty_like(b_uv)

    for b, (w2, h2), (x, y) in zip(boxes, sizes, at):
        s = b_isl == b['id']
        ux0, ux1 = b['lo'][0] * b['W'], b['hi'][0] * b['W']
        uy0, uy1 = (1 - b['hi'][1]) * b['H'], (1 - b['lo'][1]) * b['H']
        sx, sy = max(ux1 - ux0, 1) / (w2 - 2 * PAD), max(uy1 - uy0, 1) / (h2 - 2 * PAD)
        box = (ux0 - PAD * sx, uy0 - PAD * sy, ux1 + PAD * sx, uy1 + PAD * sy)
        ox, oy, ex, ey = int(np.floor(box[0])) - 1, int(np.floor(box[1])) - 1, int(np.ceil(box[2])) + 1, int(np.ceil(box[3])) + 1
        yy, xx = np.clip(np.arange(oy, ey), 0, b['H'] - 1), np.clip(np.arange(ox, ex), 0, b['W'] - 1)
        for im, dst in ((img, color), (nrm, normal)):
            c = np.asarray(im[b['m']])[yy][:, xx]
            r = Image.fromarray(c).resize((w2, h2), Image.LANCZOS, box=(box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy))
            dst[y:y + h2, x:x + w2] = np.asarray(r, np.float32) / 255.0
        px = np.empty((s.sum(), 3, 2))
        px[..., 0] = (b_uv[s][..., 0] * b['W'] - ux0) / sx + PAD + x
        px[..., 1] = ((1 - b_uv[s][..., 1]) * b['H'] - uy0) / sy + PAD + y
        new_uv[s] = px / ATLAS

        if b['kind'] == 'body':
            p_isl = pos[b_tri[s]].reshape(-1, 3)
            ax_min = np.abs(p_isl[:, 0]).min()
            ax_max = np.abs(p_isl[:, 0]).max()
            is_forearm = (ax_min > 0.295 and ax_max > 0.45 and ax_max < 0.56)
            is_hand = (ax_min > 0.49 and ax_max >= 0.56)
            is_chest_v = (ax_max < 0.055 and p_isl[:, 1].min() > 1.26 and p_isl[:, 1].max() < 1.40)
            if is_forearm:
                skin_arm_mask[y + PAD:y + h2 - PAD, x + PAD:x + w2 - PAD] = True
                arm_boxes.append((x, y, w2, h2, s))
            elif is_hand:
                hand_boxes.append((x, y, w2, h2, s))
            elif not is_chest_v:
                shirt_mask[y:y + h2, x:x + w2] = True

    col_lin = lin(color)

    # ---- Erase Rocketbox's pink-hand vs orange-forearm wrist color seam!
    # Sample exact wrist-border skin color on both forearms (|x| in 0.48..0.54) and hands (|x| in 0.505..0.545),
    # then blend both gently toward a natural warm mid-tone and color-match the hand seamlessly across the wrist!
    def sample_border_lin(box_list, ax_lo, ax_hi):
        samples = []
        for x, y, w2, h2, s in box_list:
            p_v = pos[b_tri[s]].reshape(-1, 3)
            uv_v = new_uv[s].reshape(-1, 2)
            m = (np.abs(p_v[:, 0]) >= ax_lo) & (np.abs(p_v[:, 0]) <= ax_hi)
            if m.any():
                u_px = np.clip((uv_v[m, 0] * ATLAS).astype(int), 0, ATLAS - 1)
                v_px = np.clip((uv_v[m, 1] * ATLAS).astype(int), 0, ATLAS - 1)
                samples.append(col_lin[v_px, u_px])
        return np.median(np.concatenate(samples, axis=0), axis=0) if samples else None

    arm_wrist = sample_border_lin(arm_boxes, 0.475, 0.542)
    hand_wrist = sample_border_lin(hand_boxes, 0.508, 0.548)
    if arm_wrist is not None and hand_wrist is not None:
        # Target natural warm skin midway (70% forearm, 30% hand) so forearms look less orange and hands match seamlessly!
        target_wrist = arm_wrist * 0.72 + hand_wrist * 0.28
        arm_gain = np.clip(target_wrist / np.maximum(arm_wrist, 1e-4), 0.78, 1.25)
        hand_gain = np.clip(target_wrist / np.maximum(hand_wrist, 1e-4), 0.72, 1.25)
        for x, y, w2, h2, _ in arm_boxes:
            col_lin[y:y + h2, x:x + w2] *= arm_gain[None, None, :]
        for x, y, w2, h2, s in hand_boxes:
            # Find wrist v-position in atlas pixels so match is 100% at wrist and keeps subtle natural warmth (~82%) at fingertips
            p_v = pos[b_tri[s]].reshape(-1, 3)
            uv_v = new_uv[s].reshape(-1, 2)
            m_wr = np.abs(p_v[:, 0]) < 0.535
            wr_v_mean = float(np.median(uv_v[m_wr, 1] * ATLAS)) if m_wr.any() else y + h2 * 0.85
            yy_h = np.arange(y, y + h2, dtype=np.float32)[:, None]
            # Distance from wrist edge across the hand island (0 at wrist -> 1 at fingertips)
            dist_n = np.clip(np.abs(yy_h - wr_v_mean) / max(h2 * 0.85, 1.0), 0.0, 1.0)
            blend_k = 1.0 - 0.18 * smoothstep(dist_n)
            gain_row = 1.0 + (hand_gain[None, None, :] - 1.0) * blend_k[..., None]
            col_lin[y:y + h2, x:x + w2] *= gain_row
        print(f'Wrist seam harmonized: arm_wrist={arm_wrist.round(3)} hand_wrist={hand_wrist.round(3)} -> target={target_wrist.round(3)}')

    # ---- Dye the scanned rose shirtwaist bodice to matte casual Swiss red (matching the skirt!)
    # Soft-compress Rocketbox's studio-light specular hot-spots so the bodice reads as natural cotton-linen, not satin!
    lum = col_lin @ LUM
    sh_pixels = shirt_mask & (lum > 0.02)
    ref_lum = float(np.median(lum[sh_pixels]))
    rel = np.clip(lum / max(ref_lum, 1e-4), 0.14, 1.55)
    rel_soft = np.where(rel > 1.0, 1.0 + (rel - 1.0) * 0.42, rel)
    dyed = DRESS_RED_LIN[None, None, :] * (rel_soft ** 0.78)[..., None]
    w_dye = gaussian_filter(shirt_mask.astype(np.float32), 0.8)[..., None]
    col_lin = col_lin * (1.0 - w_dye) + dyed * w_dye

    # Gentle healthy daylight lift on skin/hair (keep red bodice untouched to match the skirt)
    col_lin = np.where(w_dye < 0.5, np.minimum(col_lin * 1.04, 0.80), np.minimum(col_lin, 0.76))

    # Calibrated forearm skin tone (after wrist harmonization) for bare lower calves/insteps
    skin_ref_lin = np.median(col_lin[skin_arm_mask], axis=0).astype(np.float32) if skin_arm_mask.any() else np.array([0.48, 0.29, 0.20], np.float32)
    print(f'Matched dress red linear={DRESS_RED_LIN.round(4)}, forearm skin linear={skin_ref_lin.round(4)}')

    # Curved (PN) subdivision on face, neck, sleeves, bodice, forearms & hands
    used_v = np.unique(b_tri)
    remap = np.full(len(pos), -1)
    remap[used_v] = np.arange(len(used_v))
    b_pos = pos[used_v].copy()
    b_w = w[used_v].copy()
    b_tri_l = remap[b_tri]
    b_pos, b_nor, b_tri_l, new_uv, b_w = subdivide(
        b_pos, b_nor, b_tri_l, new_uv, b_w,
        lambda u, p0, p1, n0, n1: np.linalg.norm(p1 - p0, axis=1) > 0.015,
    )
    vn = smooth_normals(b_pos, b_tri_l)
    b_nor = vn[b_tri_l]

    # Eyelashes + low-ponytail wisps
    l_tri, l_uv, l_nor = tri[keep_lash], uv[keep_lash], nor[keep_lash]
    l_used = np.unique(l_tri)
    l_remap = np.full(len(pos), -1)
    l_remap[l_used] = np.arange(len(l_used))
    l_pos = pos[l_used].copy()
    l_w = w[l_used].copy()
    l_tri_l = l_remap[l_tri]
    l_uv_out = l_uv.copy()
    l_uv_out[..., 1] = 1.0 - l_uv_out[..., 1]
    op_img = Image.open(glob.glob(f'{SRC}/{NAME}/*_opacity_color.tga')[0]).convert('RGBA').resize((512, 512), Image.LANCZOS)

    joint['L Lid'], joint['R Lid'] = joint['LEye'], joint['REye']
    joints = np.stack([joint[n] if n in joint else joint[n.replace('UpperTwist', 'UpperArm').replace('ForeTwist', 'Forearm')] for n in BONES])

    return (
        dict(pos=b_pos, nor=b_nor, tri=b_tri_l, uv=new_uv, w=b_w, color=col_lin, normal=normal, shirt_mask=shirt_mask, skin_ref_lin=skin_ref_lin),
        dict(pos=l_pos, nor=l_nor, tri=l_tri_l, uv=l_uv_out, w=l_w, image=op_img),
        dict(full_pos=pos, full_tri=tri, full_w=w, full_mat=mat, joints_map=joint, joints=joints),
    )


def quant(v, u):
    return np.round(v / u).astype(np.int64)


def planes(x):
    x = np.asarray(x).reshape(len(x), -1).astype(np.int64)
    d = np.diff(x, axis=0, prepend=np.zeros((1, x.shape[1]), np.int64))
    d = ((d + 32768) & 65535) - 32768
    zz = ((d << 1) ^ (d >> 63)).astype(np.uint16)
    return b''.join((zz[:, k] & 255).astype(np.uint8).tobytes() + (zz[:, k] >> 8).astype(np.uint8).tobytes() for k in range(x.shape[1]))


def pack_corners(pos, nor_c, uv_c, tri, W, rough_fn):
    uq = np.clip(np.round(uv_c * 65535), 0, 65535).astype(np.int64)
    nq = np.clip(np.round(nor_c * 127), -127, 127).astype(np.int64)
    key = np.concatenate([tri.reshape(-1, 1), uq.reshape(-1, 2), nq.reshape(-1, 3)], 1)
    k2 = np.concatenate([tri.reshape(-1, 1), uq.reshape(-1, 2), np.round(nor_c.reshape(-1, 3) * 6).astype(np.int64)], 1)
    _, first, inv = np.unique(k2, axis=0, return_index=True, return_inverse=True)
    key = key[first]
    inv = inv.reshape(-1, 3)

    top = np.argsort(-W, 1)[:, :4]
    tw = np.take_along_axis(W, top, 1)
    tw = tw / np.maximum(tw.sum(1, keepdims=True), 1e-6)
    wq = np.floor(tw * 255).astype(np.int64)
    wq[:, 0] += 255 - wq.sum(1)
    top[wq == 0] = 0

    v = key[:, 0]
    rg = rough_fn(v, key[:, 1:3], pos, W)

    flat = inv.ravel()
    _, f = np.unique(flat, return_index=True)
    seq = flat[np.sort(f)]
    new = np.full(inv.max() + 1, -1)
    new[seq] = np.arange(len(seq))
    idx = new[inv]
    v, uvq, nn, rg = v[seq], key[seq, 1:3], key[seq, 3:6], rg[seq]
    U = 6e-5
    attrs = dict(
        position=(quant(pos[v], U), 'f', U),
        normal=(nn, 'i8', 1),
        uv=(uvq, 'u16', 1),
        aRough=(quant(rg, 0.01), 'f', 0.01),
        skinIndex=(top[v], 'u8', 1),
        skinWeight=(wq[v], 'u8', 1),
    )
    return idx, attrs


def main():
    a = load(f'{WORK}/{NAME}.npz')
    par = full_parents(a['names'])
    relaxed_fingers = extract_relaxed_fingers(a, par)

    body, lashes, ctx = build_body(a, par)
    costume = build_costume(BONES, ctx['joints_map'], ctx['full_pos'], ctx['full_tri'], ctx['full_w'], ctx['full_mat'])
    costume_rgba, costume_nrm_rgh = build_costume_atlas(body['skin_ref_lin'])

    # Body roughness: shirt cloth = 0.84 (matches skirt!), skin = 2.56 (+2 SSS wrap), hair = 0.54, eyes = 0.24
    l_eye, r_eye = ctx['joints_map']['LEye'], ctx['joints_map']['REye']
    sh_m = body['shirt_mask']
    def body_rough(v, uvq, pos, W):
        dom = np.array(BONES)[W[v].argmax(1)]
        p = pos[v]
        px = np.clip((uvq[:, 0] / 65535.0 * ATLAS).astype(int), 0, ATLAS - 1)
        py = np.clip((uvq[:, 1] / 65535.0 * ATLAS).astype(int), 0, ATLAS - 1)
        is_shirt = sh_m[py, px]
        eye = (dom == 'LEye') | (dom == 'REye') | (np.linalg.norm(p - l_eye, axis=1) < EYEBALL) | (np.linalg.norm(p - r_eye, axis=1) < EYEBALL)
        hair = (dom == 'Head') & ((p[:, 1] > 1.665) | (p[:, 2] > 0.065)) & (~eye)
        rg = np.full(len(v), 2.56, np.float32)
        rg[dom == 'Head'] = 2.60
        rg[hair] = 0.54
        rg[eye] = 0.24
        rg[is_shirt] = 0.84  # exact match to red cotton-linen skirt roughness & matte finish!
        return rg

    b_idx, b_attrs = pack_corners(body['pos'], body['nor'], body['uv'], body['tri'], body['w'], body_rough)
    l_idx, l_attrs = pack_corners(
        lashes['pos'], lashes['nor'], lashes['uv'], lashes['tri'], lashes['w'],
        lambda v, uvq, pos, W: np.full(len(v), 0.52, np.float32),
    )
    c_tri = costume['tri']
    c_idx, c_attrs = pack_corners(
        costume['pos'], costume['nor'][c_tri], costume['uv'][c_tri], c_tri, costume['w'],
        lambda v, uvq, pos, W: np.full(len(v), 0.84, np.float32),
    )

    blob, at = [], 0
    def put(raw):
        nonlocal at
        blob.append(raw)
        a0 = at
        at += len(raw)
        return a0

    parents = []
    for n in BONES:
        if n == 'Pelvis':
            parents.append(-1)
        elif n in PARENT:
            parents.append(BONES.index(PARENT[n]))
        elif 'UpperTwist' in n:
            parents.append(BONES.index(n.replace('UpperTwist', 'UpperArm')))
        elif 'ForeTwist' in n:
            parents.append(BONES.index(n.replace('ForeTwist', 'Forearm')))
        elif 'Lid' in n or n in EYES:
            parents.append(BONES.index('Head'))
        else:
            parents.append(BONES.index(par[n]))

    H = dict(
        version=1,
        rest=dict(
            bones=BONES,
            parents=parents,
            joints=[[round(float(x), 5) for x in j] for j in ctx['joints']],
            relaxed=relaxed_fingers,
        ),
        images={},
    )
    for name, (ix, attrs) in (('body', (b_idx, b_attrs)), ('costume', (c_idx, c_attrs)), ('lashes', (l_idx, l_attrs))):
        assert ix.max() < 65536, f'{name} verts {ix.max()}'
        e = dict(verts=len(next(iter(attrs.values()))[0]), attributes={})
        for aname, (x, ty, un) in attrs.items():
            x = np.asarray(x).reshape(len(x), -1)
            assert ty != 'f' or np.abs(x).max() < 32768, f'{name}.{aname} overflow'
            e['attributes'][aname] = dict(at=put(planes(x)), size=x.shape[1], type=ty, unit=un)
        e['index'] = dict(at=put(planes(ix)), count=int(ix.size))
        H[name] = e
        print(f'{name:8s}: {len(ix):6d} triangles, {e["verts"]:5d} vertices')

    body_col_im = Image.fromarray(np.clip(srgb(body['color']) * 255.0 + 0.5, 0, 255).astype(np.uint8))
    body_nrm_im = Image.fromarray(np.clip(body['normal'] * 255.0 + 0.5, 0, 255).astype(np.uint8))
    cost_col_im = Image.fromarray(costume_rgba)
    cost_nrm_im = Image.fromarray(costume_nrm_rgh)
    lash_im = lashes['image']

    for name, im, q in (
        ('bodyColor', body_col_im, 85),
        ('bodyNormal', body_nrm_im, 82),
        ('costumeColor', cost_col_im, 86),
        ('costumeNormal', cost_nrm_im, 84),
        ('lashes', lash_im, 84),
    ):
        buf = io.BytesIO()
        im.save(buf, 'WEBP', quality=q, method=6)
        raw = buf.getvalue()
        H['images'][name] = [put(raw), len(raw)]
        print(f'image {name:14s}: {len(raw) // 1024:4d} KB ({im.size[0]}x{im.size[1]})')

    if os.environ.get('NOELIE_PREVIEW'):
        pdir = os.environ['NOELIE_PREVIEW']
        os.makedirs(pdir, exist_ok=True)
        cost_col_im.save(os.path.join(pdir, 'costume_color.png'))
        body_col_im.save(os.path.join(pdir, 'body_color.png'))

    head = json.dumps(H, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    raw = b'NOE1' + len(head).to_bytes(4, 'little') + head + b''.join(blob)
    os.makedirs(OUT, exist_ok=True)
    z = gzip.compress(raw, 9, mtime=0)
    out_file = os.path.join(OUT, 'noelie.bin.gz')
    with open(out_file, 'wb') as f:
        f.write(z)
    print(f'{out_file}: {len(z) / 1e6:.2f} MB ({len(z)} B)')

    lic_src = os.path.join(HERE, '..', '..', 'public', 'data', 'rider', 'LICENSE-rocketbox.txt')
    if os.path.exists(lic_src):
        shutil.copyfile(lic_src, os.path.join(OUT, 'LICENSE-rocketbox.txt'))
    with open(os.path.join(OUT, 'source.json'), 'w') as f:
        json.dump({
            'layer': 'noelie',
            'assets': [
                {
                    'what': 'Noélie base body, face, hair, scanned shirtwaist bodice/sleeves, hands and 60-bone rig (noelie.bin.gz)',
                    'source': 'Microsoft Rocketbox Avatar Library (Female_Adult_01, f_idle_neutral_01), © Microsoft Corporation, https://github.com/microsoft/Microsoft-Rocketbox',
                    'licence': 'MIT (LICENSE-rocketbox.txt)',
                },
                {
                    'what': 'Casual red midi dress skirt, flat waist sash, woven straw chapeau, dark leather flats and PBR textures',
                    'source': 'own work (pipeline/noelie/)',
                    'licence': 'project licence (our own work)',
                },
            ],
        }, f, indent=1)


if __name__ == '__main__':
    main()
