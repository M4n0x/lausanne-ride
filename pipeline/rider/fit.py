"""Step 4: the body in its riding pose: volumes restored, silhouettes rounded, colours calibrated; file written (README.md).

  .venv/bin/python pipeline/rider/fit.py <work dir> <out dir>

Skinning a standing figure into a crouch collapses hips, shoulders and knuckles. So the figure is bent once, here, to the
mean riding pose, repaired there (delta mush), and shipped in that pose: in the game the bones only make small turns from it.
"""
import gzip
import io
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gear import build_gear  # noqa: E402
import reach  # noqa: E402

WORK, OUT = sys.argv[1:3]
R_BAR = 0.0165
REAR = 0.018  # m
EYEBALL = 0.0155  # m
smoothstep = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)


def smooth_normals(p, tri):
    e = p[tri]
    n = np.zeros_like(p)
    for k in range(3):
        a, b = unit(e[:, (k + 1) % 3] - e[:, k]), unit(e[:, (k + 2) % 3] - e[:, k])
        ang = np.arccos(np.clip((a * b).sum(1), -1, 1))
        np.add.at(n, tri[:, k], unit(np.cross(a, b)) * ang[:, None])
    return unit(n)


class Smoother:
    """Averages over neighbours; vertices on an open border only listen to the border."""

    def __init__(self, tri, n):
        e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
        s = np.sort(e, 1)
        u, inv, cnt = np.unique(s, axis=0, return_inverse=True, return_counts=True)
        self.border = np.zeros(n, bool)
        self.border[u[cnt == 1].ravel()] = True
        keep = ~(self.border[u[:, 0]] | self.border[u[:, 1]]) | (cnt == 1)
        both = np.concatenate([u, u[:, ::-1]])
        ok = np.concatenate([keep | ~self.border[u[:, 0]], keep | ~self.border[u[:, 1]]])
        self.a, self.b = both[ok].T
        cnt = np.bincount(self.a, minlength=n)
        self.alone = cnt == 0
        self.n = np.maximum(cnt, 1)[:, None]

    def __call__(self, p, times, lam=0.5):
        for _ in range(times):
            q = np.zeros_like(p)
            np.add.at(q, self.a, p[self.b])
            q[self.alone] = p[self.alone]
            p = p + lam * (q / self.n - p)
        return p


def frames(p, tri, uv_dir):
    n = smooth_normals(p, tri)
    t = unit(uv_dir - n * (uv_dir * n).sum(1, keepdims=True))
    return np.stack([t, n, np.cross(n, t)], 2)


def subdivide(pos, nor_c, tri, uv, w, want):
    """Splits the wanted edges with curved (PN) midpoints. Corner data: nor_c, uv. Returns the same plus extra vertices."""
    e = np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True)
    inv = inv.reshape(3, -1).T  # per triangle: edges 01, 12, 20
    vn = np.zeros_like(pos)
    for k in range(3):
        np.add.at(vn, tri[:, k], nor_c[:, k])
    vn = unit(vn)
    a, b = pos[u[:, 0]], pos[u[:, 1]]
    na, nb = vn[u[:, 0]], vn[u[:, 1]]
    split = want(u, a, b, na, nb)
    d = b - a
    # cubic PN edge at its middle
    mid = (a + b) / 2 + ((d * nb).sum(1)[:, None] * nb - (d * na).sum(1)[:, None] * na) / 8
    new = np.full(len(u), -1)
    new[split] = len(pos) + np.arange(split.sum())
    pos2 = np.concatenate([pos, mid[split]])
    w2 = np.concatenate([w, (w[u[split, 0]] + w[u[split, 1]]) / 2])
    T, N, U = [], [], []
    for t in range(len(tri)):
        c = tri[t]
        m = new[inv[t]]
        P = [c[0], c[1], c[2]]
        k = int((m >= 0).sum())
        em = [unit(nor_c[t, i] + nor_c[t, (i + 1) % 3]) for i in range(3)]
        um = [(uv[t, i] + uv[t, (i + 1) % 3]) / 2 for i in range(3)]
        V = [(P[i], nor_c[t, i], uv[t, i]) for i in range(3)] + [(m[i], em[i], um[i]) for i in range(3)]
        if k == 0:
            f = [(0, 1, 2)]
        elif k == 3:
            f = [(0, 3, 5), (3, 1, 4), (5, 4, 2), (3, 4, 5)]
        elif k == 1:
            i = int(np.argmax(m >= 0))
            f = [(i, 3 + i, (i + 2) % 3), (3 + i, (i + 1) % 3, (i + 2) % 3)]
        else:
            i = int(np.argmax(m < 0))  # the whole edge i -> i+1; the corner i+2 is cut off
            j, l = (i + 1) % 3, (i + 2) % 3
            f = [(l, 3 + l, 3 + j), (i, j, 3 + j), (i, 3 + j, 3 + l)]
        for q in f:
            T.append([V[x][0] for x in q]); N.append([V[x][1] for x in q]); U.append([V[x][2] for x in q])
    return pos2, np.array(N), np.array(T), np.array(U), w2


