// Roads layer — streets, paths, squares, steps, markings and bridges. Owner: roads agent.
//
// Data (public/data/roads/, built by pipeline/roads/build_roads.py):
//   roads.json    ARCHITECTURE §6 — also exposed as ctx.roads for HUD / robot / docks
//   render.json   render hints (footways inside squares, lift/elevator bridge stubs)
//   bridges.json  bridge structures (deck stations, piers, arches) + collision decks
//   areas.bin.gz  paved squares pre-triangulated on the 2 m terrain grid
// Geometry is generated here (src/world/roads/build.js, pure JS) in time-sliced batches and
// merged into ≤ 7 materials × 6 spatial tiles. Ground-hugging materials pull their vertices
// toward the camera in view space (distance-proportional depth bias, per-vertex level) so roads
// never z-fight with the terrain LODs or with each other. Shadows: receive only.
import { buildRoads, decodeAreas, splitTiles, GROUPS } from './build.js';

const BIAS = 0.0011;          // view-space pull at level 0 (fraction of distance)
const BIAS_PER_LEVEL = 0.32;  // extra pull per level, relative to BIAS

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

function biasMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRoadBias = { value: BIAS };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lvl;\nuniform float uRoadBias;')
      .replace('#include <project_vertex>', `#include <project_vertex>
  mvPosition.xyz *= 1.0 - uRoadBias * (1.0 + ${BIAS_PER_LEVEL.toFixed(3)} * lvl);
  gl_Position = projectionMatrix * mvPosition;`);
  };
  mat.customProgramCacheKey = () => 'roads-bias';
  return mat;
}

export default {
  name: 'roads',
  async load(ctx) {
    const { THREE, scene, heightfield: hf, assets, renderer } = ctx;
    const t0 = performance.now();
    const root = new THREE.Group();
    root.name = 'layer:roads';
    scene.add(root);

    const [roads, render, bridges, areaBuf] = await Promise.all([
      assets.loadJSON('roads/roads.json'),
      assets.loadJSON('roads/render.json').catch(() => null),
      assets.loadJSON('roads/bridges.json').catch(() => null),
      loadMaybeGzip(assets, 'roads/areas.bin.gz').catch((e) => { console.warn('[roads] areas', e); return null; }),
    ]);
    ctx.roads = roads;
    ctx.progress?.('layer:roads', 0.3, 'Streets');
    const tFetch = performance.now();

    const yieldFn = () => new Promise((r) => setTimeout(r, 0));
    const { geos, stats } = await buildRoads({
      roads, render, bridges, areaData: areaBuf ? decodeAreas(areaBuf) : null, hf, yieldFn, budgetMs: 14,
    });
    ctx.progress?.('layer:roads', 0.8, 'Bridges');
    const tBuild = performance.now();

    const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
    const tex = makeTextures(THREE, aniso);
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...o });
    const mats = {
      asphalt: biasMaterial(std({ color: 0x625f5b, map: tex.asphalt, roughness: 0.92 })),
      sidewalk: biasMaterial(std({ color: 0x9a948c, map: tex.sidewalk })),
      gravel: biasMaterial(std({ color: 0xb3a587, map: tex.gravel, roughness: 1 })),
      pavers: biasMaterial(std({ color: 0xbdb6a9, map: tex.pavers, roughness: 0.9 })),
      steps: biasMaterial(std({ color: 0xbcb4a6, map: tex.steps, side: THREE.DoubleSide })),
      markings: biasMaterial(std({ vertexColors: true, roughness: 0.6 })),
      structure: std({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
    };

    let tris = 0, meshes = 0;
    for (const g of GROUPS) {
      const tiles = splitTiles(geos[g]);
      for (let t = 0; t < tiles.length; t++) {
        const a = tiles[t];
        if (!a) continue;
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
        geom.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
        geom.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
        geom.setAttribute('lvl', new THREE.BufferAttribute(a.lvl, 1));
        if (a.color) geom.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
        geom.setIndex(new THREE.BufferAttribute(a.index, 1));
        geom.computeBoundingSphere();
        geom.computeBoundingBox();
        const m = new THREE.Mesh(geom, mats[g]);
        m.name = `roads:${g}:${t}`;
        m.receiveShadow = !!ctx.quality?.shadows;
        m.castShadow = false;
        m.matrixAutoUpdate = false;
        // draw order among ground layers (after terrain, cheap overdraw sorting)
        m.renderOrder = { gravel: 1, sidewalk: 2, pavers: 3, steps: 3, asphalt: 4, markings: 5, structure: 0 }[g];
        root.add(m);
        tris += a.index.length / 3;
        meshes++;
      }
      await yieldFn();
    }
    root.updateMatrixWorld(true);
    const t1 = performance.now();
    const info = {
      ...stats, meshes, triangles: tris,
      ms: { fetch: Math.round(tFetch - t0), build: Math.round(tBuild - tFetch), upload: Math.round(t1 - tBuild), total: Math.round(t1 - t0) },
    };
    if (ctx.params?.debug) console.info('[roads]', JSON.stringify(info));
    return {
      info,
      update() {},
      dispose() {
        root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
        for (const m of Object.values(mats)) m.dispose();
        for (const t of Object.values(tex)) t.dispose();
        scene.remove(root);
      },
    };
  },
};
