// hero-flon layer (Wave 8): faithful models of the Flon's landmark buildings, replacing the generic blocks
// (ARCHITECTURE §5.6): MAD (murals), Les Jumeaux (Port-Franc warehouses) with the MAD canopy, loading dock and the
// glass roof between them, Pathé Flon (channel-glass box), Flon Pépinières (lace screen), the membrane-cushion
// building at the east end of the Esplanade, the pale green glass office ("Quartier du Flon") and the Tour Bel-Air /
// Bel-Air Métropole (east part of the merged block 742, hidden through ctx.hiddenBuildingParts).
// Owner: hero-flon agent. Data: public/data/hero-flon/flon.json (pipeline/hero-flon/build.mjs); geometry from
// models.js (Node-safe), textures drawn at load (paint.js). Two LODs (near ≤ NEAR_DIST m of the cluster, far
// beyond), one mesh per material each → ≤ 8 draw calls (+1 far-cascade shadow proxy); CPU per frame: one distance test.
import { buildFlonSteps } from './models.js';
import { FLON_FILE, ROOFS_FILE, NEAR_DIST, MATS } from './layout.js';
import { paintAtlas, laceTile, drawRoofs, ashlarTile } from './paint.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';
import { loadPbrSet } from '../../core/pbr.js';

/** Material settings. set: CC0 PBR set; size: metres per tile; mean: the set's mean linear albedo. */
const DEF = {
  paint: { roughness: 0.92, detail: { set: 'facade-plaster', size: 2.5 } },
  stone: { roughness: 0.85, set: 'props-limestone', size: 2.0, mean: [0.396, 0.371, 0.311] },
  roof: { roughness: 0.8, set: 'roof-tiles', size: 2.0, mean: [0.2815, 0.1051, 0.0541] },
  gravel: { roughness: 0.95, set: 'ground-gravel', size: 2.0, mean: [0.4673, 0.3769, 0.2665] },
  glass: { roughness: 0.07, metalness: 0.2 },
  metal: { roughness: 0.48, metalness: 0.55 },
  lace: { roughness: 0.42, metalness: 0.55, alphaTest: 0.5 },
  // Tour Bel-Air limestone: drawn ashlar courses (colour × vertex colour) + limestone relief in world metres
  ashlar: { roughness: 0.86, detail: { set: 'props-limestone', size: 2.0 } },
};

const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

