// Grass layer (Wave 5, photoreal): real 3D grass blades, wild flowers and hedges near the camera.
// Owner: grass agent.
//
// Data (pipeline/grass/build_mask.py → public/data/grass/, ≈ 0.48 MB, fetched after `ready`):
//   tiles.bin.gz  which 4 m tiles have grass, how dense and how long (8 m) it is. Where exactly: the outlines of the lawns, painted
//                 round the camera by the terrain layer (terrain/cover.js), less the streets
//   hedges.bin.gz low narrow green canopy from the LiDAR (swissSURFACE3D − swissALTI3D), as segments
// Rendering (4 draw calls, no shadow casting):
//   near  every 4 m tile within NEAR_R of the camera that has grass: the full patch (1400 blades)
//   far   tiles out to FAR_R: the first FAR_FRACTION of the same patch (a Halton prefix, evenly spread)
//   plants of the beds within PLANT_R: the same with fewer leaves (gardens.bin.gz: measured; elsewhere shrubs, format.js shrubsOf)
//   hedges segments within HEDGE_R: one instanced unit hedge, lumpy core + alpha-cut leaf cards (hedge.js)
// Tiles are recycled every frame: instance attributes hold only the tile origins (CPU frustum + mask
// culling); blades are built in the vertex shader (see material.js). Nothing is drawn when the camera
// is more than MAX_CAM_AGL above the ground, so the flyover never pays for it.
import { assets } from '../../core/assets.js';
import {
  GRASS_META, TILE, NEAR_R, FAR_R, FAR_FRACTION, MAX_CAM_AGL,
  parseMask, createTileIndex, selectTiles, bladeLayout, parseHedges, parsePlants, shrubsOf, shrubKey, parseBushes, parseBare, BUSHES,
} from './format.js';
import { makeGrassMaterial } from './material.js';
import { groundWindow } from './ground.js';
import { halfView, pickInView, stale } from './pick.js';
import { inRing, tileOf } from '../terrain/cover.js';
import { bedPlants, slabPlants } from '../props/museum-square.js';      // (w30) the planted slabs of the museums' square, the beds round its young trees
import { lowsPlants } from '../hero-palud/arcades-plan.js';  // (w30) shrubs on the roof terraces of the two low houses beside it
import { gardenBushes, gardenFlowers, gardenHedges } from '../props/casino-garden.js';      // (w29) before the Casino de Montbenon: a hedge with windows, yews, low flowers
import { domeRecords } from '../hero-lakeside/olympic-green.js';      // (w19) the yews of the Olympic park, wider than the file of the hedges holds
import { hedgeGeometry, makeHedgeMaterial, makeHedgeDepthMaterial } from './hedge.js';
import { RIDE_CASCADES, SHADOW_NEAR_LAYER } from '../sky/math.js';
import { castUpTo } from '../sky/casters.js';
import { loadPbrSet } from '../../core/pbr.js';

