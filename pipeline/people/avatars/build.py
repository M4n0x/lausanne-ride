"""Step 2: arrays from export.py + the Rocketbox textures -> work/<avatar>.{npz,png} and work/clips.npz (pack.mjs packs them).

  .venv/bin/python pipeline/people/avatars/build.py <rocketbox dir> <work dir> [avatar ...]

For each avatar: relaxed fingers and one common rest pose per skeleton, 80 -> 22 bones, no mouth interior, one 1024 px
atlas (UV islands repacked by how much a player sees of them), garment mask, albedo calibration.
Frame of the output: x = the person's right, y up, facing -z, metres, soles at y = 0.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

from people import AVATARS, CLIPS

SRC, WORK, *only = sys.argv[1:]
ATLAS = 1024
PAD = 3
BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in
         ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')]
PARENT = {'Spine': 'Pelvis', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
for s in 'LR':
    # Biped links the thighs to the spine and the clavicles to the neck, but their offsets are constant in these two
    PARENT.update({f'{s} Clavicle': 'Spine2', f'{s} UpperArm': f'{s} Clavicle', f'{s} Forearm': f'{s} UpperArm', f'{s} Hand': f'{s} Forearm',
                   f'{s} Thigh': 'Pelvis', f'{s} Calf': f'{s} Thigh', f'{s} Foot': f'{s} Calf', f'{s} Toe0': f'{s} Foot'})
TO_GAME = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)  # Blender (facing -y, z up) -> game (facing -z, y up)
LUM = np.array([0.2126, 0.7152, 0.0722])


def lin(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def unscale(M):
    M = M.copy()
    M[..., :3, :3] /= np.cbrt(np.linalg.det(M[..., :3, :3]))[..., None, None]
    return M


def load(path):
    z = np.load(path, allow_pickle=True)
    d = {k: z[k] for k in z.files}
    d['names'] = [str(n).replace('Bip02', 'Bip01').replace('Bip01 ', '') for n in d['names']]
    return d


def full_parents(names):
    """Parent of each of the 80 bones: ours for the body, 'Finger01' -> 'Finger0' -> 'Hand', the face to the head."""
    out = {}
    for n in names:
        if n in PARENT:
            out[n] = PARENT[n]
        elif 'Finger' in n:
            side, f = n.split(' ')
            k = f[6:]
            out[n] = f'{side} Hand' if len(k) == 1 else f'{side} Finger{k[:-1] if len(k) == 2 and k[1] == "1" else k[0] + "1"}'
        elif n != 'Pelvis':
            out[n] = 'Head'
    return out


def chain(names, par, local, offset, root):
    W = {'Pelvis': root}
    todo = [n for n in names if n != 'Pelvis']
    while todo:
        rest = []
        for n in todo:
            p = par[n]
            if p in W:
                M = np.eye(4)
                M[:3, :3] = W[p][:3, :3] @ local[n]
                M[:3, 3] = W[p][:3, :3] @ offset[n] + W[p][:3, 3]
                W[n] = M
            else:
                rest.append(n)
        assert len(rest) < len(todo), rest
        todo = rest
    return W


def locals_of(names, par, M):
    idx = {n: i for i, n in enumerate(names)}
    R = {n: M[idx[n]][:3, :3] for n in par if n in idx}
    R['Pelvis'] = M[idx['Pelvis']][:3, :3]
    P = {n: M[idx[n]][:3, 3] for n in R}
    loc = {n: R[par[n]].T @ R[n] for n in par if n in R}
    off = {n: R[par[n]].T @ (P[n] - P[par[n]]) for n in par if n in R}
    return loc, off


# ------------------------------------------------------------------ skeletons (one per class) and clips
def skeletons():
    out = {}
    for cls, ref, relax in (('f', 'Female_Adult_01', 'f_idle_neutral_01'), ('m', 'Male_Adult_01', 'm_idle_neutral_01'),
                            ('cf', 'Female_Child_01', 'f_idle_neutral_01'), ('cm', 'Male_Child_01', 'm_idle_neutral_01')):
        a = load(f'{WORK}/{ref}.npz')
        par = full_parents(a['names'])
        rest = unscale(a['rest'])
        loc, off = locals_of(a['names'], par, rest)
        c = load(f'{WORK}/clip_{relax}.npz')
        cl, _ = locals_of(c['names'], par, unscale(c['world'][40]))
        for n in loc:
            if 'Finger' in n and n in cl:
                loc[n] = cl[n]  # relaxed hand, baked into the mesh
        W = chain(a['names'], par, loc, off, rest[a['names'].index('Pelvis')])
        out[cls] = dict(par=par, loc=loc, off=off, W=W, names=a['names'])
    return out


def quat(R):
    """Rotation matrices (n, 3, 3) -> quaternions xyzw."""
    m = R
    q = np.empty((len(m), 4))
    t = np.stack([1 + m[:, 0, 0] - m[:, 1, 1] - m[:, 2, 2], 1 - m[:, 0, 0] + m[:, 1, 1] - m[:, 2, 2],
                  1 - m[:, 0, 0] - m[:, 1, 1] + m[:, 2, 2], 1 + m[:, 0, 0] + m[:, 1, 1] + m[:, 2, 2]], 1)
    k = t.argmax(1)
    s = np.sqrt(np.maximum(t[np.arange(len(m)), k], 1e-12)) * 2
    a, b, c = m[:, 2, 1] - m[:, 1, 2], m[:, 0, 2] - m[:, 2, 0], m[:, 1, 0] - m[:, 0, 1]
    d, e, f = m[:, 0, 1] + m[:, 1, 0], m[:, 0, 2] + m[:, 2, 0], m[:, 1, 2] + m[:, 2, 1]
    for i, row in enumerate(([s / 4, d / s, e / s, a / s], [d / s, s / 4, f / s, b / s], [e / s, f / s, s / 4, c / s], [a / s, b / s, c / s, s / 4])):
        q[k == i] = np.stack(row, 1)[k == i]
    return q / np.linalg.norm(q, axis=1, keepdims=True)


def clips(sk):
    """Local rotations (quaternions, game frame) + pelvis position per frame, resampled into a seamless loop."""
    out, meta = {}, []
    for spec in CLIPS:
        for sex in 'fm':
            src = spec['src'] if isinstance(spec['src'], str) else spec['src'][sex]
            c = load(f'{WORK}/clip_{sex}_{src}.npz')
            W = unscale(c['world'])
            idx = [c['names'].index(b) for b in BONES]
            R = TO_GAME @ W[:, idx, :3, :3]  # bone axes stay the skeleton's own; only the world side is turned
            P = W[:, idx[0], :3, 3] @ TO_GAME.T
            F, n = len(W), spec['frames']
            loc = np.empty((F, len(BONES), 4))
            for j, b in enumerate(BONES):
                loc[:, j] = quat(R[:, j] if b == 'Pelvis' else np.einsum('fji,fjk->fik', R[:, BONES.index(PARENT[b])], R[:, j]))
            for f in range(1, F):
                loc[f] *= np.where((loc[f] * loc[f - 1]).sum(-1, keepdims=True) < 0, -1, 1)
            travel = 0.0
            if spec['kind'] == 'walk':
                a, L, fade = 0, F - 1, 0
                step = P[-1] - P[0]
                travel = float(np.hypot(step[0], step[2]))
                P = P - np.arange(F)[:, None] / (F - 1) * np.array([step[0], 0, step[2]])
                P -= np.array([P[:-1, 0].mean(), 0, P[:-1, 2].mean()])
            else:
                L, fade = int(spec['seconds'] * 30), 18
                # the window whose two ends match best (pose and pose speed)
                best = None
                for a0 in range(fade, F - L - 1, 3):
                    e = 1 - np.abs((loc[a0] * loc[a0 + L]).sum(-1)).mean() + 40 * ((P[a0] - P[a0 + L]) ** 2).sum()
                    if best is None or e < best[0]:
                        best = (e, a0)
                a = best[1]
            t = a + np.arange(n) / n * L
            i0 = np.floor(t).astype(int); u = (t - i0)
            q = loc[i0] * (1 - u[:, None, None]) + loc[np.minimum(i0 + 1, F - 1)] * u[:, None, None]
            p = P[i0] * (1 - u[:, None]) + P[np.minimum(i0 + 1, F - 1)] * u[:, None]
            if fade:  # blend the tail into what comes before the start
                w = np.clip((t - (a + L - fade)) / fade, 0, 1)
                w = w * w * (3 - 2 * w)
                tb = np.maximum(t - L, 0); j0 = np.floor(tb).astype(int); v = tb - j0
                qb = loc[j0] * (1 - v[:, None, None]) + loc[j0 + 1] * v[:, None, None]
                qb *= np.where((qb * q).sum(-1, keepdims=True) < 0, -1, 1)
                q = q * (1 - w[:, None, None]) + qb * w[:, None, None]
                p = p * (1 - w[:, None]) + (P[j0] * (1 - v[:, None]) + P[j0 + 1] * v[:, None]) * w[:, None]
                p = p - np.array([p[:, 0].mean(), 0, 0]) * (0 if spec['kind'] == 'sit' else 1)
            q /= np.linalg.norm(q, axis=-1, keepdims=True)
            key = f'{sex}_{spec["name"]}'
            out[key + '_q'], out[key + '_p'] = q.astype(np.float32), p.astype(np.float32)
            meta.append(dict(sex=sex, name=spec['name'], frames=n, seconds=L / 30, travel=round(travel, 4)))
            print(f'clip {key:14s} {F:5d} frames, window {a}+{L}, travel {travel:.3f} m, {L / 30:.2f} s')
    for cls, s in sk.items():
        G = {b: TO_GAME @ s['W'][b][:3, :3] for b in BONES}
        out[f'{cls}_restq'] = quat(np.stack([G[b] for b in BONES])).astype(np.float32)  # world rotation at rest
        out[f'{cls}_restp'] = np.stack([TO_GAME @ s['W'][b][:3, 3] for b in BONES]).astype(np.float32)
        out[f'{cls}_off'] = np.stack([np.zeros(3) if b == 'Pelvis' else s['off'][b] for b in BONES]).astype(np.float32)
    np.savez(f'{WORK}/clips.npz', **out)
    json.dump(dict(bones=BONES, parents=[-1 if b == 'Pelvis' else BONES.index(PARENT[b]) for b in BONES], clips=meta), open(f'{WORK}/clips.json', 'w'))


# ------------------------------------------------------------------ mesh
def islands(tri_uv, tri):
    """Connected UV islands: triangles sharing a (vertex, uv) corner."""
    key = np.concatenate([tri.reshape(-1, 1), np.round(tri_uv.reshape(-1, 2) * 8192).astype(np.int64)], 1)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1, 3)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    n = inv.max() + 1
    r = np.concatenate([inv[:, 0], inv[:, 1]]); c = np.concatenate([inv[:, 1], inv[:, 2]])
    _, lab = connected_components(coo_matrix((np.ones(len(r)), (r, c)), (n, n)), directed=False)
    return np.unique(lab[inv[:, 0]], return_inverse=True)[1]


def pack(sizes, W, H):
    """Skyline bottom-left; sizes [(w, h)] -> positions or None."""
    order = sorted(range(len(sizes)), key=lambda i: -sizes[i][1])
    sky = np.zeros(W, int)
    pos = [None] * len(sizes)
    for i in order:
        w, h = sizes[i]
        if w > W:
            return None
        m = np.lib.stride_tricks.sliding_window_view(sky, w).max(1)
        x = int(m.argmin())
        y = int(m[x])
        if y + h > H:
            return None
        pos[i] = (x, y)
        sky[x:x + w] = y + h
    return pos


def raster(uv_px, tri_attr, size):
    """Per texel: interpolated attributes of the covering triangle (NaN outside). uv_px (t, 3, 2), tri_attr (t, 3, k)."""
    out = np.full((size, size, tri_attr.shape[2]), np.nan, np.float32)
    for t in range(len(uv_px)):
        p = uv_px[t]
        x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 2, size)
        d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
        if abs(d) < 1e-9 or x1 <= x0 or y1 <= y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
        b = ((X - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (Y - p[0, 1])) / d
        c = ((p[1, 0] - p[0, 0]) * (Y - p[0, 1]) - (X - p[0, 0]) * (p[1, 1] - p[0, 1])) / d
        m = (b > -0.02) & (c > -0.02) & (b + c < 1.02)
        w = np.stack([1 - b - c, b, c], -1)[m]
        out[y0:y1, x0:x1][m] = w @ tri_attr[t]
    return out


def build(name, cfg, sk):
    a = load(f'{WORK}/{name}.npz')
    S = sk[cfg['cls']]
    names, rest = a['names'], unscale(a['rest'])
    # into the common rest pose of the class (relaxed fingers): linear blend skinning with all 80 bones
    D = np.stack([S['W'][n] @ np.linalg.inv(rest[i]) for i, n in enumerate(names)])
    w = a['weight'] / np.maximum(a['weight'].sum(1, keepdims=True), 1e-6)
    B = np.einsum('vb,bij->vij', w, D)
    pos = np.einsum('vij,vj->vi', B[:, :3, :3], a['pos']) + B[:, :3, 3]
    tri, uv, mat = a['tri'], a['uv'].copy(), a['mat']
    nor = np.einsum('tcij,tcj->tci', B[tri][:, :, :3, :3], a['nor'])
    pos, nor = pos @ TO_GAME.T, nor @ TO_GAME.T
    kinds = [m.split('_')[1] for m in a['mats']]
    img = {}
    for k, m in enumerate(kinds):
        f = glob.glob(f'{SRC}/{name}/*_{m}_color.tga')[0]
        img[k] = Image.open(f)
    isl = islands(uv + mat[:, None, None] * 4, tri)
    # the mouth interior (teeth, tongue) is never seen
    cen = uv.mean(1)
    keep = np.ones(len(tri), bool)
    if not cfg.get('mouth'):
        for i in np.unique(isl):
            s = isl == i
            if kinds[mat[s][0]] == 'head' and uv[s][..., 0].max() < 0.215 and uv[s][..., 1].max() < 0.42:
                keep &= ~s
    tri, uv, mat, nor, isl = tri[keep], uv[keep], mat[keep], nor[keep], isl[keep]

    # bones 80 -> 22: fingers to the hand, face to the head
    red = np.zeros((len(pos), len(BONES)), np.float32)
    par = S['par']
    for i, n in enumerate(names):
        while n not in BONES:
            n = par[n]
        red[:, BONES.index(n)] += w[:, i]

    # islands: how many atlas pixels per source pixel. Weight = what the player looks at.
    ids = np.unique(isl)
    P3 = pos[tri]
    area3 = np.linalg.norm(np.cross(P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0]), axis=1) / 2
    e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    area2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    boxes = []
    dom = red[tri].mean(1).argmax(1)
    for i in ids:
        s = isl == i
        k = kinds[mat[s][0]]
        W, H = img[mat[s][0]].size
        lo, hi = uv[s].reshape(-1, 2).min(0), uv[s].reshape(-1, 2).max(0)
        src = np.sqrt(area2[s].sum() * W * H / max(area3[s].sum(), 1e-8))  # source px per metre
        b = BONES[np.bincount(dom[s]).argmax()]
        cy = 1 - (lo[1] + hi[1]) / 2
        weight = {'body': 1.0, 'head': 1.35, 'opacity': 0.8}[k]
        if k == 'head' and area3[s].sum() < 0.004:
            weight = 1.7  # eyes
        if 'Hand' in b: weight = 1.05
        if 'Calf' in b or 'Thigh' in b: weight = 0.86
        if 'Foot' in b or 'Toe' in b: weight = 0.95
        boxes.append(dict(id=i, m=int(mat[s][0]), lo=lo, hi=hi, W=W, H=H, density=min(weight * 900, src), src=src, bone=b, kind=k))
    lo_s, hi_s, best = 0.1, 3.0, None
    for _ in range(14):
        g = (lo_s + hi_s) / 2
        sizes = []
        for b in boxes:
            r = min(1.0, g * b['density'] / b['src'])
            ext = (b['hi'] - b['lo']) * (b['W'], b['H']) * r
            sizes.append((int(np.ceil(ext[0])) + 2 * PAD, int(np.ceil(ext[1])) + 2 * PAD))
        at = pack(sizes, ATLAS, ATLAS)
        if at:
            best, lo_s = (g, sizes, at), g
        else:
            hi_s = g
    g, sizes, at = best
    atlas = np.zeros((ATLAS, ATLAS, 3), np.float32) + 0.2
    alpha = np.ones((ATLAS, ATLAS), np.float32)
    card = np.zeros((ATLAS, ATLAS), bool)
    new_uv = np.empty_like(uv)
    for b, (w2, h2), (x, y) in zip(boxes, sizes, at):
        s = isl == b['id']
        iw, ih = w2 - 2 * PAD, h2 - 2 * PAD
        ux0, ux1 = b['lo'][0] * b['W'], b['hi'][0] * b['W']
        uy0, uy1 = (1 - b['hi'][1]) * b['H'], (1 - b['lo'][1]) * b['H']
        sx, sy = max(ux1 - ux0, 1) / iw, max(uy1 - uy0, 1) / ih
        im = img[b['m']]
        # crop with the padding, edge-extended where the source ends
        box = (ux0 - PAD * sx, uy0 - PAD * sy, ux1 + PAD * sx, uy1 + PAD * sy)
        m = int(np.ceil(max(0, -min(box[0], box[1]), box[2] - b['W'], box[3] - b['H']))) + 1
        c = np.asarray(im.crop((int(np.floor(box[0])) - m, int(np.floor(box[1])) - m, int(np.ceil(box[2])) + m, int(np.ceil(box[3])) + m)))
        ox, oy = int(np.floor(box[0])) - m, int(np.floor(box[1])) - m
        arr = np.asarray(im)
        yy = np.clip(np.arange(oy, oy + c.shape[0]), 0, b['H'] - 1); xx = np.clip(np.arange(ox, ox + c.shape[1]), 0, b['W'] - 1)
        c = arr[yy][:, xx]
        r = Image.fromarray(c[..., :3]).resize((w2, h2), Image.LANCZOS, box=(box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy))
        atlas[y:y + h2, x:x + w2] = np.asarray(r, np.float32) / 255
        if c.shape[-1] == 4:
            al = Image.fromarray(c[..., 3]).resize((w2, h2), Image.BOX, box=(box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy))
            alpha[y:y + h2, x:x + w2] = np.asarray(al, np.float32) / 255
            card[y:y + h2, x:x + w2] = True
        px = np.empty((s.sum(), 3, 2))
        px[..., 0] = (uv[s][..., 0] * b['W'] - ux0) / sx + PAD + x
        px[..., 1] = ((1 - uv[s][..., 1]) * b['H'] - uy0) / sy + PAD + y
        new_uv[s] = px / ATLAS  # v runs down (image rows), as uploaded
    fill = sum(a * b for a, b in sizes) / ATLAS ** 2

    # per texel: where it is on the body
    dw = red[tri]
    foot = dw[..., [BONES.index(f'{s} {b}') for s in 'LR' for b in ('Foot', 'Toe0')]].sum(-1, keepdims=True)
    leg = dw[..., [BONES.index(f'{s} {b}') for s in 'LR' for b in ('Thigh', 'Calf')]].sum(-1, keepdims=True)
    hand = dw[..., [BONES.index(f'{s} Hand') for s in 'LR']].sum(-1, keepdims=True)
    body = np.broadcast_to(np.array([1.0 if k == 'body' else 0.0 for k in kinds])[mat][:, None, None], foot.shape)
    iid = np.broadcast_to(isl[:, None, None].astype(float), foot.shape)
    G = raster(new_uv * ATLAS, np.concatenate([P3, foot, leg, hand, body, iid], -1).astype(np.float32), ATLAS)
    np.savez(f'{WORK}/{name}.geo.npz', pos=pos.astype(np.float32), weight=red, tri=tri, uv=new_uv.astype(np.float32), nor=nor.astype(np.float32),
             card=np.array([k == 'opacity' for k in kinds])[mat], head=np.array([k != 'body' for k in kinds])[mat])
    np.savez(f'{WORK}/{name}.tex.npz', atlas=atlas, alpha=alpha, card=card, G=G)
    print(f'{name}: {len(tri)} triangles, {len(ids)} islands, atlas scale {g:.2f} ({g * 900:.0f} px/m), fill {fill:.0%}, {sum(~keep)} hidden triangles dropped')


if __name__ == '__main__':
    SK = skeletons()
    if not only or 'clips' in only:
        clips(SK)
    for n, c in AVATARS.items():
        if not only or n in only:
            build(n, c, SK)
