// The m2 from outside (browser only): one material, everything drawn per pixel from the place on the body (body.js), so it stays sharp at arm's length.
// Photos (Commons): white with a blue edge of the roof that ends short of one corner, a blue block round that corner over the bumper, a black strip with six lamps, a
// windscreen with a black border, large panes with black frames and a bar across, doors with rubber edges; number of the unit in small figures. No emblem, no advert.
//
// Behind the glass and in open doors every ray is followed through a lit saloon (floor, ceiling, seats, poles, people): no geometry. Close by, the ride draws the real one
// (ride/carriage.js): flag 8 of an instance leaves its glass and its open doors out.
// Per instance: iInfo = (1, door 0..1, flags, unit + 0.3 for the rear car), flags 2 = its lamps lead, 4 = they trail, 8 see above; iClip = the part one sees (z of the car).
import { tellMoving } from '../../../render/moves.js';
import * as M from './shape.js';

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(+v.toFixed(4)));
const near = (list, z) => list.slice(0, -1).reduceRight((rest, v, i) => `(${z} < ${f((v + list[i + 1]) / 2)} ? ${f(v)} : ${rest})`, f(list.at(-1)));
const FIGURES = [0x7b6f, 0x2c97, 0x73e7, 0x73cf, 0x5bc9, 0x79cf, 0x79ef, 0x7252, 0x7bef, 0x7bcf]; // 3 x 5 dots, row by row from the top

