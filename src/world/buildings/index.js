// Buildings layer — swissBUILDINGS3D 3.0 (LOD2) merged per 250 m chunk.
// Data: public/data/buildings/buildings.bin.gz (pipeline/buildings/, see README there):
//   meshopt-compressed, u16-quantized positions + u8 sRGB colour/info per vertex, one mesh per chunk,
//   all sharing ONE material (≈ 1 draw call per chunk). Flat shading from screen-space derivatives,
//   so no normals are stored and back faces (roof overhangs seen from below) still light correctly.
// Per-vertex info byte = kind << 6 | seed:  kind 0 roof, 1 wall with windows, 2 plain wall, 3 sandstone
// (cathedral, Château Saint-Maire, other historic stone — no modern windows, masonry courses instead).
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadMaybeGz } from './load.js';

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
    for (let i = 0; i < header.chunks.length; i++) {
      const c = header.chunks[i];
      const src = (r) => bytes.subarray(blobOffset + r[0], blobOffset + r[0] + r[1]);
      const pos = new Uint16Array(c.verts * 4);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
      const col = new Uint8Array(c.verts * 4);
      MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
      const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));

      const geom = new THREE.BufferGeometry();
      const ib = new THREE.InterleavedBuffer(pos, 4);
      geom.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0, false));
      geom.setAttribute('aU', new THREE.InterleavedBufferAttribute(ib, 1, 3, false));
      geom.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
      geom.setIndex(new THREE.BufferAttribute(idx, 1));
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      const mesh = new THREE.Mesh(geom, material);
      mesh.name = `buildings:${c.cx},${c.cz}`;
      mesh.position.set(c.origin[0], c.origin[1], c.origin[2]);
      mesh.scale.setScalar(c.scale);
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.userData.chunk = [c.cx, c.cz];
      root.add(mesh);
      tris += c.tris;
      if (performance.now() - lastYield > 30) {
        ctx.progress('layer:buildings', 0.1 + 0.85 * (i / header.chunks.length), 'Bâtiments');
        await new Promise((r) => setTimeout(r, 0));
        lastYield = performance.now();
      }
    }
    scene.add(root);
    const stats = {
      chunks: header.chunks.length, triangles: tris, bytes: buf.byteLength,
      fetchMs: Math.round(tLoad - t0), buildMs: Math.round(performance.now() - tLoad),
    };
    ctx.progress('layer:buildings', 1, 'Bâtiments');
    return {
      object: root,
      material,
      stats,
      update() {},
      dispose() {
        scene.remove(root);
        root.traverse((o) => o.geometry?.dispose());
        material.dispose();
      },
    };
  },
};
