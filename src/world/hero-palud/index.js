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
// - LOD per building: "near" (< NEAR_DIST m from the camera, full detail, 4 draw calls) or "far" (stone + roof:
//   paint and glass are merged into the stone part; the far models of all buildings are one mesh each, farPool), never both. CPU per frame: one distance check each.
// - Wave 19: Notre-Dame du Valentin (notredame.js), the Synagogue (synagogue.js), the Palais de justice de Montbenon
//   (justice.js), the forecourt of the Palais de Rumine (perron.js), the Tribunal fédéral (tribunal.js), the Piscine de Mon-Repos (piscine.js),
//   the Capitole cinema (capitole.js), the terrace of the Hôtel de la Paix (paix.js), the Casino de Montbenon (casino.js), the Tour de l'Ale (ale.js), the Ancien évêché (eveche.js), the Parlement (parlement.js), the painted stage on the hill of Montriond (montriond.js); kit.js: walls with windows, tiled roofs, railings.
// - The university hospital (CHUV): chuv.js, bugnon44.js, enfants.js (children's hospital), maternite.js (parts of its block), nestle.js and instituts.js (fronts only); bands, panels and rows of windows as single quads (facade.js, facade-shader.js).
// - known.js: houses that keep their surveyed roof and collider and get their real fronts (fronts.js): Académie, Lausanne Palace …; the Royal Savoy brings its own roofs and its gate too (savoy.js, savoy-roof.js: `ownRoof`)
// - horloge.js, horloge-show.js: the Horloge de la Palud with its show (report 90): front of the house and stage in the model of the Hôtel de Ville, all that moves in one mesh.
// - roches.js, arcades.js: stairs and walls in the open, no houses (PLACES): the Escaliers des Grandes-Roches; the north side of the museums' square with its arches, stairs and lift tower, the old wall beside it, two low houses on that wall and the fence of flat bars along the railway (w30).
// - Shadows (ARCHITECTURE §5.3): near meshes cast on SHADOW_NEAR_LAYER (near cascades); while a building is near, a
//   position-only proxy of its far model casts into the far cascade (SHADOW_PROXY_LAYER).
import { Builder, makeFrame } from './geom.js';
import { buildHdv } from './hdv.js';
import { buildVault } from './hdv-passage.js';
import { buildLouve } from './hdv-louve.js';
import { buildRumine, porticoCeiling } from './rumine.js';
import { buildStMaire, buildStLaurent } from './landmarks.js';
import { ND, ndFrame, buildNotreDame } from './notredame.js';
import { buildSynagogue } from './synagogue.js';
import { buildChurch, CH } from './churches.js';
import { coHide } from './croix.js';
import { buildJustice } from './justice.js';
import { buildTribunal, tribunalFlags } from './tribunal.js';
import { palaceFlags } from './palace.js';
import { savoyFlags } from './savoy-roof.js';
import { createFlagMaterial, createFlagSet } from '../flags/cloth.js';
import { buildPiscine, pmHide } from './piscine.js';
import { buildMontchoisi } from './montchoisi.js';
import { buildCasino } from './casino.js';
import { buildAle } from './ale.js';
import { buildEveche, evHide } from './eveche.js';
import { buildParlement, pvHide, pvHideGate, pvHideHall } from './parlement.js';
import { buildChuv } from './chuv.js';
import { buildBugnon44 } from './bugnon44.js';
import { buildEnfants } from './enfants.js';
import { buildMaternite, mtHide } from './maternite.js';
import { buildRasude } from './rasude.js';
import { buildTreyblanc } from './treyblanc.js';
import { ROOF_LIGHT } from '../buildings/roof-light.js';
import { buildMontriond } from './montriond.js';
import { buildOuchy3, o3Hide, o3Details } from './ouchy3.js';
import { buildNestle, nsHide, nsDetails } from './nestle.js';
import { buildInstituts, instHide, instDetails } from './instituts.js';
import { buildCapitole, cpHide, cpCeiling } from './capitole.js';
import { buildPaix, phHide, phCeiling } from './paix.js';
import { rpCeiling } from './parking-repos.js';
import { PARKS, goneShops } from './car-parks-plan.js';
import { buildPark, parkCeiling } from './car-parks.js';
import { buildRoches } from './roches.js';
import { buildArcades, buildVaults, buildRailside } from './arcades.js';
import { lowsHide } from './arcades-plan.js';
import { acCeiling } from './arcade.js';
import { buildHorloge, hlHide } from './horloge.js';
import { createHorloge } from './horloge-show.js';
import { KNOWN, knownParts } from './known.js';
import { PALUD_FILE } from './colliders.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';
import { pbrMaps } from '../../core/pbr.js';
import { FACADE_PARS } from './facade-shader.js';
import { glassShader, panes, F0 } from './glass.js';
import { ROCKFACE } from '../walls/rockface.js';
import { FLAT_TILES } from '../walls/flat-tiles.js';
import { leafy } from '../walls/leaves.js';
import { looseLeaves } from '../walls/loose-leaves.js';
import { barsShader } from '../../core/bars.js';
import { IRONWORK } from '../walls/ironwork.js';
import { GROOVES } from '../walls/grooves.js';

