// Shopfronts (Wave 8): the ground floors that carry a sign (signs layer) become real shopfronts — large glazing
// in a painted frame, mullions and a transom, a glazed entrance door, a stall riser, arched bays on Belle Époque
// stone, and an interior-mapped shop behind the glass by kind (supermarket shelves, café / restaurant tables,
// bakery counter, pharmacy, bank, fashion racks, kiosk, hotel lobby, fitness, cinema).
// Data: public/data/buildings/shopfronts.bin.gz (pipeline/buildings/shopfronts.mjs):
//   'CMS1', u32 n, n × (f32 x0, z0, x1, z1, yb0, yb1, ytop, u8 kind, u8 style, u16 building + 1), then the mouths of the passages
//   in the same form (their windows are masked out like those behind a panel; portals.js draws their frames), then the gates of garages
// One instanced panel per shopfront, 4 cm proud of the wall, ONE draw call; the shading is all procedural in
// the fragment shader (no textures). Loaded after `ready`. Panels of ctx.hiddenBuildings are dropped (§5.6).
// Receives shadows; casts none (it lies on the wall).
// Also hands the facade shader the street level and a mask of the drawn panels (facade.js setStreetData /
// setPanelMask): no procedural shop windows, arches or fascia behind a panel.

import { isHiddenAt, partsById, hideStamp } from './hide.js';
import { setStreetData, setPanelMask, STREET_U } from './facade.js';
import { createPortals } from './portals.js';

const FILE = 'buildings/shopfronts.bin.gz';
const PROUD = 0.04;
export const SHOP_KINDS = ['supermarket', 'cafe', 'restaurant', 'bakery', 'pharmacy', 'bank', 'shop', 'kiosk', 'hotel', 'fitness', 'cinema',
  'salon', 'display', 'books', 'florist', 'tech', 'office'];

export function parseShopfronts(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CMS1') throw new Error(`shopfronts: bad magic ${magic}`);
  const n = dv.getUint32(4, true);
  const f = new Float32Array(n * 7), kind = new Uint8Array(n), style = new Uint8Array(n), building = new Int32Array(n);
  for (let i = 0, o = 8; i < n; i++, o += 32) {
    for (let k = 0; k < 7; k++) f[7 * i + k] = dv.getFloat32(o + 4 * k, true);
    kind[i] = dv.getUint8(o + 28); style[i] = dv.getUint8(o + 29); building[i] = dv.getUint16(o + 30, true) - 1;
  }
  const mouths = [], at = 8 + 32 * n, m = buf.byteLength >= at + 4 ? dv.getUint32(at, true) : 0;
  for (let i = 0, o = at + 4; i < m; i++, o += 32) {
    const [x0, z0, x1, z1, y0, y1, top] = Array.from({ length: 7 }, (_, k) => dv.getFloat32(o + 4 * k, true));
    mouths.push({ x0, z0, x1, z1, y0, y1, top, half: dv.getUint8(o + 28) / 100, look: dv.getUint8(o + 29), building: dv.getUint16(o + 30, true) - 1 });
  }
  const gates = [], ga = at + 4 + 32 * m, g = buf.byteLength >= ga + 4 ? dv.getUint32(ga, true) : 0;
  for (let i = 0, o = ga + 4; i < g; i++, o += 32) {
    const [x0, z0, x1, z1, y0, y1, top] = Array.from({ length: 7 }, (_, k) => dv.getFloat32(o + 4 * k, true));
    gates.push({ x0, z0, x1, z1, y0, y1, top, look: dv.getUint8(o + 29) });
  }
  return { n, f, kind, style, building, mouths, gates };
}

const VERT_HEAD = /* glsl */`
attribute vec4 sfSeg;   // x0, z0, x1, z1
attribute vec4 sfY;     // yb0, yb1, ytop, kind
attribute float sfStyle;
varying vec2 vSfUV;     // metres along the front, metres above the street (local)
varying vec4 vSfDim;    // length, glazing height at this point, kind, style
varying vec3 vSfT;      // tangent (along)
varying vec3 vSfN;      // outward normal
varying vec3 vSfW;      // world position
varying float vSfS;     // fall of the street along the front (m per m)
`;
const VERT_BEGIN = /* glsl */`
vec2 sfA = sfSeg.xy, sfB = sfSeg.zw;
float sfL = length(sfB - sfA);
vec2 sfD = (sfB - sfA) / sfL;
vec2 sfNo = vec2(sfD.y, -sfD.x);   // outward: shopfronts.mjs orients every segment so (dz, -dx) leaves the footprint
float sfU = position.x * sfL;
float sfYb = mix(sfY.x, sfY.y, position.x);
float sfLow = min(sfY.x, sfY.y) - 0.35;               // the panel runs under the street on slopes
float sfY0 = mix(sfLow, sfY.z, position.y);
vec2 sfXZ = sfA + sfD * sfU + sfNo * ${PROUD.toFixed(3)};
vec3 transformed = vec3(sfXZ.x, sfY0, sfXZ.y);
vSfUV = vec2(sfU, sfY0 - sfYb);
vSfDim = vec4(sfL, sfY.z - sfYb, sfY.w, sfStyle);
vSfT = vec3(sfD.x, 0.0, sfD.y);
vSfN = vec3(sfNo.x, 0.0, sfNo.y);
vSfW = transformed;
vSfS = (sfY.y - sfY.x) / sfL;
`;

