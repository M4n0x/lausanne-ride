// Grass layer (Wave 5, photoreal): real 3D grass blades, wild flowers and hedges near the camera.
// Owner: grass agent.
//
// Data (pipeline/grass/build_mask.py → public/data/grass/, ≈ 0.48 MB, fetched after `ready`):
//   mask.bin.gz   where grass grows (1 m) and how long it is (2 m): photo greenness × LiDAR canopy height
//                 × OSM land use, minus roads, squares, buildings, water, docks, pitches and pools
//   hedges.bin.gz low narrow green canopy from the LiDAR (swissSURFACE3D − swissALTI3D), as segments
// Rendering (3 draw calls, no shadow casting):
//   near  every 4 m tile within NEAR_R of the camera that has grass: the full patch (1400 blades)
//   far   tiles out to FAR_R: the first FAR_FRACTION of the same patch (a Halton prefix, evenly spread)
//   hedges segments within HEDGE_R: one instanced unit hedge, lumpy core + alpha-cut leaf cards (hedge.js)
// Tiles are recycled every frame: instance attributes hold only the tile origins (CPU frustum + mask
// culling); blades are built in the vertex shader (see material.js). Nothing is drawn when the camera
// is more than MAX_CAM_AGL above the ground, so the flyover never pays for it.
import { assets } from '../../core/assets.js';
import {
  GRASS_META, TILE, NEAR_R, FAR_R, FAR_FRACTION, MAX_CAM_AGL,
  parseMask, createTileIndex, selectTiles, bladeLayout, parseHedges,
} from './format.js';
import { makeGrassMaterial } from './material.js';
import { hedgeGeometry, makeHedgeMaterial, makeHedgeDepthMaterial } from './hedge.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { loadPbrSet } from '../../core/pbr.js';

const BLADES = 1400;          // per 4 m tile (88 / m²) in the near ring
const MAX_NEAR = 200;         // tiles
const MAX_FAR = 1400;
const HEDGE_R = 160;          // m
const MAX_HEDGES = 3000;
const HEDGE_SHADOW_R = 70;    // m: hedges this close cast into the near sun cascades (c0 ±28 m, c1 ±140 m)
const HEDGE_CELL = 40;        // m, spatial hash for hedge selection
const VERTS = 7;              // per blade: 3 pairs + tip
const BLADE_LEVELS = [0, 0.35, 0.7];

function patchGeometry(THREE, count) {
  const layout = bladeLayout(count, TILE, 0x9e37);
  const nv = count * VERTS;
  const pos = new Float32Array(nv * 3), blade = new Float32Array(nv * 4), vert = new Float32Array(nv * 2);
  const idx = new Uint32Array(count * 15);
  for (let b = 0; b < count; b++) {
    for (let k = 0; k < VERTS; k++) {
      const v = b * VERTS + k;
      const side = k === 6 ? 0 : (k & 1 ? 1 : -1);
      const t = k === 6 ? 1 : BLADE_LEVELS[k >> 1];
      pos.set([layout[b * 4], t * 0.1, layout[b * 4 + 1]], v * 3);
      blade.set(layout.subarray(b * 4, b * 4 + 4), v * 4);
      vert.set([side, t], v * 2);
    }
    const o = b * VERTS;
    idx.set([o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6], b * 15);
  }
  return {
    position: new THREE.BufferAttribute(pos, 3),
    // three shades meshes without normals flat (FLAT_SHADED); the real normal comes from the shader
    normal: new THREE.BufferAttribute(new Float32Array(nv * 3), 3),
    aBlade: new THREE.BufferAttribute(blade, 4),
    aVert: new THREE.BufferAttribute(vert, 2),
    index: new THREE.BufferAttribute(idx, 1),
  };
}

function ringGeometry(THREE, shared, maxTiles, blades) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(shared.index);
  g.setAttribute('position', shared.position);
  g.setAttribute('normal', shared.normal);
  g.setAttribute('aBlade', shared.aBlade);
  g.setAttribute('aVert', shared.aVert);
  const tiles = new THREE.InstancedBufferAttribute(new Float32Array(maxTiles * 4), 4);
  tiles.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aTile', tiles);
  g.setDrawRange(0, blades * 15);
  g.instanceCount = 0;
  return g;
}