// Ground-floor shop windows (flon-w11-10): glass whose uv.y < −5e4 (kit.shop) shows an interior-mapped room behind
// it: bays of 3 m with partitions, ceiling lamps, a lit back wall with shelves / bar counter / cinema posters, and a
// row of furniture 2 m behind the glass (racks, café tables, ticket desk). kind = −uv.y / 1e5 − 1 (layout.js SHOP),
// height above the shop floor = the rest; uv.x = metres along the wall. Emitted, so it reads by day and at dusk;
// the glass keeps its reflections on top. No textures, no per-frame work.
const SHOP_VERT_HEAD = /* glsl */`
varying vec2 vShopUv;
varying vec3 vShopW;
varying vec3 vShopN;
`;
const SHOP_VERT = /* glsl */`
vShopUv = uv;
vShopW = (modelMatrix * vec4(transformed, 1.0)).xyz;
vShopN = normalize(mat3(modelMatrix) * objectNormal);
`;
const SHOP_FRAG_HEAD = /* glsl */`
varying vec2 vShopUv;
varying vec3 vShopW;
varying vec3 vShopN;
float shHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float shBox(float x, float hw, float fw) { return 1.0 - smoothstep(hw - fw, hw + fw, abs(x)); }
// p on the glass (x along, y above the floor, z = 0), d into the room (d.z < 0)
// lift tower: an open shaft 2.5 m deep with landings every 3.3 m, guide rails and a lit cabin
vec3 shaftRoom(vec3 p, vec3 d) {
  float t = (-2.5 - p.z) / d.z;
  vec3 h = p + d * t;
  vec3 c = vec3(0.16, 0.17, 0.18) * (0.8 + 0.2 * step(0.5, fract(h.x * 0.8)));
  c = mix(c, vec3(0.45, 0.46, 0.46), shBox(fract(h.y / 3.3) - 0.03, 0.04, 0.01));           // slab edges
  c = mix(c, vec3(0.08), shBox(fract(h.x / 2.2) - 0.5, 0.03, 0.005));                        // guide rails
  float tc = (-1.2 - p.z) / d.z; vec3 q = p + d * tc;                                         // the cabin
  float cab = shBox(q.y - 9.0, 1.2, 0.02) * shBox(fract(q.x / 6.0) - 0.5, 0.17, 0.005);
  c = mix(c, vec3(1.6, 1.5, 1.35) * (0.7 + 0.3 * shBox(q.y - 9.6, 0.25, 0.02)), cab);
  return c;
}
vec3 shopRoom(vec3 p, vec3 d, float kind) {
  const float W = 7.0, Hc = 3.4, D = 7.0;
  float cell = floor(p.x / W), x0 = cell * W;
  float seed = shHash(vec2(cell, kind + 0.37 * floor(p.x / 40.0)));
  if (kind > 2.5 && kind < 3.5) kind = seed < 0.45 ? 0.0 : seed < 0.85 ? 1.0 : 3.0;       // mixed: shops, cafés, offices
  vec3 wallC = vec3(0.62, 0.60, 0.57), floorC = vec3(0.40, 0.38, 0.35), light = vec3(1.0, 0.96, 0.88);
  if (kind > 0.5 && kind < 1.5) { wallC = mix(vec3(0.55, 0.40, 0.30), vec3(0.78, 0.68, 0.55), seed); floorC = vec3(0.33, 0.23, 0.16); light = vec3(1.0, 0.84, 0.62); }
  else if (kind > 1.5 && kind < 2.5) { wallC = vec3(0.26, 0.10, 0.12); floorC = vec3(0.18, 0.08, 0.08); light = vec3(1.0, 0.78, 0.58); }
  else if (kind > 2.5) { wallC = vec3(0.70, 0.70, 0.69); floorC = vec3(0.36, 0.36, 0.38); light = vec3(0.95, 1.0, 1.04); }
  else wallC = mix(wallC, vec3(0.74, 0.72, 0.68), seed);
  vec3 inv = 1.0 / d;
  float tx = ((d.x > 0.0 ? x0 + W : x0) - p.x) * inv.x;
  float ty = ((d.y > 0.0 ? Hc : 0.0) - p.y) * inv.y;
  float tz = (-D - p.z) * inv.z;
  float t = min(min(tx, ty), tz);
  vec3 h = p + d * t;
  vec3 c;
  if (t == ty && d.y > 0.0) {
    float lamp = shBox(length(vec2(fract(h.x / 1.5) - 0.5, fract(h.z / 1.6) - 0.5)), 0.10, 0.03);
    if (kind > 2.5) lamp = shBox(fract(h.z / 1.8) - 0.5, 0.10, 0.02) * shBox(fract(h.x / 1.5) - 0.5, 0.35, 0.02);
    c = mix(wallC * 0.75, light * 2.6, lamp);
  } else if (t == ty) {
    c = floorC * (0.9 + 0.1 * step(0.5, fract(h.x * 1.25 + 0.5 * step(0.5, fract(h.z * 1.25)))));
  } else if (t == tx) {
    // side walls: shelving / wainscot / framed pictures, darker than the lit back wall
    c = wallC * 0.6;
    vec2 g = floor(vec2(h.z * 3.0, h.y / 0.4));
    if (kind < 0.5) c = mix(c, mix(vec3(0.55, 0.25, 0.2), vec3(0.7, 0.65, 0.45), shHash(g + seed)) * 0.7, step(0.3, h.y) * step(h.y, 2.2) * step(0.2, fract(h.y / 0.4)));
    else if (kind < 1.5) c = mix(c, vec3(0.22, 0.15, 0.10), step(h.y, 1.1));
    else c = mix(c, c * 0.6, shBox(fract(h.z / 1.6) - 0.5, 0.25, 0.01) * shBox(h.y - 1.7, 0.35, 0.01));
  } else {
    c = wallC;
    float u = h.x - x0;
    if (kind < 0.5) {         // shelves with goods
      vec2 g = floor(vec2(u * 6.0, h.y / 0.38));
      vec3 goods = mix(vec3(0.75, 0.30, 0.25), vec3(0.85, 0.75, 0.40), shHash(g + seed));
      goods = mix(goods, vec3(0.30, 0.45, 0.65), step(0.65, shHash(g.yx + seed)));
      c = mix(c, goods * (0.8 + 0.2 * shHash(g)), step(0.25, h.y) * step(h.y, 2.1) * step(0.15, fract(h.y / 0.38)));
    } else if (kind < 1.5) {  // bar: bottle shelves over a counter
      vec2 g = floor(vec2(u * 9.0, h.y / 0.3));
      c = mix(c, mix(vec3(0.25, 0.45, 0.20), vec3(0.75, 0.55, 0.25), shHash(g + seed)) * 1.2, step(1.4, h.y) * step(h.y, 2.3) * step(0.3, fract(u * 9.0)) * step(0.25, fract(h.y / 0.3)));
      c = mix(c, vec3(0.20, 0.13, 0.08), step(h.y, 1.05));
    } else if (kind < 2.5) {  // cinema foyer: lit film posters
      float px = fract(u / 1.5) - 0.5;
      vec3 poster = mix(vec3(0.85, 0.35, 0.15), vec3(0.20, 0.35, 0.75), shHash(vec2(floor(u / 1.5), cell))) * 1.8;
      c = mix(c, poster, shBox(px, 0.3, 0.01) * shBox(h.y - 1.9, 0.55, 0.01));
    } else {                  // office: desks, screens
      c = mix(c, vec3(0.30), step(h.y, 0.75) * step(0.72, h.y + 0.04));
    }
  }
  // furniture row 2 m behind the glass (in front of what the ray hit)
  float tf = (-2.0 - p.z) * inv.z;
  if (tf < t) {
    vec3 f = p + d * tf;
    float u = f.x - x0;
    float m = 0.0; vec3 fc = vec3(0.0);
    if (kind < 0.5) { m = step(abs(fract(u / 1.5) - 0.5), 0.38) * step(0.35, f.y) * step(f.y, 1.45) * step(0.12, fract(f.y / 0.28)); fc = mix(vec3(0.15), mix(vec3(0.7, 0.2, 0.2), vec3(0.9, 0.85, 0.75), shHash(vec2(floor(u * 8.0), cell))), 0.85); }
    else if (kind < 1.5) { float tb = fract(u / 1.5) - 0.5; m = max(shBox(tb, 0.38, 0.01) * shBox(f.y - 0.74, 0.03, 0.005), shBox(tb, 0.03, 0.005) * step(f.y, 0.74)); m = max(m, shBox(abs(tb) - 0.5, 0.18, 0.01) * step(f.y, 0.9) * step(0.42, f.y) * step(fract(f.y * 9.0), 0.5)); fc = vec3(0.22, 0.15, 0.10); }
    else if (kind < 2.5) { m = step(f.y, 1.1) * shBox(u - 1.5, 1.1, 0.01); fc = vec3(0.12, 0.05, 0.05); }
    else { m = step(f.y, 0.74) * step(0.70, f.y) * shBox(fract(u / 1.5) - 0.5, 0.4, 0.01); m = max(m, step(0.78, f.y) * step(f.y, 1.15) * shBox(fract(u / 1.5) - 0.5, 0.18, 0.01)); fc = vec3(0.10, 0.11, 0.12); }
    c = mix(c, fc, m);
  }
  // light falls off away from the window and between the lamps
  return c * light * mix(1.0, 0.45, clamp(t / D, 0.0, 1.0));
}
`;
const SHOP_FRAG = /* glsl */`
if (vShopUv.y < -5.0e4) {
  float code = -vShopUv.y;
  float kind = floor(code / 1.0e5) - 1.0;
  float hy = code - 1.0e5 * (kind + 1.0);
  vec3 N = normalize(vShopN);
  vec3 T = normalize(vec3(-N.z, 0.0, N.x));
  vec3 V = normalize(cameraPosition - vShopW);
  if (dot(V, N) < 0.0) N = -N;                 // seen from inside (double-sided)
  vec3 d = -vec3(dot(V, T), V.y, dot(V, N));
  d.z = min(d.z, -0.05);
  vec3 room;
  if (kind > 3.5) {
    // tinted glass (red panels): the shaft seen through the glass colour, which keeps more of its diffuse
    vec3 tint = vColor.rgb / max(max(vColor.r, vColor.g), max(vColor.b, 0.05));
    room = shaftRoom(vec3(vShopUv.x, hy, 0.0), d) * tint;
    diffuseColor.rgb *= 2.0;
  } else room = shopRoom(vec3(vShopUv.x, hy, 0.0), d, kind);
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 5.0);
  diffuseColor.rgb *= 0.15;
  totalEmissiveRadiance += room * 0.17 * (1.0 - fres);
}
`;