export const LOOK = /* glsl */`
  const vec3 WHITE = vec3(0.71, 0.705, 0.66), BLUE = vec3(0.022, 0.045, 0.37), BLACK = vec3(0.012, 0.012, 0.013);
  const float HALF_LEN = ${f(M.LEN / 2)};
  float mhash(float n) { return fract(sin(n) * 43758.5453); }
  float doorAt(float z) { return ${near(M.DOORS, 'z')}; }
  float wide(float y) { return y < 1.45 ? 1.225 : 1.225 - (y - 1.45) * 0.05096; }
  float in2(vec2 p, vec2 a, vec2 b, vec2 e) { vec2 s = smoothstep(a - e, a + e, p) * (1.0 - smoothstep(b - e, b + e, p)); return s.x * s.y; }
  float edge(float v, float at, float w, float e) { return 1.0 - smoothstep(w, w + e, abs(v - at)); }
  // a pane with round corners: 1 in the glass; its black frame in y
  vec2 paneAt(vec2 p, vec2 a, vec2 b, float r, float frame, float e) {
    vec2 m = (a + b) * 0.5, h = (b - a) * 0.5, q = abs(p - m) - h + r; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    return vec2(1.0 - smoothstep(-frame - e, -frame + e, d), 1.0 - smoothstep(-e, e, d));
  }
  float figure(vec2 p, float n) { // p: 0..1 in the box of the figure
    int bits[10] = int[10](${FIGURES.join(', ')}); if (p.x < 0.0 || p.y < 0.0 || p.x >= 1.0 || p.y >= 1.0) return 0.0;
    int k = int(p.y * 5.0) * 3 + int((1.0 - p.x) * 3.0); return float((bits[int(n)] >> k) & 1);
  }
  float number(vec2 p, float n) { // p in m from its left end, 9 cm high
    float s = 0.0; for (int i = 0; i < 3; i++) s = max(s, figure(vec2((p.x - float(i) * 0.075) / 0.055, p.y / 0.09), mod(floor(n / pow(10.0, float(2 - i)) + 0.001), 10.0))); return s;
  }
  // the saloon seen from the eye through the point p of the glass (both in the frame of the car)
  vec3 saloonSeen(vec3 p, vec3 eye, float seed) {
    vec3 d = normalize(p - eye) + 1e-5, a = vec3(1.12, ${f(M.FLOOR)}, 3.0 * HALF_LEN), b = vec3(-1.12, 2.98, -HALF_LEN + 0.6);
    vec3 t = max((a - p) / d, (b - p) / d); float m = min(t.x, min(t.y, t.z)); vec3 q = p + d * m, c;
    if (q.z > HALF_LEN + 0.3) q.z = 2.0 * HALF_LEN + 0.6 - q.z; // through the bellows into the other car
    float dz = q.z - doorAt(q.z);
    if (m == t.y && d.y < 0.0) c = vec3(0.36, 0.34, 0.3) * mix(0.55, 1.0, smoothstep(0.0, 0.35, 1.12 - abs(q.x)));
    else if (m == t.y) c = mix(vec3(0.5, 0.5, 0.48), vec3(3.4, 3.3, 3.0), (1.0 - smoothstep(0.16, 0.2, abs(abs(q.x) - 0.72))) * step(0.12, fract(q.z / 1.9)));
    else if (m == t.x) {
      bool way = abs(dz) < ${f(M.LEAF)};
      c = vec3(0.52, 0.52, 0.49) * mix(0.75, 1.1, smoothstep(1.0, 2.8, q.y));
      if (q.y > ${f(M.GLASS[0])} && q.y < ${f(M.GLASS[1])} && (way ? abs(dz) > 0.05 && abs(dz) < 0.6 : abs(dz) > 0.95)) c = vec3(0.045, 0.055, 0.07) + 0.05 * smoothstep(1.7, 2.8, q.y);
      else if (way) c *= 0.8; else if (abs(dz) < 0.92 && q.y > 1.5) c = vec3(0.04, 0.09, 0.5);
    }
    else c = vec3(0.16, 0.16, 0.17);
    // seats: backs across the car, rows along its walls, as far as they stand before that
    for (int i = 0; i < 2; i++) { float z = i == 0 ? 1.42 : 3.2, k = (z - p.z) / d.z; vec3 s = p + d * k; if (k > 0.0 && k < m && s.y < 1.88 && s.y > 1.1 && (s.x > 0.1 || s.x < -0.62) && abs(s.x) < 1.1) { m = k; c = vec3(0.035, 0.055, 0.32) * (0.8 + 0.4 * step(1.4, s.y)); } }
    { float k = ((d.x > 0.0 ? 0.68 : -0.68) - p.x) / d.x; vec3 s = p + d * k; if (k > 0.0 && k < m && s.y < 1.44 && s.z > 5.6 && s.z < 7.2) { m = k; c = vec3(0.03, 0.045, 0.26); } }
    vec2 h = normalize(d.xz); float far = m * length(d.xz);
    for (int i = 0; i < 3; i++) { vec2 e = vec2(0.0, float[3](${M.DOORS.map(f).join(', ')})[i]) - p.xz; float k = dot(e, h), off = abs(e.x * h.y - e.y * h.x); if (k > 0.05 && k < far) { float s = 1.0 - smoothstep(0.018, 0.024, off); c = mix(c, vec3(0.75), s); } }
    #ifndef ALONE
    for (int i = 0; i < 6; i++) { // people, as far as one can tell
      float n = seed * 7.3 + float(i) * 3.1; vec2 at = vec2(mhash(n) * 1.5 - 0.75, -5.4 + 2.1 * float(i) + mhash(n + 1.0) * 1.2), e = at - p.xz; float k = dot(e, h), off = e.x * h.y - e.y * h.x, y = p.y + d.y * k / length(d.xz), tall = 2.5 + 0.2 * mhash(n + 2.0);
      if (k > 0.3 && k < far && mhash(n + 3.0) > 0.25) { float head = length(vec2(off, (y - tall) * 0.8)) - 0.095, up = y - tall + 0.17, body = max(abs(off) - 0.21 + 0.8 * max(0.0, up + 0.09) + 0.03 * smoothstep(0.0, -0.6, up), up), s = 1.0 - smoothstep(0.0, 0.03, min(head, body)), grey = 0.03 + 0.13 * mhash(n + 4.0);
        c = mix(c, head < body ? (y > tall + 0.03 ? vec3(0.03, 0.02, 0.015) : vec3(0.22, 0.13, 0.09)) : grey * mix(vec3(1.0), 2.0 * vec3(mhash(n + 5.0), mhash(n + 6.0), mhash(n + 7.0)), 0.35), s); far = mix(far, k, step(0.5, s)); } }
    #endif
    return c;
  }`;

