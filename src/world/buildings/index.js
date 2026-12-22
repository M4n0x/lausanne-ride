// Buildings layer — swissBUILDINGS3D 3.0 (LOD2) merged per 250 m chunk.
// Data: public/data/buildings/buildings.bin.gz (pipeline/buildings/, see README there):
//   meshopt-compressed, u16-quantized positions + u8 sRGB colour/info per vertex, one mesh per chunk,
//   all sharing ONE material; merged at runtime into 2×2-chunk groups (see GROUP). Flat shading from screen-space derivatives,
//   so no normals are stored and back faces (roof overhangs seen from below) still light correctly.
// Per-vertex info byte = kind << 6 | seed:  kind 0 roof, 1 wall with windows, 2 plain wall, 3 sandstone
// (cathedral, Château Saint-Maire, other historic stone — no modern windows, masonry courses instead).
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadMaybeGz } from './load.js';
import { SHADOW_LAYER } from '../sky/math.js';

const FILE = 'buildings/buildings.bin.gz';

function parseHeader(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CMB1') throw new Error(`buildings: bad magic ${magic}`);
  const len = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
  return { header, blobOffset: 8 + len };
}

function createMaterial(THREE) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    flatShading: true,
    side: THREE.DoubleSide, // roof overhangs are single surfaces; keep them visible from below
  });
  // The pipeline winds every triangle outward (CCW = front): render only back faces into the shadow
  // map so lit facades never shadow themselves (no acne), while buildings still cast full shadows.
  mat.shadowSide = THREE.BackSide;
  mat.name = 'buildings';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aCol;
attribute float aU;
varying vec4 vBCol;
varying vec3 vBWorld;
varying float vBU;`)
      // No normal attribute (flat shading uses screen-space derivatives); give the shadow normal-bias
      // a defined direction instead of normalize(vec3(0)) = NaN (diagonal shadow artifacts).
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBCol = aCol;
vBU = aU * 0.01;
vBWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vBCol;
varying vec3 vBWorld;
varying float vBU;
float bHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// anti-aliased box mask: 1 inside [-h, h] on a fract() coordinate centred at 0
float bBox(float d, float h, float w) { return 1.0 - smoothstep(h - w, h + w, abs(d)); }
// Window rhythm on a wall coordinate (u along the wall, v = world height). Returns (glass, sill band, lit).
// Derivatives are taken here unconditionally (called outside any branch).
vec3 bWindows(float u, float v, float seed) {
  float period = 2.8 + fract(seed * 0.371) * 1.4;
  float fh = 2.95 + fract(seed * 0.613) * 0.45;
  float ww = 0.22 + fract(seed * 0.457) * 0.12;   // half-width as a fraction of the bay
  float wh = 0.22 + fract(seed * 0.291) * 0.08;   // half-height as a fraction of the floor
  float cu = u / period;   // u = 0 at the facade edge: first window half a bay in
  float cv = v / fh + fract(seed * 0.83);
  vec2 fw = fwidth(vec2(cu, cv));
  float fade = 1.0 - smoothstep(0.12, 0.35, max(fw.x, fw.y));
  float m = bBox(fract(cu) - 0.5, ww, fw.x) * bBox(fract(cv) - 0.55, wh, fw.y);
  float band = bBox(fract(cv) - 0.27, 0.02, fw.y) * fade;
  float lit = step(0.86, bHash(floor(vec2(cu, cv)) + seed * 1.37));
  return vec3(mix(4.0 * ww * wh * 0.7, m, fade), band, lit * m * fade);
}
// Sandstone courses (~0.45 m) with staggered blocks. Returns albedo multiplier.
float bStone(float u, float v) {
  float row = floor(v / 0.45);
  float col = floor(u / 0.95 + 0.5 * mod(row, 2.0));
  float h = bHash(vec2(row, col));
  vec2 fw = fwidth(vec2(u / 0.95, v / 0.45));
  float fade = 1.0 - smoothstep(0.25, 0.6, max(fw.x, fw.y));
  float joint = (1.0 - bBox(fract(v / 0.45) - 0.5, 0.45, fw.y)) * 0.10 * fade;
  return (0.95 + 0.09 * h * fade) * (1.0 - joint);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float bInfo = floor(vBCol.a * 255.0 + 0.5);
float bKind = floor(bInfo / 64.0 + 0.01);
float bSeed = bInfo - bKind * 64.0;
vec3 bAlbedo = pow(vBCol.rgb, vec3(2.2));
vec3 bN = normalize(cross(dFdx(vBWorld), dFdy(vBWorld)));
// vBU = metres along the wall plane (precomputed per facade in the pipeline: exact, no shimmer)
vec3 bWin = bWindows(vBU, vBWorld.y, bSeed);
float bSt = bStone(vBU, vBWorld.y);
float bIsWall = 1.0 - smoothstep(0.3, 0.4, abs(bN.y));
float bGlass = 0.0;
if (bKind > 0.5 && bKind < 1.5) {
  bGlass = bWin.x * bIsWall * 0.75;
  vec3 glass = mix(vec3(0.07, 0.08, 0.095), vec3(0.20, 0.18, 0.15), bWin.z);
  bAlbedo *= 1.0 - 0.07 * bWin.y * bIsWall;
  bAlbedo = mix(bAlbedo, glass, bGlass);
} else if (bKind > 2.5) {
  bAlbedo *= mix(1.0, bSt, bIsWall);
}
// roofs: faint tile/gravel grain so large roofs are not flat colour
float bG = bHash(floor(vBWorld.xz * 1.7));
vec2 bFw = fwidth(vBWorld.xz * 1.7);
if (bKind < 0.5) bAlbedo *= 1.0 + (bG - 0.5) * 0.08 * (1.0 - smoothstep(0.3, 0.8, max(bFw.x, bFw.y)));
diffuseColor.rgb *= bAlbedo;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.25, bGlass);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// eaves / passage ceilings only see the dark ground hemisphere: fake a little bounce light
totalEmissiveRadiance += bAlbedo * 0.07 * smoothstep(0.2, 0.9, -bN.y);`);
  };
  mat.customProgramCacheKey = () => 'buildings-v4';
  return mat;
}