const FRAG_HEAD = /* glsl */`
varying vec2 vSfUV;
varying vec4 vSfDim;
varying vec3 vSfT;
varying vec3 vSfN;
varying vec3 vSfW;
varying float vSfS;
float sfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sfBox(float x, float hw, float fw) { return 1.0 - smoothstep(hw - fw, hw + fw, abs(x)); }
vec3 sfLin(vec3 c) { return pow(c, vec3(2.2)); }
// products on a shelf face: coloured packs in rows (u along, v up, s seed)
vec3 sfGoods(vec2 q, float s) {
  vec2 c = floor(q * vec2(9.0, 1.0 / 0.34));
  float h = sfHash(c + s), h2 = sfHash(vec2(c.y, s));            // a shelf row shares a product family
  vec3 a = mix(vec3(0.78, 0.32, 0.24), vec3(0.86, 0.74, 0.36), fract(h2 * 3.7));
  a = mix(a, vec3(0.30, 0.46, 0.66), step(0.6, fract(h2 * 7.3)));
  a = mix(a, vec3(0.88, 0.87, 0.83), step(0.55, h));
  a = mix(vec3(dot(a, vec3(0.3, 0.55, 0.15))), a, 0.7) * (0.75 + 0.25 * fract(h * 5.1));
  float gap = step(0.1, fract(q.x * 9.0)) * step(0.2, fract(q.y / 0.34));
  return mix(vec3(0.62, 0.62, 0.60), a, gap);   // grey metal shelving between the packs
}
// The shop behind the glass: ray (p on the glass, d into the room; x along, y up, z out (d.z < 0)) through a
// box [0, L] × [0, Hc] × [-D, 0] with kind-specific furniture planes in front of the far surfaces.
vec3 sfInterior(vec3 p, vec3 d, float L, float Hc, float kind, float seed) {
  float D = kind < 0.5 ? 9.0 : (kind > 7.5 && kind < 8.5) ? 7.0 : 5.0;
  vec3 inv = 1.0 / d;
  float tx = ((d.x > 0.0 ? L : 0.0) - p.x) * inv.x;
  float ty = ((d.y > 0.0 ? Hc : 0.0) - p.y) * inv.y;
  float tz = (-D - p.z) * inv.z;
  float t = min(min(tx, ty), tz);
  vec3 h = p + d * t;
  // palette per kind
  vec3 wallC = vec3(0.80, 0.78, 0.74), floorC = vec3(0.55, 0.53, 0.50), light = vec3(1.0, 0.97, 0.90);
  if (kind > 0.5 && kind < 3.5) { wallC = mix(vec3(0.62, 0.48, 0.36), vec3(0.78, 0.70, 0.60), sfHash(vec2(seed, 2.0))); floorC = vec3(0.35, 0.24, 0.16); light = vec3(1.0, 0.86, 0.66); }
  else if (kind > 3.5 && kind < 4.5) { wallC = vec3(0.92, 0.93, 0.92); floorC = vec3(0.75, 0.75, 0.74); light = vec3(0.95, 1.0, 1.0); }
  else if (kind > 4.5 && kind < 5.5) { wallC = vec3(0.70, 0.70, 0.68); floorC = vec3(0.42, 0.42, 0.43); }
  else if (kind > 5.5 && kind < 6.5) { wallC = mix(vec3(0.90, 0.89, 0.87), vec3(0.30, 0.30, 0.32), step(0.6, sfHash(vec2(seed, 3.0)))); floorC = vec3(0.62, 0.58, 0.52); }
  else if (kind > 7.5 && kind < 8.5) { wallC = vec3(0.66, 0.55, 0.42); floorC = vec3(0.40, 0.18, 0.14); light = vec3(1.0, 0.85, 0.62); }
  else if (kind > 8.5 && kind < 9.5) { wallC = vec3(0.30, 0.31, 0.33); floorC = vec3(0.12, 0.12, 0.13); }
  else if (kind > 9.5 && kind < 10.5) { wallC = vec3(0.18, 0.08, 0.10); floorC = vec3(0.20, 0.08, 0.08); light = vec3(1.0, 0.75, 0.55); }
  else if (kind > 10.5 && kind < 11.5) { wallC = vec3(0.90, 0.88, 0.85); floorC = vec3(0.24, 0.24, 0.25); light = vec3(1.0, 0.95, 0.88); }   // salon
  else if (kind > 11.5 && kind < 12.5) { wallC = vec3(0.22, 0.20, 0.19); floorC = vec3(0.32, 0.27, 0.22); light = vec3(1.0, 0.93, 0.82); }   // jeweller / optician
  else if (kind > 12.5 && kind < 13.5) { wallC = vec3(0.62, 0.52, 0.40); floorC = vec3(0.38, 0.27, 0.18); light = vec3(1.0, 0.88, 0.70); }   // books
  else if (kind > 13.5 && kind < 14.5) { wallC = vec3(0.86, 0.85, 0.80); floorC = vec3(0.45, 0.42, 0.38); }                                 // florist
  else if (kind > 14.5 && kind < 15.5) { wallC = vec3(0.95, 0.95, 0.95); floorC = vec3(0.80, 0.80, 0.80); light = vec3(0.95, 1.0, 1.05); }  // tech

  vec3 c;
  if (t == ty && d.y > 0.0) {
    // ceiling: light panels / pendant lamps
    float lamp = kind < 0.5 || (kind > 3.5 && kind < 7.5)
      ? sfBox(fract(h.z / 2.0) - 0.5, 0.12, 0.02) * sfBox(fract(h.x / 2.4) - 0.5, 0.35, 0.02)
      : sfBox(length(vec2(fract(h.x / 1.8) - 0.5, fract(h.z / 1.6) - 0.5)), 0.12, 0.03);
    c = mix(wallC * 0.9, light * 2.4, lamp);
  } else if (t == ty) {
    c = floorC * (0.9 + 0.1 * step(0.5, fract(h.x * 1.6) + 0.5 * step(0.5, fract(h.z * 1.6)) - 0.25));
  } else if (t == tx) {
    c = wallC * 0.85;
    if (kind < 0.5 || (kind > 3.5 && kind < 4.5) || (kind > 6.5 && kind < 7.5)) c = mix(c, sfGoods(vec2(h.z, h.y), seed + 5.0), step(h.y, 2.0) * step(0.3, h.y));
  } else {
    c = wallC;
    if (kind < 0.5 || (kind > 3.5 && kind < 4.5) || (kind > 6.5 && kind < 7.5)) c = mix(c, sfGoods(vec2(h.x, h.y), seed), step(h.y, 2.1) * step(0.2, h.y));
    else if (kind > 2.5 && kind < 3.5) c = mix(c, vec3(0.78, 0.55, 0.30) * (0.7 + 0.3 * sfHash(floor(vec2(h.x * 3.0, h.y * 4.0)))), step(h.y, 2.0) * step(0.9, h.y)); // bread racks
    else if (kind > 12.5 && kind < 13.5) c = mix(c, sfGoods(vec2(h.x * 2.2, h.y), seed) * vec3(0.9, 0.8, 0.7), step(h.y, 2.4) * step(0.1, h.y)); // book shelves
    else if (kind > 10.5 && kind < 11.5) c = mix(c, vec3(0.55, 0.60, 0.66), sfBox(fract(h.x / 1.4) - 0.5, 0.3, 0.02) * sfBox(h.y - 1.45, 0.45, 0.02)); // mirrors
    else if (kind > 11.5 && kind < 12.5) c = mix(c, vec3(1.0, 0.95, 0.85) * 1.4, sfBox(fract(h.x / 1.2) - 0.5, 0.28, 0.02) * sfBox(h.y - 1.45, 0.3, 0.02)); // lit niches
    else if (kind > 14.5 && kind < 15.5) c = mix(c, vec3(0.06, 0.07, 0.09), sfBox(fract(h.x / 1.6) - 0.5, 0.36, 0.02) * sfBox(h.y - 1.7, 0.3, 0.02)); // screens
    else if (kind > 9.5 && kind < 10.5) c = mix(c, mix(vec3(0.9, 0.7, 0.2), vec3(0.2, 0.4, 0.8), sfHash(floor(vec2(h.x / 1.4, 1.0)))), sfBox(fract(h.x / 1.4) - 0.5, 0.32, 0.02) * sfBox(h.y - 1.7, 0.5, 0.02)); // posters
    else if (kind > 4.5 && kind < 5.5) c = mix(c, vec3(0.20, 0.32, 0.55), sfBox(h.y - 2.2, 0.25, 0.02));        // brand band
  }
  float tHit = t;
  // ---- furniture planes (nearest hit wins)
  // shelves / racks facing the window (supermarket, pharmacy, kiosk): gondolas every 2.2 m in depth
  if (kind < 0.5 || (kind > 3.5 && kind < 4.5)) {
    for (int k = 1; k <= 3; k++) {
      float zp = -2.2 * float(k) + 0.6;
      float tt = (zp - p.z) * inv.z;
      if (tt > 0.0 && tt < tHit) {
        vec3 q = p + d * tt;
        float hgt = kind < 0.5 ? 1.7 : 1.5;
        if (q.y < hgt && q.x > 0.6 && q.x < L - 0.6) { c = sfGoods(q.xy, seed + float(k)); if (q.y > hgt - 0.08) c = vec3(0.85); tHit = tt; break; }
      }
    }
    // pharmacy: a white counter with a green cross panel behind
    if (kind > 3.5 && kind < 4.5) {
      float tt = (-1.4 - p.z) * inv.z;
      vec3 q = p + d * tt;
      if (tt > 0.0 && tt < tHit && q.y < 1.0 && q.x > L * 0.2 && q.x < L * 0.8) { c = vec3(0.93); tHit = tt; }
    }
  }
  // tables (café, restaurant, bakery corner, hotel lobby): round tops at 0.75 m on a 1.6 m grid, dark legs
  if (kind > 0.5 && kind < 3.5 || (kind > 7.5 && kind < 8.5)) {
    float tt = (0.75 - p.y) * inv.y;
    if (d.y < 0.0 && tt > 0.0 && tt < tHit) {
      vec3 q = p + d * tt;
      vec2 g = vec2(fract(q.x / 1.6) - 0.5, fract((q.z + 0.4) / 1.6) - 0.5);
      if (length(g) < 0.32 && q.z < -0.6 && q.z > -D + 0.8) {
        c = kind > 1.5 && kind < 2.5 ? vec3(0.92, 0.90, 0.86) : mix(vec3(0.30, 0.20, 0.12), vec3(0.75, 0.73, 0.70), step(0.5, sfHash(vec2(seed, 7.0))));
        tHit = tt;
      }
    }
    // chairs / guests as dark silhouettes in a plane 1.2 m in
    float tc = (-1.2 - p.z) * inv.z;
    vec3 qc = p + d * tc;
    float cx = fract(qc.x / 1.6) - 0.5;
    float person = step(abs(cx), 0.16) * step(qc.y, 1.25) * step(0.45, sfHash(vec2(floor(qc.x / 1.6), seed)));
    float chair = step(abs(abs(cx) - 0.38), 0.12) * step(qc.y, 0.9) * step(0.45, qc.y);
    if (tc > 0.0 && tc < tHit && (person + chair) > 0.0) { c = person > 0.0 ? mix(vec3(0.15, 0.13, 0.12), vec3(0.45, 0.25, 0.20), sfHash(vec2(floor(qc.x / 1.6), 3.0))) : vec3(0.12, 0.10, 0.09); tHit = tc; }
    // counter at the back
    if (kind > 1.5) {
      float tb = (-D + 1.2 - p.z) * inv.z;
      vec3 qb = p + d * tb;
      if (tb > 0.0 && tb < tHit && qb.y < 1.05) { c = kind > 2.5 && kind < 3.5 ? mix(vec3(0.85, 0.80, 0.70), vec3(0.75, 0.50, 0.28), step(0.8, qb.y)) : vec3(0.25, 0.16, 0.10); tHit = tb; }
    }
  }
  // fashion: clothes rails (vertical garment stripes 0.4..1.6 m) at 1.3 m and 3 m, a mannequin near the glass
  if (kind > 5.5 && kind < 6.5) {
    for (int k = 0; k < 2; k++) {
      float zp = k == 0 ? -1.3 : -3.0;
      float tt = (zp - p.z) * inv.z;
      vec3 q = p + d * tt;
      if (tt > 0.0 && tt < tHit && q.y > 0.45 && q.y < 1.65 && q.x > 0.5 && q.x < L - 0.5 && fract(q.x / 2.6 + 0.2 * float(k)) < 0.6) {
        float st = floor(q.x / 0.09);
        c = mix(vec3(0.12, 0.12, 0.14), vec3(0.85, 0.82, 0.78), sfHash(vec2(st, seed)));
        c = mix(c, vec3(0.55, 0.20, 0.18), step(0.85, sfHash(vec2(st, seed + 1.0))));
        c = mix(c, vec3(0.35, 0.40, 0.55), step(0.9, sfHash(vec2(st, seed + 2.0))));
        if (q.y > 1.6) c = vec3(0.6);
        tHit = tt; break;
      }
    }
    float tm = (-0.6 - p.z) * inv.z;
    vec3 qm = p + d * tm;
    float mx = qm.x - L * (0.25 + 0.5 * sfHash(vec2(seed, 9.0)));
    float body = step(abs(mx), 0.2 - 0.05 * smoothstep(1.0, 1.3, qm.y)) * step(qm.y, 1.55) * step(0.35, qm.y) + step(length(vec2(mx, qm.y - 1.68)), 0.1);
    if (tm > 0.0 && tm < tHit && body > 0.0) { c = mix(vec3(0.85, 0.84, 0.80), vec3(0.15), step(0.5, sfHash(vec2(seed, 4.0)))); tHit = tm; }
  }
  // bank: a long service counter and a frosted privacy band is drawn on the glass (see below)
  if (kind > 4.5 && kind < 5.5) {
    float tb = (-3.0 - p.z) * inv.z;
    vec3 qb = p + d * tb;
    if (tb > 0.0 && tb < tHit && qb.y < 1.1) { c = vec3(0.45, 0.32, 0.22); tHit = tb; }
  }
  // fitness: dark machines
  if (kind > 8.5 && kind < 9.5) {
    float tb = (-1.8 - p.z) * inv.z;
    vec3 qb = p + d * tb;
    if (tb > 0.0 && tb < tHit && qb.y < 1.4 && fract(qb.x / 1.5) < 0.5) { c = vec3(0.08); tHit = tb; }
  }
  // salon: chairs at the mirrors (a dark seat + backrest every 1.4 m, 1.6 m in)
  if (kind > 10.5 && kind < 11.5) {
    float tb = (-D + 1.6 - p.z) * inv.z;
    vec3 qb = p + d * tb;
    float cx = fract(qb.x / 1.4) - 0.5;
    if (tb > 0.0 && tb < tHit && qb.y < 1.15 && qb.y > 0.15 && abs(cx) < 0.24) { c = mix(vec3(0.10), vec3(0.45, 0.30, 0.22), step(0.6, sfHash(vec2(seed, 8.0)))); tHit = tb; }
  }
  // jeweller / optician: lit glass display cases 1 m in, wood below
  if (kind > 11.5 && kind < 12.5) {
    float tb = (-1.0 - p.z) * inv.z;
    vec3 qb = p + d * tb;
    if (tb > 0.0 && tb < tHit && qb.y < 1.0 && qb.x > 0.5 && qb.x < L - 0.5 && fract(qb.x / 2.2) < 0.7) { c = qb.y > 0.82 ? vec3(1.0, 0.96, 0.88) * 1.6 : vec3(0.30, 0.20, 0.13); tHit = tb; }
  }
  // books / tech: a display table 1.4 m in
  if (kind > 12.5 && kind < 13.5 || kind > 14.5 && kind < 15.5) {
    float tt = (0.85 - p.y) * inv.y;
    vec3 q = p + d * tt;
    if (d.y < 0.0 && tt > 0.0 && tt < tHit && q.z < -0.9 && q.z > -2.2 && fract(q.x / 3.0) > 0.25 && fract(q.x / 3.0) < 0.85) {
      c = kind < 13.5 ? sfGoods(q.xz * vec2(2.0, 3.0), seed + 3.0) : mix(vec3(0.92), vec3(0.08), step(0.6, fract(q.x / 0.7)) * step(0.4, fract(q.z / 0.5)));
      tHit = tt;
    }
  }
  // florist: buckets of flowers and green plants along the glass
  if (kind > 13.5 && kind < 14.5) {
    float tb = (-0.7 - p.z) * inv.z;
    vec3 qb = p + d * tb;
    vec2 cell = floor(vec2(qb.x / 0.35, qb.y / 0.3));
    float top = 0.7 + 0.5 * sfHash(vec2(floor(qb.x / 0.7), seed));
    if (tb > 0.0 && tb < tHit && qb.y < top && qb.x > 0.3 && qb.x < L - 0.3) {
      float fh = sfHash(cell + seed);
      c = qb.y < 0.35 ? vec3(0.25, 0.22, 0.20) : fh < 0.5 ? mix(vec3(0.12, 0.30, 0.10), vec3(0.25, 0.45, 0.18), fh * 2.0)
        : fh < 0.7 ? vec3(0.85, 0.25, 0.35) : fh < 0.85 ? vec3(0.95, 0.85, 0.30) : vec3(0.95, 0.92, 0.90);
      tHit = tb;
    }
  }
  // light falls off into the room; shops are lit
  float depth = clamp(-(p.z + d.z * tHit) / D, 0.0, 1.0);
  return sfLin(c) * light * mix(1.0, 0.5, depth);   // palette is sRGB
}
`;