def seat(pos, nr, tri, W, bones, saddle):
    """Trousers on the saddle: a little fuller behind (the crouch had flattened them), pressed to 3 mm of the leather."""
    own = W[:, [i for i, b in enumerate(bones) if b == 'Pelvis' or 'Thigh' in b]].sum(1)
    n0 = smooth_normals(pos, tri)
    x, y, z = pos.T
    bell = lambda v, m, s: np.exp(-((v - m) / s) ** 2)
    full = REAR * bell(y, .985, .085) * smoothstep(.30, .40, z) * bell(np.abs(x), .075, .09) * np.clip(own * 1.6 - .5, 0, 1) * np.clip(n0[:, 2] * 1.5 + .4, 0, 1)
    out = n0 * [.6, .35, 1.0]
    new = pos + out * full[:, None]
    S, solid = Smoother(tri, len(pos)), reach.Solid(saddle, .0015)
    m = own > .5
    before = solid(new[m]).min()
    for k in range(5):
        d, i = solid.tree.query(new)
        d *= np.where(((new - solid.p[i]) * solid.n[i]).sum(1) < 0, -1, 1)
        deep = m & (d < -.003)
        push = np.zeros_like(pos)
        push[deep] = solid.p[i[deep]] - .003 * solid.n[i[deep]] - new[deep]
        if k < 4:  # the cloth round the dent follows it
            soft = S(push, 6)
            push = np.where(deep[:, None], push, soft * m[:, None])
        new = new + push
    print('saddle: trousers were %.1f mm inside, now %.1f mm; reach back to z = %.3f (saddle %.3f)' % (-1000 * before, -1000 * solid(new[m]).min(), new[m & (new[:, 1] < 1.06), 2].max(), solid.p[:, 2].max()))
    n1 = smooth_normals(new, tri)
    return new, unit(nr + (n1 - n0)[tri])


HEM = .010                                     # m from the jacket to the trousers under it


def tuck(pos, nr, tri, uv):
    """Trousers stay under the jacket's hem: whatever of them lies outside it goes behind the cloth."""
    c = np.asarray(Image.open(f'{WORK}/rider.color0.png').convert('RGB'), np.float32) / 255
    N, mid = c.shape[0], uv.mean(1)
    c = c[np.clip((mid[:, 1] * N).astype(int), 0, N - 1), np.clip((mid[:, 0] * N).astype(int), 0, N - 1)]
    q, n0 = pos[tri].mean(1), smooth_normals(pos, tri)
    waist = (q[:, 1] > .96) & (q[:, 1] < 1.2) & (np.abs(q[:, 0]) < .21) & (q[:, 2] > -.05)
    red = (c[:, 0] > .25) & (c[:, 0] > 2 * c[:, 1])
    axis = np.array([0, 0, q[waist & red, 2].mean()])
    out = ((unit(np.cross(pos[tri[:, 1]] - pos[tri[:, 0]], pos[tri[:, 2]] - pos[tri[:, 0]]))) * unit((q - axis) * [1, 0, 1])).sum(1) > .3
    cloth = reach.Solid(pos[tri[waist & red & out]], .003)
    legs = np.zeros(len(pos), bool)
    legs[tri[waist & ~red & (c.max(1) < .45)]] = True    # (not the light zips); the last ring under the hem goes in with them
    S, new, first = Smoother(tri, len(pos)), pos.copy(), None
    for k in range(4):
        d, i = cloth.tree.query(new)
        side = ((new - cloth.p[i]) * cloth.n[i]).sum(1)
        off = np.linalg.norm(new - cloth.p[i] - side[:, None] * cloth.n[i], axis=1)
        bad = legs & (side > -HEM) & (side < .02) & (off < .006)
        first = first or (int(bad.sum()), 1000 * side[bad].max(initial=0))
        push = -cloth.n[i] * ((side + HEM) * bad)[:, None]
        if k < 3:
            push = np.where(bad[:, None], push, S(push, 5) * legs[:, None])
        new = new + push
    print('trousers under the hem: %d vertices were outside, up to %.1f mm' % first)
    return new, unit(nr + (smooth_normals(new, tri) - n0)[tri])