/** what the surface is made of at vObj; sets S, `glass` and `gap` (the way in through open doors) */
const PAINT = /* glsl */`
  vec3 p = vObj; int part = int(vPart + 0.5); float zc = p.z + HALF_LEN, ax = abs(p.x), side = sign(p.x), door = vInfo.y, unit = floor(vInfo.w + 0.01), seed = vInfo.w;
  float head = step(0.5, mod(floor(vInfo.z / 2.0), 2.0)), tail = step(0.5, mod(floor(vInfo.z / 4.0), 2.0)), empty = step(7.5, vInfo.z);
  float ey = fwidth(p.y) + 5e-4, ez = fwidth(p.z) + 5e-4, ex = fwidth(p.x) + 5e-4, glass = 0.0, gap = 0.0, dark = 0.0;
  S.col = WHITE; S.rough = 0.34; S.metal = 0.0; S.emit = vec3(0.0);
  if (part == 1) { float box = floor(p.z / 0.55) + floor(p.x * 1.3); S.col = vec3(0.035, 0.034, 0.033) * (0.6 + mhash(box)) + vec3(0.03, 0.012, 0.0) * step(0.86, mhash(box + 9.0)); S.rough = 0.75; S.metal = 0.15; }
  else if (part == 2) { S.col = vec3(0.45, 0.46, 0.47); S.rough = 0.4; S.metal = 0.6; }
  else if (part == 3) { S.col = vec3(0.09) * (0.6 + 0.6 * step(0.5, fract(p.z * 16.0))); S.rough = 0.85; }
  else if (part == 5) {
    float a = ${near(M.AXLES.map((v) => v), 'zc')}, r = length(vec2(zc - a, p.y - ${f(M.TYRE)})), t = atan(zc - a, p.y - ${f(M.TYRE)});
    S.col = vec3(0.022) * (0.85 + 0.3 * step(0.5, fract(r * 38.0))); S.rough = 0.8;
    if (r < 0.27) { S.col = vec3(0.2, 0.22, 0.215) * (r < 0.1 ? 1.35 : 0.8 + 0.5 * smoothstep(0.1, 0.27, r)); S.rough = 0.5; S.metal = 0.35; if (r > 0.15 && r < 0.2 && abs(fract(t * 1.2732) - 0.5) < 0.16) S.col *= 0.4; }
    if (abs(r - 0.275) < 0.012) S.col = vec3(0.008);
  }
  else if (part == 8) { S.col = vec3(0.022); S.rough = 0.85; if (p.y > 0.235 && length(vec2(ax - 0.98, 0.0)) < 0.12) S.col = vec3(0.16, 0.17, 0.165); }
  else if (part == 9) { bool top = p.y > ${f(M.TOP + 0.085)}; S.col = vec3(0.4, 0.4, 0.385); S.rough = 0.55; S.metal = 0.2; if (abs(dFdx(p.y)) + abs(dFdy(p.y)) > 1e-4) { S.col *= 0.62; vec2 q = fract(vec2(p.z / 0.1, p.y / 0.1)) - 0.5; S.col *= 1.0 - 0.7 * (1.0 - smoothstep(0.2, 0.3, length(q))); } else S.col *= 1.0 - 0.35 * edge(fract(p.z / 0.85), 0.5, 0.012, ez); }
  else if (part == 10) { S.col = BLUE * 0.8; S.rough = 0.4; }
  else if (part == 11) S.col = vec3(0.6, 0.03, 0.09);
  else if (part == 4) {
    // ------------------------------------------------ the front
    float w = wide(p.y);
    if (p.y > 3.16) S.col = p.x > -0.66 ? BLUE : WHITE;
    else if (p.y > 1.6) {
      vec2 g = paneAt(vec2(p.x / (w - ${f(M.SCREEN_IN)}), p.y), vec2(-1.0, ${f(M.SCREEN[0])}), vec2(1.0, ${f(M.SCREEN[1])}), 0.05, 0.028, ey);
      glass = g.y; dark = max(1.0 - g.x, 1.0 - smoothstep(${f(M.DESK - 0.03)}, ${f(M.DESK)}, p.y));
      // the wiper
      vec2 a = vec2(0.31, 1.75), b = vec2(-0.6, 1.99), q = p.xy - a, l = b - a; float k = clamp(dot(q, l) / dot(l, l), 0.0, 1.0), wipe = 1.0 - smoothstep(0.012 + 0.008 * step(0.35, k), 0.016 + 0.008 * step(0.35, k) + ey, length(q - l * k)); wipe = max(wipe, 1.0 - smoothstep(0.03, 0.03 + ey, length(q)));
      glass *= 1.0 - wipe; S.col = mix(S.col, BLACK, wipe); S.rough = mix(S.rough, 0.6, wipe);
    }
    else if (p.y > 0.99) {
      bool block = p.x < -0.72; if (block) S.col = BLUE;
      else if (p.y < 1.33 && p.y > 1.225) { S.col = p.x > 0.24 ? BLUE : WHITE; if (p.x > 0.24) S.col = mix(S.col, vec3(0.85), number(vec2(1.02 - p.x, p.y - 1.234), 241.0 + mod(unit, 15.0))); }
      else if (p.y > 1.33 && p.y < 1.575 && p.x < 0.8) {
        S.col = BLACK; S.rough = 0.25; float i = floor(ax / 0.22), cx = ax - (i + 0.5) * 0.22; vec2 q = vec2(cx, p.y - 1.455);
        if (i < 3.0 && ax < 0.66) {
          float lens = i < 0.5 ? 1.0 - smoothstep(0.05, 0.05 + ex, length(q)) : in2(q, vec2(-0.075, -0.048), vec2(0.075, 0.048), vec2(ex, ey)), on = i < 0.5 ? head * 0.45 : i < 1.5 ? head : 0.0, red = i > 1.5 ? tail : 0.0;
          S.col = mix(S.col, i < 0.5 ? vec3(0.35) : vec3(0.16, 0.16, 0.17), lens); S.rough = mix(S.rough, 0.12, lens); S.emit += lens * (on * vec3(3.2, 3.1, 2.8) + red * vec3(3.4, 0.06, 0.04)) * (0.75 + 0.25 * step(0.3, fract(q.x * 40.0)));
        }
      }
      S.col *= 1.0 - 0.75 * max(max(edge(p.y, 1.222, 0.004, ey), edge(p.y, 0.995, 0.004, ey)), max(edge(p.x, -0.72, 0.003, ex) * step(p.y, 1.222), edge(ax, 1.03, 0.004, ex) * step(p.y, 1.24)));
    }
    else { float r = fract(p.y / 0.045); S.col = vec3(0.4, 0.4, 0.39) * mix(0.25, 1.0, smoothstep(0.1, 0.45, r)); S.rough = 0.45; S.metal = 0.3; if (ax > 1.05) { S.col = WHITE; S.metal = 0.0; } }
  } else {
    // ------------------------------------------------ sides, doors, roof
    float leaf = part == 6 ? -1.0 : part == 7 ? 1.0 : 0.0, d = doorAt(p.z), dz = p.z - d; bool wall = p.y < 3.03 && ax > wide(p.y) - 0.04 && abs(p.z) < HALF_LEN - 0.02;
    if (leaf != 0.0) {
      vec2 g = paneAt(vec2(dz * leaf, p.y), vec2(0.075, ${f(M.DOOR_GLASS[0])}), vec2(${f(M.LEAF - 0.1)}, ${f(M.DOOR_GLASS[1])}), 0.05, 0.03, ez + ey); glass = g.y; dark = 1.0 - g.x;
      float rubber = max(1.0 - smoothstep(0.022, 0.022 + ez, dz * leaf), smoothstep(${f(M.LEAF - 0.035)} - ez, ${f(M.LEAF - 0.035)}, dz * leaf)); if (ax < wide(p.y) + 0.026) rubber = 1.0;
      S.col = mix(S.col, BLACK * 1.6, rubber * (1.0 - glass)); S.rough = mix(S.rough, 0.7, rubber);
    } else if (wall) {
      if (side < 0.0 && zc < 0.95 && p.y > 0.99 && p.y < 1.575) S.col = BLUE;
      if (side > 0.0 && zc < 0.62 && p.y > 1.225 && p.y < 1.33) { S.col = BLUE; S.col = mix(S.col, vec3(0.85), number(vec2(0.58 - zc, p.y - 1.234), 241.0 + mod(unit, 15.0))); }
      float lean = (p.y - ${f(M.GLASS[0])}) / ${f(M.GLASS[1] - M.GLASS[0])}, front = mix(${f(M.CAB[0])}, ${f(M.CAB[1])}, clamp(lean, -0.7, 1.1)); vec2 g = vec2(0.0);
      if (p.z < ${f(M.CAB[2] + 0.1)}) g = paneAt(vec2(p.z - front, p.y), vec2(0.0, ${f(M.GLASS[0])}), vec2(${f(M.CAB[2])} - front, ${f(M.GLASS[1])}), 0.06, 0.035, ez + ey);
      ${M.PANES.map(([a, b]) => `else if (p.z > ${f(a - 0.1)} && p.z < ${f(b + 0.1)}) g = paneAt(p.zy, vec2(${f(a)}, ${f(M.GLASS[0])}), vec2(${f(b)}, ${f(M.GLASS[1])}), 0.06, 0.035, ez + ey);`).join('\n      ')}
      glass = g.y; dark = max(1.0 - g.x, p.z > ${f(M.CAB[2])} ? edge(p.y, ${f(M.HOPPER)}, 0.018, ey) : 0.0);
      gap = in2(vec2(dz, p.y), vec2(-${f(M.SLIDE)} * door, ${f(M.DOOR_Y[0] + 0.03)}), vec2(${f(M.SLIDE)} * door, ${f(M.DOOR_Y[1] - 0.02)}), vec2(ez, ey)) * step(0.001, door);
      if (empty > 0.5 && abs(dz) < ${f(M.LEAF)} && p.y > ${f(M.DOOR_Y[0] + 0.02)} && p.y < ${f(M.DOOR_Y[1])}) gap = 1.0; // (its leaves close it)
      float seam = max(edge(p.z, front - 0.12, 0.004, ez), edge(p.y, 2.995, 0.012, ey)); S.col = mix(S.col, BLACK, seam * 0.8 * (1.0 - gap) * (1.0 - glass));
      if (p.y < 0.9) S.col = vec3(0.3, 0.3, 0.29);
    } else if (p.z > HALF_LEN - 0.02 && ax < 0.9 && p.y > ${f(M.FLOOR)} && p.y < 2.95) gap = 1.0; // the way into the other car
    else if (p.y > 3.0) {
      bool blue = (zc < 1.95 && p.x > -0.66) || (zc > 9.9 && zc < 13.9); S.col = blue ? BLUE : ax > 0.84 ? WHITE : vec3(0.36, 0.36, 0.35); if (!blue && ax < 0.84) S.rough = 0.7;
      S.col *= (1.0 - 0.6 * max(edge(ax, 0.845, 0.006, ex), max(edge(zc, 9.9, 0.005, ez), edge(zc, 13.9, 0.005, ez)))) * (0.9 + 0.1 * mhash(floor(p.z * 2.0) + floor(p.x * 3.0)));
    }
    if (p.y < 3.0) S.col *= mix(0.8, 1.0, smoothstep(0.85, 1.5, p.y)); // what the wheels throw up
  }
  if (empty > 0.5 && max(gap, glass * (1.0 - dark)) > 0.5) discard;`;