const FRAG_MAP = /* glsl */`
float sfL = vSfDim.x, sfH = vSfDim.y, sfKind = floor(vSfDim.z + 0.5), sfSt = floor(vSfDim.w + 0.5);
float sfArch = mod(sfSt, 2.0);
float sfFrameI = mod(floor(sfSt / 2.0), 8.0);
float sfSeed = floor(sfSt / 16.0);
float u = vSfUV.x, v = vSfUV.y;
vec2 sfFw = fwidth(vSfUV) + 1e-4;
float sfFar = smoothstep(0.05, 0.25, max(sfFw.x, sfFw.y));     // metres per pixel: details fade out
// frame colours: anthracite, black, dark green, oxblood, natural oak, bronze, white, slate blue
vec3 sfFrame = sfFrameI < 1.0 ? vec3(0.13, 0.135, 0.14) : sfFrameI < 2.0 ? vec3(0.05) : sfFrameI < 3.0 ? vec3(0.10, 0.20, 0.15)
             : sfFrameI < 4.0 ? vec3(0.30, 0.08, 0.08) : sfFrameI < 5.0 ? vec3(0.33, 0.23, 0.15) : sfFrameI < 6.0 ? vec3(0.28, 0.22, 0.15)
             : sfFrameI < 7.0 ? vec3(0.82, 0.82, 0.80) : vec3(0.18, 0.22, 0.30);
vec3 sfRiser = sfArch > 0.5 ? vec3(0.62, 0.58, 0.50) : mix(sfFrame, vec3(0.35, 0.34, 0.33), 0.5);
// bays: ~2.6 m, door in one of them (ends or centre)
float nb = max(1.0, floor(sfL / 2.6 + 0.5));
float bw = sfL / nb;
float bi = min(floor(u / bw), nb - 1.0);
float bx = u - (bi + 0.5) * bw;                               // from the bay centre
float doorBay = nb < 2.5 ? (sfHash(vec2(sfSeed, 1.0)) < 0.5 ? 0.0 : nb - 1.0) : floor(nb * 0.5 - 0.01 + (sfHash(vec2(sfSeed, 1.0)) - 0.5));
bool isDoor = abs(bi - doorBay) < 0.5;
float pier = sfArch > 0.5 ? 0.32 : 0.10;                    // masonry piers (arched) / slim frame posts
float doorW = min(1.1, bw - 2.0 * pier - 0.3);
// a sloping street: the front steps with it bay by bay (level sills and transoms, the wall below in the riser's
// colour), the door on the street at its own threshold; sheared along the grade the frames looked warped (QA w13
// stfrancois-25). v and sfH become metres above the highest street point of the bay / the door
float sfLev = vSfS * (u - (bi + 0.5) * bw) - abs(vSfS) * 0.5 * (isDoor ? doorW : bw);
v += sfLev;
sfH += sfLev;
float riserH = isDoor ? 0.0 : (sfKind > 0.5 && sfKind < 3.5 ? 0.35 : 0.45);
float topY = sfH - 0.06;
// arched bays: segmental / round arch head in stone
float archTop = topY;
if (sfArch > 0.5) {
  float hw = 0.5 * bw - pier;
  float rise = min(hw * 0.75, 0.9);
  float x = clamp(bx / max(hw, 0.1), -1.0, 1.0);
  archTop = topY - rise + rise * sqrt(max(1.0 - x * x, 0.0));
}
float inX = sfBox(bx, 0.5 * bw - pier, sfFw.x);
float inY = step(riserH, v) * (1.0 - smoothstep(archTop - sfFw.y, archTop + sfFw.y, v));
float open = inX * inY;
// door: 1.0-1.2 m glazed leaf, 2.25 m high, centred in its bay; the rest of the bay is a side light
float inDoor = isDoor ? sfBox(bx, 0.5 * doorW, sfFw.x) * step(v, 2.25) : 0.0;
// frame members: transom (above 2.35 m on tall fronts), central mullion on wide bays, door frame
float transomY = 2.35;
float transom = step(transomY + 0.45, archTop) * sfBox(v - transomY, 0.04, sfFw.y);
float mull = step(3.2, bw) * sfBox(bx, 0.035, sfFw.x) * (isDoor ? 0.0 : 1.0);
float doorFr = isDoor ? max(sfBox(abs(bx) - 0.5 * doorW, 0.05, sfFw.x) * step(v, 2.3), sfBox(v - 2.27, 0.05, sfFw.y) * sfBox(bx, 0.5 * doorW + 0.05, sfFw.x)) : 0.0;
float edge = (1.0 - sfBox(bx, 0.5 * bw - pier - 0.06, sfFw.x)) + (1.0 - smoothstep(archTop - 0.07 - sfFw.y, archTop - 0.07, v)) * 0.0
           + sfBox(v - riserH - 0.03, 0.035, sfFw.y) * (1.0 - inDoor);
float frameM = clamp(transom + mull + doorFr + edge, 0.0, 1.0) * open;
float handle = inDoor * sfBox(bx - (0.5 * doorW - 0.12) * (sfHash(vec2(sfSeed, 2.0)) < 0.5 ? 1.0 : -1.0), 0.015, sfFw.x) * sfBox(v - 1.05, 0.30, sfFw.y);
float kick = inDoor * step(v, 0.22);
// glass: interior mapping through the opening
vec3 V = normalize(cameraPosition - vSfW);
vec3 dR = -vec3(dot(V, vSfT), V.y, dot(V, vSfN));
dR.z = min(dR.z, -0.05);
vec3 pR = vec3(u, v, -0.08);
vec3 room = sfInterior(pR, dR, sfL, sfH + 0.4, sfKind, sfSeed);
if (sfKind > 15.5) {
  // offices, funeral parlour, agencies: lowered venetian blinds just behind the glass (slats fade out far away)
  float slat = 1.0 - 0.35 * sfBox(fract(v / 0.05) - 0.5, 0.18, sfFw.y / 0.05) * (1.0 - smoothstep(0.3, 0.8, sfFw.y / 0.05));
  vec3 blindC = mix(vec3(0.80, 0.79, 0.75), vec3(0.62, 0.60, 0.56), step(0.6, sfHash(vec2(sfSeed, 6.0))));
  float lowered = step(v, 0.35 + (sfH - 0.35) * (0.75 + 0.25 * sfHash(vec2(floor(u / 2.6), sfSeed))));
  room = mix(room, sfLin(blindC) * slat * 0.7, lowered);
}
float bankBand = (sfKind > 4.5 && sfKind < 5.5) ? sfBox(v - 1.35, 0.45, sfFw.y) * 0.8 : 0.0;
room = mix(room, vec3(0.80, 0.82, 0.83), bankBand);                                   // frosted privacy film
float letter = sfBox(v - 1.55, 0.06, sfFw.y) * sfBox(bx, 0.3 * bw, sfFw.x) * step(0.5, fract(u * 3.1 + sfSeed)) * (isDoor ? 0.0 : 1.0) * step(0.4, sfHash(vec2(sfSeed, 5.0)));
room = mix(room, vec3(0.95), letter * 0.7);                                             // window lettering
vec3 frameC = sfLin(sfFrame);
vec3 stoneC = sfLin(vec3(0.80, 0.76, 0.68));
vec3 sfC = open > 0.5 ? mix(room, frameC, frameM) : (v < riserH + 0.02 && inX > 0.5 ? sfLin(sfRiser) : (sfArch > 0.5 ? stoneC : frameC));
sfC = mix(sfC, sfLin(vec3(0.75, 0.74, 0.70)), handle);
sfC = mix(sfC, sfLin(vec3(0.55, 0.55, 0.56)), kick);
// far: average (frame + dark glass)
vec3 sfAvg = mix(sfLin(sfFrame), vec3(0.06, 0.06, 0.065), 0.6);
float sfGlass = open * (1.0 - frameM) * (1.0 - handle) * (1.0 - sfFar);
sfC = mix(sfC, sfAvg, sfFar);
diffuseColor.rgb = mix(sfC, sfC * 0.06, sfGlass);         // glass: little diffuse, the lit interior is emitted
// reflection on the glass (no env map): sky above, the street and the facades opposite near the horizon
vec3 sfNw = vSfN;
vec3 sfRw = reflect(-V, sfNw);
float sfCos = clamp(dot(V, sfNw), 0.0, 1.0);
float sfF = 0.04 + 0.96 * pow(1.0 - sfCos, 5.0);
vec3 sfSky = mix(vec3(0.42, 0.52, 0.66), vec3(0.16, 0.30, 0.58), clamp(sfRw.y * 1.6, 0.0, 1.0));
vec3 sfOpp = mix(vec3(0.30, 0.28, 0.25), vec3(0.42, 0.40, 0.36), sfHash(vec2(floor(vSfW.x / 7.0 + vSfW.z / 7.0), 1.0)));
vec3 sfRefl = (sfRw.y < -0.05 ? vec3(0.10, 0.10, 0.10) : sfRw.y < 0.35 ? sfOpp : sfSky) * 0.5;
vec3 sfEmit = (room * 0.22 * (1.0 - sfF) + sfRefl * (0.10 + 0.9 * sfF)) * sfGlass;
float sfRough = mix(0.55, 0.06, open * (1.0 - frameM));
`;