export default {
  name: 'grass',
  async load(ctx) {
    const { THREE, scene, heightfield } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:grass';
    scene.add(root);
    const stats = { state: 'waiting', bytes: 0, near: 0, far: 0, hedges: 0, blades: 0, loadMs: 0, selectMs: 0 };
    ctx.grass = stats;

    const dummy = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    dummy.needsUpdate = true;
    const u = {
      uHeight: { value: dummy }, uHf: { value: new THREE.Vector3() },
      uDens: { value: dummy }, uLen: { value: dummy }, uMask: { value: new THREE.Vector4(0, 0, 1, 1) },
      uLenMax: { value: 0.6 },
      uOrtho0: { value: dummy }, uOrtho1: { value: dummy }, uOrtho2: { value: dummy }, uOrtho3: { value: dummy },
      uRect0: { value: new THREE.Vector4(0, 0, 1, 1) }, uRect1: { value: new THREE.Vector4(0, 0, 1, 1) },
      uRect2: { value: new THREE.Vector4(0, 0, 1, 1) }, uRect3: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSplit: { value: new THREE.Vector2() }, uHasOrtho: { value: 0 },
      uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, -0.6).normalize() }, uWindStrength: { value: 0.35 },
      uPixAng: { value: 0.001 }, uBike: { value: new THREE.Vector4(0, -1e4, 0, 0) },
      uLawnMean: { value: new THREE.Vector3(0.127, 0.161, 0.034) },
      uDebug: { value: Number(typeof location !== 'undefined' && new URLSearchParams(location.search).get('grassdebug')) || 0 },
    };

    let mask = null, index = null, near = null, far = null, hedge = null, hedgeData = null, hedgeGrid = null;
    let started = false, disposed = false;
    const textures = [];

    async function start(c) {
      started = true;
      stats.state = 'loading';
      const t0 = performance.now();
      try {
        assets.loadJSON('materials/ground-grass/source.json').then((j) => {
          const m = j?.meanAlbedoLinear;
          if (Array.isArray(m) && m.length === 3) u.uLawnMean.value.fromArray(m);
        }).catch(() => {});
        const meta = await assets.loadJSON(GRASS_META);
        const [mbuf, hbuf] = await Promise.all([
          assets.loadBinary(`grass/${meta.mask}`, { priority: 'low' }),
          meta.hedges ? assets.loadBinary(`grass/${meta.hedges}`, { priority: 'low' }).catch(() => null) : null,
        ]);
        if (disposed) return;
        stats.bytes = (meta.bytes?.mask ?? 0) + (meta.bytes?.hedges ?? 0);
        mask = parseMask(new Uint8Array(mbuf), meta);
        index = createTileIndex(mask, TILE);
        build(meta, hbuf);
        stats.state = 'ready';
      } catch (err) {
        stats.state = 'failed';
        console.warn('[grass] data failed, no 3D grass', err);
        c.errors?.push?.(`grass: ${err.message}`);
      }
      stats.loadMs = Math.round(performance.now() - t0);
    }

    function dataTex(data, w, h, format, type, filter) {
      const t = new THREE.DataTexture(data, w, h, format, type);
      t.minFilter = t.magFilter = filter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      textures.push(t);
      return t;
    }

    function build(meta, hbuf) {
      // mask textures (values expanded to full range, filtered bilinearly in the shader)
      const d8 = new Uint8Array(mask.density.length);
      for (let k = 0; k < d8.length; k++) d8[k] = mask.density[k] * 85;
      const l8 = new Uint8Array(mask.length.length);
      for (let k = 0; k < l8.length; k++) l8[k] = mask.length[k] * 36;
      u.uDens.value = dataTex(d8, mask.cols, mask.rows, THREE.RedFormat, THREE.UnsignedByteType, THREE.LinearFilter);
      u.uLen.value = dataTex(l8, mask.lcols, mask.lrows, THREE.RedFormat, THREE.UnsignedByteType, THREE.LinearFilter);
      u.uMask.value.set(mask.x0, mask.z0, mask.cols * mask.res, mask.rows * mask.res);
      u.uLenMax.value = mask.lengthMax;
      // heightfield (exact terrain triangles in the shader)
      u.uHeight.value = dataTex(heightfield.data, heightfield.cols, heightfield.rows, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter);
      u.uHf.value.set(heightfield.x0, heightfield.z0, heightfield.res);

      const material = makeGrassMaterial(THREE, u);
      const shared = patchGeometry(THREE, BLADES);
      const mk = (geo, name, order) => {
        const m = new THREE.Mesh(geo, material);
        m.name = name;
        m.frustumCulled = false;
        m.receiveShadow = !!ctx.quality?.shadows;
        m.castShadow = false;
        m.renderOrder = order;
        root.add(m);
        return m;
      };
      near = { geo: ringGeometry(THREE, shared, MAX_NEAR, BLADES), max: MAX_NEAR };
      far = { geo: ringGeometry(THREE, shared, MAX_FAR, Math.round(BLADES * FAR_FRACTION)), max: MAX_FAR };
      near.mesh = mk(near.geo, 'grass:near', 0);
      far.mesh = mk(far.geo, 'grass:far', 0);

      if (hbuf) {
        hedgeData = parseHedges(new Uint8Array(hbuf));
        hedgeGrid = new Map();
        hedgeData.forEach((s, k) => {
          s.y0 = heightfield.getHeight(s.x0, s.z0);
          s.y1 = heightfield.getHeight(s.x1, s.z1);
          const key = `${Math.floor((s.x0 + s.x1) / 2 / HEDGE_CELL)},${Math.floor((s.z0 + s.z1) / 2 / HEDGE_CELL)}`;
          let list = hedgeGrid.get(key);
          if (!list) hedgeGrid.set(key, (list = []));
          list.push(k);
        });
        const g = hedgeGeometry(THREE);
        const seg = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HEDGES * 4), 4);
        const dim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HEDGES * 4), 4);
        seg.setUsage(THREE.DynamicDrawUsage); dim.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aSeg', seg); g.setAttribute('aDim', dim);
        g.instanceCount = 0;
        const hu = { uTime: u.uTime, uLeaf: { value: dummy }, uHasLeaf: { value: 0 } };
        const m = new THREE.Mesh(g, makeHedgeMaterial(THREE, hu));
        // leaf cards: the trees layer's CC0 leaf atlas (shared texture, already requested by the trees)
        loadPbrSet(ctx, 'trees-foliage').then((set) => {
          if (disposed || !set?.maps?.map) return;
          hu.uLeaf.value = set.maps.map; hu.uHasLeaf.value = 1;
        }).catch(() => {});
        m.name = 'grass:hedges';
        m.frustumCulled = false;
        m.receiveShadow = !!ctx.quality?.shadows;
        // shadows: near cascades only (SHADOW_NEAR_LAYER, once the sky enables it on the camera), nearest instances only
        m.castShadow = !!ctx.quality?.shadows;
        m.customDepthMaterial = makeHedgeDepthMaterial(THREE, hu);
        let full = 0;
        m.onBeforeShadow = (r, o, cam, sc, geo) => { full = geo.instanceCount; geo.instanceCount = Math.min(full, hedge.nShadow); };
        m.onAfterShadow = (r, o, cam, sc, geo) => { geo.instanceCount = full; };
        root.add(m);
        hedge = { geo: g, mesh: m, seg, dim, lastX: Infinity, lastZ: Infinity, nShadow: 0, pick: [] };
      }
    }

    // ---- per frame
    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
    const camPos = new THREE.Vector3();
    const inFrustum = (x0, y0, z0, x1, y1, z1) => {
      box.min.set(x0, y0, z0); box.max.set(x1, y1, z1);
      return frustum.intersectsBox(box);
    };
    let blockKey = '';

    function updateOrtho(c, cx, cz) {
      const im = c.layers?.terrain?.imagery;
      if (!im?.getChunkTexture) { u.uHasOrtho.value = 0; return; }
      const { cols, rows, size } = c.config.chunk;
      const xMin = c.config.bounds.xMin, zMin = c.config.bounds.zMin;
      const bx = Math.max(0, Math.min(cols - 2, Math.floor((cx - xMin) / size - 0.5)));
      const bz = Math.max(0, Math.min(rows - 2, Math.floor((cz - zMin) / size - 0.5)));
      const key = `${bx},${bz}`;
      if (key === blockKey) return;
      blockKey = key;
      [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([dx, dz], k) => {
        u[`uOrtho${k}`].value = im.getChunkTexture(bx + dx, bz + dz);
        const r = im.getChunkRect(bx + dx, bz + dz);
        u[`uRect${k}`].value.set(r.x0, r.z0, r.x1, r.z1);
      });
      u.uSplit.value.set(xMin + (bx + 1) * size, zMin + (bz + 1) * size);
      u.uHasOrtho.value = 1;
    }

    function updateHedges(cam) {
      if (!hedge) return;
      if (Math.hypot(cam.x - hedge.lastX, cam.z - hedge.lastZ) < 10) return;
      hedge.lastX = cam.x; hedge.lastZ = cam.z;
      // nearest first: the shadow pass draws only the first nShadow instances
      const pick = hedge.pick; pick.length = 0;
      const r = Math.ceil(HEDGE_R / HEDGE_CELL);
      const ci = Math.floor(cam.x / HEDGE_CELL), cj = Math.floor(cam.z / HEDGE_CELL);
      const S = hedge.seg.array, D = hedge.dim.array;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        const list = hedgeGrid.get(`${i},${j}`);
        if (!list) continue;
        for (const k of list) {
          const s = hedgeData[k];
          const d = Math.hypot((s.x0 + s.x1) / 2 - cam.x, (s.z0 + s.z1) / 2 - cam.z);
          if (d <= HEDGE_R) pick.push(d, k);
        }
      }
      const order = Array.from({ length: pick.length / 2 }, (_, q) => q).sort((a, b) => pick[a * 2] - pick[b * 2]);
      let n = 0;
      hedge.nShadow = 0;
      for (const q of order) {
        const s = hedgeData[pick[q * 2 + 1]];
        S.set([s.x0, s.z0, s.x1, s.z1], n * 4);
        D.set([s.height, s.width, s.y0, s.y1], n * 4);
        if (pick[q * 2] <= HEDGE_SHADOW_R) hedge.nShadow = n + 1;
        if (++n >= MAX_HEDGES) break;
      }
      hedge.geo.instanceCount = n;
      hedge.seg.needsUpdate = hedge.dim.needsUpdate = true;
      hedge.seg.addUpdateRange(0, n * 4); hedge.dim.addUpdateRange(0, n * 4);
      stats.hedges = n; stats.hedgeShadow = hedge.nShadow;
    }

    const inst = {
      root, stats, uniforms: u,
      enabled: true, // debug / perf A-B switch
      update(dt, c) {
        u.uTime.value = c.time ?? 0;
        if (!started) {
          if (c.state === 'loading') return;
          start(c);
          return;
        }
        if (!near) return;
        const cam = c.camera;
        cam.getWorldPosition(camPos);
        const cx = camPos.x, cy = camPos.y, cz = camPos.z;
        const gy = heightfield.getHeight(cx, cz);
        const hidden = !inst.enabled || !Number.isFinite(gy) || cy - gy > MAX_CAM_AGL;
        root.visible = !hidden;
        if (hidden) { near.geo.instanceCount = far.geo.instanceCount = 0; return; }
        updateOrtho(c, cx, cz);
        const p = c.player?.state;
        if (p) u.uBike.value.set(p.x, p.y, p.z, p.speed ?? 0);
        const h = c.renderer?.domElement?.height || 1080;
        u.uPixAng.value = (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov || 60) / 2)) / h;
        // wind: slow gusting strength
        const t = u.uTime.value;
        u.uWindStrength.value = 0.32 + 0.12 * Math.sin(t * 0.21) + 0.06 * Math.sin(t * 0.67 + 1.3);

        const t0 = performance.now();
        pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        frustum.setFromProjectionMatrix(pv, THREE.WebGLCoordinateSystem, c.renderer?.capabilities?.reversedDepthBuffer);
        const camXYZ = { x: cx, y: cy, z: cz };
        const res = selectTiles(index, camXYZ, gy, (x, z) => heightfield.getHeight(x, z), inFrustum,
          near.geo.attributes.aTile.array, far.geo.attributes.aTile.array, near.max, far.max);
        near.geo.instanceCount = res.nNear;
        far.geo.instanceCount = res.nFar;
        for (const [ring, n] of [[near, res.nNear], [far, res.nFar]]) {
          const a = ring.geo.attributes.aTile;
          a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true;
        }
        if (hedge && c.camera.layers.isEnabled(SHADOW_NEAR_LAYER)) hedge.mesh.layers.set(SHADOW_NEAR_LAYER);
        updateHedges(camXYZ);
        stats.near = res.nNear; stats.far = res.nFar;
        stats.blades = res.nNear * BLADES + res.nFar * Math.round(BLADES * FAR_FRACTION);
        stats.selectMs = Math.round((performance.now() - t0) * 100) / 100;
      },
      dispose() {
        disposed = true;
        scene.remove(root);
        root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
        for (const t of textures) t.dispose();
        dummy.dispose();
        if (ctx.grass === stats) ctx.grass = null;
      },
    };
    return inst;
  },
};
