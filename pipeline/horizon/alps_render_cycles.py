"""Phase 2 Production Baker (Blender 5.3 Cycles Metal GPU) for Lausanne Ride:
Renders the full 152° southern Alpine panorama (az 94°..246°, Rochers de Naye -> Grammont ->
Cornettes de Bise -> Dents du Midi -> Dent d'Oche -> Meillerie -> Evian -> Thonon -> Salève)
as a 2-layer depth-peeled 8192x640 linear HDR cylindrical panorama (~54 px/deg H x 67 px/deg V),
with:
  - ~450k real 3D Geometry-Nodes Alpine spruce/fir conifer clusters driven by IGN+swisstopo DSM-DTM canopy height
  - 16-bit high-pass LiDAR DEM micro-relief + 3D horizontally stratified limestone cliffs
  - Concavity-driven patchy early-summer snowfields (Chablais/Grammont) + high glaciers (Dents du Midi)
  - Exact Lausanne Ride Golden Hour sun (SKY.azimuth = 277°, SKY.elevation = 13°, sunE = [4.6374, 3.4676, 2.1721])
  - Pre-haze linear HDR radiance (atmosphere & tone mapping run live in Three.js via skyAerial() + CAMERA_CURVE!)

Run (after pipeline/horizon/alps_fetch_bake.py):
  /Applications/Blender.app/Contents/MacOS/Blender -b --python pipeline/horizon/alps_render_cycles.py
"""
import json, math, os, time
import bpy
import bmesh
import mathutils
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'horizon')
ALPS_DIR = os.path.join(RAW, 'alps')

SCALE = 0.001  # 1 Blender unit = 1 km (1000 m)
PANO_W = 8192
PANO_H = 640
SAMPLES = 36

# Exact Lausanne Ride golden hour lighting (src/world/sky/index.js + atmosphere.js)
SUN_AZ = 277.0
SUN_EL = 13.0
SUN_E = (4.6374, 3.4676, 2.1721)
SKY_COL = (0.34, 0.56, 0.96)
SKY_STRENGTH = 0.64


def enable_metal(scene):
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.refresh_devices()
    gpu = False
    for d in prefs.devices:
        if d.type == 'METAL':
            d.use = True
            gpu = True
        else:
            d.use = False
    scene.cycles.device = 'GPU' if gpu else 'CPU'
    scene.cycles.use_denoising = True
    print(f"Cycles device: {scene.cycles.device} (Metal={gpu})")


def bilinear_sample(arr, cj, ci):
    H, W = arr.shape
    ci = np.clip(ci, 0.0, W - 1.0)
    cj = np.clip(cj, 0.0, H - 1.0)
    i0 = np.minimum(ci.astype(np.int32), W - 2)
    j0 = np.minimum(cj.astype(np.int32), H - 2)
    fx = ci - i0
    fy = cj - j0
    return ((arr[j0, i0] * (1.0 - fx) + arr[j0, i0 + 1] * fx) * (1.0 - fy) +
            (arr[j0 + 1, i0] * (1.0 - fx) + arr[j0 + 1, i0 + 1] * fx) * fy)


