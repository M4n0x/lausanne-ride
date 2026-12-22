// Roads layer — streets, paths, squares, steps, markings and bridges. Owner: roads agent.
//
// Data (public/data/roads/, built by pipeline/roads/build_roads.py):
//   roads.json    ARCHITECTURE §6 — also exposed as ctx.roads for HUD / robot / docks
//   render.json   render hints (footways inside squares, lift/elevator bridge stubs)
//   bridges.json  bridge structures (deck stations, piers, arches) + collision decks
//   areas.bin.gz  paved squares pre-triangulated on the 2 m terrain grid
// Geometry is generated here (src/world/roads/build.js, pure JS) in time-sliced batches.
// Render cost (perf): ONE material for everything — the five ground textures are layers of a texture
// array, base colour per vertex, roughness per layer (attribute rmat = layer / kind) — merged into
// TILES_X × TILES_Z spatial tiles (≤ 12 draw calls instead of 7 × 6). Each tile's index is ordered
// base first (structure, asphalt, sidewalk, gravel, pavers), detail last (steps, markings): beyond
// DETAIL_DIST from the tile the draw range stops before the detail (sub-pixel there). Ground-hugging materials pull their vertices
// toward the camera in view space (distance-proportional depth bias, per-vertex level) so roads
// never z-fight with the terrain LODs or with each other. Shadows: receive only.
import { buildRoads, decodeAreas } from './build.js';

const BIAS = 0.0011;          // view-space pull at level 0 (fraction of distance)
const BIAS_PER_LEVEL = 0.32;  // extra pull per level, relative to BIAS

// Merged material: layer per group (texture array layer; 5 = plain white), roughness per group,
// base colour (sRGB) for the textured groups (markings / structure keep their vertex colours).
const LAYER = { asphalt: 0, sidewalk: 1, gravel: 2, pavers: 3, steps: 4, markings: 5, structure: 6 };
const ROUGH = [0.92, 0.95, 1.0, 0.9, 0.95, 0.6, 0.9];
const BASE = { asphalt: 0x625f5b, sidewalk: 0x9a948c, gravel: 0xb3a587, pavers: 0xbdb6a9, steps: 0xbcb4a6 };
const ORDER = ['structure', 'asphalt', 'sidewalk', 'gravel', 'pavers', 'steps', 'markings'];
const DETAIL = new Set(['steps', 'markings']);
const TEX_SIZE = 512;
const TILES_X = 3, TILES_Z = 4, X0 = -1250, Z0 = -1500, TW = 2500 / TILES_X, TH = 3000 / TILES_Z;
const DETAIL_DIST = 350;      // m from the camera to a tile's box beyond which steps + markings are skipped

function canvasTexture(THREE, size, draw, aniso) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// Deterministic PRNG so textures are identical every load.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function noiseTex(g, n, base, amp, seed, dots = 0) {
  const r = rng(seed);
  const img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = base + (r() - 0.5) * amp;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = Math.max(0, Math.min(255, v));
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < dots; k++) {
    const l = Math.floor(base + (r() - 0.5) * amp * 2.2);
    g.fillStyle = `rgb(${l},${l},${l})`;
    g.fillRect(Math.floor(r() * n), Math.floor(r() * n), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 3));
  }
}

