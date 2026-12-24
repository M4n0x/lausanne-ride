// hero-palud layer (Wave 8): hero models of the Hôtel de Ville (Place de la Palud) and the Palais de Rumine (Place
// de la Riponne). Owner: hero-palud agent. Data: public/data/hero-palud/palud.json (pipeline/hero-palud/build.mjs):
// LOD2 frames, heights and roof triangles; the architecture itself is procedural (hdv.js, rumine.js, geom.js).
//
// - Building replacement (ARCHITECTURE §5.6): the Rumine footprint (id 621) is hidden and fully rebuilt. The Hôtel
//   de Ville shares block 814 with its neighbours, so it is an overlay on the generic block (see hdv.js).
// - Materials: 4 per building (stone with procedural ashlar joints over the facade-molasse PBR set, roof tiles,
//   paint (metal, wood, painted details), glass). Vertex colours are real linear albedo; textured materials divide by
//   the set's mean albedo when the maps arrive (never blocking `ready`).
// - Château Saint-Maire (footprint 472) and Église Saint-Laurent (750) are hidden and rebuilt too (landmarks.js).
// - LOD per building: "near" (< NEAR_DIST m from the camera, full detail, 4 draw calls) or "far" (stone + roof, 2
//   draw calls: paint and glass are merged into the stone part), never both. The four sit ≥ 200 m apart, so at most
//   one is near: ≤ 4 + 3 × 2 = 10 calls before frustum culling, typically 4–6. CPU per frame: four distance checks.
// - Shadows (ARCHITECTURE §5.3): near meshes cast on SHADOW_NEAR_LAYER (near cascades); while a building is near, a
//   position-only proxy of its far model casts into the far cascade (SHADOW_PROXY_LAYER).
import { Builder, makeFrame } from './geom.js';
import { buildHdv } from './hdv.js';
import { buildRumine, porticoCeiling } from './rumine.js';
import { buildStMaire, buildStLaurent } from './landmarks.js';
import { PALUD_FILE } from './colliders.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';
import { pbrMaps } from '../../core/pbr.js';

export const NEAR_DIST = 160; // m (hysteresis ±15 m)

const MATS = {
  stone: { set: 'facade-molasse', size: 2.4, mean: [0.5313, 0.5255, 0.4823], roughness: 0.92, shadow: true },
  roof: { set: 'roof-tiles', size: 2.0, mean: [0.2815, 0.1051, 0.0541], roughness: 0.85, shadow: true },
  paint: { roughness: 0.62, metalness: 0.15, shadow: true },
  glass: { roughness: 0.07, metalness: 0.0, envMapIntensity: 1.4, shadow: true },
};

// Masonry joints and per-block tone, read from the vertex attribute `pat` (geom.js) and the metre UVs.
const STONE_PARS = /* glsl */`
varying float vPat;
varying vec2 vSUv;
float hpH21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// → x: joint mask (0 joint … 1 face), y: block tone 0..1, z: bump height, w: bump fade (joints narrower than a
// pixel lose their bump: their derivatives alias into bright specular dashes at grazing angles)
vec4 hpMasonry(vec2 uv, float pat) {
  if (pat < 0.5) return vec4(1.0, 0.5, 1.0, 0.0);
  // 5: brick (Château Saint-Maire): 27 × 7.5 cm stretcher courses
  float ch = pat < 1.5 ? 0.42 : (pat < 2.5 ? 0.56 : (pat < 3.5 ? 0.47 : (pat < 4.5 ? 0.56 : 0.075)));
  float bl = pat < 1.5 ? 1.05 : (pat < 2.5 ? 1.7 : (pat < 3.5 ? 1.25 : (pat < 4.5 ? 1.1 : 0.27)));
  float jw = pat < 1.5 ? 0.012 : (pat < 2.5 ? 0.085 : (pat < 3.5 ? 0.012 : (pat < 4.5 ? 0.06 : 0.011)));
  float row = floor(uv.y / ch);
  float u = uv.x + (pat > 4.5 ? mod(row, 2.0) * 0.5 : hpH21(vec2(row, 3.1))) * bl;
  float col = floor(u / bl);
  float fx = fract(u / bl) * bl, fy = fract(uv.y / ch) * ch;
  float dx = min(fx, bl - fx), dy = min(fy, ch - fy);
  float d = (pat > 1.5 && pat < 2.5) ? min(dy, dx * 2.5) : min(dx, dy);
  float px = max(fwidth(uv.x), fwidth(uv.y));
  float jwE = max(jw, px * 1.5);
  float j = smoothstep(0.0, jwE, d);
  float fade = clamp((jw / jwE - 0.35) / 0.65, 0.0, 1.0);
  return vec4(j, hpH21(vec2(col, row + 17.0)), j, fade);
}
float hpNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hpH21(i), hpH21(i + vec2(1, 0)), f.x), mix(hpH21(i + vec2(0, 1)), hpH21(i + vec2(1, 1)), f.x), f.y);
}
vec3 hpPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos);
  vec3 R1 = cross(sy, surf_norm), R2 = cross(surf_norm, sx);
  float det = dot(sx, R1) * faceDir;
  vec3 g = sign(det) * (dHdxy.x * R1 + dHdxy.y * R2);
  // limit the tilt (≤ ~35°) and guard degenerate (grazing) pixels
  float gl = length(g), lim = 0.7 * abs(det);
  if (gl > lim) g *= lim / max(gl, 1e-12);
  vec3 r = abs(det) * surf_norm - g;
  return dot(r, r) > 1e-20 ? normalize(r) : surf_norm;
}
`;