export const NEAR_DIST = 160; // m (hysteresis ±15 m)

const MATS = {
  stone: { set: 'facade-molasse', size: 2.4, mean: [0.5313, 0.5255, 0.4823], roughness: 0.92, shadow: true },
  roof: { set: 'roof-tiles', size: 2.0, mean: [0.2815, 0.1051, 0.0541], roughness: 0.85, shadow: true },
  paint: { roughness: 0.62, metalness: 0.15, shadow: true },
  glass: { roughness: 0.07, metalness: 0.0, envMapIntensity: 1.4, shadow: true },
  pane: { roughness: 0.05, metalness: 0.0, envMapIntensity: 1.4, shadow: false, opacity: 0.4 }, // glass to look through (the hall of the Piscine de Mon-Repos, the canopies of the Capitole)
  leaves: { roughness: 0.85, shadow: true }, // ivy (roches.js)
  loose: { roughness: 0.85, shadow: false }, // ragged bunches before a skin of leaves (bunches.js); the skin casts the shadow
  bars: { shadow: false }, // railings of upright bars, one sheet each (arcades.js, src/core/bars.js)
  neon: { roughness: 0.6, metalness: 0, shadow: false, glow: 3 }, // tubes, lit signs and screens (Capitole): as bright as their colour says, lights nothing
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
  float ch = pat < 1.5 ? 0.42 : (pat < 2.5 ? 0.56 : (pat < 3.5 ? 0.47 : (pat < 4.1 ? 0.56 : (pat < 4.5 ? 0.31 : 0.075))));
  float bl = pat < 1.5 ? 1.05 : (pat < 2.5 ? 1.7 : (pat < 3.5 ? 1.25 : (pat < 4.1 ? 1.1 : (pat < 4.5 ? 0.52 : 0.27))));
  float jw = pat < 1.5 ? 0.012 : (pat < 2.5 ? 0.085 : (pat < 3.5 ? 0.012 : (pat < 4.1 ? 0.06 : (pat < 4.5 ? 0.035 : 0.011))));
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
      .replace('#include <common>', `#include <common>\n${STONE_PARS}\n${ROCKFACE}\n${FLAT_TILES}\n${GROOVES}\nfloat hpRise = 0.0;\n${FACADE_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 hpM = hpMasonry(vSUv, vPat);
        float hpTone = vPat > 4.5 ? 0.74 + 0.48 * hpM.y : (vPat > 1.5 && vPat < 2.5 || vPat > 3.5 ? 0.84 + 0.3 * hpM.y : 0.92 + 0.16 * hpM.y);
        // light lime mortar; once the joints are sub-pixel the wall shows the area average (mostly brick), not mortar
        if (vPat > 4.5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.333))) * vec3(1.45, 1.4, 1.3), diffuseColor.rgb * mix(1.0, hpTone, hpM.w), mix(0.86, hpM.x, hpM.w));
        else diffuseColor.rgb *= mix(vPat > 1.5 && vPat < 2.5 ? 0.42 : (vPat > 3.5 ? 0.5 : 0.74), 1.0, hpM.x) * (vPat > 0.5 ? hpTone : 1.0);
        // weathering: soot streaks running down (stretched noise), broad patches
        float hpS = hpNoise(vec2(vSUv.x * 1.3, vSUv.y * 0.09)) * 0.6 + hpNoise(vec2(vSUv.x * 0.21, vSUv.y * 0.21)) * 0.4;
        // -1: smooth white or cream render (Notre-Dame du Valentin): no stone grain, faint streaks
        // -2: squared stone with rough faces, -3: darker, longer and flatter; -4: old render, -5: stained concrete, -6: washed concrete (rockface.js), -7: flat clay tiles (flat-tiles.js), -8: plaster with level grooves (grooves.js)
        if (vPat < -1.5) {
          float pw = max(length(dFdx(vSUv)), length(dFdy(vSUv)));
          if (vPat < -7.5) { vec2 g = grooves(vSUv.y, pw); hpRise = g.y; diffuseColor.rgb = vColor.rgb * g.x * mix(1.0, 0.9, smoothstep(0.35, 0.95, hpS)); }
          else if (vPat < -6.5) diffuseColor.rgb = vColor.rgb * flatTiles(vSUv, pw);
          else if (vPat > -2.9 && vPat < -2.5) { vec4 r = rockFace(vSUv, pw, vec4(0.28, 0.47, 0.004, 0.03), 0.06); hpRise = r.z; diffuseColor.rgb = rockColour(vColor.rgb, r, vec2(0.26, 1.0), mix(vColor.rgb * 1.3, vec3(0.6, 0.54, 0.43), 0.5)); }   // (squared stone, its faces and its broad pale joints nearly in one plane)
          else if (vPat > -3.5) { vec4 r = vPat > -2.5 ? rockFace(vSUv, pw, vec4(0.25, 0.44, 0.034, 0.026)) : rockFace(vSUv, pw, vec4(0.24, 0.6, 0.016, 0.018)); hpRise = r.z; diffuseColor.rgb = rockColour(vColor.rgb, r, vec2(vPat > -2.5 ? 0.42 : 0.3, 1.0), mix(vColor.rgb, vec3(0.46, 0.45, 0.42), 0.65)); }   // (its joints stay pale where the stones are sooty)
          else diffuseColor.rgb = vPat > -4.5 ? oldRender(vColor.rgb, vSUv, pw) : vPat > -5.5 ? oldConcrete(vColor.rgb, vSUv, pw) : washed(vColor.rgb, vSUv, pw);
        }
        else if (vPat < -0.5) diffuseColor.rgb = vColor.rgb * mix(1.0, 0.9, smoothstep(0.35, 0.95, hpS));
        else if (vPat < 5.5) diffuseColor.rgb *= mix(1.05, 0.74, smoothstep(0.35, 0.95, hpS));
        else {
          if (vPat > 20.5) { // what a mirror shows depends on where it hangs and who looks
            vec3 V = normalize(vViewPosition), n = normalize(vNormal); if (dot(n, V) < 0.0) n = -n;
            hpP = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz; hpN = (vec4(n, 0.0) * viewMatrix).xyz; hpR = (vec4(reflect(-V, n), 0.0) * viewMatrix).xyz;
          }
          diffuseColor.rgb = hpFacade(vSUv, vPat, vColor.rgb); // panels and rows of windows (facade-shader.js)
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vPat > 5.5) roughnessFactor = hpF0 >= 0.0 ? hpRough : mix(0.9, 0.08, hpGlass); else if (vPat < -6.5 && vPat > -7.5) roughnessFactor = 0.92;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nif (vPat > 15.5) { material.specularColor = hpF0 >= 0.0 ? vec3(hpF0) : mix(material.specularColor, vec3(${F0}), hpGlass); material.specularColorBlended = material.specularColor; }`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nif (vPat < -6.5 && vPat > -7.5) reflectedLight.indirectDiffuse *= 1.0 + 1.3 * clamp(dot(normal, viewMatrix[1].xyz), 0.0, 1.0);\nif (hpF0 >= 0.0) reflectedLight.directSpecular = min(reflectedLight.directSpecular * (hpRough > 0.2 ? 0.3 : 1.0), vec3(1.2));') // the sun in polished steel: a glint, no flash
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float hpB = vPat > 1.5 && vPat < 2.5 ? 0.05 : (vPat > 4.5 ? 0.012 : (vPat > 3.5 ? 0.035 : 0.012));
        vec2 hpD = vec2(dFdx(hpM.z), dFdy(hpM.z)) * hpB * hpM.w;
        if (vPat < -1.5) normal = hpPerturb(-vViewPosition, nonPerturbedNormal, vec2(dFdx(hpRise), dFdy(hpRise)), faceDirection);
        else if (vPat > 5.5) normal = nonPerturbedNormal;
        else if (vPat < -1.1) normal = normalize(mix(nonPerturbedNormal, normal, 0.1));
        else if (vPat > 0.5 && hpM.w > 0.0) normal = hpPerturb(-vViewPosition, normal, hpD, faceDirection);`);
  };
  m.customProgramCacheKey = () => 'hero-palud-stone-v23';
}

function createMaterials(ctx) {
  const { THREE } = ctx;
  const mats = {};
  for (const [name, d] of Object.entries(MATS)) {
    if (name === 'bars') { const m = mats.bars = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide }); m.name = 'hero-palud:bars'; m.defines.THIN = ''; barsShader(m, { code: 'pat', key: 'hero-palud-bars-v2', ornament: IRONWORK }); continue; }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: d.roughness, metalness: d.metalness ?? 0, side: THREE.DoubleSide });
    // double-sided everywhere: the Rumine courts and its through-passages (open ground floors of the generic
    // collider) let riders see walls from behind; a culled back leaves window planes floating (visual QA oldtown-01)
    if (d.envMapIntensity) m.envMapIntensity = d.envMapIntensity;
    if (d.opacity) { m.transparent = true; m.opacity = d.opacity; m.depthWrite = false; }
    m.name = `hero-palud:${name}`;
    if (d.glow) { // (as the neon texts of src/world/signs)
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance = vColor.rgb * ${d.glow.toFixed(1)};`); };
      m.customProgramCacheKey = () => 'hero-palud-glow-v1';
    }
    if (name === 'stone') stoneShader(m);
    if (name === 'glass') glassShader(m);
    if (name === 'leaves') leafy(m);
    if (name === 'loose') looseLeaves(m);
    if (name === 'roof') { // the ambient light of the generic roofs (buildings/facade.js FRAG_AO)
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${ROOF_LIGHT}`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse = roofSky(reflectedLight.indirectDiffuse, step(0.97, abs(dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))));'); };
      m.customProgramCacheKey = () => 'hero-palud-roof-v2';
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
    g.setAttribute('normal', new THREE.BufferAttribute(p.spread('nrm', new Float32Array(9 * p.n)), 3));
    g.setAttribute('color', new THREE.BufferAttribute(p.spread('col', new Float32Array(9 * p.n)), 3));
    const uv = new THREE.BufferAttribute(new Float32Array(p.uv), 2);
    g.setAttribute('uv', uv);
    g.setAttribute('uv1', uv);
    if (m === 'stone' || m === 'bars') g.setAttribute('pat', new THREE.BufferAttribute(p.spread('pat', new Float32Array(3 * p.n)), 1));
    if (m === 'glass') { const w = panes(p); g.setAttribute('pane', new THREE.BufferAttribute(w.pane, 4)); g.setAttribute('room', new THREE.BufferAttribute(w.room, 1)); }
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

/**
 * All far models in one mesh per material (w19: 17 buildings × stone + roof were 30 draw calls in every pass). They stand all over the town, so
 * each is a part of its own in a BatchedMesh: every camera and shadow map leaves out those it does not see.
 * parts: [{ key, far: Group }] → { meshes, show(isFar: key → bool) }
 */
export function farPool(THREE, parts, mats) {
  const meshes = [], pools = [];
  for (const name of ['stone', 'roof']) {
    const own = parts.map((b) => ({ key: b.key, g: b.far.children.find((m) => m.name.endsWith(`:${name}`))?.geometry })).filter((o) => o.g);
    if (!own.length) continue;
    const m = new THREE.BatchedMesh(own.length, own.reduce((n, o) => n + o.g.attributes.position.count, 0), 0, mats[name]);
    const ids = own.map((o) => ({ key: o.key, id: m.addInstance(m.addGeometry(o.g)) }));
    m.sortObjects = false;
    m.computeBoundingSphere();
    m.name = `hero-palud:far:${name}`; m.matrixAutoUpdate = false; m.updateMatrix(); m.userData.shadow = MATS[name].shadow;
    meshes.push(m); pools.push({ m, ids });
  }
  return {
    meshes,
    show(isFar) {
      for (const { m, ids } of pools) {
        m.visible = false;
        for (const { key, id } of ids) { const on = isFar(key); m.setVisibleAt(id, on); m.visible ||= on; }
      }
    },
  };
}

const frameOf = (d) => makeFrame(d.frame.o, d.frame.t, d.frame.n);
const nextFrame = () => new Promise((r) => setTimeout(r, 0)); // yield (not rAF: a hidden tab must not stall load)

/** Far LOD: paint and glass go into the stone part (pattern 0; upright panes 16, their uv: number + share of the width, 2 x kind + share of the height) → 2 draw calls per far model. */
export function flattenFar(B) {
  const s = B.parts.stone;
  for (const m of ['paint', 'glass']) {
    const p = B.parts[m];
    if (!p) continue;
    const from = s.n; s.add(p, 0);
    if (m === 'glass') {
      const { pane, room } = panes(p), o = 6 * from, { uv, one: { pat } } = s;
      for (let i = 0; i < room.length; i++) { const [x, y, w, h] = pane.subarray(4 * i, 4 * i + 4), kind = Math.floor(room[i] + 1e-4), on = h > 0.25 && kind < 2.5; if (on) { pat[from + ((i / 3) | 0)] = 16; uv[o + 2 * i] = Math.floor((room[i] - kind) * 1024 + 0.5) + 0.001 + 0.998 * (0.5 + x / (2 * w || 1)); uv[o + 2 * i + 1] = 2 * kind + (0.999 * y) / h; } }
    }
    delete B.parts[m];
  }
  return B;
}

/** Places without a house of the survey: always there. Mouths of car parks; the Escaliers des Grandes-Roches (report 155); the walls and stairs north of the museums' square and its fence along the railway (w30). */
const PLACES = { ...Object.fromEntries(Object.keys(PARKS).map((k) => [k, (B, data, lod) => buildPark(B, k, { lod })])), roches: (B, data, lod) => buildRoches(B, { lod }), arcades: (B, data, lod) => buildArcades(B, { lod }), vaults: (B, data, lod) => buildVaults(B, { lod }), railside: (B, data, lod) => buildRailside(B, { lod }) };
/** Model builders by key (data → Builder). */
const MODELS = {
  hdv: (B, data, lod, o) => { // with the passage under it, and the clock on the house beside it
    const r = buildHdv(B, frameOf(data.hdv), data.hdv, { lod, deep: o.deep });
    if (lod === 'near' && data.hdv.vault) buildVault(B, data.hdv.vault, frameOf(data.hdv));
    if (data.hdv.vault) buildLouve(B, data.hdv.vault, { lod }); // its front on the Place de la Louve
    if (data.horloge?.block != null) buildHorloge(B, { lod });
    return r;
  },
  rumine: (B, data, lod, o) => buildRumine(B, frameOf(data.rumine), data.rumine, { lod, hf: o.hf }),
  stmaire: (B, data, lod, o) => buildStMaire(B, frameOf(data.stmaire), data.stmaire, { lod, hf: o.hf }),
  stlaurent: (B, data, lod, o) => buildStLaurent(B, frameOf(data.stlaurent), data.stlaurent, { lod, hf: o.hf }),
  notredame: (B, data, lod) => buildNotreDame(B, { lod }),
  synagogue: (B, data, lod) => buildSynagogue(B, { lod }),
  justice: (B, data, lod) => buildJustice(B, { lod }),
  tribunal: (B, data, lod) => buildTribunal(B, { lod }),
  piscine: (B, data, lod) => buildPiscine(B, { lod }),
  montchoisi: (B, data, lod) => buildMontchoisi(B, { lod }),
  casino: (B, data, lod) => buildCasino(B, { lod }),
  capitole: (B, data, lod) => buildCapitole(B, { lod }),
  paix: (B, data, lod) => buildPaix(B, { lod }),
  ale: (B, data, lod) => buildAle(B, { lod }),
  eveche: (B, data, lod) => buildEveche(B, { lod }),
  parlement: (B, data, lod) => buildParlement(B, { lod }),
  chuv: (B, data, lod) => buildChuv(B, { lod }),
  bugnon44: (B, data, lod) => buildBugnon44(B, { lod }),
  enfants: (B, data, lod) => buildEnfants(B, { lod }),
  maternite: (B, data, lod) => buildMaternite(B, { lod }),
  treyblanc: (B, data, lod) => buildTreyblanc(B, { lod }),
  montriond: (B, data, lod) => buildMontriond(B, { lod }),
  ouchy3: (B, data, lod) => buildOuchy3(B, { lod }),
  rasude: (B, data, lod) => buildRasude(B, { lod }),
  nestle: (B, data, lod) => buildNestle(B, { lod }),
  instituts: (B, data, lod) => buildInstituts(B, { lod }),
  ...Object.fromEntries(Object.entries(KNOWN).map(([k, h]) => [k, (B, data, lod, o) => h.build(B, { lod, ground: o?.hf ? (x, z) => o.hf.getHeight(x, z) : undefined })])),
  ...PLACES,
  ...Object.fromEntries(Object.keys(CH).map((k) => [k, (B, data, lod, o) => buildChurch(B, k, data[k], { lod, ground: o?.hf ? (x, z) => o.hf.getHeight(x, z) : undefined })])),
};
/** Hotels and dwellings: curtains behind their windows (glass.js). */
const HOMES = new Set(['ruchonnet', 'ruchonnet19', 'ruchonnet15', 'ruchonnet1', 'ruchonnet3', 'palace', 'savoy', 'paix', 'closelet', 'treyblanc', 'mercier']);
const buildOne = (key, data, lod, o) => { const B = new Builder(); B.home = HOMES.has(key); MODELS[key](B, data, lod, o); B.F = null; return lod === 'far' ? flattenFar(B) : B; };

/** Build all models (Node-safe; used by tests): → { hdv: {near, far}, rumine: …, stmaire: …, stlaurent: … }. */
export function buildAll(data, hf, { deep = data.hdv.hide.length > 0 } = {}) {
  const out = {};
  for (const key of Object.keys(MODELS)) {
    if (!data[key] && !PLACES[key]) continue;
    for (const lod of ['near', 'far']) (out[key] ??= {})[lod] = buildOne(key, data, lod, { deep, hf });
  }
  return out;
}

/** The parts of merged blocks that the models replace (§5.6 hiddenBuildingParts): → [{ id, ring }]. `ownSigns`: the names the model writes there itself;
 * the real signs of all others are hung on its walls by pipeline/signs (hidden.mjs). */
export function hiddenParts(data) {
  // the Hôtel de Ville is part of block 814: ask for a part-hide (its OSM outline). Until the buildings layer
  // shows it handles parts (layer.hiddenParts, or the 'buildings:parts-applied' event) the model stays an overlay
  // on the generic block; then it switches to the deep version (3.2 m arcades + the LOD2 shell it replaces).
  const part = data.hdv.part ? { id: data.hdv.part.id, ring: data.hdv.part.ring } : null;
  // + tiny rings around generic triangles that reach into the gallery (a ground-floor passage's ceiling slab)
  const myParts = part ? [part, ...(data.hdv.extraParts ?? []).map((p) => ({ id: p.id, ring: p.ring }))] : [];
  if (data.notredame?.block != null) { const F = ndFrame(); myParts.push({ id: data.notredame.block, ring: ND.hide.flatMap(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; }) }); }
  if (data.croixouchy?.block != null) myParts.push({ id: data.croixouchy.block, ring: coHide() });
  if (data.piscine?.block != null) myParts.push({ id: data.piscine.block, ring: pmHide(), ownSigns: ['Piscine de Mon-Repos'] });
  if (data.capitole?.block != null) myParts.push(...cpHide().map((ring) => ({ id: data.capitole.block, ring, ownSigns: ['Capitole'] })));
  if (data.vaults?.block != null) myParts.push({ id: data.vaults.block, ring: lowsHide() });   // (w30: the two low houses on the old wall of the museums' square)
  if (data.paix?.block != null) myParts.push(...phHide().map((ring) => ({ id: data.paix.block, ring })));
  if (data.horloge?.block != null) myParts.push({ id: data.horloge.block, ...hlHide() });
  if (data.eveche?.block != null) myParts.push({ id: data.eveche.block, ring: evHide() });
  if (data.parlement?.block != null) myParts.push({ id: data.parlement.block, ring: pvHide() }, { id: data.parlement.block, ring: pvHideHall() }, { id: data.parlement.gate, ring: pvHideGate() });
  for (const [d, rings] of [[data.maternite, mtHide], [data.nestle, nsHide], [data.ouchy3, o3Hide]]) if (d?.block != null) myParts.push(...rings().map((ring) => ({ id: d.block, ring })));
  for (const [k, one] of Object.entries(data.instituts ?? {})) for (const id of [one, ...(data.shells?.[k] ?? [])]) if (id != null) myParts.push(...instHide(k).map((ring) => ({ id, ring })), ...instDetails(k).map((ring) => ({ id, ring, details: true })));
  if (data.ouchy3?.block != null) myParts.push(...o3Details().map((ring) => ({ id: data.ouchy3.block, ring, details: true })));
  if (data.nestle?.block != null) myParts.push(...nsDetails().map((ring) => ({ id: data.nestle.block, ring, details: true })));
  for (const k of Object.keys(KNOWN)) if (data[k]) myParts.push(...knownParts(k, data[k].blocks));
  myParts.push(...goneShops());   // shops of the data in the mouths of car parks
  return myParts;
}

export default {
  name: 'hero-palud',
  async load(ctx) {
    const { THREE, scene, assets, heightfield: hf } = ctx;
    const data = await assets.loadJSON(PALUD_FILE);
    const t0 = performance.now();

    // building replacement (§5.6): hide the generic Rumine (and the Hôtel de Ville once it has its own id)
    const ids = Object.values(data).flatMap((d) => d?.hide ?? []);
    const myParts = hiddenParts(data), part = data.hdv.part ?? null;
    if (myParts.length) (ctx.hiddenBuildingParts ??= []).push(...myParts);
    if (ids.length) {
      const set = (ctx.hiddenBuildings ??= new Set());
      for (const id of ids) set.add(id);
    }
    if (ids.length || myParts.length) ctx.events?.emit?.('buildings:hidden', { ids });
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
      if (!name.endsWith(':far')) root.add(g); // the far ones are drawn by the pool
      return g;
    };
    let pool = null, farKeys = '';
    const oldPools = [];
    const makePool = () => {
      // not m.dispose(): the sky layer draws the meshes it found at the start over several frames (visibility.js), and a disposed BatchedMesh throws there
      for (const m of pool?.meshes ?? []) { root.remove(m); m.geometry.dispose(); oldPools.push(m); }
      pool = farPool(THREE, buildings, mats); farKeys = '';
      for (const m of pool.meshes) { m.castShadow = m.userData.shadow && shadows(); m.receiveShadow = true; root.add(m); }
      showFar();
    };
    const showFar = () => {
      const far = buildings.filter((b) => !b.isNear).map((b) => b.key), k = far.join();
      if (k === farKeys) return;
      farKeys = k; pool.show((key) => far.includes(key));
    };
    const buildings = Object.keys(MODELS).filter((k) => data[k] || PLACES[k]).map((key) => ({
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
    makePool();
    const horloge = data.horloge?.block != null ? createHorloge(THREE, mats.paint) : null; // hands and figures of the Horloge de la Palud
    if (horloge) { horloge.mesh.updateMatrixWorld(true); root.add(horloge.mesh); }
    // Animated cloth flags on hero-palud landmarks (Tribunal fédéral, Lausanne Palace, Royal Savoy)
    const flagMats = createFlagMaterial(THREE, 'hero-palud:flags:cloth');
    const flagSets = [];
    for (const [key, specs] of [
      ['tribunal', data.tribunal ? tribunalFlags() : []],
      ['palace', data.palace ? palaceFlags() : []],
      ['savoy', data.savoy ? savoyFlags(KNOWN.savoy.frame()) : []],
    ]) {
      if (!specs.length) continue;
      const set = createFlagSet(THREE, specs, flagMats, { name: `hero-palud:${key}:flags`, shadows: shadows(), nearShadow: true });
      set.mesh.userData.shadow = true;
      set.mesh.updateMatrixWorld(true);
      root.add(set.mesh);
      const b = buildings.find((q) => q.key === key);
      flagSets.push({ set, mesh: set.mesh, b, far: Math.max(...specs.map((s) => s.far ?? 800)) });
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
      dropGroup(b.far); b.far = far;
      makeProxy(b); makePool();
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
    const capitole = data.capitole ? cpCeiling() : () => null; // and the canopies of the Capitole
    const paix = data.paix ? phCeiling() : () => null; // and the terrace of the Hôtel de la Paix
    const repos = data.parkingRepos ? rpCeiling() : () => null; // and the hall of the car park Mon-Repos
    const parks = parkCeiling(); // and the mouths of the other car parks
    const arcade = data.arcade ? acCeiling() : () => null; // and the walk behind the arches on the Place de la Riponne
    (ctx.cameraCeilings ??= []).push(ceiling, capitole, paix, repos, parks, arcade);

    const offQuality = ctx.events?.on?.('quality', (q) => root.traverse((o) => { if (o.isMesh) o.castShadow = o.userData.shadow && !!q.shadows; }));
    stats.loadMs = Math.round(performance.now() - t0);
    ctx.heroPalud = stats;
    const cam = new THREE.Vector3();
    return {
      stats,
      horloge,
      update(dt) {
        horloge?.update(dt, ctx);
        if (!hdvDeep && part && partsSupported()) switchDeep();
        ctx.camera.getWorldPosition(cam);
        let calls = 0;
        for (const b of buildings) {
          const d = cam.distanceTo(b.center) - b.radius * 0.5;
          const wantNear = !!b.near && (b.isNear ? d < NEAR_DIST + 15 : d < NEAR_DIST - 15);
          b.isNear = wantNear;
          if (b.near) b.near.visible = wantNear;
          if (b.proxy) b.proxy.visible = wantNear;
          if (wantNear) calls += b.near.children.length;
        }
        for (const f of flagSets) {
          const d = f.b ? cam.distanceTo(f.b.center) : 0;
          f.mesh.visible = d < f.far;
          if (f.mesh.visible) {
            f.set.tick(dt, ctx.camera, ctx.time);
            calls++;
          }
        }
        showFar();
        for (const m of pool.meshes) if (m.visible) calls++;
        stats.drawCalls = calls;
      },
      dispose() {
        disposed = true;
        horloge?.dispose();
        for (const f of [ceiling, capitole, paix, repos, parks, arcade]) { const k = ctx.cameraCeilings?.indexOf(f) ?? -1; if (k >= 0) ctx.cameraCeilings.splice(k, 1); }
        if (typeof offQuality === 'function') offQuality();
        if (typeof offParts === 'function') offParts();
        if (myParts.length && ctx.hiddenBuildingParts) {
          ctx.hiddenBuildingParts = ctx.hiddenBuildingParts.filter((p) => !myParts.includes(p));
          ctx.events?.emit?.('buildings:hidden', { ids: [] });
        }
        scene.remove(root);
        root.traverse((o) => { if (o.isBatchedMesh) o.dispose(); else if (o.isMesh) o.geometry.dispose(); });
        for (const m of oldPools) m.dispose();
        for (const m of Object.values(mats)) { m.userData.disposed = true; m.dispose(); }
        flagMats.dispose();
        proxyMat.dispose();
      },
    };
  },
};