def body():
    z = np.load(f'{WORK}/rider.mesh.npz')
    B = json.load(open(f'{WORK}/rider.bind.json'))
    bones = [str(b) for b in z['bones']]
    A, W, tri, uv, nor, J = z['pos'], z['weight'], z['tri'], z['uv'], z['nor'], z['joints']
    W = W / W.sum(1, keepdims=True)
    M = np.array(B['bind']).reshape(-1, 4, 4).transpose(0, 2, 1)
    R, T = M[:, :3, :3], M[:, :3, 3]
    bent = np.einsum('vb,bij,vbj->vi', W, R, A[:, None] - J[None]) + W @ T
    blend = np.einsum('vb,bij->vij', W, R)
    hand = W[:, [i for i, b in enumerate(bones) if 'Hand' in b or 'Finger' in b]].sum(1)
    S = Smoother(tri, len(A))

    # delta mush: detail of the standing figure on top of the smoothed bent one
    def mush(times):
        a0, b0 = S(A, times), S(bent, times)
        side = np.tile([[0.31, 0.2, 0.93]], (len(A), 1))
        Fa = frames(a0, tri, side)
        Fb = frames(b0, tri, np.einsum('vij,vj->vi', blend, Fa[:, :, 0]))
        return b0 + np.einsum('vij,vj->vi', Fb, np.einsum('vji,vj->vi', Fa, A - a0))
    pos = mush(14)
    k = np.clip(hand * 1.4 - 0.2, 0, 1)[:, None]
    pos = pos * (1 - k) + (0.5 * mush(3) + 0.5 * bent) * k
    print('repair: mean %.1f mm, max %.1f mm' % tuple(np.array([f(np.linalg.norm(pos - bent, axis=1)) for f in (np.mean, np.max)]) * 1000))

    # normals: the artist's, turned with the surface
    sa, sb = smooth_normals(A, tri), smooth_normals(pos, tri)
    nr = np.einsum('tkij,tkj->tki', blend[tri], nor)
    nr = unit(nr + sb[tri] - np.einsum('tkij,tkj->tki', blend[tri], sa[tri]))
    size = lambda a, b: np.linalg.norm(b - a, axis=1)
    H = [hand]
    sleeve = W[:, [i for i, b in enumerate(bones) if 'Fore' in b]].sum(1)

    def want(u, a, b, na, nb):
        turn = np.degrees(np.arccos(np.clip((na * nb).sum(1), -1, 1)))
        h = H[0][u].min(1) > 0.3
        return ((turn > 9) & (size(a, b) > 0.012)) | (h & (turn > 9) & (size(a, b) > 0.004)) | ((sleeve[u].min(1) > 0.3) & (turn > 5) & (size(a, b) > 0.008)) | (size(a, b) > 0.075)
    print(len(tri), 'triangles', end=' ')
    pos, nr, tri, uv, W = subdivide(pos, nr, tri, uv, W, want)
    # hands and forearms once more: first person has them at arm's length
    near = W[:, [i for i, b in enumerate(bones) if any(k in b for k in ('Fore', 'Hand', 'Finger'))]].sum(1)
    pos, nr, tri, uv, W = subdivide(pos, nr, tri, uv, W, lambda u, a, b, na, nb: (near[u].min(1) > .4) & (size(a, b) > .0045) & (np.degrees(np.arccos(np.clip((na * nb).sum(1), -1, 1))) > 9))
    print('->', len(tri))
    hand = W[:, [i for i, b in enumerate(bones) if 'Hand' in b or 'Finger' in b]].sum(1)
    # nothing of the hand inside the leather
    for m in B['bar']:
        m = np.array(m).reshape(4, 4).T
        q = (pos - m[:3, 3]) @ m[:3, :3]
        r = np.hypot(q[:, 1], q[:, 2])
        s = (hand > 0.4) & (r < R_BAR + 0.0004) & (np.abs(q[:, 0]) < 0.075)
        print('pushed out of the grip:', int(s.sum()), 'vertices, deepest %.1f mm' % (1000 * (R_BAR - r[s].min()) if s.any() else 0))
        q[s, 1:] *= ((R_BAR + 0.0004) / np.maximum(r[s], 1e-4))[:, None]
        pos[s] = q[s] @ m[:3, :3].T + m[:3, 3]
    pos, nr = seat(pos, nr, tri, W, bones, B['saddle'])
    pos, nr = tuck(pos, nr, tri, uv)
    return dict(pos=pos, nor=nr, tri=tri, uv=uv, W=W, bones=bones, rest=B['rest'], bind=B['bind'], R=R, T=T, J=J, M=M, bar=B['bar'], blade=B['blade'], saddle=B['saddle'], onSaddle=B['onSaddle'])


