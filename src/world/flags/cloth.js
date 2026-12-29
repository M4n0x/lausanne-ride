// Shared realistic cloth-flag material, procedural flag atlas, and live Verlet cloth mesh drivers.
// One compiled GPU program and one procedural sRGB atlas shared across every layer (props, shore,
// hero-palud, hero-ouchy). Real aerodynamic Verlet cloth physics (sim.js) drives live vertex
// positions, smooth area-weighted normals, geometric crease AO, and exact waving shadows.
import {
  ATLAS_GRID, ATLAS_SIZE, ATLAS_PAD, FLAG_TILES, FlagCloth, clusterSpecs,
} from './sim.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

const atlasCache = new WeakMap(); // THREE → CanvasTexture

// ------------------------------------------------------------------ procedural flag atlas
function drawTileArtwork(g, id, S) {
  const WHITE = '#e5e2d8';     // physically calibrated outdoor white cloth (~0.77 linear; never blows out in HDR sun)
  const RED_CH = '#c4122d';
  const RED_LSNE = '#bf1428';
  const GREEN_VD = '#10823c';
  const BLUE_QUAY = '#256094';
  const RED_QUAY = '#b92d29';

  if (id === 'ch') {
    g.fillStyle = RED_CH;
    g.fillRect(0, 0, S, S);
    // Official Swiss federal cross (SR 232.21): arm width 6/32, total span 20/32
    const w = S * (6 / 32), l = S * (20 / 32);
    g.fillStyle = WHITE;
    g.fillRect((S - w) / 2, (S - l) / 2, w, l);
    g.fillRect((S - l) / 2, (S - w) / 2, l, w);
  } else if (id === 'vd') {
    g.fillStyle = WHITE;
    g.fillRect(0, 0, S, S * 0.5);
    g.fillStyle = GREEN_VD;
    g.fillRect(0, S * 0.5, S, S * 0.5);
    // Authentic Canton of Vaud motto on the upper white half (antique gold with crisp fine outline)
    g.save();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const lines = [
      ['LIBERTÉ', 0.165, 0.122],
      ['ET', 0.275, 0.086],
      ['PATRIE', 0.382, 0.122],
    ];
    for (const [word, y, size] of lines) {
      g.font = `bold ${Math.round(S * size)}px Georgia, 'Times New Roman', serif`;
      g.lineWidth = Math.max(1.5, S * 0.011);
      g.strokeStyle = '#242622';
      g.strokeText(word, S * 0.5, S * y, S * 0.80);
      g.fillStyle = '#dcb22c';
      g.fillText(word, S * 0.5, S * y, S * 0.80);
    }
    g.restore();
  } else if (id === 'lsne') {
    g.fillStyle = WHITE;
    g.fillRect(0, 0, S, S * 0.4);
    g.fillStyle = RED_LSNE;
    g.fillRect(0, S * 0.4, S, S * 0.6);
  } else if (id === 'ioc') {
    g.fillStyle = WHITE;
    g.fillRect(0, 0, S, S);
    // Draw rings in 3:2 aspect-compensated coordinates so they render as exact circles on 3:2 Olympic flags
    g.save();
    g.translate(S * 0.5, S * 0.5);
    g.scale(2 / 3, 1);
    const R = S * 0.132;
    const lw = R * 0.195;
    const dx = R * 2.28, dy = R * 1.02;
    const rings = [
      { x: -dx, y: -0.48 * dy, c: '#0078c8' }, // 0: Blue
      { x: 0, y: -0.48 * dy, c: '#1a1b1d' },   // 1: Black
      { x: dx, y: -0.48 * dy, c: '#d81e36' },  // 2: Red
      { x: -0.5 * dx, y: 0.52 * dy, c: '#f0ad1c' }, // 3: Yellow
      { x: 0.5 * dx, y: 0.52 * dy, c: '#0d8a44' },  // 4: Green
    ];
    g.lineCap = 'butt';
    const strokeRing = (r, a0 = 0, a1 = Math.PI * 2, pad = 0, col = r.c) => {
      g.beginPath();
      g.arc(r.x, r.y, R, a0, a1);
      g.lineWidth = lw + pad;
      g.strokeStyle = col;
      g.stroke();
    };
    for (const r of rings) strokeRing(r);

    // Official IOC alternating over/under ring interlocks with crisp white knockout gaps
    const passOver = (over, under, pickUpper) => {
      const vx = under.x - over.x, vy = under.y - over.y, d = Math.hypot(vx, vy);
      const base = Math.atan2(vy, vx), half = Math.acos(Math.min(1, d / (2 * R)));
      const a1 = base - half, a2 = base + half;
      const ang = (Math.sin(a1) < Math.sin(a2)) === pickUpper ? a1 : a2;
      strokeRing(over, ang - 0.24, ang + 0.24, lw * 0.42, WHITE);
      strokeRing(over, ang - 0.26, ang + 0.26, 0, over.c);
    };
    passOver(rings[0], rings[3], true);   // Blue over Yellow (upper)
    passOver(rings[3], rings[0], false);  // Yellow over Blue (lower)
    passOver(rings[3], rings[1], true);   // Yellow over Black (upper)
    passOver(rings[1], rings[3], false);  // Black over Yellow (lower)
    passOver(rings[1], rings[4], true);   // Black over Green (upper)
    passOver(rings[4], rings[1], false);  // Green over Black (lower)
    passOver(rings[4], rings[2], true);   // Green over Red (upper)
    passOver(rings[2], rings[4], false);  // Red over Green (lower)
    g.restore();
  } else if (id === 'bannerRed' || id === 'bannerBlue') {
    const col = id === 'bannerRed' ? RED_QUAY : BLUE_QUAY;
    g.fillStyle = WHITE;
    g.fillRect(0, 0, S, S);
    // Iconic Drapeaux d'Ouchy vertical motif: crisp central colour column in 4 balanced panels + slim edge piping
    const x0 = S * 0.30, w = S * 0.40;
    const panels = [[0.15, 0.31], [0.33, 0.49], [0.51, 0.67], [0.69, 0.85]];
    g.fillStyle = col;
    for (const [y0, y1] of panels) g.fillRect(x0, S * y0, w, S * (y1 - y0));
    g.fillRect(S * 0.06, S * 0.08, S * 0.88, S * 0.018);
    g.fillRect(S * 0.06, S * 0.902, S * 0.88, S * 0.018);
  } else if (id === 'cubeBlue') {
    g.fillStyle = BLUE_QUAY;
    g.fillRect(0, 0, S, S * 0.5);
    g.fillStyle = WHITE;
    g.fillRect(0, S * 0.5, S, S * 0.5);
  } else if (id === 'white') {
    g.fillStyle = WHITE;
    g.fillRect(0, 0, S, S);
  } else if (id === 'navy') {
    g.fillStyle = '#202d5e';
    g.fillRect(0, 0, S, S);
  } else if (id === 'wine') {
    g.fillStyle = '#7c2a26';
    g.fillRect(0, 0, S, S);
  }
}

