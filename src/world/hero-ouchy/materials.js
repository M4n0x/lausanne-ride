// hero-ouchy materials: four MeshStandardMaterials (stone, roof, glass, paint) extended with procedural detail
// (ARCHITECTURE §9: physically based, real albedo in the vertex colours, CC0 texture sets as grain).
//   stone: per-vertex kind (aK.x): 0 rock-faced limestone ashlar (château), 1 rubble masonry (the medieval keep,
//          CC0 "Castle Wall Slates" set), 2 plaster (Navigation), 3 retaining-wall blocks, 4 dressed stone (trims),
//          5 rusticated plaster, 6 ivy (leaf clusters cut out of quads when aK.y = 1).
//          Joints, block tints and rock-face relief are procedural (fade with distance: no shimmer).
//   roof:  aK.x: 0 glazed tiles with the polychrome pattern aK.y (pattern texture built here, one texel per tile),
//          1 slate, 2 zinc, 3 glass roof. Tile shapes (beaver tails, staggered rows), per-tile tint and glaze
//          roughness are analytic in the shader.
// The texture sets load after `ready` (loadPbrSet: the same GPU textures as the other layers) and are swapped in.
import { loadPbrSet } from '../../core/pbr.js';
import { PATTERNS } from './build.js';
import { hash } from './geom.js';

const PAT_W = 64, PAT_H = 128;

/** sRGB hex → [r, g, b] 0..255 */
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** Polychrome glazed-tile patterns (one texel per tile; rows counted up from the eave). */
export function patternPixels() {
  const data = new Uint8Array(PAT_W * PAT_H * PATTERNS.length * 4);
  const rnd = hash;
  // muted, weathered brick reds (not the bright glaze of a new tile), slate-black lozenges
  const reds = ['#80463a', '#774034', '#894d3e', '#6d3a31', '#8d5443', '#7b4637', '#653630'].map(hex);
  const darks = ['#2d2a2a', '#353031', '#262425'].map(hex);
  const browns = ['#4d3427', '#573b2c', '#432d22', '#5e4230'].map(hex);
  const yellows = ['#b3955a', '#a88a50', '#bb9f66'].map(hex);
  const greens = ['#4d5a42', '#566349'].map(hex);
  // old clay tiles of the plain houses: orange-brown, every tile fired differently
  const plainR = ['#94614a', '#875642', '#9d6a50', '#7d5140', '#a27256', '#8c5d4a'].map(hex);
  const pick = (arr, i, j, k) => arr[Math.floor(rnd(i, j, k) * arr.length)];
  const zig = (i, period, amp) => { const m = ((i % period) + period) % period; return (Math.abs(m - period / 2) / (period / 2)) * amp; };
  const fns = {
    // château: red glazed tiles with a double dark zigzag (W) across the middle of each slope
    chevron: (i, j) => {
      const z = zig(i, 16, 11);
      const a = j - 14 - z;
      if ((a >= 0 && a < 3) || (a >= 6 && a < 9)) return pick(darks, i, j, 1);
      if (j < 2) return pick(darks, i, j, 2);
      return pick(reds, i, j, 3);
    },
    // keep: plain red below; above a dark double band, big nested lozenges, a second band and small lozenges
    // (av-ouchy-1, chateau-ouchy-1)
    keep: (i, j) => {
      const loz = (j0, per, half) => { // nested lozenge outlines, `per` tiles wide, 2·half rows high
        const ci = ((i % per) + per) % per, d = Math.abs(ci - per / 2) / (per / 2) + Math.abs(j - j0 - half) / half;
        return d;
      };
      if (j < 2 || j === 44 || j === 45 || j === 47 || j === 78 || j === 79) return pick(darks, i, j, 1);
      if (j >= 49 && j < 77) { const d = loz(49, 16, 14); if ((d > 0.76 && d < 1.06) || (d > 0.3 && d < 0.52)) return pick(darks, i, j, 2); }
      if (j >= 81 && j < 97) { const d = loz(81, 8, 8); if (d > 0.55 && d < 1.05) return pick(darks, i, j, 3); }
      return pick(reds, i, j, 5);
    },
    // Navigation mansard: brown glazed tiles, yellow + green zigzag band above the dormers (navigation-1)
    nav: (i, j) => {
      const z = j - 24 - zig(i, 8, 7);
      if (z >= 0 && z < 1.6) return pick(yellows, i, j, 1);
      if (z >= 2.6 && z < 3.6) return pick(greens, i, j, 2);
      if (z >= 4.6 && z < 6) return pick(yellows, i, j, 3);
      return pick(browns, i, j, 4);
    },
    navtower: (i, j) => {
      const ci = ((i % 8) + 8) % 8, cj = ((j % 12) + 12) % 12;
      if (Math.abs(ci - 4) * 1.4 + Math.abs(cj - 6) < 2.2 && j > 10) return pick(yellows, i, j, 1);
      return pick(browns, i, j, 2);
    },
    plain: (i, j) => pick(reds, i, j, 7),
    terracotta: (i, j) => pick(plainR, i, j, 8),
    brown: (i, j) => pick(browns, i, j, 9),
  };
  PATTERNS.forEach((name, p) => {
    const f = fns[name] ?? fns.plain;
    for (let j = 0; j < PAT_H; j++) for (let i = 0; i < PAT_W; i++) {
      const c = f(i, j), o = ((p * PAT_H + j) * PAT_W + i) * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
    }
  });
  return data;
}