function stoneShader(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float pat;\nvarying float vPat;\nvarying vec2 vSUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPat = pat;\nvSUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${STONE_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 hpM = hpMasonry(vSUv, vPat);
        float hpTone = vPat > 4.5 ? 0.74 + 0.48 * hpM.y : (vPat > 1.5 && vPat < 2.5 || vPat > 3.5 ? 0.84 + 0.3 * hpM.y : 0.92 + 0.16 * hpM.y);
        // light lime mortar; once the joints are sub-pixel the wall shows the area average (mostly brick), not mortar
        if (vPat > 4.5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))) * vec3(1.45, 1.4, 1.3), diffuseColor.rgb * mix(1.0, hpTone, hpM.w), mix(0.86, hpM.x, hpM.w));
        else diffuseColor.rgb *= mix(vPat > 1.5 && vPat < 2.5 ? 0.42 : (vPat > 3.5 ? 0.5 : 0.74), 1.0, hpM.x) * (vPat > 0.5 ? hpTone : 1.0);
        // weathering: soot streaks running down (stretched noise), broad patches
        float hpS = hpNoise(vec2(vSUv.x * 1.3, vSUv.y * 0.09)) * 0.6 + hpNoise(vec2(vSUv.x * 0.21, vSUv.y * 0.21)) * 0.4;
        diffuseColor.rgb *= mix(1.05, 0.74, smoothstep(0.35, 0.95, hpS));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float hpB = vPat > 1.5 && vPat < 2.5 ? 0.05 : (vPat > 4.5 ? 0.012 : (vPat > 3.5 ? 0.035 : 0.012));
        vec2 hpD = vec2(dFdx(hpM.z), dFdy(hpM.z)) * hpB * hpM.w;
        if (vPat > 0.5 && hpM.w > 0.0) normal = hpPerturb(-vViewPosition, normal, hpD, faceDirection);`);
  };
  m.customProgramCacheKey = () => 'hero-palud-stone-v6';
}

function createMaterials(ctx) {
  const { THREE } = ctx;
  const mats = {};
  for (const [name, d] of Object.entries(MATS)) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: d.roughness, metalness: d.metalness ?? 0, side: THREE.DoubleSide });
    // double-sided everywhere: the Rumine courts and its through-passages (open ground floors of the generic
    // collider) let riders see walls from behind; a culled back leaves window planes floating (visual QA oldtown-01)
    if (d.envMapIntensity) m.envMapIntensity = d.envMapIntensity;
    m.name = `hero-palud:${name}`;
    if (name === 'stone') stoneShader(m);
    if (name === 'roof') { // the ambient light of the generic roofs (buildings/facade.js FRAG_AO)
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 2.3;'); };
      m.customProgramCacheKey = () => 'hero-palud-roof-v1';
    }
    mats[name] = m;
    if (d.set) {
      pbrMaps(ctx, m, d.set, {
        repeat: [1 / d.size, 1 / d.size],
        apply: (r) => {
          if (r.maps.roughnessMap) m.roughness = 1;
          if (r.maps.metalnessMap) m.metalness = 1;
          m.color.setRGB(1 / d.mean[0], 1 / d.mean[1], 1 / d.mean[2]);
        },
      });
    }
  }
  return mats;
}

/** Builder parts → one mesh per material. */
function toMeshes(THREE, B, mats, name) {
  const out = [];
  for (const m of Object.keys(MATS)) {
    const p = B.parts[m];
    if (!p || !p.pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.nrm), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.col), 3));
    const uv = new THREE.BufferAttribute(new Float32Array(p.uv), 2);
    g.setAttribute('uv', uv);
    g.setAttribute('uv1', uv);
    if (m === 'stone') g.setAttribute('pat', new THREE.BufferAttribute(new Float32Array(p.pat), 1));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mats[m]);
    mesh.name = `hero-palud:${name}:${m}`;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.userData.shadow = MATS[m].shadow;
    out.push(mesh);
  }
  return out;
}

const frameOf = (d) => makeFrame(d.frame.o, d.frame.t, d.frame.n);
const nextFrame = () => new Promise((r) => setTimeout(r, 0)); // yield (not rAF: a hidden tab must not stall load)

/** Far LOD: paint and glass go into the stone part (pattern 0) → 2 draw calls per far model. */
function flattenFar(B) {
  const s = B.parts.stone;
  for (const m of ['paint', 'glass']) {
    const p = B.parts[m];
    if (!p) continue;
    for (const k of ['pos', 'col', 'uv', 'nrm']) for (let i = 0; i < p[k].length; i++) s[k].push(p[k][i]);
    for (let i = 0; i < p.pat.length; i++) s.pat.push(0);
    delete B.parts[m];
  }
  return B;
}

/** Model builders by key (data → Builder). */
const MODELS = {
  hdv: (B, data, lod, o) => buildHdv(B, frameOf(data.hdv), data.hdv, { lod, deep: o.deep }),
  rumine: (B, data, lod, o) => buildRumine(B, frameOf(data.rumine), data.rumine, { lod, hf: o.hf }),
  stmaire: (B, data, lod, o) => buildStMaire(B, frameOf(data.stmaire), data.stmaire, { lod, hf: o.hf }),
  stlaurent: (B, data, lod, o) => buildStLaurent(B, frameOf(data.stlaurent), data.stlaurent, { lod, hf: o.hf }),
};
const buildOne = (key, data, lod, o) => { const B = new Builder(); MODELS[key](B, data, lod, o); B.F = null; return lod === 'far' ? flattenFar(B) : B; };

/** Build all models (Node-safe; used by tests): → { hdv: {near, far}, rumine: …, stmaire: …, stlaurent: … }. */
export function buildAll(data, hf, { deep = data.hdv.hide.length > 0 } = {}) {
  const out = {};
  for (const key of Object.keys(MODELS)) {
    if (!data[key]) continue;
    for (const lod of ['near', 'far']) (out[key] ??= {})[lod] = buildOne(key, data, lod, { deep, hf });
  }
  return out;
}

export default {
  name: 'hero-palud',
  async load(ctx) {
    const { THREE, scene, assets, heightfield: hf } = ctx;
    const data = await assets.loadJSON(PALUD_FILE);
    const t0 = performance.now();

    // building replacement (§5.6): hide the generic Rumine (and the Hôtel de Ville once it has its own id)
    const ids = [...data.rumine.hide, ...data.hdv.hide, ...(data.stmaire?.hide ?? []), ...(data.stlaurent?.hide ?? [])];
    // the Hôtel de Ville is part of block 814: ask for a part-hide (its OSM outline). Until the buildings layer
    // shows it handles parts (layer.hiddenParts, or the 'buildings:parts-applied' event) the model stays an overlay
    // on the generic block; then it switches to the deep version (3.2 m arcades + the LOD2 shell it replaces).
    const part = data.hdv.part ? { id: data.hdv.part.id, ring: data.hdv.part.ring } : null;
    // + tiny rings around generic triangles that reach into the gallery (a ground-floor passage's ceiling slab)
    const myParts = part ? [part, ...(data.hdv.extraParts ?? []).map((p) => ({ id: p.id, ring: p.ring }))] : [];
    if (myParts.length) (ctx.hiddenBuildingParts ??= []).push(...myParts);
    if (ids.length) {
      const set = (ctx.hiddenBuildings ??= new Set());
      for (const id of ids) set.add(id);
    }
    if (ids.length || part) ctx.events?.emit?.('buildings:hidden', { ids });
    const partsSupported = () => !!ctx.layers?.buildings?.hiddenParts;
    let hdvDeep = data.hdv.hide.length > 0 || (!!part && partsSupported());

    const root = new THREE.Group();
    root.name = 'layer:hero-palud';
    const mats = createMaterials(ctx);
    const stats = { drawCalls: 0, triangles: {}, buildMs: {} };
    const groups = {};
    const shadows = () => !!ctx.quality?.shadows;
    const addGroup = (name, B) => {
      const g = new THREE.Group();
      g.name = `hero-palud:${name}`;
      for (const m of toMeshes(THREE, B, mats, name)) {
        m.castShadow = m.userData.shadow && shadows(); m.receiveShadow = true;
        // near detail casts into the near cascades only (ARCHITECTURE §5.3); the far cascade gets the proxy below
        if (name.endsWith(':near')) m.layers.set(SHADOW_NEAR_LAYER);
        g.add(m);
      }
      stats.triangles[name] = B.triangles;
      root.add(g);
      return g;
    };
    const buildings = Object.keys(MODELS).filter((k) => data[k]).map((key) => ({
      key, build: (lod) => buildOne(key, data, lod, { deep: hdvDeep, hf }),
    }));
    /** Shadow proxy (layer 6) of the far model: the far cascade's caster while the near model is shown. */
    const proxyMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const makeProxy = (b) => {
      if (b.proxy) { root.remove(b.proxy); b.proxy.geometry.dispose(); }
      const geo = new THREE.BufferGeometry();
      const arrs = b.far.children.map((m) => m.geometry.attributes.position.array);
      const arr = new Float32Array(arrs.reduce((n, a) => n + a.length, 0));
      let o = 0; for (const a of arrs) { arr.set(a, o); o += a.length; }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      geo.computeBoundingSphere();
      const p = new THREE.Mesh(geo, proxyMat);
      p.name = `hero-palud:${b.key}:shadow-proxy`;
      p.layers.set(SHADOW_PROXY_LAYER);
      p.castShadow = shadows(); p.userData.shadow = true;
      p.matrixAutoUpdate = false; p.visible = false;
      root.add(p);
      b.proxy = p;
    };
    // far versions now (presentable for the flyover), near versions one per frame afterwards
    for (const b of buildings) {
      const t = performance.now();
      const B = b.build('far');
      b.far = addGroup(`${b.key}:far`, B);
      makeProxy(b);
      stats.buildMs[`${b.key}:far`] = Math.round(performance.now() - t);
      b.far.updateMatrixWorld(true);
      const s = new THREE.Box3().setFromObject(b.far).getBoundingSphere(new THREE.Sphere());
      b.center = s.center; b.radius = s.radius;
      await nextFrame();
    }
    scene.add(root);
    let disposed = false;
    (async () => {
      for (const b of buildings) {
        await nextFrame();
        if (disposed) return;
        const t = performance.now();
        const g = addGroup(`${b.key}:near`, b.build('near'));
        if (b.near) dropGroup(b.near); // replaced by switchDeep() meanwhile
        b.near = g;
        b.near.visible = false;
        stats.buildMs[`${b.key}:near`] = Math.round(performance.now() - t);
      }
    })();

    const dropGroup = (g) => { if (!g) return; root.remove(g); g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); };
    /** Overlay → deep Hôtel de Ville, once the generic walls under it are gone (part-hide applied). */
    async function switchDeep() {
      if (hdvDeep || disposed) return;
      hdvDeep = true;
      stats.hdvMode = 'deep';
      const b = buildings[0];
      const far = addGroup('hdv:far', b.build('far'));
      far.visible = b.far.visible;
      dropGroup(b.far); b.far = far;
      makeProxy(b);
      await nextFrame();
      if (disposed) return;
      const nearG = addGroup('hdv:near', b.build('near'));
      nearG.visible = !!b.near?.visible;
      dropGroup(b.near); b.near = nearG;
    }
    stats.hdvMode = hdvDeep ? 'deep' : 'overlay';
    const offParts = ctx.events?.on?.('buildings:parts-applied', (e) => {
      if (!part || (e?.ids && !e.ids.includes(part.id))) return;
      switchDeep();
    });

    // camera ceiling (§5.6): the Rumine portico
    const ceiling = porticoCeiling(frameOf(data.rumine), data.rumine);
    (ctx.cameraCeilings ??= []).push(ceiling);

    const offQuality = ctx.events?.on?.('quality', (q) => root.traverse((o) => { if (o.isMesh) o.castShadow = o.userData.shadow && !!q.shadows; }));
    stats.loadMs = Math.round(performance.now() - t0);
    ctx.heroPalud = stats;
    const cam = new THREE.Vector3();
    return {
      stats,
      update() {
        if (!hdvDeep && part && partsSupported()) switchDeep();
        ctx.camera.getWorldPosition(cam);
        let calls = 0;
        for (const b of buildings) {
          const d = cam.distanceTo(b.center) - b.radius * 0.5;
          const wantNear = !!b.near && (b.isNear ? d < NEAR_DIST + 15 : d < NEAR_DIST - 15);
          b.isNear = wantNear;
          if (b.near) b.near.visible = wantNear;
          b.far.visible = !wantNear;
          if (b.proxy) b.proxy.visible = wantNear;
          calls += (wantNear ? b.near : b.far).children.length;
        }
        stats.drawCalls = calls;
      },
      dispose() {
        disposed = true;
        const k = ctx.cameraCeilings?.indexOf(ceiling) ?? -1;
        if (k >= 0) ctx.cameraCeilings.splice(k, 1);
        if (typeof offQuality === 'function') offQuality();
        if (typeof offParts === 'function') offParts();
        if (myParts.length && ctx.hiddenBuildingParts) {
          ctx.hiddenBuildingParts = ctx.hiddenBuildingParts.filter((p) => !myParts.includes(p));
          ctx.events?.emit?.('buildings:hidden', { ids: [] });
        }
        scene.remove(root);
        root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
        for (const m of Object.values(mats)) { m.userData.disposed = true; m.dispose(); }
        proxyMat.dispose();
      },
    };
  },
};