// ------------------------------------------------------------------ render cost (perf)
// Chunks are merged into GROUP × GROUP super-chunks (100 → ~30 draw calls, same for the shadow pass).
// Positions stay u16 (re-quantised to the group origin; a chunk that doesn't fit keeps its own mesh).
// Each group has three index buffers over the same vertex buffers:
//   full    every triangle (near)
//   far     triangles ≥ FAR_AREA m² (beyond FAR_DIST the dropped ones are < 1 px at 1080p)
//   shadow  triangles ≥ SHADOW_AREA m² (SHADOW_FAR_AREA for far groups) — the shadow-only proxy used while the sun's shadow box is the
//           big aerial one (half-size > PROXY_MIN_HALF, texel ≥ 0.7 m). Proxies live on SHADOW_LAYER: the main camera never draws them.
const GROUP = 2;
const FAR_DIST = 900;
const FAR_AREA = 1.0;
const SHADOW_AREA = 2.0;
const SHADOW_FAR_AREA = 16.0; // proxies of groups beyond SHADOW_FAR_DIST (shadow detail < 2 px there)
const SHADOW_FAR_DIST = 1600;
const PROXY_MIN_HALF = 700; // m, sun shadow box half-size from which the proxies replace the casters
const HYST = 1.08;

function triAreas(pos, idx, scale) {
  const n = idx.length / 3, out = new Float32Array(n), s2 = scale * scale;
  for (let t = 0; t < n; t++) {
    const a = idx[3 * t] * 4, b = idx[3 * t + 1] * 4, c = idx[3 * t + 2] * 4;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[t] = 0.5 * Math.sqrt(x * x + y * y + z * z) * s2;
  }
  return out;
}

function subsetIndex(idx, areas, minArea) {
  let n = 0;
  for (let t = 0; t < areas.length; t++) if (areas[t] >= minArea) n++;
  const out = new (idx.constructor)(n * 3);
  let k = 0;
  for (let t = 0; t < areas.length; t++) {
    if (areas[t] < minArea) continue;
    out[k++] = idx[3 * t]; out[k++] = idx[3 * t + 1]; out[k++] = idx[3 * t + 2];
  }
  return out;
}

/** Merge decoded chunks [{c, pos, col, idx}] that share a scale into one set of buffers at `origin`. */
function mergeChunks(parts, origin, scale) {
  let verts = 0, tris = 0;
  for (const p of parts) { verts += p.c.verts; tris += p.c.tris; }
  const pos = new Uint16Array(verts * 4), col = new Uint8Array(verts * 4);
  const idx = verts > 65535 ? new Uint32Array(tris * 3) : new Uint16Array(tris * 3);
  let v0 = 0, i0 = 0;
  const ranges = [];
  for (const p of parts) {
    ranges.push([i0, p.idx.length]);
    const o = p.c.origin;
    const dx = Math.round((o[0] - origin[0]) / scale), dy = Math.round((o[1] - origin[1]) / scale), dz = Math.round((o[2] - origin[2]) / scale);
    for (let v = 0; v < p.c.verts; v++) {
      const s = v * 4, d = (v0 + v) * 4;
      pos[d] = p.pos[s] + dx; pos[d + 1] = p.pos[s + 1] + dy; pos[d + 2] = p.pos[s + 2] + dz; pos[d + 3] = p.pos[s + 3];
    }
    col.set(p.col, v0 * 4);
    for (let k = 0; k < p.idx.length; k++) idx[i0 + k] = p.idx[k] + v0;
    v0 += p.c.verts; i0 += p.idx.length;
  }
  return { pos, col, idx, ranges };
}