function makeTextures(THREE, aniso) {
  return {
    asphalt: canvasTexture(THREE, 256, (g, n) => noiseTex(g, n, 232, 26, 7, 900), aniso),
    sidewalk: canvasTexture(THREE, 256, (g, n) => {
      noiseTex(g, n, 236, 18, 11, 400);
      g.strokeStyle = 'rgba(0,0,0,0.10)'; g.lineWidth = 2;      // faint slab joints every 1 m (4 m tile)
      for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(0, (k * n) / 4); g.lineTo(n, (k * n) / 4); g.stroke(); }
    }, aniso),
    gravel: canvasTexture(THREE, 256, (g, n) => noiseTex(g, n, 225, 60, 13, 2500), aniso),
    pavers: canvasTexture(THREE, 512, (g, n) => {
      // granite setts: rows 16 cm, stones 14–24 cm, mortar joints (4 m tile)
      const r = rng(5);
      g.fillStyle = 'rgb(168,162,150)'; g.fillRect(0, 0, n, n);
      const px = n / 4; // pixels per metre
      const rows = Math.round(4 / 0.16);
      const rh = n / rows;
      for (let row = 0; row < rows; row++) {
        let x = -r() * 0.2 * px;
        while (x < n) {
          const w = (0.14 + r() * 0.1) * px;
          const l = 226 + (r() - 0.5) * 40;
          const tint = (r() - 0.5) * 10;
          g.fillStyle = `rgb(${l + tint},${l},${l - tint - 6})`;
          g.fillRect(x + 1, row * rh + 1, w - 2, rh - 2);
          x += w;
        }
      }
    }, aniso),
    steps: canvasTexture(THREE, 64, (g, n) => {
      noiseTex(g, n, 238, 16, 17, 60);
      g.fillStyle = 'rgba(40,36,30,0.35)'; g.fillRect(0, 0, n, Math.round(n * 0.07)); // nosing shadow line
    }, aniso),
  };
}