const COMMON = /* glsl */ `
varying vec2 vMUv;
varying vec2 vK;
float hoHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hoNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hoHash(i), hoHash(i + vec2(1, 0)), u.x), mix(hoHash(i + vec2(0, 1)), hoHash(i + vec2(1, 1)), u.x), u.y);
}
float hoFbm(vec2 p) { return 0.5 * hoNoise(p) + 0.3 * hoNoise(p * 2.03 + 7.1) + 0.2 * hoNoise(p * 4.11 + 3.7); }
// tangent frame from screen derivatives (perturbNormal2Arb)
vec3 hoPerturb(vec3 N, vec2 g, vec2 uv) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1perp = cross(q1, N), q0perp = cross(N, q0);
  vec3 T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float s = det == 0.0 ? 0.0 : inversesqrt(det);
  return normalize(T * s * g.x + B * s * g.y + N);
}
`;

function patchVertex(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 aUv;\nattribute vec2 aK;\nvarying vec2 vMUv;\nvarying vec2 vK;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMUv = aUv; vK = aK;');
}

const STONE_FRAG = /* glsl */ `
uniform sampler2D tGrain; uniform sampler2D tRubble; uniform sampler2D tRubbleN; uniform sampler2D tPlaster;
uniform vec3 uGrainMean; uniform vec3 uRubbleMean; uniform vec3 uPlasterMean; uniform float uRubbleN;
float hoRough; vec2 hoG;
// rock-faced ashlar: course height ch, block length per course in [l0, l1]; returns albedo mul, sets hoG
float hoAshlar(vec2 uv, float ch, float l0, float l1, float aa, out float joint) {
  float cr = floor(uv.y / ch);
  float L = mix(l0, l1, hoHash(vec2(cr, 3.1)));
  float x = uv.x / L + hoHash(vec2(cr, 9.7)) * 7.0;
  float bi = floor(x);
  vec2 f = vec2(fract(x) * L, fract(uv.y / ch) * ch);
  vec2 e = min(f, vec2(L, ch) - f); // metres to the joints
  float dj = min(e.x, e.y);
  float jw = 0.007 + aa * 0.5;
  joint = 1.0 - smoothstep(jw, jw + max(aa, 0.004), dj);
  float fade = clamp(1.4 - aa * 30.0, 0.0, 1.0);
  joint *= fade;
  // rock face: pillow bevel + lumpy noise
  vec2 id = vec2(bi, cr);
  float lump = hoFbm(uv * 7.0 + id * 3.3);
  float bev = smoothstep(0.0, 0.05, dj);
  vec2 gd = vec2(e.x < e.y ? sign(f.x - L * 0.5) : 0.0, e.y <= e.x ? sign(f.y - ch * 0.5) : 0.0);
  float gl = 1.0 - smoothstep(0.0, 0.05, dj);
  hoG = (-gd * gl * 1.2 + (vec2(hoNoise(uv * 11.0 + id), hoNoise(uv * 11.0 + id + 5.0)) - 0.5) * 0.9) * fade;
  float tint = 0.9 + 0.2 * hoHash(id + 0.7);
  return tint * (0.92 + 0.16 * lump) * mix(1.0, 0.92, 1.0 - bev);
}
`;