export async function createShopfronts(ctx, assetsLoad, shadows) {
  const { THREE } = ctx;
  // the facade shader's ground floors: street level + where our panels stand (facade.js STREET_U)
  const mask = setStreetData(THREE, ctx.renderer, ctx.heightfield);
  ctx.facadeStreet = STREET_U;   // tools: uBStOn.value = 0 shows the plain floor-line ground floors
  let data;
  try { data = parseShopfronts(await assetsLoad(FILE)); } catch (e) { console.warn('[buildings] shopfronts unavailable', e?.message || e); return null; }
  const base = new THREE.PlaneGeometry(1, 1, 1, 1);
  base.translate(0.5, 0.5, 0);
  // x runs along the wall, y up: wound so the front face looks along (dz, -dx), out of the building
  const ia = base.index.array;
  for (let t = 0; t < ia.length; t += 3) { const a = ia[t + 1]; ia[t + 1] = ia[t + 2]; ia[t + 2] = a; }
  const geom = new THREE.InstancedBufferGeometry();
  geom.index = base.index;
  geom.setAttribute('position', base.attributes.position);
  geom.setAttribute('normal', base.attributes.normal);
  geom.setAttribute('uv', base.attributes.uv);
  const seg = new Float32Array(data.n * 4), ys = new Float32Array(data.n * 4), st = new Float32Array(data.n);
  const aSeg = new THREE.InstancedBufferAttribute(seg, 4), aY = new THREE.InstancedBufferAttribute(ys, 4), aSt = new THREE.InstancedBufferAttribute(st, 1);
  geom.setAttribute('sfSeg', aSeg); geom.setAttribute('sfY', aY); geom.setAttribute('sfStyle', aSt);
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < data.n; i++) {
    const f = data.f;
    minX = Math.min(minX, f[7 * i], f[7 * i + 2]); maxX = Math.max(maxX, f[7 * i], f[7 * i + 2]);
    minZ = Math.min(minZ, f[7 * i + 1], f[7 * i + 3]); maxZ = Math.max(maxZ, f[7 * i + 1], f[7 * i + 3]);
    minY = Math.min(minY, f[7 * i + 4], f[7 * i + 5]) - 0.5; maxY = Math.max(maxY, f[7 * i + 6]);
  }
  geom.boundingBox = new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ));
  geom.boundingSphere = geom.boundingBox.getBoundingSphere(new THREE.Sphere());

  const open = data.mouths.filter((m) => !ctx.hiddenBuildings?.has(m.building));
  let stamp = '';
  function fill(hidden, c = ctx) {
    const parts = partsById(c.hiddenBuildingParts, true);
    let k = 0;
    for (let i = 0; i < data.n; i++) {
      const f = data.f;
      if ((hidden && hidden.size) || parts) {
        // anchor: segment midpoint 0.5 m inside the wall (outward = (dz, -dx))
        const L = Math.hypot(f[7 * i + 2] - f[7 * i], f[7 * i + 3] - f[7 * i + 1]) || 1;
        const mx = (f[7 * i] + f[7 * i + 2]) / 2 - ((f[7 * i + 3] - f[7 * i + 1]) / L) * 0.5;
        const mz = (f[7 * i + 1] + f[7 * i + 3]) / 2 + ((f[7 * i + 2] - f[7 * i]) / L) * 0.5;
        if (isHiddenAt(data.building[i], mx, mz, hidden, parts)) continue;
      }
      seg.set([f[7 * i], f[7 * i + 1], f[7 * i + 2], f[7 * i + 3]], 4 * k);
      ys.set([f[7 * i + 4], f[7 * i + 5], f[7 * i + 6], data.kind[i]], 4 * k);
      st[k] = data.style[i];
      k++;
    }
    geom.instanceCount = k;
    // (a mouth reaches 1 m further on both sides, which the mask takes off again)
    const m = [...open, ...data.gates].flatMap(({ x0, z0, x1, z1 }) => { const L = Math.hypot(x1 - x0, z1 - z0), a = (x1 - x0) / L, b = (z1 - z0) / L; return [x0 - a, z0 - b, x1 + a, z1 + b]; });
    const all = new Float32Array(4 * k + m.length);
    all.set(seg.subarray(0, 4 * k)); all.set(m, 4 * k);
    setPanelMask(mask, all, all.length / 4);
    aSeg.needsUpdate = aY.needsUpdate = aSt.needsUpdate = true;
    stamp = hideStamp(c);
    return k;
  }
  fill(ctx.hiddenBuildings);

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(sfSeg.w - sfSeg.y, 0.0, -(sfSeg.z - sfSeg.x)) / max(length(sfSeg.zw - sfSeg.xy), 1e-4);')
      .replace('#include <begin_vertex>', VERT_BEGIN);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAG_MAP}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = sfRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += sfEmit;');
  };
  mat.customProgramCacheKey = () => 'buildings-shopfronts-v3';
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'buildings-shopfronts';
  mesh.receiveShadow = shadows;
  mesh.castShadow = false;
  mesh.frustumCulled = true;
  mesh.matrixAutoUpdate = false;
  // drawn over the wall it is 4 cm in front of: pull it a little toward the camera in depth too
  mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2;
  ctx.scene.add(mesh);
  const portals = createPortals(THREE, open, shadows, data.gates);
  if (portals) ctx.scene.add(portals);
  return {
    mesh, count: data.n, data,
    update(dt, c) { if (hideStamp(c) !== stamp) fill(c.hiddenBuildings, c); },
    invalidate() { fill(ctx.hiddenBuildings); },
    stats() { return { total: data.n, drawn: geom.instanceCount }; },
    dispose() { if (portals) { ctx.scene.remove(portals); portals.geometry.dispose(); portals.material.dispose(); } ctx.scene.remove(mesh); geom.dispose(); base.dispose(); mat.dispose(); },
  };
}