def mend_stripe(color, G, b, off):
    """The left sleeve's stripe turns sideways above the cuff in the source: from there on it carries on straight, woven from
    its own last centimetres."""
    J = dict(zip(b['bones'], b['J']))
    p, q = J['L Forearm'], J['L Hand']
    L = np.linalg.norm(q - p); d = (q - p) / L
    e = unit(np.cross(d, [0, 0, 1])); f = np.cross(d, e)
    P = G[..., 4:7] - p
    t, turn = P @ d / L, np.arctan2(P @ f, P @ e)
    on = (G[..., 4] < -.2) & (G[..., 1] < .2) & (G[..., 0] < .5) & (G[..., 3] < .5) & (t > .2) & (t < .95)
    c = srgb(color)
    grey = on & (np.ptp(c, -1) < .12) & (c.max(-1) > .25)
    CUT, FROM, END, BEHIND = .55, .33, .83, np.radians(-30)                      # along the forearm: last straight part, start of the sample, cuff
    k = grey & ~off & (t > FROM) & (t < CUT)
    line = np.polyfit(t[k], turn[k], 1)
    # the fold above the cuff hides the sleeve's turn with the hand: the stripe turns back by as much under it
    mid = np.where(t < CUT, np.polyval(line, t), np.polyval(line, CUT) + BEHIND * smoothstep(.57, .68, t))
    aside = np.angle(np.exp(1j * (turn - mid))) * .05    # m round the sleeve
    near = binary_dilation(grey | on & (np.ptp(color, -1) < .35 * color.max(-1)), iterations=5)
    zone = on & (t > CUT)
    keep = on & ~off & ~near & (t < .8)
    i = distance_transform_edt(~keep, return_distances=False, return_indices=True)
    red = np.stack([gaussian_filter(color[i[0], i[1]][..., c], 5) for c in range(3)], -1)
    out = np.where((near & zone)[..., None], red, color)
    src = on & ~off & (t > FROM) & (t < CUT) & (np.abs(aside) < .034)
    dst = zone & (t < END) & (np.abs(aside) < .034)
    back = np.abs((t[dst] - CUT) % (2 * (CUT - FROM)) - (CUT - FROM)) + FROM     # there and back again over the sample
    w, j = cKDTree(np.c_[t[src] * L, aside[src]]).query(np.c_[back * L, aside[dst]], k=4, workers=-1)
    w = 1 / (w + 2e-4) ** 2
    new = (color[src][j] * w[..., None]).sum(1) / w.sum(1)[:, None]
    on_it = smoothstep(.034, .028, np.abs(aside[dst])) * smoothstep(END, END - .01, t[dst])
    out[dst] = out[dst] * (1 - on_it[:, None]) + new * on_it[:, None]
    print('left stripe carried on to the cuff:', int(dst.sum()), 'texels, middle at', np.degrees(np.polyval(line, CUT)).round(0), 'deg')
    return out