const ROOF_FRAG = /* glsl */ `
uniform sampler2D tPat; uniform float uPatRows;
float hoRough; vec2 hoG; float hoMetal;
float hoArc(float x) { float t = 2.0 * x - 1.0; return 0.3 * (1.0 - sqrt(max(0.0, 1.0 - t * t))); }
// tiles: tw x th, staggered rows, rounded tails; returns tile colour * shading
vec3 hoTiles(vec2 uv, float tw, float th, float pat, bool patterned, vec3 base, float glaze) {
  vec2 t = uv / vec2(tw, th);
  float row = floor(t.y);
  float sh = mod(row, 2.0) * 0.5;
  float col = floor(t.x + sh);
  vec2 f = vec2(fract(t.x + sh), fract(t.y));
  if (f.y < hoArc(f.x)) { // below this tile's tail: the tile of the row underneath shows
    row -= 1.0; sh = mod(row, 2.0) * 0.5; col = floor(t.x + sh); f = vec2(fract(t.x + sh), f.y + 1.0);
  }
  float shn = mod(row + 1.0, 2.0) * 0.5;
  float top = 1.0 + hoArc(fract(t.x + shn));
  vec2 aa2 = fwidth(t);
  float aa = max(aa2.x, aa2.y);
  float detail = clamp(1.6 - aa * 2.2, 0.0, 1.0);
  float ao = mix(0.55, 1.0, smoothstep(0.0, 0.22, top - f.y));
  float side = smoothstep(0.0, 0.05, f.x) * smoothstep(0.0, 0.05, 1.0 - f.x);
  ao *= mix(0.75, 1.0, side);
  vec3 c = base;
  if (patterned) {
    float r = clamp(row, 0.0, ${PAT_H - 1}.0);
    vec2 puv = vec2((col + 0.5) / ${PAT_W}.0, (pat * ${PAT_H}.0 + r + 0.5) / uPatRows);
    vec2 cg = uv / vec2(tw, th) / vec2(${PAT_W}.0, uPatRows);
    c = textureGrad(tPat, puv, dFdx(cg), dFdy(cg)).rgb;
  }
  float jit = 0.88 + 0.24 * hoHash(vec2(col, row) + pat * 17.0);
  c *= 0.74 + 0.46 * hoFbm(uv * vec2(0.9, 0.35)); // rain streaks, lichen, relaid patches: visible from afar too
  c *= mix(1.0, jit, detail * 0.9 + 0.1);
  hoRough = mix(glaze, glaze + 0.25, hoHash(vec2(col, row) + 3.3)) ;
  hoG = vec2((f.x - 0.5) * 0.35, 0.18 + (1.0 - side) * 0.0) * detail;
  // tail edge (step down onto the row below) catches a highlight / shadow
  float edge = 1.0 - smoothstep(0.0, 0.08, f.y - hoArc(f.x));
  hoG.y -= edge * 0.9 * detail;
  return c * mix(1.0, ao, detail * 0.85 + 0.15) * mix(0.93, 1.0, detail);
}
`;