function getFlagAtlas(THREE) {
  let tex = atlasCache.get(THREE);
  if (tex) return tex;

  const cell = ATLAS_SIZE / ATLAS_GRID; // 256
  const inner = cell - ATLAS_PAD * 2;   // 224
  const atlas = document.createElement('canvas');
  atlas.width = ATLAS_SIZE;
  atlas.height = ATLAS_SIZE;
  const g = atlas.getContext('2d');
  g.fillStyle = '#e5e2d8';
  g.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  const tmp = document.createElement('canvas');
  tmp.width = inner;
  tmp.height = inner;
  const tg = tmp.getContext('2d');

  for (const [id, [col, row]] of Object.entries(FLAG_TILES)) {
    tg.clearRect(0, 0, inner, inner);
    drawTileArtwork(tg, id, inner);
    const ox = col * cell, oy = row * cell;
    g.drawImage(tmp, ox + ATLAS_PAD, oy + ATLAS_PAD);
    // Edge-clamped bleed padding on all 4 sides + 4 corners (eliminates mipmap seams)
    g.drawImage(tmp, 0, 0, inner, 1, ox + ATLAS_PAD, oy, inner, ATLAS_PAD);
    g.drawImage(tmp, 0, inner - 1, inner, 1, ox + ATLAS_PAD, oy + cell - ATLAS_PAD, inner, ATLAS_PAD);
    g.drawImage(tmp, 0, 0, 1, inner, ox, oy + ATLAS_PAD, ATLAS_PAD, inner);
    g.drawImage(tmp, inner - 1, 0, 1, inner, ox + cell - ATLAS_PAD, oy + ATLAS_PAD, ATLAS_PAD, inner);
    g.drawImage(tmp, 0, 0, 1, 1, ox, oy, ATLAS_PAD, ATLAS_PAD);
    g.drawImage(tmp, inner - 1, 0, 1, 1, ox + cell - ATLAS_PAD, oy, ATLAS_PAD, ATLAS_PAD);
    g.drawImage(tmp, 0, inner - 1, 1, 1, ox, oy + cell - ATLAS_PAD, ATLAS_PAD, ATLAS_PAD);
    g.drawImage(tmp, inner - 1, inner - 1, 1, 1, ox + cell - ATLAS_PAD, oy + cell - ATLAS_PAD, ATLAS_PAD, ATLAS_PAD);
  }

  tex = new THREE.CanvasTexture(atlas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // row 0 at top matches v = 0 at flag top directly
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  atlasCache.set(THREE, tex);
  return tex;
}

// ------------------------------------------------------------------ Photoreal bunting shader
const VERT_PARS = /* glsl */ `
attribute vec2 aClothUV;
attribute vec2 aClothM;
attribute vec4 aFlagInfo; // W, H, tileId, mode
attribute float aFoldAO;
varying vec2 vClothUV;
varying vec2 vClothM;
varying vec2 vFlagSize;
varying float vTileId;
varying float vMode;
varying float vFoldAO;
`;

const VERT_BODY = /* glsl */ `
#include <begin_vertex>
vClothUV = aClothUV;
vClothM = aClothM;
vFlagSize = aFlagInfo.xy;
vTileId = aFlagInfo.z;
vMode = aFlagInfo.w;
vFoldAO = aFoldAO;
`;

const FRAG_PARS = /* glsl */ `
uniform sampler2D uFlagAtlas;
varying vec2 vClothUV;
varying vec2 vClothM;
varying vec2 vFlagSize;
varying float vTileId;
varying float vMode;
varying float vFoldAO;
float fHemMask = 0.0;
vec2 fWeaveG = vec2(0.0);

float flHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float flNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(flHash(i), flHash(i + vec2(1.0, 0.0)), f.x), mix(flHash(i + vec2(0.0, 1.0)), flHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 flPerturb(vec3 N, vec2 g, vec2 uv) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float s = det > 1e-20 ? inversesqrt(det) : 0.0;
  return normalize(T * s * g.x + B * s * g.y + N);
}
`;

const PAD_FRAC = (ATLAS_PAD / ATLAS_SIZE).toFixed(6);
const INNER_FRAC = ((ATLAS_SIZE / ATLAS_GRID - ATLAS_PAD * 2) / ATLAS_SIZE).toFixed(6);
const CELL_FRAC = (1 / ATLAS_GRID).toFixed(6);

const FRAG_MAP = /* glsl */ `
{
  float tile = floor(vTileId + 0.5);
  float col = mod(tile, ${ATLAS_GRID.toFixed(1)});
  float row = floor(tile / ${ATLAS_GRID.toFixed(1)});
  vec2 uv = clamp(vClothUV, 0.0, 1.0);
  vec2 atlasUV = vec2(col, row) * ${CELL_FRAC} + ${PAD_FRAC} + uv * ${INNER_FRAC};
  vec2 dUVx = dFdx(vClothUV) * ${INNER_FRAC}, dUVy = dFdy(vClothUV) * ${INNER_FRAC};
  vec3 clothCol = textureGrad(uFlagAtlas, atlasUV, dUVx, dUVy).rgb;

  // Physical pixel footprint (m) for anti-aliased fabric grain & stitched hems
  float px = max(length(dFdx(vClothM)), length(dFdy(vClothM)));
  float fine = 1.0 - smoothstep(0.0025, 0.012, px);
  // Weave threads (~12 mm optical grain) stay strictly below Nyquist so close-ups feel woven with zero moire
  float weaveFade = 1.0 - smoothstep(0.0012, 0.0038, px);

  // Subtle woven bunting warp/weft texture + soft natural cloth mottling
  float warp = sin(vClothM.x * 520.0);
  float weft = sin(vClothM.y * 520.0);
  float weave = (warp * 0.55 + weft * 0.45) * 0.5 * weaveFade;
  float macroTex = (flNoise(vClothM * 6.5) - 0.5) * 0.038;
  fWeaveG = vec2(cos(vClothM.x * 520.0), cos(vClothM.y * 520.0)) * (0.045 * weaveFade);
  clothCol *= (1.0 + weave * 0.035 + macroTex);

  // Stitched hem border (~2.6 cm physical width) & reinforced hoist heading tape / top pole sleeve
  float dLeft = vClothM.x;
  float dRight = vFlagSize.x - vClothM.x;
  float dTop = vClothM.y;
  float dBot = vFlagSize.y - vClothM.y;
  float hemW = 0.026;
  float hemEdge = min(min(dRight, dBot), vMode > 0.5 && vMode < 1.5 ? dLeft : dTop);
  float hem = 1.0 - smoothstep(hemW - 0.004, hemW + 0.004, hemEdge);
  float stitch = (1.0 - smoothstep(0.001, 0.0045, abs(hemEdge - hemW))) * fine;
  clothCol *= 1.0 - 0.08 * stitch - 0.025 * hem;
  fHemMask = hem;

  if (vMode < 0.5 || vMode > 1.5) {
    // Hoist heading tape (heavy white canvas header ~3.8 cm) + subtle grommet eyelets at top & bottom
    float tapeW = 0.038;
    float tape = 1.0 - smoothstep(tapeW - 0.003, tapeW + 0.003, dLeft);
    float tapeStitch = (1.0 - smoothstep(0.001, 0.0045, abs(dLeft - tapeW))) * fine;
    clothCol = mix(clothCol, vec3(0.76, 0.74, 0.69) * (1.0 + weave * 0.05), tape * 0.85);
    clothCol *= 1.0 - 0.12 * tapeStitch;
    fHemMask = max(fHemMask, tape);
    float gTop = length(vec2(dLeft - 0.019, dTop - 0.055));
    float gBot = length(vec2(dLeft - 0.019, dBot - 0.055));
    float grom = 1.0 - smoothstep(0.009, 0.014, min(gTop, gBot));
    float hole = 1.0 - smoothstep(0.004, 0.007, min(gTop, gBot));
    clothCol = mix(clothCol, vec3(0.14, 0.13, 0.11), grom * fine * 0.75);
    clothCol = mix(clothCol, vec3(0.04, 0.04, 0.04), hole * fine * 0.6);
  } else {
    // Banner top sleeve folded around horizontal arm (~4.5 cm)
    float sleeve = 1.0 - smoothstep(0.042, 0.048, dTop);
    float sLine = (1.0 - smoothstep(0.001, 0.005, abs(dTop - 0.045))) * fine;
    clothCol *= 1.0 - 0.05 * sleeve - 0.10 * sLine;
    fHemMask = max(fHemMask, sleeve);
  }

  diffuseColor.rgb *= clothCol;
}
`;

const FRAG_LIGHTS = /* glsl */ `
#include <lights_fragment_end>
{
  // Real geometric crease ambient occlusion from live cloth folds
  reflectedLight.indirectDiffuse *= vFoldAO;
  // Soft grazing textile sheen (woven fabric fuzz rim, matte not glossy)
  float fres = pow(1.0 - clamp(abs(dot(normal, geometryViewDir)), 0.0, 1.0), 3.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (0.075 * fres);
  reflectedLight.directSpecular *= 0.22;
  reflectedLight.indirectSpecular *= 0.22;
}
#if NUM_DIR_LIGHTS > 0
{
  // Energy-conserving backlit sunlight transmission through woven bunting (RECIPROCAL_PI matches BRDF_Lambert)
  // Strongest when viewing toward the sun (fwdScatter); modest diffuse transmission (0.16) keeps rich fold contrast when front-lit!
  vec3 sunDir = directionalLights[0].direction;
  float backLit = saturate(-dot(normal, sunDir));
  float fwdScatter = pow(saturate(dot(-geometryViewDir, sunDir)), 2.5);
  float thin = 1.0 - 0.44 * fHemMask;
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 dyeGlow = diffuseColor.rgb * mix(vec3(1.24), vec3(0.90), smoothstep(0.35, 0.78, lum));
  float trans = RECIPROCAL_PI * (0.15 * backLit + 0.42 * fwdScatter * (0.25 + 0.75 * backLit)) * thin * vFoldAO;
  reflectedLight.directDiffuse += dyeGlow * directionalLights[0].color * trans;
}
#endif
`;

/**
 * Create a MeshStandardMaterial + matching customDepthMaterial for live Verlet cloth flags.
 * Multiple layers calling this share the same CanvasTexture atlas and WebGLProgram cache key.
 */
export function createFlagMaterial(THREE, name = 'flags:cloth') {
  const atlas = getFlagAtlas(THREE);
  const uniforms = { uFlagAtlas: { value: atlas } };

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.87,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  material.name = name;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <begin_vertex>', VERT_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(0.87 - 0.04 * fHemMask, 0.78, 0.94);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ normal = flPerturb(normal, fWeaveG, vClothM); }`)
      .replace('#include <lights_fragment_end>', FRAG_LIGHTS);
  };
  material.customProgramCacheKey = () => 'lausanne-flag-cloth-v2';

  // Position buffer itself holds the live animated cloth; polygonOffset eliminates double-sided shadow acne.
  const depthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 3.0,
    polygonOffsetUnits: 3.0,
  });
  depthMaterial.name = `${name}:depth`;

  return {
    material,
    depthMaterial,
    dispose() {
      material.dispose();
      depthMaterial.dispose();
    },
  };
}