export function shopInterior(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SHOP_VERT_HEAD}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${SHOP_VERT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${SHOP_FRAG_HEAD}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${SHOP_FRAG}`);
  };
  mat.customProgramCacheKey = () => 'hero-flon-shop-v2';
}

function createMaterials(ctx, atlasCanvas, laceCanvas, ashlarCanvas) {
  const { THREE } = ctx;
  const mats = {};
  for (const name of MATS) {
    const d = DEF[name];
    const m = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: d.roughness, metalness: d.metalness ?? 0, side: THREE.DoubleSide,
      alphaTest: d.alphaTest ?? 0,
    });
    m.name = `hero-flon:${name}`;
    mats[name] = m;
  }
  shopInterior(mats.glass);
  // paint: atlas (uv) × vertex colour; plaster relief + roughness + AO in world metres (uv1)
  const atlas = new THREE.CanvasTexture(atlasCanvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  mats.paint.map = atlas;
  const lace = new THREE.CanvasTexture(laceCanvas);
  lace.colorSpace = THREE.SRGBColorSpace;
  lace.wrapS = lace.wrapT = THREE.RepeatWrapping;
  lace.repeat.set(1 / 4, 1 / 4);
  lace.anisotropy = atlas.anisotropy;
  mats.lace.map = lace;
  const ashlar = new THREE.CanvasTexture(ashlarCanvas);
  ashlar.colorSpace = THREE.SRGBColorSpace;
  ashlar.wrapS = ashlar.wrapT = THREE.RepeatWrapping;
  ashlar.repeat.set(1 / 4, 1 / 4);
  ashlar.anisotropy = atlas.anisotropy;
  mats.ashlar.map = ashlar;
  const own = [atlas, lace, ashlar];

  for (const [name, d] of Object.entries(DEF)) {
    const m = mats[name];
    const spec = d.detail || (d.set ? d : null);
    if (!spec) continue;
    loadPbrSet(ctx, spec.set, { repeat: [1 / spec.size, 1 / spec.size] }).then((r) => {
      if (!r || m.userData.disposed) return;
      if (d.detail) {
        // detail maps only, on uv1 (world metres); the colour stays the atlas
        for (const k of ['normalMap', 'roughnessMap', 'aoMap']) {
          if (!r.maps[k]) continue;
          const t = r.maps[k].clone();
          t.channel = 1; t.needsUpdate = true; own.push(t);
          m[k] = t;
        }
        if (m.normalMap) m.normalScale.set(0.6, 0.6);
        if (m.roughnessMap) m.roughness = 1;
      } else {
        Object.assign(m, r.maps);
        for (const k of ['aoMap']) if (m[k]) { const t = m[k].clone(); t.channel = 1; t.needsUpdate = true; own.push(t); m[k] = t; }
        if (r.maps.roughnessMap) m.roughness = 1;
        if (r.maps.metalnessMap) m.metalnessMap = null; // stone, tiles and gravel are dielectric
        m.color.setRGB(1 / d.mean[0], 1 / d.mean[1], 1 / d.mean[2]); // vertex colour = real albedo
      }
      m.needsUpdate = true;
    }).catch((e) => console.warn(`[hero-flon] PBR set ${spec.set} unavailable`, e?.message || e));
  }
  return { mats, own };
}

function toMeshes(THREE, kit, mats, group) {
  const out = [];
  for (const name of MATS) {
    const p = kit.parts[name];
    if (!p.pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(p.uv1, 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[name]);
    m.name = `hero-flon:${group}:${name}`;
    m.matrixAutoUpdate = false;
    m.updateMatrix();
    out.push(m);
  }
  return out;
}

/** (x, z) → underside (m) of the MAD canopy or the twins' glass roof, else null (ARCHITECTURE §5.6). */
export function makeCeiling(ceilings) {
  const inPoly = (poly, x, z) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  const boxes = ceilings.map((c) => {
    const xs = c.poly.map((p) => p[0]), zs = c.poly.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  });
  return (x, z) => {
    for (let i = 0; i < ceilings.length; i++) {
      const b = boxes[i];
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      if (inPoly(ceilings[i].poly, x, z)) return ceilings[i].y;
    }
    return null;
  };
}

export default {
  name: 'hero-flon',
  async load(ctx) {
    const { THREE, scene, assets, heightfield: hf } = ctx;
    const data = await assets.loadJSON(FLON_FILE);
    // the model build in steps of < 50 ms, one per frame
    const job = buildFlonSteps(data, (x, z) => hf.getHeight(x, z));
    const stepMs = [];
    for (const step of job.steps) {
      const t0 = performance.now();
      step();
      stepMs.push(+(performance.now() - t0).toFixed(1));
      await nextFrame();
    }
    const built = job.result();
    const tBuild = Math.max(...stepMs);
    const t1 = performance.now();
    const atlasCanvas = paintAtlas();
    const tAtlas = performance.now() - t1;
    await nextFrame();
    const t2 = performance.now();
    const laceCanvas = laceTile();
    const ashlarCanvas = ashlarTile();
    const tLace = performance.now() - t2;
    await nextFrame();
    const { mats, own } = createMaterials(ctx, atlasCanvas, laceCanvas, ashlarCanvas);

    const root = new THREE.Group();
    root.name = 'layer:hero-flon';
    const near = toMeshes(THREE, built.near, mats, 'near');
    const far = toMeshes(THREE, built.far, mats, 'far');
    const shadows = () => !!ctx.quality?.shadows;
    for (const m of [...near, ...far]) { m.castShadow = shadows(); m.receiveShadow = true; root.add(m); }
    for (const m of far) m.visible = false;
    // shadows (ARCHITECTURE §5.3): the detailed near meshes cast into the near cascades only (layer 7); the far
    // cascade gets one merged shell proxy (layer 6) while the near LOD is shown
    for (const m of near) m.layers.set(SHADOW_NEAR_LAYER);
    const proxyGeo = new THREE.BufferGeometry();
    {
      const parts = far.map((m) => m.geometry.attributes.position.array);
      const arr = new Float32Array(parts.reduce((n, a) => n + a.length, 0));
      let o = 0; for (const a of parts) { arr.set(a, o); o += a.length; }
      proxyGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      proxyGeo.computeBoundingSphere();
    }
    const proxyMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.name = 'hero-flon:shadow-proxy';
    proxy.layers.set(SHADOW_PROXY_LAYER);
    proxy.castShadow = shadows();
    proxy.matrixAutoUpdate = false;
    root.add(proxy);
    scene.add(root);

    // replace the generic buildings (ARCHITECTURE §5.6)
    const hidden = (ctx.hiddenBuildings ??= new Set());
    for (const id of built.ids) hidden.add(id);
    // Tour Bel-Air: the east part of the merged block 742 only
    const partList = (ctx.hiddenBuildingParts ??= []);
    for (const p of built.parts) partList.push(p);
    ctx.events?.emit?.('buildings:hidden', { ids: built.ids, parts: built.parts });

    // roof orthophotos: after the layer is up, low priority (never blocks ready)
    assets.loadBinary(ROOFS_FILE, { priority: 'low' })
      .then((buf) => createImageBitmap(new Blob([buf], { type: 'image/webp' })))
      .then((img) => { if (mats.paint.userData.disposed) return; drawRoofs(atlasCanvas, img); mats.paint.map.needsUpdate = true; img.close?.(); })
      .catch((e) => console.warn('[hero-flon] roofs', e?.message || e));

    const ceiling = makeCeiling(built.ceilings);
    (ctx.cameraCeilings ??= []).push(ceiling);

    const count = (ms) => ms.reduce((s, m) => s + m.geometry.attributes.position.count / 3, 0);
    const stats = {
      ids: built.ids, drawCallsNear: near.length, drawCallsFar: far.length,
      trianglesNear: count(near), trianglesFar: count(far),
      buildMs: +tBuild.toFixed(1), buildStepsMs: stepMs, parts: built.parts.map((p) => p.id), atlasMs: +tAtlas.toFixed(1), laceMs: +tLace.toFixed(1), buildings: built.info.buildings,
    };
    ctx.heroFlon = stats;

    const offQuality = ctx.events?.on?.('quality', (q) => { for (const m of [...near, ...far, proxy]) m.castShadow = !!q.shadows; });
    const bb = built.bbox, cam = new THREE.Vector3();
    let isNear = true;
    return {
      stats,
      update() {
        ctx.camera.getWorldPosition(cam);
        const dx = Math.max(bb.x0 - cam.x, 0, cam.x - bb.x1), dz = Math.max(bb.z0 - cam.z, 0, cam.z - bb.z1);
        const dy = Math.max(0, cam.y - 500);
        const d = Math.hypot(dx, dz, dy);
        const want = isNear ? d < NEAR_DIST + 15 : d < NEAR_DIST - 15;
        if (want !== isNear) {
          isNear = want;
          for (const m of near) m.visible = isNear;
          for (const m of far) m.visible = !isNear;
          proxy.visible = isNear;
        }
      },
      dispose() {
        const k = ctx.cameraCeilings?.indexOf(ceiling) ?? -1;
        if (k >= 0) ctx.cameraCeilings.splice(k, 1);
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root);
        for (const m of [...near, ...far]) m.geometry.dispose();
        proxyGeo.dispose(); proxyMat.dispose();
        for (const p of built.parts) { const k = ctx.hiddenBuildingParts?.indexOf(p) ?? -1; if (k >= 0) ctx.hiddenBuildingParts.splice(k, 1); }
        for (const m of Object.values(mats)) { m.userData.disposed = true; m.dispose(); }
        for (const t of own) t.dispose();
      },
    };
  },
};
