"""Step 1: the Rocketbox avatar as arrays in the game's frame, all finger bones kept, colour + normal atlas (README.md).

  .venv/bin/python pipeline/rider/mesh.py <rocketbox dir> <work dir>

In: <work>/Male_Adult_10.npz (pipeline/people/avatars/export.py) and its textures. Out: <work>/rider.mesh.npz (A-pose,
x = the rider's right, y up, facing -z, metres), <work>/rider.color0.png (colours as delivered), <work>/rider.normal.png.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'people', 'avatars'))
from build import BONES as BODY, PARENT, TO_GAME, full_parents, islands, lin, load, pack, raster, srgb, unscale  # noqa: E402

SRC, WORK = sys.argv[1:3]
NAME, SCALE, ATLAS, PAD = 'Male_Adult_10', 1.02, 2048, 4
FINGERS = [f'{s} Finger{f}{j}' for s in 'LR' for f in range(5) for j in ('', '1', '2')]
TWIST = [f'{s} {b}Twist' for s in 'LR' for b in ('Upper', 'Fore')]
LIDS = ['L Lid', 'R Lid']  # upper eyelids, turning about the middle of the eyes
BONES = BODY + FINGERS + TWIST + LIDS
CUFF = 0.45
SPARE = 320  # px, square in the last corner: free for later use


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def main():
    a = load(f'{WORK}/{NAME}.npz')
    names, rest = a['names'], unscale(a['rest'])
    par = full_parents(names)
    joint = {n: (TO_GAME @ rest[i][:3, 3]) * SCALE for i, n in enumerate(names)}
    pos = a['pos'] @ TO_GAME.T * SCALE
    nor = a['nor'] @ TO_GAME.T
    tri, uv, mat = a['tri'], a['uv'].copy(), a['mat']
    kinds = [m.split('_')[1] for m in a['mats']]
    head, card = np.array([k == 'head' for k in kinds])[mat], np.array([k == 'opacity' for k in kinds])[mat]
    isl = islands(uv + mat[:, None, None] * 4, tri)
    keep = ~card  # hair cards and lashes: under the helmet
    for i in np.unique(isl):  # the mouth interior is never seen
        s = isl == i
        if head[s][0] and uv[s][..., 0].max() < 0.215 and uv[s][..., 1].max() < 0.42:
            keep &= ~s
    tri, uv, mat, nor, isl, head = tri[keep], uv[keep], mat[keep], nor[keep], isl[keep], head[keep]

    # weights: the face to the head, forearm and upper arm split along their length (roll shared by two bones)
    w = np.zeros((len(pos), len(BONES)))
    src = a['weight'] / np.maximum(a['weight'].sum(1, keepdims=True), 1e-6)
    for i, n in enumerate(names):
        n = {'LEyeBlinkTop': 'L Lid', 'REyeBlinkTop': 'R Lid'}.get(n, n)
        while n not in BONES:
            n = par[n]
        w[:, BONES.index(n)] += src[:, i]
    for s in 'LR':
        for bone, end, tw, lo, hi in (('UpperArm', 'Forearm', 'Upper', 0.05, 0.75), ('Forearm', 'Hand', 'Fore', 0.12, 0.92)):
            p, q = joint[f'{s} {bone}'], joint[f'{s} {end}']
            t = (pos - p) @ (q - p) / ((q - p) @ (q - p))
            k = smooth((t - lo) / (hi - lo))
            i, j = BONES.index(f'{s} {bone}'), BONES.index(f'{s} {tw}Twist')
            w[:, j] = w[:, i] * k
            w[:, i] *= 1 - k
        # the cuff goes half way with the hand, so that it stays round the wrist when that bends
        p, q = joint[f'{s} Forearm'], joint[f'{s} Hand']
        t = (pos - p) @ (q - p) / ((q - p) @ (q - p))
        arm = [BONES.index(f'{s} {b}') for b in ('ForeTwist', 'Forearm')]
        h = BONES.index(f'{s} Hand')
        k = CUFF * smooth((t - 0.8) / 0.2) * (t < 1.25)
        for i in arm:
            w[:, h] += w[:, i] * k
            w[:, i] *= 1 - k

    # atlas: islands keep their orientation (the normal map stays valid), each at its own density
    img = {k: Image.open(glob.glob(f'{SRC}/{NAME}/*_{m}_color.tga')[0]).convert('RGB') for k, m in enumerate(kinds) if m != 'opacity'}
    nrm = {k: Image.open(glob.glob(f'{SRC}/{NAME}/*_{m}_normal.tga')[0]).convert('RGB') for k, m in enumerate(kinds) if m != 'opacity'}
    P3 = pos[tri]
    area3 = np.linalg.norm(np.cross(P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0]), axis=1) / 2
    e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    area2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    dom = w[tri].mean(1)
    boxes = []
    for i in np.unique(isl):
        s = isl == i
        k = mat[s][0]
        W, H = img[k].size
        lo, hi = uv[s].reshape(-1, 2).min(0), uv[s].reshape(-1, 2).max(0)
        dens = np.sqrt(area2[s].sum() * W * H / max(area3[s].sum(), 1e-8))
        b = BONES[dom[s].sum(0).argmax()]
        want = 1250.0
        if head[s][0]:
            want = 1900 if area3[s].sum() > 0.01 else 2600
        if 'Hand' in b or 'Finger' in b:
            want = 2900
        if 'Foot' in b or 'Toe' in b:
            want = 1500
        boxes.append(dict(id=i, m=k, lo=lo, hi=hi, W=W, H=H, src=dens, want=min(want, dens), bone=b, area=area3[s].sum(), n=int(s.sum())))
    boxes.append(dict(id=-1, spare=True))
    lo_s, hi_s, best = 0.1, 3.0, None
    for _ in range(16):
        g = (lo_s + hi_s) / 2
        sizes = []
        for b in boxes:
            if b.get('spare'):
                sizes.append((SPARE, SPARE)); continue
            r = min(1.0, g * b['want'] / b['src'])
            ext = (b['hi'] - b['lo']) * (b['W'], b['H']) * r
            sizes.append((int(np.ceil(ext[0])) + 2 * PAD, int(np.ceil(ext[1])) + 2 * PAD))
        at = pack(sizes, ATLAS, ATLAS)
        if at:
            best, lo_s = (g, sizes, at), g
        else:
            hi_s = g
    g, sizes, at = best
    color, normal = np.full((ATLAS, ATLAS, 3), 0.25, np.float32), np.full((ATLAS, ATLAS, 3), (0.5, 0.5, 1.0), np.float32)
    new_uv = np.empty_like(uv)
    for b, (w2, h2), (x, y) in zip(boxes, sizes, at):
        if b.get('spare'):
            spare = [x, y, w2, h2]; continue
        s = isl == b['id']
        ux0, ux1 = b['lo'][0] * b['W'], b['hi'][0] * b['W']
        uy0, uy1 = (1 - b['hi'][1]) * b['H'], (1 - b['lo'][1]) * b['H']
        sx, sy = max(ux1 - ux0, 1) / (w2 - 2 * PAD), max(uy1 - uy0, 1) / (h2 - 2 * PAD)
        box = (ux0 - PAD * sx, uy0 - PAD * sy, ux1 + PAD * sx, uy1 + PAD * sy)
        ox, oy, ex, ey = int(np.floor(box[0])) - 1, int(np.floor(box[1])) - 1, int(np.ceil(box[2])) + 1, int(np.ceil(box[3])) + 1
        yy, xx = np.clip(np.arange(oy, ey), 0, b['H'] - 1), np.clip(np.arange(ox, ex), 0, b['W'] - 1)
        for im, dst in ((img, color), (nrm, normal)):
            c = np.asarray(im[b['m']])[yy][:, xx]
            r = Image.fromarray(c).resize((w2, h2), Image.LANCZOS, box=(box[0] - ox, box[1] - oy, box[2] - ox, box[3] - oy))
            dst[y:y + h2, x:x + w2] = np.asarray(r, np.float32) / 255
        px = np.empty((s.sum(), 3, 2))
        px[..., 0] = (uv[s][..., 0] * b['W'] - ux0) / sx + PAD + x
        px[..., 1] = ((1 - uv[s][..., 1]) * b['H'] - uy0) / sy + PAD + y
        new_uv[s] = px / ATLAS
        print(f"{b['bone']:12s} {b['n']:5d} tri {b['area'] * 1e4:7.0f} cm2 source {b['src']:5.0f} px/m -> {b['src'] / sx:5.0f}")
    Image.fromarray((color * 255 + 0.5).astype(np.uint8)).save(f'{WORK}/rider.color0.png')
    Image.fromarray((normal * 255 + 0.5).astype(np.uint8)).save(f'{WORK}/rider.normal.png')
    # which texel belongs to what (for the albedo step)
    hand = w[:, [i for i, n in enumerate(BONES) if 'Hand' in n or 'Finger' in n]].sum(1)
    foot = w[:, [i for i, n in enumerate(BONES) if 'Foot' in n or 'Toe' in n]].sum(1)
    leg = w[:, [i for i, n in enumerate(BONES) if 'Thigh' in n or 'Calf' in n or n == 'Pelvis']].sum(1)
    at3 = np.stack([hand, foot, leg], 1)[tri]
    G = raster(new_uv * ATLAS, np.concatenate([at3, np.broadcast_to(head[:, None, None], (len(tri), 3, 1)), P3], -1).astype(np.float32), ATLAS)
    np.savez(f'{WORK}/rider.where.npz', G=G)
    joint['L Lid'], joint['R Lid'] = joint['LEye'], joint['REye']
    joints = np.stack([joint[n] if n in joint else joint[n.replace('UpperTwist', 'UpperArm').replace('ForeTwist', 'Forearm')] for n in BONES])
    np.savez(f'{WORK}/rider.mesh.npz', pos=pos, weight=w, tri=tri, uv=new_uv, nor=nor, head=head, bones=BONES, joints=joints, spare=spare)
    eye = (joint['LEye'] + joint['REye']) / 2 - joint['Head']
    json.dump(dict(bones=BONES, eye=np.round(eye, 5).tolist(), joints=np.round(joints, 5).tolist(), spare=spare), open(f'{WORK}/rider.rest.json', 'w'))
    print(f'{len(tri)} triangles, {len(BONES)} bones, atlas scale {g:.2f}, eyes {joint["LEye"].round(3)}, top {pos[:, 1].max():.3f}')


if __name__ == '__main__':
    main()