/**
 * Create a live Verlet cloth-flag mesh + simulation controller for a group of flags.
 * Returns { mesh, sim, center, far, tick(dt, cameraOrPos, time), dispose() }.
 */
function readCamera(camOrPos, scratchPos, scratchDir) {
  if (!camOrPos) return null;
  if (camOrPos.isCamera) {
    camOrPos.getWorldPosition(scratchPos);
    camOrPos.getWorldDirection(scratchDir);
    const half = Math.atan(Math.tan(((camOrPos.fov || 60) * Math.PI) / 360) * Math.hypot(1, camOrPos.aspect || 1.78)) + 0.09;
    return {
      pos: scratchPos,
      dir: scratchDir,
      cosHalf: Math.cos(half),
      sinHalf: Math.sin(half),
    };
  }
  return { pos: camOrPos, dir: null, cosHalf: -1, sinHalf: 1 };
}

function inViewCone(cam, cx, cy, cz, radius) {
  if (!cam.dir) return true;
  const vx = cx - cam.pos.x, vy = cy - cam.pos.y, vz = cz - cam.pos.z;
  const proj = vx * cam.dir.x + vy * cam.dir.y + vz * cam.dir.z;
  if (proj < -radius) return false;
  const d2 = vx * vx + vy * vy + vz * vz;
  const perp = Math.sqrt(Math.max(0, d2 - proj * proj));
  return perp * cam.cosHalf - proj * cam.sinHalf <= radius;
}