const BLADES = 1400;          // per 4 m tile (88 / m²) in the near ring
const MAX_NEAR = 200;         // tiles
const MAX_FAR = 1400;
const HEDGE_R = 160;          // m
const MAX_HEDGES = 3000;
const HEDGE_SHADOW_R = 70;    // m: hedges this close cast into the near sun cascades (c0 ±28 m, c1 ±140 m)
const HEDGE_CELL = 40;        // m, spatial hash for hedge selection
const PLANT_CARDS = 72;       // leaves of a box hedge, a rose or a shrub of a bed (hedge: 560)
const PLANT_RINGS = 5;         // of its body: it is a metre or two long
const PLANT_R = 50, PLANT_SHADOW_R = 22, MAX_PLANTS = 900;
// (w19) the bushes and banks of the whole city (bushes.bin.gz): leaves near the camera, a light body with a few big leaf cards further off
const BUSH_R = 42, BUSH_SHADOW_R = 26, MAX_BUSHES = 700, BUSH_CARDS = 150, BUSH_LEAF = [0.46, 0.72];
const BUSH_FAR_R = 190, MAX_FAR_BUSHES = 4000, FAR_CARDS = 12, FAR_LEAF = [1.5, 2.3];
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
      uGround: { value: dummy }, uGroundWin: { value: new THREE.Vector3() },
      uDens: { value: dummy }, uLen: { value: dummy }, uMask: { value: new THREE.Vector4(0, 0, 1, 1) },
      uLenMax: { value: 0.6 },
      uCovCol: { value: dummy }, uCovWin: { value: new THREE.Vector4(0, 0, 1, 0) },
      uOrtho0: { value: dummy }, uOrtho1: { value: dummy }, uOrtho2: { value: dummy }, uOrtho3: { value: dummy },
      uRect0: { value: new THREE.Vector4(0, 0, 1, 1) }, uRect1: { value: new THREE.Vector4(0, 0, 1, 1) },
      uRect2: { value: new THREE.Vector4(0, 0, 1, 1) }, uRect3: { value: new THREE.Vector4(0, 0, 1, 1) },
      uSplit: { value: new THREE.Vector2() }, uHasOrtho: { value: 0 },
      uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.8, -0.6).normalize() }, uWindStrength: { value: 0.35 },
      uPixAng: { value: 0.001 }, uBike: { value: new THREE.Vector4(0, -1e4, 0, 0) },
      uLawnMean: { value: new THREE.Vector3(0.127, 0.161, 0.034) },
      uDebug: { value: Number(typeof location !== 'undefined' && new URLSearchParams(location.search).get('grassdebug')) || 0 },
    };

    let mask = null, index = null, under = null, near = null, far = null, hedge = null, plants = null, bushes = null, farBushes = null, bare = new Set();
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
        const [mbuf, hbuf, gbuf, bbuf] = await Promise.all([
          assets.loadBinary(`grass/${meta.tiles.mask}`, { priority: 'low' }),
          meta.hedges ? assets.loadBinary(`grass/${meta.hedges}`, { priority: 'low' }).catch(() => null) : null,
          meta.gardens ? assets.loadBinary(`grass/${meta.gardens}`, { priority: 'low' }).catch(() => null) : null,
          assets.loadBinary(BUSHES, { priority: 'low' }).catch(() => null),
        ]);
        if (disposed) return;
        stats.bytes = (meta.tiles.bytes ?? 0) + (meta.bytes?.hedges ?? 0);
        mask = parseMask(new Uint8Array(mbuf), meta.tiles);
        index = createTileIndex(mask, TILE);
        build(meta, hbuf, gbuf, bbuf);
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

    function build(meta, hbuf, gbuf, bbuf) {
      // mask textures (values expanded to full range)
      const d8 = new Uint8Array(mask.density.length);
      for (let k = 0; k < d8.length; k++) d8[k] = mask.density[k] * 85;
      const l8 = new Uint8Array(mask.length.length);
      for (let k = 0; k < l8.length; k++) l8[k] = mask.length[k] * 36;
      u.uDens.value = dataTex(d8, mask.cols, mask.rows, THREE.RedFormat, THREE.UnsignedByteType, THREE.NearestFilter);
      u.uLen.value = dataTex(l8, mask.lcols, mask.lrows, THREE.RedFormat, THREE.UnsignedByteType, THREE.LinearFilter);
      u.uMask.value.set(mask.x0, mask.z0, mask.cols * mask.res, mask.rows * mask.res);
      u.uLenMax.value = mask.lengthMax;
      // the ground round the camera (exact terrain triangles in the shader)
      under = groundWindow(heightfield);
      u.uGround.value = dataTex(under.data, under.width, under.height, THREE.RGBAFormat, THREE.FloatType, THREE.NearestFilter);

      // the outlines of the lawns, painted round the camera by the terrain layer: the same uniform objects
      const ground = ctx.layers?.terrain?.ground;
      if (ground?.uCovWin) { u.uCovCol = ground.uCovCol; u.uCovWin = ground.uCovWin; }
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

      const hu = { uTime: u.uTime, uLeaf: { value: dummy }, uHasLeaf: { value: 0 } };
      const hedgeMat = makeHedgeMaterial(THREE, hu), hedgeDepth = makeHedgeDepthMaterial(THREE, hu);
      // leaf cards: the trees layer's CC0 leaf atlas (shared texture, already requested by the trees)
      loadPbrSet(ctx, 'trees-foliage').then((set) => {
        if (disposed || !set?.maps?.map) return;
        hu.uLeaf.value = set.maps.map; hu.uHasLeaf.value = 1;
      }).catch(() => {});
      // hedges, and the smaller plants of the beds (fewer leaves, seen less far)
      const kindOf = (name, cards, reach, shadowReach, most, rings, size, caps) => {
        const g = hedgeGeometry(THREE, cards, rings, size, caps);
        const seg = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
        const dim = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
        seg.setUsage(THREE.DynamicDrawUsage); dim.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aSeg', seg); g.setAttribute('aDim', dim);
        g.instanceCount = 0;
        const m = new THREE.Mesh(g, hedgeMat);
        const set = { geo: g, mesh: m, seg, dim, reach, shadowReach, most, from: 0, data: [], grid: new Map(), last: null, nShadow: 0 };
        m.name = name;
        m.frustumCulled = false;
        m.receiveShadow = !!ctx.quality?.shadows;
        // shadows: near cascades only (SHADOW_NEAR_LAYER, once the sky enables it on the camera), nearest instances only
        m.castShadow = !!ctx.quality?.shadows && shadowReach > 0;
        m.customDepthMaterial = hedgeDepth;
        let full = 0;
        m.onBeforeShadow = (r, o, cam, sc, geo) => { full = geo.instanceCount; geo.instanceCount = Math.min(full, set.nShadow); };
        m.onAfterShadow = (r, o, cam, sc, geo) => { geo.instanceCount = full; };
        if (shadowReach < RIDE_CASCADES[0]) castUpTo(ctx, m, 0);       // these stand in the finest map while riding
        root.add(m);
        return set;
      };
      if (hbuf) add(hedge = kindOf('grass:hedges', undefined, HEDGE_R, HEDGE_SHADOW_R, MAX_HEDGES), [...parseHedges(new Uint8Array(hbuf)), ...domeRecords(), ...gardenHedges()]);
      plants = kindOf('grass:plants', PLANT_CARDS, PLANT_R, PLANT_SHADOW_R, MAX_PLANTS, PLANT_RINGS);
      if (bbuf) {
        bushes = kindOf('grass:bushes', BUSH_CARDS, BUSH_R, BUSH_SHADOW_R, MAX_BUSHES, PLANT_RINGS, BUSH_LEAF, 0.04);
        add(bushes, [...parseBushes(new Uint8Array(bbuf)), ...gardenBushes()]);
        bare = parseBare(new Uint8Array(bbuf));
        farBushes = kindOf('grass:bushes-far', FAR_CARDS, BUSH_FAR_R, 0, MAX_FAR_BUSHES, 0, FAR_LEAF, 0.04);
        Object.assign(farBushes, { from: BUSH_R, data: bushes.data, grid: bushes.grid });
      }
      if (gbuf) add(plants, [...parsePlants(new Uint8Array(gbuf)), ...gardenFlowers(), ...slabPlants((x, z) => heightfield.getHeight(x, z)), ...bedPlants((x, z) => heightfield.getHeight(x, z)), ...lowsPlants()]);
    }

    const cellOf = (s) => `${Math.floor((s.x0 + s.x1) / 2 / HEDGE_CELL)},${Math.floor((s.z0 + s.z1) / 2 / HEDGE_CELL)}`;
    function add(set, list) {
      for (const s of list) {
        s.y0 = s.base?.[0] ?? heightfield.getHeight(s.x0, s.z0);      // (base: it hangs over an opening, or grows on something)
        s.y1 = s.base?.[1] ?? heightfield.getHeight(s.x1, s.z1);
        if (set === bushes) {
          // on a bank it stands on the ground of its lower side, and reaches as high as it was measured (from the ground under its middle)
          const l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1, nx = -(s.z1 - s.z0) / l * s.width * 0.42, nz = (s.x1 - s.x0) / l * s.width * 0.42;
          const low = (x, z) => Math.min(heightfield.getHeight(x + nx, z + nz), heightfield.getHeight(x - nx, z - nz));
          const a = Math.max(s.y0 - 1.6, Math.min(s.y0, low(s.x0, s.z0))), b = Math.max(s.y1 - 1.6, Math.min(s.y1, low(s.x1, s.z1)));
          s.height += (s.y0 - a + s.y1 - b) / 2; s.y0 = a; s.y1 = b;
        }
        const key = cellOf(s);
        let cell = set.grid.get(key);
        if (!cell) set.grid.set(key, (cell = []));
        cell.push(set.data.push(s) - 1);
      }
      set.last = null;
    }

    // shrubs of the planted beds: per square of the ground cover, one square per frame, when the camera comes near
    const planted = new Set();
    function plantBeds(c, cam) {
      const ground = c.layers?.terrain?.groundClasses?.cover;
      if (!ground || !plants) return;
      for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const t = tileOf(cam.x + dx * PLANT_R, cam.z + dz * PLANT_R);
        if (t < 0 || planted.has(t)) continue;
        planted.add(t);
        const near = (set, x, z, r) => {
          for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of set?.grid.get(`${Math.floor(x / HEDGE_CELL) + i},${Math.floor(z / HEDGE_CELL) + j}`) ?? []) {
            const s = set.data[k], ex = s.x1 - s.x0, ez = s.z1 - s.z0, f = Math.max(0, Math.min(1, ((x - s.x0) * ex + (z - s.z0) * ez) / (ex * ex + ez * ez || 1)));
            if (Math.hypot(x - s.x0 - f * ex, z - s.z0 - f * ez) < s.width / 2 + r) return true;
          }
          return false;
        };
        add(plants, shrubsOf(ground.cover.tiles.get(t) ?? [], inRing, (x, z) => bare.has(shrubKey(x, z)) || near(hedge, x, z, 0.35) || near(plants, x, z, 0.8) || near(bushes, x, z, 0.4)));
        return;
      }
    }

    // ---- per frame
    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
    const camPos = new THREE.Vector3();
    const inFrustum = (x0, y0, z0, x1, y1, z1) => {
      box.min.set(x0, y0, z0); box.max.set(x1, y1, z1);
      return frustum.intersectsBox(box);
    };
    let blockKey = '', half = Math.PI;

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

    const dir = new THREE.Vector3();
    function updateHedges(cam, set) {
      if (!set) return;
      const move = set.reach < 60 ? 4 : 10;
      if (!stale(set.last, cam.x, cam.z, dir.x, dir.z, half, move)) return;
      const view = set.last = { x: cam.x, z: cam.z, dx: dir.x, dz: dir.z, half };
      const r = Math.ceil(set.reach / HEDGE_CELL);
      const ci = Math.floor(cam.x / HEDGE_CELL), cj = Math.floor(cam.z / HEDGE_CELL);
      const S = set.seg.array, D = set.dim.array, near = [];
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) for (const k of set.grid.get(`${i},${j}`) ?? []) {
        const s = set.data[k], x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, d = Math.hypot(x - cam.x, z - cam.z);
        if (d <= set.reach && d > set.from) near.push({ d, x, z, r: Math.hypot(s.x1 - s.x0, s.z1 - s.z0) / 2 + s.width, s });
      }
      const { list, shadow } = pickInView(near, view, { cast: set.shadowReach, move, most: set.most });
      let n = 0;
      for (const { s } of list) {
        S.set([s.x0, s.z0, s.x1, s.z1], n * 4);
        D.set([s.height, s.kind ? -10 * s.kind - s.width : s.width, s.y0, s.y1], n * 4);
        n++;
      }
      set.nShadow = shadow;
      set.geo.instanceCount = n;
      set.seg.clearUpdateRanges(); set.dim.clearUpdateRanges();
      set.seg.needsUpdate = set.dim.needsUpdate = true;
      set.seg.addUpdateRange(0, n * 4); set.dim.addUpdateRange(0, n * 4);
      return n;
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
        if (under.follow(cx, cz)) { u.uGround.value.needsUpdate = true; u.uGroundWin.value.set(under.x0, under.z0, under.res); }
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
        plantBeds(c, camXYZ);
        cam.getWorldDirection(dir); half = halfView(cam.fov || 60, cam.aspect || 1.8, dir.y); dir.y = 0; dir.normalize();
        for (const set of [hedge, plants, bushes, farBushes]) if (set && c.camera.layers.isEnabled(SHADOW_NEAR_LAYER)) set.mesh.layers.set(SHADOW_NEAR_LAYER);
        stats.hedges = updateHedges(camXYZ, hedge) ?? stats.hedges; stats.plants = updateHedges(camXYZ, plants) ?? stats.plants;
        stats.bushes = updateHedges(camXYZ, bushes) ?? stats.bushes; stats.farBushes = updateHedges(camXYZ, farBushes) ?? stats.farBushes;
        stats.hedgeShadow = hedge?.nShadow ?? 0;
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