def textures(b):
    color = lin(np.asarray(Image.open(f'{WORK}/rider.color0.png').convert('RGB'), np.float32) / 255)
    G = np.load(f'{WORK}/rider.where.npz')['G']
    off = ~np.isfinite(G).all(-1) | (np.abs(G).sum(-1) == 0)
    if off.any():  # margins of the islands: as the nearest covered texel
        i = distance_transform_edt(off, return_distances=False, return_indices=True)
        G = G[i[0], i[1]]
    color = mend_stripe(color, G, b, off)
    hand, leg, head = G[..., 0], G[..., 2], G[..., 3]
    r = color / np.maximum(color[..., :1], 1e-4)
    s = np.asarray(Image.fromarray((srgb(color) * 255).astype(np.uint8)), np.float32) / 255
    hue = np.clip((s[..., 1] / np.maximum(s[..., 0], .01) - .5) * 8, 0, 1) * np.clip((.93 - s[..., 2] / np.maximum(s[..., 0], .01)) * 8, 0, 1) * np.clip((s[..., 0] - .3) * 6, 0, 1)
    skin = hue * ((hand > .3) | (head > .5))
    target = np.array([0.40, 0.235, 0.155])
    for part, tint in ((head > .5, np.array([1, 1, 1])), (hand > .3, np.array([1.0, .96, .96]))):
        m = part & (skin > .9)
        mean = np.median(color[m], 0)
        out = color * (target * tint / mean)
        # a little less saturated contrast than the photograph
        k = (skin * part)[..., None]
        color = color * (1 - k) + out * k
        print('skin mean', mean.round(3), int(m.sum()), 'texels')
    k = (np.clip(leg * 2 - .5, 0, 1) * (s.max(-1) < .45))[..., None]
    color = color * (1 - k) + (color * 1.45 + np.array([.000, .001, .004])) * k
    jacket = np.clip((s[..., 0] / np.maximum(s[..., 1], .02) - 2) * 2, 0, 1) * np.clip((s[..., 0] - .2) * 8, 0, 1) * (hand < .3) * (head < .5)
    color = np.minimum(color * (1 + .45 * jacket * (1 - skin))[..., None], .8)
    return color, skin


def quant(v, unit_):
    return np.round(v / unit_).astype(np.int64)