export function createFlagSet(THREE, specs, mats, {
  name = 'flags', shadows = true, nearShadow = true, simDist = 220, warmNow = false,
} = {}) {
  const sim = new FlagCloth(specs);
  if (warmNow) sim.warm(1.1);

  const g = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(sim.pos, 3);
  const nrmAttr = new THREE.BufferAttribute(sim.nrm, 3);
  const aoAttr = new THREE.BufferAttribute(sim.foldAO, 1);
  // DynamicDrawUsage signals GPU streaming AND keeps core/release.js from dropping the JS buffers
  posAttr.setUsage(THREE.DynamicDrawUsage);
  nrmAttr.setUsage(THREE.DynamicDrawUsage);
  aoAttr.setUsage(THREE.DynamicDrawUsage);

  g.setAttribute('position', posAttr);
  g.setAttribute('normal', nrmAttr);
  g.setAttribute('aFoldAO', aoAttr);
  g.setAttribute('aClothUV', new THREE.BufferAttribute(sim.clothUV, 2));
  g.setAttribute('aClothM', new THREE.BufferAttribute(sim.clothM, 2));
  g.setAttribute('aFlagInfo', new THREE.BufferAttribute(sim.flagInfo, 4));
  g.setIndex(new THREE.BufferAttribute(sim.index, 1));
  g.computeBoundingSphere();

  const maxSpan = specs.reduce((m, s) => Math.max(m, s.width, s.height), 1);
  if (g.boundingSphere) g.boundingSphere.radius += maxSpan + 1.5;
  const sphereR = g.boundingSphere ? g.boundingSphere.radius : maxSpan + 2;

  const mesh = new THREE.Mesh(g, mats.material);
  mesh.name = name;
  mesh.customDepthMaterial = mats.depthMaterial;
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  mesh.matrixAutoUpdate = false;
  if (nearShadow) mesh.layers.set(SHADOW_NEAR_LAYER);

  const cCenter = g.boundingSphere ? [g.boundingSphere.center.x, g.boundingSphere.center.y, g.boundingSphere.center.z] : [...specs[0].anchor];
  const center = cCenter;
  const far = Math.max(...specs.map((s) => s.far ?? 600));

  const camPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  let halfRateToggle = 0;
  let accDt = 0;

  const upload = () => {
    posAttr.needsUpdate = true;
    nrmAttr.needsUpdate = true;
    aoAttr.needsUpdate = true;
  };

  return {
    mesh,
    sim,
    center,
    far,
    tick(dt, camOrPos, time = null) {
      if (!mesh.visible) return;
      const cam = readCamera(camOrPos, camPos, camDir);
      const cp = cam?.pos;
      const d = cp ? Math.hypot(center[0] - cp.x, center[1] - cp.y, center[2] - cp.z) : 0;

      // Zero-hitch incremental warm-up when approaching from afar; immediate warm only on close spawn/teleport
      if (!sim.warmed) {
        if (d < 150 && !(dt > 0)) {
          sim.warm(1.1);
          upload();
        } else if (d < simDist + 180) {
          sim.warmBudget(1.8);
          upload();
        }
        return;
      }

      if (!(dt > 0)) return;
      if (d > simDist) return;
      // Skip off-screen physics beyond shadow-throw distance behind the rider
      if (cam && d > 35 + sphereR && !inViewCone(cam, center[0], center[1], center[2], sphereR)) return;

      if (d > 105) {
        // True half-rate 30 Hz physics (1 substep, 4 solver iters) cuts mid-range CPU by ~65%
        accDt += dt;
        if ((halfRateToggle ^= 1)) return;
        sim.step(accDt, time, true, 1, 4);
        accDt = 0;
      } else {
        sim.step(dt + accDt, time);
        accDt = 0;
      }
      upload();
    },
    dispose() {
      g.dispose();
    },
  };
}