const LIGHT = /* glsl */`
  if (glass > 0.0) {
    vec3 c = dark > 0.99 ? vec3(0.0) : saloonSeen(p, vSeen, seed) * 0.105 * uInterior;
    S.col = mix(S.col, vec3(0.01, 0.011, 0.012), glass); S.rough = mix(S.rough, 0.05, glass); S.emit = mix(S.emit, c * (1.0 - dark), glass);
  }
  if (gap > 0.0) { S.col *= 1.0 - gap; S.rough = mix(S.rough, 1.0, gap); S.emit = mix(S.emit, saloonSeen(p, vSeen, seed) * 0.26 * uInterior, gap); }`;

/** `interior`: { value }, how bright the saloon is */
export function createM2Material(THREE, { interior }) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0 });
  m.name = 'metro:m2';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInterior = interior;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec4 iInfo; attribute vec2 iClip; varying vec3 vObj, vSeen; varying float vPart; varying vec4 vInfo; varying vec2 vClip;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vObj = position; vPart = aPart; vInfo = iInfo; vClip = iClip;
        if (aPart > 5.5 && aPart < 7.5) transformed.z += (aPart < 6.5 ? -1.0 : 1.0) * iInfo.y * ${f(M.SLIDE)};
        { mat4 car = modelMatrix * instanceMatrix; vSeen = transpose(mat3(car)) * (cameraPosition - car[3].xyz); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uInterior; varying vec3 vObj, vSeen; varying float vPart; varying vec4 vInfo; varying vec2 vClip; struct Surf { vec3 col; float rough; float metal; vec3 emit; };\n${LOOK}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vObj.z < vClip.x || vObj.z > vClip.y) discard;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nSurf S;\n{ ${PAINT}\n${LIGHT} }\ndiffuseColor.rgb = S.col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = S.rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = S.metal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += S.emit;');
    tellMoving(sh);
  };
  m.customProgramCacheKey = () => 'metro-m2-v2';
  return m;
}