def main():
    b = body()
    reach.solve(b, f'{WORK}/rider.reach.json')
    color, skin = textures(b)
    N = color.shape[0]
    tri, W = b['tri'], b['W']
    # corners -> vertices of the file
    uq = np.clip(np.round(b['uv'] * 65535), 0, 65535).astype(np.int64)
    nq = np.round(b['nor'] * 127).astype(np.int64)
    key = np.concatenate([tri.reshape(-1, 1), uq.reshape(-1, 2), nq.reshape(-1, 3)], 1)
    # the same place with nearly the same normal is one vertex
    k2 = np.concatenate([tri.reshape(-1, 1), uq.reshape(-1, 2), np.round(b['nor'].reshape(-1, 3) * 6).astype(np.int64)], 1)
    _, first, inv = np.unique(k2, axis=0, return_index=True, return_inverse=True)
    key = key[first]
    inv = inv.reshape(-1, 3)
    top = np.argsort(-W, 1)[:, :4]
    tw = np.take_along_axis(W, top, 1)
    tw = tw / tw.sum(1, keepdims=True)
    wq = np.floor(tw * 255).astype(np.int64)
    wq[:, 0] += 255 - wq.sum(1)
    top[wq == 0] = 0
    v = key[:, 0]
    middle = b['M'][b['bones'].index('L Lid')][:3, 3], b['M'][b['bones'].index('R Lid')][:3, 3]
    eye = np.min([np.linalg.norm(b['pos'] - m, axis=1) for m in middle], 0) < EYEBALL
    print('vertices of the eyes:', int(eye.sum()))
    px = np.clip((key[:, 1:3] / 65535 * N).astype(int), 0, N - 1)
    c, sk = srgb(color[px[:, 1], px[:, 0]]), skin[px[:, 1], px[:, 0]]
    bn = b['bones']
    dom = np.array(bn)[W[v].argmax(1)]
    rough = np.full(len(v), 0.82)
    lower = np.char.find(dom, 'Thigh') >= 0
    lower |= (np.char.find(dom, 'Calf') >= 0) | (dom == 'Pelvis')
    rough[lower & (c.max(1) < .5)] = 0.6
    shoe = (np.char.find(dom, 'Foot') >= 0) | (np.char.find(dom, 'Toe') >= 0)
    rough[shoe] = 0.55
    hd = dom == 'Head'
    rough[hd] = 0.62
    rough = np.where(sk > .5, np.where(hd, 2.64, 2.56), rough)
    rough[eye[v]] = 0.3
    # triangle order: arms first (all that first person shows), then head and trunk
    grp = np.array([1 if n in ('Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L Clavicle', 'R Clavicle') else 0 for n in bn])
    tg = (W[:, grp == 1].sum(1)[tri].mean(1) > 0.5).astype(int)
    # … with the shoulders: pushing the bike, the eye looks down past the left one
    tg[(W[:, [i for i, n in enumerate(bn) if 'Clavicle' in n or 'UpperArm' in n or 'UpperTwist' in n]].sum(1)[tri].mean(1) > .3) & (np.abs(b['pos'][tri].mean(1)[:, 0]) > .1)] = 0
    order = np.lexsort((np.arange(len(tri)), tg))
    inv = inv[order]
    arms = int((tg == 0).sum() * 3)

    # vertices in order of use
    def compact(ix, arrays):
        flat = ix.ravel()
        _, f = np.unique(flat, return_index=True)
        seq = flat[np.sort(f)]
        new = np.full(ix.max() + 1, -1)
        new[seq] = np.arange(len(seq))
        return new[ix], [a[seq] for a in arrays]
    index, (v, uvq, nn, rg) = compact(inv, [v, key[:, 1:3], key[:, 3:6], rough])
    U = 6e-5
    model = {'body': (index, dict(position=(quant(b['pos'][v], U), 'f', U), normal=(nn, 'i8', 1), uv=(uvq, 'u16', 1), aRough=(quant(rg, .01), 'f', .01),
                                  skinIndex=(top[v], 'u8', 1), skinWeight=(wq[v], 'u8', 1)), arms)}
    for name, g in build_gear(b).items():
        W4 = g['W']
        t4 = np.argsort(-W4, 1)[:, :4]
        q = np.take_along_axis(W4, t4, 1); q = np.floor(q / q.sum(1, keepdims=True) * 255).astype(np.int64); q[:, 0] += 255 - q.sum(1)
        t4[q == 0] = 0
        model[name] = (g['tri'], dict(position=(quant(g['pos'], U), 'f', U), normal=(np.round(g['nor'] * 127).astype(np.int64), 'i8', 1), uv=(quant(g['uv'], 1 / 512), 'f', 1 / 512),
                                      color=(quant(g['color'], 1 / 1024), 'f', 1 / 1024), rough=(quant(g['rough'], .01), 'f', .01), skinIndex=(t4, 'u8', 1), skinWeight=(q, 'u8', 1)), 0)

    blob, at = [], 0

    def put(raw):
        nonlocal at
        blob.append(raw); a = at; at += len(raw)
        return a

    def planes(x):
        x = np.asarray(x).reshape(len(x), -1).astype(np.int64)
        d = np.diff(x, axis=0, prepend=np.zeros((1, x.shape[1]), np.int64))
        d = ((d + 32768) & 65535) - 32768
        zz = ((d << 1) ^ (d >> 63)).astype(np.uint16)
        return b''.join((zz[:, k] & 255).astype(np.uint8).tobytes() + (zz[:, k] >> 8).astype(np.uint8).tobytes() for k in range(x.shape[1]))
    rest = b['rest']; rest.pop('spare', None)
    round6 = lambda o: [round6(i) for i in o] if isinstance(o, list) else (round(o, 6) if isinstance(o, float) else o)
    H = dict(rest=json.loads(json.dumps(rest), parse_float=lambda s: round(float(s), 6)), bind=round6(b['bind']), images={})
    for name, (ix, attrs, arms) in model.items():
        assert ix.max() < 65536
        e = dict(verts=len(next(iter(attrs.values()))[0]), attributes={}, armsOnly=arms)
        for a, (x, ty, un) in attrs.items():
            x = np.asarray(x).reshape(len(x), -1)
            assert ty != 'f' or np.abs(x).max() < 32768, a
            e['attributes'][a] = dict(at=put(planes(x)), size=x.shape[1], type=ty, unit=un)
        e['index'] = dict(at=put(planes(ix)), count=int(ix.size))
        H[name] = e
        print(f'{name}: {len(ix)} triangles, {e["verts"]} vertices')
    im = Image.fromarray(np.clip(srgb(color) * 255 + .5, 0, 255).astype(np.uint8))
    nm = Image.open(f'{WORK}/rider.normal.png').convert('RGB')
    im.save(f'{WORK}/rider.color.png')
    for name, i, q in (('color', im, 86), ('normal', nm, 84)):
        f = io.BytesIO(); i.save(f, 'WEBP', quality=q, method=6)
        H['images'][name] = [put(f.getvalue()), len(f.getvalue())]
        print(name, len(f.getvalue()) // 1024, 'KB')
    head = json.dumps(H, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    raw = b'RID1' + len(head).to_bytes(4, 'little') + head + b''.join(blob)
    os.makedirs(OUT, exist_ok=True)
    z = gzip.compress(raw, 9, mtime=0)
    open(f'{OUT}/rider.bin.gz', 'wb').write(z)
    print(f'{OUT}/rider.bin.gz: {len(z) / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