/**
 * Build spatial clusters of live Verlet cloth-flag meshes, sharing one material pair.
 * Returns { group, meshes, count, update(dt, cameraOrPos, time, shadows, nearLayerEnabled), dispose() }.
 */
export function createFlagClusters(THREE, specs, { name = 'flags', radius = 90, shadows = true } = {}) {
  const mats = createFlagMaterial(THREE, `${name}:cloth`);
  const group = new THREE.Group();
  group.name = name;
  const sets = clusterSpecs(specs, radius).map((c, i) => {
    const set = createFlagSet(THREE, c.specs, mats, {
      name: `${name}:${i}`, shadows, nearShadow: false, warmNow: false,
    });
    group.add(set.mesh);
    return { set, x: c.center[0], y: c.center[1], z: c.center[2], far: c.far };
  });
  const cp = new THREE.Vector3();

  return {
    group,
    meshes: sets.map((it) => it.set.mesh),
    count: specs.length,
    update(dt, camOrPos, time, castShadows = shadows, nearLayerEnabled = false) {
      if (camOrPos?.isCamera) camOrPos.getWorldPosition(cp);
      else if (camOrPos) cp.set(camOrPos.x, camOrPos.y, camOrPos.z);
      for (const it of sets) {
        if (nearLayerEnabled) it.set.mesh.layers.set(SHADOW_NEAR_LAYER);
        const d = Math.hypot(it.x - cp.x, it.y - cp.y, it.z - cp.z);
        it.set.mesh.visible = d < it.far;
        it.set.mesh.castShadow = castShadows && d < 220;
        if (it.set.mesh.visible) it.set.tick(dt, camOrPos, time);
      }
    },
    dispose() {
      for (const it of sets) it.set.dispose();
      mats.dispose();
    },
  };
}
