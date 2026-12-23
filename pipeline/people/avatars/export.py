"""Step 1 (Blender, headless): Rocketbox FBX -> plain arrays (.npz). See README.md in the parent folder.

  Blender -b --factory-startup --python-exit-code 1 --python export.py -- <out dir> <avatar.fbx | clip.fbx> ...

Avatar: rest matrices of all bones, vertices, corner normals / UVs, triangles, materials, weights.
Clip (an FBX without a mesh): world matrix of every bone per frame. All in metres, Blender world axes (z up).
"""
import os
import sys

import bpy
import numpy as np

out, *files = sys.argv[sys.argv.index('--') + 1:]
os.makedirs(out, exist_ok=True)


def mat(m):
    return np.array([[m[r][c] for c in range(4)] for r in range(4)], np.float64)


def avatar(path, arm, meshes):
    names = [b.name for b in arm.data.bones]
    rest = np.stack([mat(arm.matrix_world @ b.matrix_local) for b in arm.data.bones])
    parents = [names.index(b.parent.name) if b.parent else -1 for b in arm.data.bones]
    P, W, T, U, N, M, mats, base = [], [], [], [], [], [], [], 0
    for o in meshes:
        me = o.data
        me.calc_loop_triangles()
        mw = np.array(o.matrix_world)
        co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co)
        P.append(co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3])
        w = np.zeros((len(me.vertices), len(names)), np.float32)
        idx = {g.index: names.index(g.name) for g in o.vertex_groups if g.name in names}
        for v in me.vertices:
            for g in v.groups:
                if g.group in idx:
                    w[v.index, idx[g.group]] += g.weight
        W.append(w)
        nt = len(me.loop_triangles)
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
        mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
        uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv)
        cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn)
        T.append(tv.reshape(-1, 3) + base)
        U.append(uv.reshape(-1, 2)[tl].reshape(-1, 3, 2))
        N.append((cn.reshape(-1, 3) @ np.linalg.inv(mw[:3, :3]))[tl].reshape(-1, 3, 3))
        M.append(mi + len(mats))
        mats += [s.name for s in me.materials]
        base += len(me.vertices)
    np.savez(os.path.join(out, os.path.splitext(os.path.basename(path))[0] + '.npz'), names=names, parents=parents, rest=rest,
             pos=np.concatenate(P), weight=np.concatenate(W), tri=np.concatenate(T), uv=np.concatenate(U), nor=np.concatenate(N),
             mat=np.concatenate(M), mats=mats)


def clip(path, arm):
    s = bpy.context.scene
    a, b = arm.animation_data.action.frame_range
    names = [x.name for x in arm.pose.bones if 'Bip01' in x.name]
    fr = []
    for f in range(int(round(a)), int(round(b)) + 1):
        s.frame_set(f)
        fr.append([mat(arm.matrix_world @ arm.pose.bones[n].matrix) for n in names])
    np.savez(os.path.join(out, 'clip_' + os.path.splitext(os.path.basename(path))[0] + '.npz'), names=names, world=np.array(fr), fps=s.render.fps)


for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    avatar(f, arm, meshes) if meshes else clip(f, arm)
    print('exported', os.path.basename(f), len(meshes))