export function createMaterials(ctx) {
  const { THREE } = ctx;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  white.needsUpdate = true;
  const flatN = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
  flatN.needsUpdate = true;

  // ---------------------------------------------------------------- stone
  const stoneU = {
    tGrain: { value: white }, tRubble: { value: white }, tRubbleN: { value: flatN }, tPlaster: { value: white },
    uGrainMean: { value: new THREE.Vector3(1, 1, 1) }, uRubbleMean: { value: new THREE.Vector3(1, 1, 1) },
    uPlasterMean: { value: new THREE.Vector3(1, 1, 1) }, uRubbleN: { value: 0 },
  };
  const stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  stone.name = 'hero-ouchy:stone';
  stone.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stoneU);
    patchVertex(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${STONE_FRAG}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      {
        int kind = int(vK.x + 0.5);
        vec2 uv = vMUv;
        vec2 aa2 = fwidth(uv); float aa = max(aa2.x, aa2.y);
        hoRough = 0.88; hoG = vec2(0.0);
        float m = 1.0; float joint = 0.0;
        vec3 grain = texture2D(tGrain, uv / 2.2).rgb / uGrainMean;
        grain = mix(vec3(1.0), grain, 0.55);
        if (kind == 0 || kind == 3) {
          float ch = kind == 0 ? 0.33 : 0.42;
          m = hoAshlar(uv, ch, kind == 0 ? 0.55 : 0.7, kind == 0 ? 1.15 : 1.5, aa, joint);
          diffuseColor.rgb *= m * grain;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (kind == 0 ? 0.74 : 0.6), joint);
          hoRough = 0.9;
        } else if (kind == 1) {
          vec3 t = texture2D(tRubble, uv / 3.0).rgb / uRubbleMean;
          diffuseColor.rgb *= t;
          vec3 nm = texture2D(tRubbleN, uv / 3.0).xyz * 2.0 - 1.0;
          hoG = nm.xy * uRubbleN * 1.3;
          hoRough = 0.92;
        } else if (kind == 2 || kind == 5) {
          vec3 t = texture2D(tPlaster, uv / 2.5).rgb / uPlasterMean;
          diffuseColor.rgb *= mix(vec3(1.0), t, 0.8);
          float dirt = hoFbm(vec2(uv.x * 0.7, uv.y * 0.12));
          diffuseColor.rgb *= 0.94 + 0.1 * dirt;
          hoRough = 0.85;
          if (kind == 5) {
            float fy = fract(uv.y / 0.45) * 0.45;
            float g = 1.0 - smoothstep(0.012, 0.03 + aa, min(fy, 0.45 - fy));
            float fade = clamp(1.4 - aa * 25.0, 0.0, 1.0);
            diffuseColor.rgb *= 1.0 - 0.35 * g * fade;
            hoG.y = (fy < 0.225 ? -1.0 : 1.0) * g * 0.9 * fade;
          }
        } else if (kind == 4) {
          diffuseColor.rgb *= grain * (0.96 + 0.08 * hoNoise(uv * 3.0));
          hoRough = 0.82;
        } else if (kind == 6) {
          // ivy: overlapping leaves, olive to dark green, glossy-ish
          vec2 q = vK.y > 0.5 ? uv * 3.2 : uv * 6.0;
          float leaf = hoNoise(q * 2.3), l2 = hoNoise(q * 5.1 + 3.0);
          if (vK.y > 0.5) {
            float r = length(uv - 0.5) * 2.0 + (hoNoise(uv * 7.0) - 0.5) * 0.7;
            if (r > 0.92) discard;
          }
          diffuseColor.rgb *= mix(0.55, 1.25, leaf) * mix(0.8, 1.1, l2);
          hoG = (vec2(hoNoise(q * 3.0 + 1.0), hoNoise(q * 3.0 + 9.0)) - 0.5) * 2.2;
          hoRough = 0.62;
        }
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hoRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = hoPerturb(normal, hoG, vMUv);');
  };
  stone.customProgramCacheKey = () => 'hero-ouchy-stone';

  // ---------------------------------------------------------------- roof
  const pat = new THREE.DataTexture(patternPixels(), PAT_W, PAT_H * PATTERNS.length);
  pat.colorSpace = THREE.SRGBColorSpace;
  pat.wrapS = THREE.RepeatWrapping; pat.wrapT = THREE.ClampToEdgeWrapping;
  pat.magFilter = THREE.NearestFilter; pat.minFilter = THREE.LinearMipmapLinearFilter;
  pat.generateMipmaps = true; pat.needsUpdate = true;
  const roofU = { tPat: { value: pat }, uPatRows: { value: PAT_H * PATTERNS.length } };
  const roof = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  roof.name = 'hero-ouchy:roof';
  roof.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, roofU);
    patchVertex(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${ROOF_FRAG}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      {
        int kind = int(vK.x + 0.5);
        hoRough = 0.5; hoG = vec2(0.0); hoMetal = 0.0;
        vec2 uv = vMUv;
        if (kind == 0) {
          diffuseColor.rgb = hoTiles(uv, 0.19, 0.125, vK.y, true, diffuseColor.rgb, (vK.y > 1.5 && vK.y < 3.5) || vK.y > 4.5 ? 0.6 : 0.46);
        } else if (kind == 1) {
          vec3 base = diffuseColor.rgb * (0.85 + 0.3 * hoHash(floor(uv / vec2(0.16, 0.1))));
          diffuseColor.rgb = hoTiles(uv, 0.16, 0.1, 0.0, false, base, 0.55);
        } else if (kind == 2) {
          float fx = fract(uv.x / 0.55) * 0.55;
          vec2 aa2 = fwidth(uv); float aa = max(aa2.x, aa2.y);
          float seam = 1.0 - smoothstep(0.015, 0.03 + aa, min(fx, 0.55 - fx));
          float fade = clamp(1.4 - aa * 25.0, 0.0, 1.0);
          diffuseColor.rgb *= (0.9 + 0.2 * hoFbm(uv * vec2(0.6, 2.0))) * (1.0 + 0.2 * seam * fade);
          hoG.x = (fx < 0.275 ? 1.0 : -1.0) * seam * fade;
          hoRough = 0.5; hoMetal = 0.55;
        } else {
          float fx = fract(uv.x / 0.75) * 0.75;
          float rib = 1.0 - step(0.05, min(fx, 0.75 - fx));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.06, 0.06), rib);
          hoRough = mix(0.08, 0.5, rib);
        }
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hoRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hoMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = hoPerturb(normal, hoG, vMUv);');
  };
  roof.customProgramCacheKey = () => 'hero-ouchy-roof';

  // glass: sky/env reflections (Fresnel) over an interior-mapped room behind each pane. The room is a box in the
  // pane's own frame (width along the façade, storey height, depth into the building), ray-traced per fragment:
  // back wall, side walls, wooden floor, lit ceiling, varied per room (hash), darker with depth. It is added as
  // emission scaled by the transmitted part (1 − Fresnel) and by how clear the pane's vertex colour is (light
  // curtains keep their colour). Vertical panes only: glass roofs and skylights stay plain reflective.
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 1.6 });
  glass.name = 'hero-ouchy:glass';
  const glassU = { uInterior: { value: 0.24 } };
  glass.userData.interior = glassU.uInterior;
  glass.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, glassU);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHoWp;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      {
        vec4 hoW = vec4(transformed, 1.0);
        #ifdef USE_BATCHING
        hoW = batchingMatrix * hoW;
        #endif
        #ifdef USE_INSTANCING
        hoW = instanceMatrix * hoW;
        #endif
        vHoWp = (modelMatrix * hoW).xyz;
      }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vHoWp; uniform float uInterior;
      float hoH1(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      vec3 hoRoom(vec3 wp, vec3 N, vec3 V) {
        vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N));
        const vec3 S = vec3(3.4, 3.3, 5.5); // room width, storey, depth
        vec2 q = vec2(dot(wp, T), wp.y - 0.35) / S.xy;
        vec2 cell = floor(q);
        vec3 p = vec3(fract(q) * S.xy, 0.0);
        vec3 d = vec3(dot(V, T), V.y, -dot(V, N));
        d.z = max(d.z, 1e-3);
        d.xy += vec2(1e-5);
        vec2 tw = (step(0.0, d.xy) * S.xy - p.xy) / d.xy;
        float tz = S.z / d.z;
        float t = min(min(tw.x, tw.y), tz);
        vec3 h = p + d * t;
        float r = hoH1(vec3(cell, floor(dot(wp, N) * 0.5)));
        float r2 = fract(r * 17.31);
        vec3 wall = mix(vec3(0.55, 0.47, 0.37), vec3(0.66, 0.63, 0.56), r2);
        if (r > 0.82) wall = vec3(0.45, 0.38, 0.30);
        vec3 col;
        if (t == tz) {
          col = wall * 0.75;
          // a picture or a doorway on the back wall
          vec2 b = abs(h.xy - vec2(S.x * (0.3 + 0.4 * r2), 1.5));
          if (b.x < 0.45 && b.y < 0.35) col = mix(vec3(0.25, 0.18, 0.12), vec3(0.5, 0.42, 0.3), r);
        } else if (t == tw.x) {
          col = wall * 0.6;
        } else if (d.y < 0.0) {
          float plank = step(0.04, fract(h.x * 5.0 + floor(h.z * 0.7) * 0.37));
          col = mix(vec3(0.20, 0.12, 0.07), vec3(0.32, 0.21, 0.12), r2) * (0.8 + 0.2 * plank);
        } else {
          col = vec3(0.85, 0.82, 0.76);
          float lamp = length(h.xz - vec2(S.x * 0.5, S.z * 0.45));
          col += vec3(1.0, 0.8, 0.55) * 1.6 * smoothstep(0.5, 0.05, lamp) * step(0.45, r);
        }
        float lit = r < 0.2 ? 0.35 : 1.0;           // some rooms dark
        float fall = mix(1.0, 0.4, clamp(h.z / S.z, 0.0, 1.0));
        return col * lit * fall;
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 hoN = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix));
        vec3 hoV = normalize(vHoWp - cameraPosition);
        if (dot(hoN, hoV) > 0.0) hoN = -hoN;
        float vert = 1.0 - smoothstep(0.3, 0.6, abs(hoN.y));
        #ifdef USE_COLOR
        float clear = 1.0 - smoothstep(0.06, 0.3, dot(vColor.rgb, vec3(0.333)));
        #else
        float clear = 1.0;
        #endif
        float cosT = clamp(-dot(hoN, hoV), 0.0, 1.0);
        float fres = 0.04 + 0.96 * pow(1.0 - cosT, 5.0);
        if (vert * clear > 0.001)
          totalEmissiveRadiance += hoRoom(vHoWp, hoN, hoV) * uInterior * vert * clear * (1.0 - fres);
      }`);
  };
  glass.customProgramCacheKey = () => 'hero-ouchy-glass-v2';
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.0, side: THREE.DoubleSide });
  paint.name = 'hero-ouchy:paint';

  // texture sets (after ready, shared caches): weathered sandstone grain, castle-wall rubble, plaster
  let disposed = false;
  const meanOf = (src, img) => {
    const m = src?.meanAlbedoLinear;
    if (Array.isArray(m)) return m;
    try { // estimate from a small canvas sample
      const c = new OffscreenCanvas(16, 16), g = c.getContext('2d');
      g.drawImage(img, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      const s = [0, 0, 0];
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      for (let i = 0; i < d.length; i += 4) { s[0] += lin(d[i]); s[1] += lin(d[i + 1]); s[2] += lin(d[i + 2]); }
      return s.map((v) => v / 256);
    } catch { return [0.5, 0.5, 0.5]; }
  };
  const ready = Promise.all([
    loadPbrSet(ctx, 'facade-molasse', { slots: ['map'] }).then((r) => {
      if (!r || disposed) return;
      stoneU.tGrain.value = r.maps.map; stoneU.uGrainMean.value.fromArray(meanOf(r.source, r.maps.map.image));
    }),
    loadPbrSet(ctx, 'road-ashlar', { slots: ['map', 'normalMap'] }).then((r) => {
      if (!r || disposed) return;
      stoneU.tRubble.value = r.maps.map; stoneU.uRubbleMean.value.fromArray(meanOf(r.source, r.maps.map.image));
      if (r.maps.normalMap) { stoneU.tRubbleN.value = r.maps.normalMap; stoneU.uRubbleN.value = 1; }
    }),
    loadPbrSet(ctx, 'facade-plaster', { slots: ['map'] }).then((r) => {
      if (!r || disposed) return;
      stoneU.tPlaster.value = r.maps.map; stoneU.uPlasterMean.value.fromArray(meanOf(r.source, r.maps.map.image));
    }),
  ]).catch((e) => console.warn('[hero-ouchy] texture sets unavailable', e?.message || e));

  const mats = { stone, roof, glass, paint };
  return {
    mats,
    ready,
    dispose() {
      disposed = true;
      for (const m of Object.values(mats)) m.dispose();
      pat.dispose(); white.dispose(); flatN.dispose();
    },
  };
}