/** The five canvas textures as layers of one sRGB texture array (+ a white layer), TEX_SIZE². */
function textureArray(THREE, tex, aniso) {
  const names = ['asphalt', 'sidewalk', 'gravel', 'pavers', 'steps'];
  const n = TEX_SIZE, layers = names.length + 1;
  const data = new Uint8Array(n * n * 4 * layers);
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true });
  names.forEach((name, k) => {
    g.imageSmoothingEnabled = true;
    g.clearRect(0, 0, n, n);
    g.drawImage(tex[name].image, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data;
    // CanvasTexture uploads with flipY: row 0 of the canvas is v = 1. Match it.
    for (let r = 0; r < n; r++) data.set(px.subarray(r * n * 4, (r + 1) * n * 4), k * n * n * 4 + (n - 1 - r) * n * 4);
  });
  data.fill(255, names.length * n * n * 4);
  const t = new THREE.DataArrayTexture(data, n, n, layers);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function mergedMaterial(THREE, arrayTex) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRoadBias = { value: BIAS };
    sh.uniforms.uRoadTex = { value: arrayTex };
    sh.uniforms.uRoadRough = { value: ROUGH };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lvl;\nattribute float rmat;\nuniform float uRoadBias;\nvarying float vRoadMat;\nvarying vec2 vRoadUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadMat = rmat;\nvRoadUv = uv;')
      // ground groups pull towards the camera (no z-fighting with the terrain LODs); structure doesn't
      .replace('#include <project_vertex>', `#include <project_vertex>
  float roadPull = rmat > 5.5 ? 0.0 : uRoadBias * (1.0 + ${BIAS_PER_LEVEL.toFixed(3)} * lvl);
  mvPosition.xyz *= 1.0 - roadPull;
  gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uRoadTex;\nuniform float uRoadRough[7];\nvarying float vRoadMat;\nvarying vec2 vRoadUv;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  float roadLayer = min(floor(vRoadMat + 0.5), 5.0);
  diffuseColor.rgb *= texture(uRoadTex, vec3(vRoadUv, roadLayer)).rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uRoadRough[int(vRoadMat + 0.5)];');
  };
  mat.customProgramCacheKey = () => 'roads-merged-v1';
  return mat;
}

/** All groups -> TILES_X × TILES_Z tiles, each one vertex set, index = base groups then detail groups. */
async function mergeTiles(THREE, geos, yieldFn) {
  const nTiles = TILES_X * TILES_Z;
  const tileOf = (x, z) => {
    const ix = Math.max(0, Math.min(TILES_X - 1, Math.floor((x - X0) / TW)));
    const iz = Math.max(0, Math.min(TILES_Z - 1, Math.floor((z - Z0) / TH)));
    return iz * TILES_X + ix;
  };
  // pass 1: triangles per (tile, group)
  const per = ORDER.map((g) => {
    const a = geos[g].arrays();
    const nt = a.index.length / 3, p = a.position, tiles = new Int32Array(nt), counts = new Int32Array(nTiles);
    for (let t = 0; t < nt; t++) {
      const i0 = a.index[3 * t], i1 = a.index[3 * t + 1], i2 = a.index[3 * t + 2];
      const k = tileOf((p[3 * i0] + p[3 * i1] + p[3 * i2]) / 3, (p[3 * i0 + 2] + p[3 * i1 + 2] + p[3 * i2 + 2]) / 3);
      tiles[t] = k; counts[k]++;
    }
    return { g, a, tiles, counts, remap: new Int32Array(a.position.length / 3) };
  });
  const tmpC = new THREE.Color();
  const out = [];
  for (let tile = 0; tile < nTiles; tile++) {
    await yieldFn(); // ≈ 10 ms per tile: keep the main thread responsive
    let nv = 0, ni = 0;
    for (const q of per) {
      if (!q.counts[tile]) continue;
      q.remap.fill(-1);
      for (let t = 0; t < q.tiles.length; t++) if (q.tiles[t] === tile) {
        for (let c = 0; c < 3; c++) { const v = q.a.index[3 * t + c]; if (q.remap[v] < 0) q.remap[v] = nv++; }
      }
      q.tileRemap = q.remap.slice();
      ni += q.counts[tile] * 3;
    }
    if (!ni) { out.push(null); continue; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const lvl = new Float32Array(nv), rmat = new Float32Array(nv), col = new Float32Array(nv * 3);
    const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let k = 0, baseCount = 0;
    const box = new THREE.Box3();
    for (const q of per) {
      if (!q.counts[tile]) continue;
      const a = q.a, rm = q.tileRemap, layer = LAYER[q.g];
      const base = BASE[q.g] !== undefined ? tmpC.setHex(BASE[q.g]) : null; // sRGB hex -> linear
      for (let v = 0; v < rm.length; v++) {
        const r = rm[v];
        if (r < 0) continue;
        pos[3 * r] = a.position[3 * v]; pos[3 * r + 1] = a.position[3 * v + 1]; pos[3 * r + 2] = a.position[3 * v + 2];
        nrm[3 * r] = a.normal[3 * v]; nrm[3 * r + 1] = a.normal[3 * v + 1]; nrm[3 * r + 2] = a.normal[3 * v + 2];
        uv[2 * r] = a.uv[2 * v]; uv[2 * r + 1] = a.uv[2 * v + 1];
        lvl[r] = a.lvl[v]; rmat[r] = layer;
        if (base) { col[3 * r] = base.r; col[3 * r + 1] = base.g; col[3 * r + 2] = base.b; }
        else if (a.color) { col[3 * r] = a.color[3 * v]; col[3 * r + 1] = a.color[3 * v + 1]; col[3 * r + 2] = a.color[3 * v + 2]; }
        else col[3 * r] = col[3 * r + 1] = col[3 * r + 2] = 1;
      }
      for (let t = 0; t < q.tiles.length; t++) if (q.tiles[t] === tile) {
        index[k++] = rm[a.index[3 * t]]; index[k++] = rm[a.index[3 * t + 1]]; index[k++] = rm[a.index[3 * t + 2]];
      }
      if (!DETAIL.has(q.g)) baseCount = k;
    }
    out.push({ position: pos, normal: nrm, uv, lvl, rmat, color: col, index, baseCount });
  }
  return out;
}

// Vite's dev server sends *.gz with `Content-Encoding: gzip`, so the browser has already inflated it
// and assets.loadBinary's own gunzip fails; static hosts (GitHub Pages) send raw gzip bytes. Fetch it
// ourselves and gunzip only if the gzip magic is still there.
async function loadMaybeGzip(assets, rel) {
  const res = await fetch(assets.dataUrl(rel));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
  const buf = await res.arrayBuffer();
  assets.stats?.log?.push({ rel, bytes: buf.byteLength });
  const u8 = new Uint8Array(buf, 0, 2);
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export default {
  name: 'roads',
  async load(ctx) {
    const { THREE, scene, heightfield: hf, assets, renderer } = ctx;
    const t0 = performance.now();
    const root = new THREE.Group();
    root.name = 'layer:roads';
    scene.add(root);

    const [roads, render, bridges, areaBuf, heroes] = await Promise.all([
      assets.loadJSON('roads/roads.json'),
      assets.loadJSON('roads/render.json').catch(() => null),
      assets.loadJSON('roads/bridges.json').catch(() => null),
      loadMaybeGzip(assets, 'roads/areas.bin.gz').catch((e) => { console.warn('[roads] areas', e); return null; }),
      // the heroes layer models the covered Escaliers du Marché; skip our own steps there (same deduped fetch)
      assets.loadJSON('heroes/heroes.json').catch(() => null),
    ]);
    ctx.roads = roads;
    ctx.progress?.('layer:roads', 0.3, 'Streets');
    const tFetch = performance.now();

    const yieldFn = () => new Promise((r) => setTimeout(r, 0));
    const { geos, stats } = await buildRoads({
      roads, render, bridges, areaData: areaBuf ? decodeAreas(areaBuf) : null, hf, yieldFn, budgetMs: 14,
      skipSteps: new Set(heroes?.escaliers?.roadWays ?? []),
    });
    ctx.progress?.('layer:roads', 0.8, 'Bridges');
    const tBuild = performance.now();

    const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
    const tex = makeTextures(THREE, aniso);
    const arrayTex = textureArray(THREE, tex, aniso);
    for (const t of Object.values(tex)) t.dispose(); // only their pixels were needed
    const material = mergedMaterial(THREE, arrayTex);
    const mats = { merged: material };

    let tris = 0, meshes = 0;
    const tiles = [];
    const merged = await mergeTiles(THREE, geos, yieldFn);
    for (let t = 0; t < merged.length; t++) {
      const a = merged[t];
      if (!a) continue;
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      geom.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
      geom.setAttribute('lvl', new THREE.BufferAttribute(a.lvl, 1));
      geom.setAttribute('rmat', new THREE.BufferAttribute(a.rmat, 1));
      geom.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
      geom.setIndex(new THREE.BufferAttribute(a.index, 1));
      geom.computeBoundingSphere();
      geom.computeBoundingBox();
      const m = new THREE.Mesh(geom, material);
      m.name = `roads:tile:${t}`;
      m.receiveShadow = !!ctx.quality?.shadows;
      m.castShadow = false;
      m.matrixAutoUpdate = false;
      m.renderOrder = 1;
      root.add(m);
      tiles.push({ mesh: m, box: geom.boundingBox, total: a.index.length, base: a.baseCount, near: true });
      tris += a.index.length / 3;
      meshes++;
    }
    root.updateMatrixWorld(true);
    const t1 = performance.now();
    const info = {
      ...stats, meshes, triangles: tris,
      ms: { fetch: Math.round(tFetch - t0), build: Math.round(tBuild - tFetch), upload: Math.round(t1 - tBuild), total: Math.round(t1 - t0) },
    };
    if (ctx.params?.debug) console.info('[roads]', JSON.stringify(info));
    const camPos = new THREE.Vector3();
    function update(dt, c = ctx) {
      c.camera.getWorldPosition(camPos);
      for (const tl of tiles) {
        const d = tl.box.distanceToPoint(camPos);
        const near = d < DETAIL_DIST * (tl.near ? 1.1 : 1);
        if (near === tl.near) continue;
        tl.near = near;
        tl.mesh.geometry.setDrawRange(0, near ? tl.total : tl.base);
      }
    }
    update(0, ctx);
    return {
      info,
      update,
      dispose() {
        root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
        for (const m of Object.values(mats)) m.dispose();
        arrayTex.dispose();
        scene.remove(root);
      },
    };
  },
};