/** Does chunk part p fit in u16 when re-quantised to `origin`? */
function fits(p, origin, scale) {
  const o = p.c.origin;
  if (p.c.scale !== scale) return false;
  for (let a = 0; a < 3; a++) {
    const d = (o[a] - origin[a]) / scale;
    if (Math.abs(d - Math.round(d)) > 1e-6 || d < 0) return false;
    let max = 0;
    for (let v = a; v < p.pos.length; v += 4) if (p.pos[v] > max) max = p.pos[v];
    if (max + Math.round(d) > 65535) return false;
  }
  return true;
}

export default {
  name: 'buildings',
  async load(ctx) {
    const { THREE, assets, scene } = ctx;
    const t0 = performance.now();
    ctx.progress('layer:buildings', 0.05, 'Bâtiments');
    const [buf] = await Promise.all([loadMaybeGz(assets, FILE), MeshoptDecoder.ready]);
    const tLoad = performance.now();
    const { header, blobOffset } = parseHeader(buf);
    const bytes = new Uint8Array(buf);
    const root = new THREE.Group();
    root.name = 'layer:buildings';
    const material = createMaterial(THREE);
    const shadows = !!ctx.quality?.shadows;
    let tris = 0;
    let lastYield = performance.now();
    const yieldMaybe = async (f) => {
      if (performance.now() - lastYield > 30) {
        ctx.progress('layer:buildings', f, 'Bâtiments');
        await new Promise((r) => setTimeout(r, 0));
        lastYield = performance.now();
      }
    };

    // ---- decode every chunk, bucket into groups
    const buckets = new Map();
    for (let i = 0; i < header.chunks.length; i++) {
      const c = header.chunks[i];
      const src = (r) => bytes.subarray(blobOffset + r[0], blobOffset + r[0] + r[1]);
      const pos = new Uint16Array(c.verts * 4);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
      const col = new Uint8Array(c.verts * 4);
      MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
      const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
      const key = `${Math.floor(c.cx / GROUP)},${Math.floor(c.cz / GROUP)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ c, pos, col, idx });
      tris += c.tris;
      await yieldMaybe(0.1 + 0.4 * (i / header.chunks.length));
    }

    // ---- merge each bucket (chunks that don't fit the shared u16 frame get their own group)
    const sets = [];
    for (const parts of buckets.values()) {
      const scale = parts[0].c.scale;
      const origin = [0, 1, 2].map((a) => Math.min(...parts.filter((p) => p.c.scale === scale).map((p) => p.c.origin[a])));
      const ok = parts.filter((p) => fits(p, origin, scale));
      if (ok.length) sets.push({ parts: ok, origin, scale });
      for (const p of parts) if (!ok.includes(p)) sets.push({ parts: [p], origin: p.c.origin, scale: p.c.scale });
    }

    const groups = [];
    for (let g = 0; g < sets.length; g++) {
      const { parts, origin, scale } = sets[g];
      const m = parts.length === 1 ? { ...parts[0], ranges: [[0, parts[0].idx.length]] } : mergeChunks(parts, origin, scale);
      const areas = triAreas(m.pos, m.idx, scale);
      const ib = new THREE.InterleavedBuffer(m.pos, 4);
      const pAttr = new THREE.InterleavedBufferAttribute(ib, 3, 0, false);
      const uAttr = new THREE.InterleavedBufferAttribute(ib, 1, 3, false);
      const cAttr = new THREE.BufferAttribute(m.col, 4, true);
      const make = (index) => {
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', pAttr);
        geom.setAttribute('aU', uAttr);
        geom.setAttribute('aCol', cAttr);
        geom.setIndex(index.isBufferAttribute ? index : new THREE.BufferAttribute(index, 1));
        return geom;
      };
      const full = make(m.idx);
      full.computeBoundingBox();
      full.computeBoundingSphere();
      const far = make(subsetIndex(m.idx, areas, FAR_AREA));
      const shadow = make(subsetIndex(m.idx, areas, SHADOW_AREA));
      const shadowFar = make(subsetIndex(m.idx, areas, SHADOW_FAR_AREA));
      for (const gg of [far, shadow, shadowFar]) { gg.boundingBox = full.boundingBox; gg.boundingSphere = full.boundingSphere; }

      const label = parts.map((p) => `${p.c.cx},${p.c.cz}`).join(' ');
      const mesh = new THREE.Mesh(full, material);
      mesh.name = `buildings:${label}`;
      mesh.position.set(origin[0], origin[1], origin[2]);
      mesh.scale.setScalar(scale);
      mesh.receiveShadow = shadows;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.userData.chunks = parts.map((p) => [p.c.cx, p.c.cz]);
      root.add(mesh);

      // Riding (small shadow box): per-chunk full-detail casters — draw ranges of the group's own
      // index buffer (no extra memory), culled per 250 m chunk against the shadow frustum.
      const casters = [];
      if (shadows) {
        for (let k = 0; k < parts.length; k++) {
          const [start, count] = m.ranges[k];
          const cg = make(full.index);
          cg.setDrawRange(start, count);
          const box = new THREE.Box3();
          const v = new THREE.Vector3();
          for (let i = start; i < start + count; i++) {
            const vi = m.idx[i] * 4;
            box.expandByPoint(v.set(m.pos[vi], m.pos[vi + 1], m.pos[vi + 2]));
          }
          cg.boundingBox = box;
          cg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
          const cm = new THREE.Mesh(cg, material);
          cm.name = `buildings-caster:${parts[k].c.cx},${parts[k].c.cz}`;
          cm.layers.set(SHADOW_LAYER);
          cm.castShadow = true;
          cm.receiveShadow = false;
          cm.visible = false;
          cm.matrixAutoUpdate = false;
          cm.matrix.copy(mesh.matrix);
          root.add(cm);
          casters.push(cm);
        }
      }

      let proxy = null;
      if (shadows) {
        proxy = new THREE.Mesh(shadow, material);
        proxy.name = `buildings-shadow:${label}`;
        proxy.layers.set(SHADOW_LAYER);
        proxy.castShadow = true;
        proxy.receiveShadow = false;
        proxy.visible = false;
        proxy.matrixAutoUpdate = false;
        proxy.matrix.copy(mesh.matrix);
        root.add(proxy);
      }
      // world AABB for the LOD distance
      const box = full.boundingBox.clone().applyMatrix4(mesh.matrix);
      mesh.castShadow = false; // shadows come from the casters / proxy (SHADOW_LAYER)
      // casters further than ~150 m outside the view can't throw a shadow into it (≤ 60 m tall, sun at 30°)
      const reach = box.clone().expandByScalar(150);
      groups.push({ mesh, proxy, casters, full, far, shadow, shadowFar, box, reach, isFar: false, isShadowFar: false });
      await yieldMaybe(0.5 + 0.45 * (g / sets.length));
    }
    scene.add(root);
    root.updateMatrixWorld(true);

    let aerialShadows = null;
    const camPos = new THREE.Vector3();
    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
    function update(dt, c = ctx) {
      const cp = c.camera.getWorldPosition(camPos);
      pv.multiplyMatrices(c.camera.projectionMatrix, c.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv, c.camera.coordinateSystem, c.camera.reversedDepth);
      for (const g of groups) {
        const d = g.box.distanceToPoint(cp);
        const isFar = d > FAR_DIST * (g.isFar ? 1 / HYST : HYST);
        if (isFar !== g.isFar) { g.isFar = isFar; g.mesh.geometry = isFar ? g.far : g.full; }
        const shFar = d > SHADOW_FAR_DIST * (g.isShadowFar ? 1 / HYST : HYST);
        if (g.proxy && shFar !== g.isShadowFar) { g.isShadowFar = shFar; g.proxy.geometry = shFar ? g.shadowFar : g.shadow; }
      }
      // big shadow box (texel ≥ 0.7 m): the simplified proxies cast; smaller boxes (riding, low flyover):
      // the full-detail per-chunk casters (a dropped small triangle would leak light into the shadow)
      const half = c.sun?.shadow?.camera?.right ?? 0;
      const aerial = shadows && half > PROXY_MIN_HALF;
      if (aerial !== aerialShadows) {
        aerialShadows = aerial;
        for (const g of groups) for (const cm of g.casters) cm.visible = shadows && !aerial;
      }
      for (const g of groups) if (g.proxy) g.proxy.visible = aerial && frustum.intersectsBox(g.reach);
    }
    update(0, ctx);

    const stats = {
      chunks: header.chunks.length, groups: groups.length, triangles: tris, bytes: buf.byteLength,
      fetchMs: Math.round(tLoad - t0), buildMs: Math.round(performance.now() - tLoad),
      farTriangles: groups.reduce((s, g) => s + g.far.index.count / 3, 0),
      shadowTriangles: groups.reduce((s, g) => s + g.shadow.index.count / 3, 0),
    };
    ctx.progress('layer:buildings', 1, 'Bâtiments');
    return {
      object: root,
      material,
      stats,
      groups,
      update,
      dispose() {
        scene.remove(root);
        for (const g of groups) { g.full.dispose(); g.far.dispose(); g.shadow.dispose(); g.shadowFar.dispose(); for (const cm of g.casters) cm.geometry.dispose(); }
        material.dispose();
      },
    };
  },
};