def create_conifer_prototypes():
    """3 multi-tiered Alpine spruce/fir cluster prototypes with deep emerald linear reflectance & vertical crown AO."""
    coll = bpy.data.collections.new('TreeProtos')
    bpy.context.scene.collection.children.link(coll)

    mat = bpy.data.materials.new('SpruceFoliage')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.90
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.10

    obj_info = nt.nodes.new('ShaderNodeObjectInfo')
    tex_coord = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tex_coord.outputs['Generated'], sep.inputs['Vector'])

    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.015, 0.036, 0.018, 1.0)   # dark Alpine spruce
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.044, 0.076, 0.026, 1.0)   # sunlit fir / mixed mountain forest
    nt.links.new(obj_info.outputs['Random'], ramp.inputs['Fac'])

    v_ramp = nt.nodes.new('ShaderNodeMapRange')
    v_ramp.inputs['From Min'].default_value = 0.0
    v_ramp.inputs['From Max'].default_value = 1.0
    v_ramp.inputs['To Min'].default_value = 0.30
    v_ramp.inputs['To Max'].default_value = 1.25
    nt.links.new(sep.outputs['Z'], v_ramp.inputs['Value'])

    mix_mul = nt.nodes.new('ShaderNodeMix')
    mix_mul.data_type = 'RGBA'
    mix_mul.blend_type = 'MULTIPLY'
    mix_mul.inputs['Factor'].default_value = 1.0
    nt.links.new(ramp.outputs['Color'], mix_mul.inputs['A'])
    nt.links.new(v_ramp.outputs['Result'], mix_mul.inputs['B'])
    nt.links.new(mix_mul.outputs['Result'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    specs = [
        [(0.06, 0.45, 0.35, 0.16, 6), (0.34, 0.74, 0.28, 0.10, 6), (0.62, 1.00, 0.18, 0.01, 5)],
        [(0.05, 0.50, 0.44, 0.19, 6), (0.38, 0.80, 0.31, 0.11, 6), (0.68, 1.00, 0.19, 0.01, 5)],
        [(0.08, 0.54, 0.50, 0.26, 7), (0.42, 0.92, 0.36, 0.06, 6)],
    ]
    for idx, tiers in enumerate(specs):
        bm = bmesh.new()
        for zb, zt, rb, rt, sides in tiers:
            ang0 = idx * 0.7 + zb * 2.1
            bot = [bm.verts.new((rb * math.cos(ang0 + 2 * math.pi * k / sides),
                                 rb * math.sin(ang0 + 2 * math.pi * k / sides), zb)) for k in range(sides)]
            if rt <= 0.015:
                tip = bm.verts.new((0, 0, zt))
                for k in range(sides):
                    bm.faces.new((bot[k], bot[(k + 1) % sides], tip))
            else:
                top = [bm.verts.new((rt * math.cos(ang0 + 0.3 + 2 * math.pi * k / sides),
                                     rt * math.sin(ang0 + 0.3 + 2 * math.pi * k / sides), zt)) for k in range(sides)]
                for k in range(sides):
                    bm.faces.new((bot[k], bot[(k + 1) % sides], top[(k + 1) % sides], top[k]))
                bm.faces.new(top)
        mesh = bpy.data.meshes.new(f'Spruce_{idx}')
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(f'Spruce_{idx}', mesh)
        obj.data.materials.append(mat)
        obj.hide_render = True
        obj.hide_viewport = True
        coll.objects.link(obj)
    return coll


def add_forest_geonodes(terrain_obj, tree_coll, min_dist=0.024, density=1100.0):
    """Scatter instanced 3D spruce/fir clusters weighted by real DSM-DTM canopy_h attribute."""
    mod = terrain_obj.modifiers.new(name='AlpineForest', type='NODES')
    ng = bpy.data.node_groups.new(f'Forest_{terrain_obj.name}', 'GeometryNodeTree')
    mod.node_group = ng
    ng.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    nodes, links = ng.nodes, ng.links

    gin = nodes.new('NodeGroupInput')
    gout = nodes.new('NodeGroupOutput')
    join = nodes.new('GeometryNodeJoinGeometry')

    attr = nodes.new('GeometryNodeInputNamedAttribute')
    attr.data_type = 'FLOAT'
    attr.inputs['Name'].default_value = 'canopy_h'

    gt = nodes.new('ShaderNodeMath')
    gt.operation = 'GREATER_THAN'
    gt.inputs[1].default_value = 0.004
    links.new(attr.outputs['Attribute'], gt.inputs[0])

    dist = nodes.new('GeometryNodeDistributePointsOnFaces')
    dist.distribute_method = 'POISSON'
    dist.inputs['Distance Min'].default_value = min_dist
    dist.inputs['Density Max'].default_value = density
    links.new(gin.outputs['Geometry'], dist.inputs['Mesh'])
    links.new(gt.outputs['Value'], dist.inputs['Density Factor'])

    cinfo = nodes.new('GeometryNodeCollectionInfo')
    cinfo.inputs['Collection'].default_value = tree_coll
    cinfo.inputs['Separate Children'].default_value = True
    cinfo.inputs['Reset Children'].default_value = True

    rand_rot = nodes.new('FunctionNodeRandomValue')
    rand_rot.data_type = 'FLOAT_VECTOR'
    rand_rot.inputs['Min'].default_value = (0.0, 0.0, 0.0)
    rand_rot.inputs['Max'].default_value = (0.0, 0.0, 6.283185)

    rand_sc = nodes.new('FunctionNodeRandomValue')
    rand_sc.data_type = 'FLOAT'
    rand_sc.inputs['Min'].default_value = 0.78
    rand_sc.inputs['Max'].default_value = 1.32

    mul_h = nodes.new('ShaderNodeMath'); mul_h.operation = 'MULTIPLY'
    links.new(attr.outputs['Attribute'], mul_h.inputs[0])
    links.new(rand_sc.outputs['Value'], mul_h.inputs[1])

    mul_xy = nodes.new('ShaderNodeMath'); mul_xy.operation = 'MULTIPLY'
    mul_xy.inputs[1].default_value = 2.2
    links.new(mul_h.outputs['Value'], mul_xy.inputs[0])

    mul_z = nodes.new('ShaderNodeMath'); mul_z.operation = 'MULTIPLY'
    mul_z.inputs[1].default_value = 1.25
    links.new(mul_h.outputs['Value'], mul_z.inputs[0])

    comb_sc = nodes.new('ShaderNodeCombineXYZ')
    links.new(mul_xy.outputs['Value'], comb_sc.inputs['X'])
    links.new(mul_xy.outputs['Value'], comb_sc.inputs['Y'])
    links.new(mul_z.outputs['Value'], comb_sc.inputs['Z'])

    inst = nodes.new('GeometryNodeInstanceOnPoints')
    inst.inputs['Pick Instance'].default_value = True
    links.new(dist.outputs['Points'], inst.inputs['Points'])
    links.new(cinfo.outputs['Instances'], inst.inputs['Instance'])
    links.new(rand_rot.outputs['Value'], inst.inputs['Rotation'])
    links.new(comb_sc.outputs['Vector'], inst.inputs['Scale'])

    links.new(gin.outputs['Geometry'], join.inputs['Geometry'])
    links.new(inst.outputs['Instances'], join.inputs['Geometry'])
    links.new(join.outputs['Geometry'], gout.inputs['Geometry'])


def build_polar_terrain(name, dtm_mid, canopy_mid, far_h, F, info, r_min, r_max, n_az, n_r, use_mid_uv=True, is_front=False):
    """Build curved terrain mesh in polar (az, r) coords for clean radial depth peeling in Cycles."""
    P = info['pano']
    M = info['mid']
    LAKE = info['lake']
    EARTH_K = info['earthK']

    az0, az1 = P['az_min'] - 2.0, P['az_max'] + 2.0
    azs = np.radians(np.linspace(az0, az1, n_az, dtype=np.float32))
    if r_max > 35000.0:
        t = np.linspace(0.0, 1.0, n_r, dtype=np.float32)
        rs = r_min + (r_max - r_min) * (t ** 1.35)
    else:
        rs = np.linspace(r_min, r_max, n_r, dtype=np.float32)

    AZ, R = np.meshgrid(azs, rs)
    X = R * np.sin(AZ)
    Z = -R * np.cos(AZ)

    in_mid = (X >= M['x0'] + 30) & (X <= M['x1'] - 30) & (Z >= M['z0'] + 30) & (Z <= M['z1'] - 30)
    ci_m = (X - M['x0']) / M['res'] - 0.5
    cj_m = (Z - M['z0']) / M['res'] - 0.5
    Y_mid = bilinear_sample(dtm_mid, cj_m, ci_m)
    C_mid = bilinear_sample(canopy_mid, cj_m, ci_m)

    ci_f = (X - F['x0']) / F['res']
    cj_f = (Z - F['z0']) / F['res']
    Y_far = bilinear_sample(far_h, cj_f, ci_f)

    Y = np.where(in_mid, Y_mid, Y_far)
    C = np.where(in_mid, C_mid, np.where((Y > 400.0) & (Y < 1680.0), 15.0, 0.0))

    # Drop excluded north-shore Lavaux land cleanly by omitting quads (ZERO artificial cliff skirt!)
    lake = Y <= LAKE + 0.8
    excluded = (Z < 9500.0) if is_front else ((Z < 4500.0) & (X < 19000.0))
    d2 = X * X + Z * Z
    Y_curv = np.where(lake, LAKE - 45.0, np.maximum(Y - EARTH_K * d2, np.minimum(Y, LAKE + 0.4)))

    # Keep only land faces outside excluded north-shore area!
    jj, ii = np.mgrid[0:n_r - 1, 0:n_az - 1]
    a = (jj * n_az + ii).ravel()
    b = (jj * n_az + ii + 1).ravel()
    c = ((jj + 1) * n_az + ii + 1).ravel()
    d = ((jj + 1) * n_az + ii).ravel()
    lk = lake.ravel()
    ex = excluded.ravel()
    keep = ((~lk[a]) | (~lk[b]) | (~lk[c]) | (~lk[d])) & (~ex[a]) & (~ex[b]) & (~ex[c]) & (~ex[d])
    faces = np.stack([a[keep], b[keep], c[keep], d[keep]], axis=-1)

    # Compact used vertices
    used = np.unique(faces)
    remap = np.full(X.size, -1, dtype=np.int32)
    remap[used] = np.arange(used.size, dtype=np.int32)
    faces_c = remap[faces]

    Xf, Zf, Yf = X.ravel()[used], Z.ravel()[used], Y_curv.ravel()[used]
    coords = np.stack([Xf * SCALE, -Zf * SCALE, Yf * SCALE], axis=-1).astype(np.float32)

    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(coords.shape[0])
    mesh.vertices.foreach_set('co', coords.ravel())

    n_faces = faces_c.shape[0]
    mesh.loops.add(n_faces * 4)
    mesh.loops.foreach_set('vertex_index', faces_c.ravel())
    mesh.polygons.add(n_faces)
    mesh.polygons.foreach_set('loop_start', np.arange(0, n_faces * 4, 4, dtype=np.int32))
    mesh.polygons.foreach_set('loop_total', np.full(n_faces, 4, dtype=np.int32))
    mesh.polygons.foreach_set('use_smooth', np.ones(n_faces, dtype=bool))

    # UVs: either mid_ortho [x0..x1, z0..z1] or far_ortho [-65536..65536, 0..65536]
    if use_mid_uv:
        U = np.clip((Xf - M['x0']) / (M['x1'] - M['x0']), 0.0, 1.0)
        V = np.clip(1.0 - (Zf - M['z0']) / (M['z1'] - M['z0']), 0.0, 1.0)
    else:
        U = np.clip((Xf + 65536.0) / 131072.0, 0.0, 1.0)
        V = np.clip(1.0 - Zf / 65536.0, 0.0, 1.0)

    uv_layer = mesh.uv_layers.new(name='UVMap')
    lvi = faces_c.ravel()
    uv_flat = np.empty(lvi.size * 2, dtype=np.float32)
    uv_flat[0::2] = U[lvi]
    uv_flat[1::2] = V[lvi]
    uv_layer.data.foreach_set('uv', uv_flat)

    # Canopy height attribute for Geometry Nodes (exclude steep cliffs & lakeshore water!)
    # Estimate slope on polar grid
    dY_r, dY_az = np.gradient(Y)
    dr = np.gradient(rs)[:, None]
    daz = (azs[1] - azs[0]) * R
    slope_tan = np.hypot(dY_r / np.maximum(dr, 1.0), dY_az / np.maximum(daz, 1.0))
    can_clean = np.where((~lake) & (Y > LAKE + 12.0) & (Y < 1820.0) & (slope_tan < 1.08) & (C > 2.8),
                         np.clip(C, 7.0, 30.0) * SCALE, 0.0).ravel()[used]
    attr = mesh.attributes.new(name='canopy_h', type='FLOAT', domain='POINT')
    attr.data.foreach_set('value', can_clean.astype(np.float32))

    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    print(f"Cycles mesh {name}: {coords.shape[0]} verts, {n_faces} quads, tree_verts={(can_clean > 0).sum()}")
    return obj


def build_alpine_material(name, ortho_path, detail_path=None, concav_path=None, is_far=False):
    """Stratified Chablais/Valais limestone cliffs + real aerial ortho + concavity-guided snowfields & high glaciers."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.92
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.14

    uv = nt.nodes.new('ShaderNodeTexCoord')
    geom = nt.nodes.new('ShaderNodeNewGeometry')
    sep_pos = nt.nodes.new('ShaderNodeSeparateXYZ')
    sep_nrm = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(geom.outputs['Position'], sep_pos.inputs['Vector'])
    nt.links.new(geom.outputs['Normal'], sep_nrm.inputs['Vector'])

    # Undo baked Earth curvature drop in Z for accurate snow/treeline altitude on distant 45 km peaks (Dents du Midi!)
    # alt_true = Z_b + EARTH_K * 1000 * (X_b^2 + Y_b^2)  (since coords are in km -> K_km = 0.87 / (2*6371) = 6.8278e-5)
    x2 = nt.nodes.new('ShaderNodeMath'); x2.operation = 'MULTIPLY'
    nt.links.new(sep_pos.outputs['X'], x2.inputs[0]); nt.links.new(sep_pos.outputs['X'], x2.inputs[1])
    y2 = nt.nodes.new('ShaderNodeMath'); y2.operation = 'MULTIPLY'
    nt.links.new(sep_pos.outputs['Y'], y2.inputs[0]); nt.links.new(sep_pos.outputs['Y'], y2.inputs[1])
    r2 = nt.nodes.new('ShaderNodeMath'); r2.operation = 'ADD'
    nt.links.new(x2.outputs['Value'], r2.inputs[0]); nt.links.new(y2.outputs['Value'], r2.inputs[1])
    cdrop = nt.nodes.new('ShaderNodeMath'); cdrop.operation = 'MULTIPLY'
    cdrop.inputs[1].default_value = 6.8278e-5
    nt.links.new(r2.outputs['Value'], cdrop.inputs[0])
    alt_true = nt.nodes.new('ShaderNodeMath'); alt_true.operation = 'ADD'
    nt.links.new(sep_pos.outputs['Z'], alt_true.inputs[0])
    nt.links.new(cdrop.outputs['Value'], alt_true.inputs[1])

    img_ortho = bpy.data.images.load(ortho_path)
    tex_ortho = nt.nodes.new('ShaderNodeTexImage')
    tex_ortho.image = img_ortho
    nt.links.new(uv.outputs['UV'], tex_ortho.inputs['Vector'])

    # Horizontally stratified limestone cliffs + vertical fissures
    map_strata = nt.nodes.new('ShaderNodeMapping')
    map_strata.inputs['Scale'].default_value = (11.0, 11.0, 56.0)
    nt.links.new(geom.outputs['Position'], map_strata.inputs['Vector'])
    noise_strata = nt.nodes.new('ShaderNodeTexNoise')
    noise_strata.inputs['Scale'].default_value = 1.6
    noise_strata.inputs['Detail'].default_value = 10.0
    noise_strata.inputs['Roughness'].default_value = 0.65
    noise_strata.inputs['Distortion'].default_value = 0.45
    nt.links.new(map_strata.outputs['Vector'], noise_strata.inputs['Vector'])

    map_vert = nt.nodes.new('ShaderNodeMapping')
    map_vert.inputs['Scale'].default_value = (36.0, 36.0, 8.0)
    nt.links.new(geom.outputs['Position'], map_vert.inputs['Vector'])
    noise_vert = nt.nodes.new('ShaderNodeTexNoise')
    noise_vert.inputs['Scale'].default_value = 1.4
    noise_vert.inputs['Detail'].default_value = 8.0
    noise_vert.inputs['Roughness'].default_value = 0.60
    nt.links.new(map_vert.outputs['Vector'], noise_vert.inputs['Vector'])

    rock_mix = nt.nodes.new('ShaderNodeMix')
    rock_mix.data_type = 'FLOAT'
    rock_mix.inputs['Factor'].default_value = 0.42
    nt.links.new(noise_strata.outputs['Fac'], rock_mix.inputs['A'])
    nt.links.new(noise_vert.outputs['Fac'], rock_mix.inputs['B'])

    rock_ramp = nt.nodes.new('ShaderNodeValToRGB')
    rock_ramp.color_ramp.elements[0].position = 0.28
    rock_ramp.color_ramp.elements[0].color = (0.025, 0.029, 0.036, 1.0)
    e_mid = rock_ramp.color_ramp.elements.new(0.55)
    e_mid.color = (0.095, 0.102, 0.114, 1.0)
    rock_ramp.color_ramp.elements[2].position = 0.85
    rock_ramp.color_ramp.elements[2].color = (0.21, 0.21, 0.205, 1.0)
    nt.links.new(rock_mix.outputs['Result'], rock_ramp.inputs['Fac'])

    slope_inv = nt.nodes.new('ShaderNodeMath')
    slope_inv.operation = 'SUBTRACT'
    slope_inv.inputs[0].default_value = 1.0
    nt.links.new(sep_nrm.outputs['Z'], slope_inv.inputs[1])

    cliff_slope = nt.nodes.new('ShaderNodeMapRange')
    cliff_slope.inputs['From Min'].default_value = 0.15
    cliff_slope.inputs['From Max'].default_value = 0.36
    nt.links.new(slope_inv.outputs['Value'], cliff_slope.inputs['Value'])

    cliff_alt = nt.nodes.new('ShaderNodeMapRange')
    cliff_alt.inputs['From Min'].default_value = 0.80
    cliff_alt.inputs['From Max'].default_value = 1.42
    nt.links.new(alt_true.outputs['Value'], cliff_alt.inputs['Value'])

    cliff_mask = nt.nodes.new('ShaderNodeMath'); cliff_mask.operation = 'MULTIPLY'
    nt.links.new(cliff_slope.outputs['Result'], cliff_mask.inputs[0])
    nt.links.new(cliff_alt.outputs['Result'], cliff_mask.inputs[1])

    col_rock = nt.nodes.new('ShaderNodeMix')
    col_rock.data_type = 'RGBA'
    nt.links.new(cliff_mask.outputs['Value'], col_rock.inputs['Factor'])
    nt.links.new(tex_ortho.outputs['Color'], col_rock.inputs['A'])
    nt.links.new(rock_ramp.outputs['Color'], col_rock.inputs['B'])

    # Early-summer Alpine snow: patchy in gullies above ~1.78 km (Chablais/Grammont/Rochers de Naye),
    # broad snowfields & glaciers above ~2.55 km (Dents du Midi / Grand Muveran)!
    snow_noise = nt.nodes.new('ShaderNodeTexNoise')
    snow_noise.inputs['Scale'].default_value = 8.0
    snow_noise.inputs['Detail'].default_value = 8.0
    snow_noise.inputs['Roughness'].default_value = 0.62
    nt.links.new(geom.outputs['Position'], snow_noise.inputs['Vector'])

    alt_term = nt.nodes.new('ShaderNodeMapRange'); alt_term.clamp = False
    alt_term.inputs['From Min'].default_value = 1.84
    alt_term.inputs['From Max'].default_value = 2.38
    alt_term.inputs['To Min'].default_value = -0.35
    alt_term.inputs['To Max'].default_value = 1.15
    nt.links.new(alt_true.outputs['Value'], alt_term.inputs['Value'])

    nz_term = nt.nodes.new('ShaderNodeMapRange'); nz_term.clamp = False
    nz_term.inputs['From Min'].default_value = 0.25
    nz_term.inputs['From Max'].default_value = 0.75
    nz_term.inputs['To Min'].default_value = -0.45
    nz_term.inputs['To Max'].default_value = 0.45
    nt.links.new(snow_noise.outputs['Fac'], nz_term.inputs['Value'])

    s1 = nt.nodes.new('ShaderNodeMath'); s1.operation = 'ADD'
    nt.links.new(alt_term.outputs['Result'], s1.inputs[0])
    nt.links.new(nz_term.outputs['Result'], s1.inputs[1])

    if concav_path:
        img_c = bpy.data.images.load(concav_path)
        img_c.colorspace_settings.name = 'Non-Color'
        tex_c = nt.nodes.new('ShaderNodeTexImage')
        tex_c.image = img_c
        nt.links.new(uv.outputs['UV'], tex_c.inputs['Vector'])
        c_term = nt.nodes.new('ShaderNodeMapRange'); c_term.clamp = False
        c_term.inputs['From Min'].default_value = 0.35
        c_term.inputs['From Max'].default_value = 0.72
        c_term.inputs['To Min'].default_value = -0.50
        c_term.inputs['To Max'].default_value = 0.90
        nt.links.new(tex_c.outputs['Color'], c_term.inputs['Value'])
        s2 = nt.nodes.new('ShaderNodeMath'); s2.operation = 'ADD'
        nt.links.new(s1.outputs['Value'], s2.inputs[0])
        nt.links.new(c_term.outputs['Result'], s2.inputs[1])
        sn_score = s2.outputs['Value']
    else:
        sn_score = s1.outputs['Value']

    not_cliff = nt.nodes.new('ShaderNodeMapRange')
    not_cliff.inputs['From Min'].default_value = 0.22
    not_cliff.inputs['From Max'].default_value = 0.38
    not_cliff.inputs['To Min'].default_value = 1.0
    not_cliff.inputs['To Max'].default_value = 0.0
    nt.links.new(slope_inv.outputs['Value'], not_cliff.inputs['Value'])

    alt_floor = nt.nodes.new('ShaderNodeMapRange')
    alt_floor.inputs['From Min'].default_value = 1.80
    alt_floor.inputs['From Max'].default_value = 2.02
    nt.links.new(alt_true.outputs['Value'], alt_floor.inputs['Value'])

    snow_sharp = nt.nodes.new('ShaderNodeMapRange')
    snow_sharp.inputs['From Min'].default_value = 0.48
    snow_sharp.inputs['From Max'].default_value = 0.62
    nt.links.new(sn_score, snow_sharp.inputs['Value'])

    sm1 = nt.nodes.new('ShaderNodeMath'); sm1.operation = 'MULTIPLY'
    nt.links.new(snow_sharp.outputs['Result'], sm1.inputs[0])
    nt.links.new(not_cliff.outputs['Result'], sm1.inputs[1])
    sm_patch = nt.nodes.new('ShaderNodeMath'); sm_patch.operation = 'MULTIPLY'
    nt.links.new(sm1.outputs['Value'], sm_patch.inputs[0])
    nt.links.new(alt_floor.outputs['Result'], sm_patch.inputs[1])

    # High-altitude glacier/snowfield boost above 2.65 km (Dents du Midi 3257 m!)
    hi_snow = nt.nodes.new('ShaderNodeMapRange')
    hi_snow.inputs['From Min'].default_value = 2.60
    hi_snow.inputs['From Max'].default_value = 3.00
    nt.links.new(alt_true.outputs['Value'], hi_snow.inputs['Value'])
    hi_not_vert = nt.nodes.new('ShaderNodeMapRange')
    hi_not_vert.inputs['From Min'].default_value = 0.34
    hi_not_vert.inputs['From Max'].default_value = 0.50
    hi_not_vert.inputs['To Min'].default_value = 1.0
    hi_not_vert.inputs['To Max'].default_value = 0.0
    nt.links.new(slope_inv.outputs['Value'], hi_not_vert.inputs['Value'])
    hi_m = nt.nodes.new('ShaderNodeMath'); hi_m.operation = 'MULTIPLY'
    nt.links.new(hi_snow.outputs['Result'], hi_m.inputs[0])
    nt.links.new(hi_not_vert.outputs['Result'], hi_m.inputs[1])

    snow_mask = nt.nodes.new('ShaderNodeMath'); snow_mask.operation = 'MAXIMUM'
    nt.links.new(sm_patch.outputs['Value'], snow_mask.inputs[0])
    nt.links.new(hi_m.outputs['Value'], snow_mask.inputs[1])

    col_final = nt.nodes.new('ShaderNodeMix')
    col_final.data_type = 'RGBA'
    col_final.inputs['B'].default_value = (0.82, 0.84, 0.88, 1.0)
    nt.links.new(snow_mask.outputs['Value'], col_final.inputs['Factor'])
    nt.links.new(col_rock.outputs['Result'], col_final.inputs['A'])
    nt.links.new(col_final.outputs['Result'], bsdf.inputs['Base Color'])

    # Chained bump: optional 16-bit high-pass LiDAR relief -> stratified limestone ledges
    bump_cliff = nt.nodes.new('ShaderNodeBump')
    bump_cliff.inputs['Strength'].default_value = 0.95
    bump_cliff.inputs['Distance'].default_value = 0.032 if not is_far else 0.055
    bump_w = nt.nodes.new('ShaderNodeMath'); bump_w.operation = 'MULTIPLY'
    nt.links.new(rock_mix.outputs['Result'], bump_w.inputs[0])
    nt.links.new(cliff_slope.outputs['Result'], bump_w.inputs[1])
    nt.links.new(bump_w.outputs['Value'], bump_cliff.inputs['Height'])

    if detail_path:
        img_det = bpy.data.images.load(detail_path)
        img_det.colorspace_settings.name = 'Non-Color'
        tex_det = nt.nodes.new('ShaderNodeTexImage')
        tex_det.image = img_det
        nt.links.new(uv.outputs['UV'], tex_det.inputs['Vector'])
        bump_dem = nt.nodes.new('ShaderNodeBump')
        bump_dem.inputs['Strength'].default_value = 1.0
        bump_dem.inputs['Distance'].default_value = 0.090
        nt.links.new(tex_det.outputs['Color'], bump_dem.inputs['Height'])
        nt.links.new(bump_dem.outputs['Normal'], bump_cliff.inputs['Normal'])

    nt.links.new(bump_cliff.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def setup_golden_hour(scene):
    for o in list(bpy.data.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o, do_unlink=True)
    mx = max(SUN_E)
    ldata = bpy.data.lights.new('Sun', type='SUN')
    ldata.energy = mx
    ldata.color = (SUN_E[0] / mx, SUN_E[1] / mx, SUN_E[2] / mx)
    ldata.angle = math.radians(0.65)
    lobj = bpy.data.objects.new('Sun', ldata)
    bpy.context.scene.collection.objects.link(lobj)

    az, el = math.radians(SUN_AZ), math.radians(SUN_EL)
    sx = math.sin(az) * math.cos(el)
    sy = math.cos(az) * math.cos(el)
    sz = math.sin(el)
    lobj.rotation_euler = mathutils.Vector((sx, sy, sz)).to_track_quat('Z', 'Y').to_euler()

    world = scene.world or bpy.data.worlds.new('World')
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Color'].default_value = (*SKY_COL, 1.0)
    bg.inputs['Strength'].default_value = SKY_STRENGTH
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])


def setup_camera(scene, info):
    P = info['pano']
    ox, oy, oz = P['origin']
    cdata = bpy.data.cameras.new('PanoCam')
    cdata.type = 'PANO'
    cdata.panorama_type = 'EQUIRECTANGULAR'
    cdata.longitude_min = math.radians(P['az_min'] - 180.0)
    cdata.longitude_max = math.radians(P['az_max'] - 180.0)
    cdata.latitude_min = math.radians(P['el_min'])
    cdata.latitude_max = math.radians(P['el_max'])
    cdata.clip_start = 0.05
    cdata.clip_end = 180.0

    cobj = bpy.data.objects.new('PanoCam', cdata)
    cobj.location = (ox * SCALE, -oz * SCALE, oy * SCALE)
    cobj.rotation_euler = (math.pi / 2.0, 0.0, math.pi)
    bpy.context.scene.collection.objects.link(cobj)
    scene.camera = cobj
    return cobj


def render_pass(scene, tag):
    exr = os.path.join(ALPS_DIR, f'{tag}.exr')
    npy = os.path.join(ALPS_DIR, f'{tag}.npy')
    scene.render.resolution_x = PANO_W
    scene.render.resolution_y = PANO_H
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.cycles.samples = SAMPLES
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 1
    scene.cycles.transmission_bounces = 0
    scene.cycles.volume_bounces = 0
    scene.view_settings.view_transform = 'Raw'
    scene.render.image_settings.file_format = 'OPEN_EXR'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '16'
    scene.render.filepath = exr
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"  Rendered {tag} ({PANO_W}x{PANO_H}, {SAMPLES} spp) in {time.time() - t0:.1f}s")

    img = bpy.data.images.load(exr)
    px = np.array(img.pixels[:], dtype=np.float32).reshape(PANO_H, PANO_W, 4)
    bpy.data.images.remove(img)
    np.save(npy, px[::-1].astype(np.float16))
    os.remove(exr)


def main():
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    enable_metal(scene)

    info = json.load(open(os.path.join(ALPS_DIR, 'alps_build.json')))
    grids = json.load(open(os.path.join(RAW, 'build', 'grids.json')))
    F = grids['far']
    EARTH_K = info['earthK']
    LAKE = info['lake']

    far_h_curv = np.fromfile(os.path.join(RAW, 'build', 'far_h.f32'), np.float32).reshape(F['n'], F['n'])
    xs = F['x0'] + F['res'] * np.arange(F['n'], dtype=np.float32)
    zs = F['z0'] + F['res'] * np.arange(F['n'], dtype=np.float32)
    X, Z = np.meshgrid(xs, zs)
    far_h = np.where(far_h_curv > LAKE - 10.0, far_h_curv + EARTH_K * (X * X + Z * Z), LAKE).astype(np.float32)

    mid_dtm = np.load(os.path.join(ALPS_DIR, 'mid_dtm.npy'))
    mid_can = np.load(os.path.join(ALPS_DIR, 'mid_canopy.npy'))

    P = info['pano']
    tree_coll = create_conifer_prototypes()
    mat_mid = build_alpine_material(
        'AlpsMid',
        os.path.join(ALPS_DIR, 'mid_ortho.png'),
        os.path.join(ALPS_DIR, 'mid_detail.png'),
        os.path.join(ALPS_DIR, 'mid_concav.png'),
        is_far=False,
    )
    mat_far = build_alpine_material(
        'AlpsFar',
        os.path.join(ALPS_DIR, 'far_ortho.png'),
        is_far=True,
    )

    # Layer 1: Front shoreline & foothills (r in [10.0 km, 19.2 km]) with dense 3D conifer forest!
    front = build_polar_terrain('Alps_Front', mid_dtm, mid_can, far_h, F, info,
                                P['r_min'] - 200.0, P['r_split'] + P['r_overlap'] * 0.5,
                                n_az=1100, n_r=300, use_mid_uv=True, is_front=True)
    front.data.materials.append(mat_mid)
    add_forest_geonodes(front, tree_coll, min_dist=0.024, density=1200.0)

    # Layer 2A: Back mid-Alps peaks (r in [17.2 km, 32.5 km]) with denser 3D conifer forest on Rochers de Naye & Grammont!
    back_mid = build_polar_terrain('Alps_BackMid', mid_dtm, mid_can, far_h, F, info,
                                   P['r_split'] - P['r_overlap'], 32500.0,
                                   n_az=1100, n_r=360, use_mid_uv=True)
    back_mid.data.materials.append(mat_mid)
    add_forest_geonodes(back_mid, tree_coll, min_dist=0.026, density=1150.0)

    # Layer 2B: Distant high Alpine ring (r in [31.5 km, 65.0 km]: Dents du Midi 3257 m, Grand Muveran, Valais!)
    back_far = build_polar_terrain('Alps_BackFar', mid_dtm, mid_can, far_h, F, info,
                                   31500.0, 64800.0,
                                   n_az=720, n_r=220, use_mid_uv=False)
    back_far.data.materials.append(mat_far)

    setup_golden_hour(scene)
    setup_camera(scene, info)

    print("=== Rendering 2-layer 8192x640 Golden Hour Alps Giga-Panorama ===")
    # Pass 1: Front foothills ONLY (Back stays active for shadow rays via visible_camera=False!)
    front.visible_camera = True
    back_mid.visible_camera = False
    back_far.visible_camera = False
    render_pass(scene, 'alps_front')

    # Pass 2: Back Alpine peaks ONLY (Front stays active for shadow rays via visible_camera=False!)
    front.visible_camera = False
    back_mid.visible_camera = True
    back_far.visible_camera = True
    render_pass(scene, 'alps_back')

    print(f"Blender Cycles full-Alps bake COMPLETE in {time.time() - t0:.1f}s!")


if __name__ == '__main__':
    main()
