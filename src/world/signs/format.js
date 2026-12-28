// Signs data format + geometry arrays. Node-safe (no three.js, no DOM): the tests use it.
//
// signs.bin.gz (pipeline/signs/build.py):
//   'CMS4' | u32 nSigns | u32 nElems
//   signs: nSigns × (f32 x, y, z, heading, u32 firstElem, u16 count, u8 kind, u8 flags, u32 building + 1)  28 B
//          (building = footprint id of the wall it hangs on, 0 = freestanding / hand-anchored; 'CMS2': 24 B, no id)
//   elems: boxes (u8 type 0|3, u8 colour, u16 0, i16 u, v, w [mm], u16 su, sv, sw [mm])                   16 B
//          text  (u8 type 4-7, u8 colour, u16 n, i16 u, v, w [mm], u16 em [mm], i16 track [1/1000 em], u16 0)
//                + n × u16 glyph id                                                                       16 + 2n B
// A sign is a local frame: origin (x, y, z), heading h = its front normal, out = (sin h, 0, -cos h),
// right (as seen from the front) = (-cos h, 0, -sin h), up = +y. Sign flag 1 rolls the frame a quarter turn
// (right = +y, up = -right): vertical text reading upward (banners).
// Types: 0 box (centre u,v,w, size su,sv,sw), 3 lit box; 4 text facing +w, 5 text facing -w (reads correctly from
// behind: blade backs), 6 / 7 the same lit. Sign flag 2: on a hero model's wall (placed on the hero's walls on
// purpose, kept when that hero hides the generic building). Types 8 / 9: a brand logo, a quad of the
// colour atlas facing +w / -w (box record: u16 = logo index in signs.json `logos.uv`, sw = 0). Text runs are centred on u with the baseline at v; glyph metrics come
// from signs.json `glyphs`: [advance, x0, y0, x1, y1, u0, v0, u1, v1] (em; y up from the baseline; atlas UV).

export const ELEM_BYTES = 16;
export const KIND_NAMES = ['board', 'letters', 'blade', 'cross', 'valance', 'hotel', 'totem', 'lightbox', 'banner', 'canopy', 'vinyl'];

export function parseSigns(buf) {
  const u8 = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (!/^CMS[234]$/.test(magic)) throw new Error(`signs: bad magic ${magic}`);
  const SB = magic === 'CMS2' ? 24 : 28;
  const n = dv.getUint32(4, true);
  const ne = dv.getUint32(8, true);
  const s = { n, ne, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n),
    first: new Uint32Array(n), count: new Uint16Array(n), kind: new Uint8Array(n), flags: new Uint8Array(n),
    building: new Int32Array(n).fill(-1),
    type: new Uint8Array(ne), col: new Uint8Array(ne), num: new Uint16Array(ne), geo: new Float32Array(ne * 6),
    gstart: new Uint32Array(ne), glyphs: null, nGlyphs: 0 };
  let o = 12;
  for (let i = 0; i < n; i++, o += SB) {
    s.x[i] = dv.getFloat32(o, true); s.y[i] = dv.getFloat32(o + 4, true); s.z[i] = dv.getFloat32(o + 8, true);
    s.h[i] = dv.getFloat32(o + 12, true); s.first[i] = dv.getUint32(o + 16, true); s.count[i] = dv.getUint16(o + 20, true);
    s.kind[i] = dv.getUint8(o + 22); s.flags[i] = dv.getUint8(o + 23);
    if (SB === 28) s.building[i] = dv.getUint32(o + 24, true) - 1;
  }
  const gl = [];
  for (let e = 0; e < ne; e++) {
    const t = dv.getUint8(o);
    s.type[e] = t; s.col[e] = dv.getUint8(o + 1); s.num[e] = dv.getUint16(o + 2, true);
    const g = s.geo;
    g[6 * e] = dv.getInt16(o + 4, true) / 1000; g[6 * e + 1] = dv.getInt16(o + 6, true) / 1000;
    g[6 * e + 2] = dv.getInt16(o + 8, true) / 1000;
    if (t >= 4 && t < 8) {
      g[6 * e + 3] = dv.getUint16(o + 10, true) / 1000; g[6 * e + 4] = dv.getInt16(o + 12, true) / 1000;
      o += ELEM_BYTES;
      s.gstart[e] = gl.length;
      for (let k = 0; k < s.num[e]; k++, o += 2) gl.push(dv.getUint16(o, true));
    } else {
      g[6 * e + 3] = dv.getUint16(o + 10, true) / 1000; g[6 * e + 4] = dv.getUint16(o + 12, true) / 1000;
      g[6 * e + 5] = dv.getUint16(o + 14, true) / 1000;
      o += ELEM_BYTES;
    }
  }
  s.glyphs = Uint16Array.from(gl);
  s.nGlyphs = gl.length;
  return s;
}

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** Signs that hang on a building the hero layers hide (ARCHITECTURE §5.6), except those placed on the hero's own
 * walls (flag 2). hidden: Set of ids, parts: partsById() map, isHiddenAt: buildings/hide.js. The anchor is 0.5 m
 * behind the wall (inside the footprint) for wall signs, at the bracket for blades. -> Uint8Array (1 = drop).
 * bare: partsById() map of the parts without shops (noShops, w20): there even those with flag 2 go.
 * blades: partsById() map of the parts that keep their shops but not the signs that stand out from the wall (noBlades). */
export function hiddenSigns(s, hidden, parts, isHiddenAt, blades = null, bare = null) {
  const drop = new Uint8Array(s.n);
  if (!(hidden && hidden.size) && !parts && !blades && !bare) return drop;
  for (let i = 0; i < s.n; i++) {
    const id = s.building[i];
    const own = s.flags[i] & 2; if (id < 0 || (own && !bare?.has(id))) continue;
    const blade = KIND_NAMES[s.kind[i]] === 'blade' || KIND_NAMES[s.kind[i]] === 'cross';
    const hw = blade ? s.h[i] - Math.PI / 2 : s.h[i];        // wall normal
    const back = blade ? 1.0 : 0.5;
    const x = s.x[i] - Math.sin(hw) * back, z = s.z[i] + Math.cos(hw) * back;
    if (own) { if (isHiddenAt(id, x, z, null, bare)) drop[i] = 1; continue; }
    if (isHiddenAt(id, x, z, hidden, parts) || (blade && blades && isHiddenAt(id, x, z, null, blades))) drop[i] = 1;
  }
  return drop;
}

const isLit = (t) => t === 3 || t === 6 || t === 7;

/** Merged geometry arrays: { main, lit } each { position, normal (i8), color, uv, mat (u8 metal, rough), index }.
 * uv: < 0 plain box, 0..1 glyph atlas, 2..3 logo atlas (+2 in both axes).
 * drop (optional, Uint8Array per sign): signs left out (hiddenSigns). */
export function buildArrays(meta, s, drop = null) {
  const pal = meta.colours.map(([r, g, b, metal, rough, lit]) => ({
    c: [srgbToLinear(r / 255), srgbToLinear(g / 255), srgbToLinear(b / 255)], m: Math.round(metal * 255), r: Math.round(rough * 255), lit }));
  // count vertices
  const nv = { main: 0, lit: 0 };
  const G = meta.glyphs;
  for (let i = 0; i < s.n; i++) {
    if (drop && drop[i]) continue;
    for (let e = s.first[i], end = s.first[i] + s.count[i]; e < end; e++) {
      const t = s.type[e];
      const k = isLit(t) ? 'lit' : 'main';
      if (t === 0 || t === 3) nv[k] += 24;
      else if (t >= 8) nv.main += 4;
      else for (let q = 0; q < s.num[e]; q++) if (G[s.glyphs[s.gstart[e] + q]].length > 1) nv[k] += 4;
    }
  }
  const mk = (n) => ({ position: new Float32Array(n * 3), normal: new Int8Array(n * 3), color: new Float32Array(n * 3),
    uv: new Float32Array(n * 2), mat: new Uint8Array(n * 2), index: new Uint32Array((n / 4) * 6), v: 0, i: 0 });
  const out = { main: mk(nv.main), lit: mk(nv.lit) };

  const quad = (A, cx, cy, cz, ax, ay, az, bx, by, bz, nx, ny, nz, col, uvr) => {
    // corners c - a - b, c + a - b, c + a + b, c - a + b (CCW seen from n when a × b = n)
    const v0 = A.v;
    const P = A.position, N = A.normal, C = A.color, U = A.uv, M = A.mat;
    const sg = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let k = 0; k < 4; k++) {
      const [sa, sb] = sg[k];
      const v = A.v++;
      P[3 * v] = cx + sa * ax + sb * bx; P[3 * v + 1] = cy + sa * ay + sb * by; P[3 * v + 2] = cz + sa * az + sb * bz;
      N[3 * v] = Math.round(nx * 127); N[3 * v + 1] = Math.round(ny * 127); N[3 * v + 2] = Math.round(nz * 127);
      C[3 * v] = col.c[0]; C[3 * v + 1] = col.c[1]; C[3 * v + 2] = col.c[2];
      M[2 * v] = col.m; M[2 * v + 1] = col.r;
      if (uvr) {
        U[2 * v] = sa < 0 ? uvr[0] : uvr[2];
        U[2 * v + 1] = sb < 0 ? uvr[3] : uvr[1];
      } else { U[2 * v] = -1; U[2 * v + 1] = -1; }
    }
    const I = A.index;
    I[A.i++] = v0; I[A.i++] = v0 + 1; I[A.i++] = v0 + 2; I[A.i++] = v0; I[A.i++] = v0 + 2; I[A.i++] = v0 + 3;
  };

  for (let i = 0; i < s.n; i++) {
    if (drop && drop[i]) continue;
    const h = s.h[i];
    const ox = Math.sin(h), oz = -Math.cos(h);     // out
    const hx = -Math.cos(h), hz = -Math.sin(h);    // right
    // frame axes: right (rx, ry, rz), up (ux, uy, uz); flag 1 = rolled (right = +y, up = -right): vertical text
    const roll = s.flags[i] & 1;
    const rx = roll ? 0 : hx, ry = roll ? 1 : 0, rz = roll ? 0 : hz;
    const ux = roll ? -hx : 0, uy = roll ? 0 : 1, uz = roll ? -hz : 0;
    const X = s.x[i], Y = s.y[i], Z = s.z[i];
    for (let e = s.first[i], end = s.first[i] + s.count[i]; e < end; e++) {
      const t = s.type[e];
      const A = isLit(t) ? out.lit : out.main;
      const col = pal[s.col[e]];
      const g = s.geo;
      const u = g[6 * e], v = g[6 * e + 1], w = g[6 * e + 2];
      if (t === 0 || t === 3) {
        const su = g[6 * e + 3] / 2, sv = g[6 * e + 4] / 2, sw = g[6 * e + 5] / 2;
        const cx = X + rx * u + ux * v + ox * w, cy = Y + ry * u + uy * v, cz = Z + rz * u + uz * v + oz * w;
        const Rx = rx * su, Ry = ry * su, Rz = rz * su, Ux = ux * sv, Uy = uy * sv, Uz = uz * sv;
        const Ox = ox * sw, Oz = oz * sw;
        // 6 faces: ±out, ±right, ±up ; (a, b) chosen so that a × b = n
        quad(A, cx + Ox, cy, cz + Oz, Rx, Ry, Rz, Ux, Uy, Uz, ox, 0, oz, col, null);                 // front
        quad(A, cx - Ox, cy, cz - Oz, -Rx, -Ry, -Rz, Ux, Uy, Uz, -ox, 0, -oz, col, null);            // back
        quad(A, cx + Rx, cy + Ry, cz + Rz, -Ox, 0, -Oz, Ux, Uy, Uz, rx, ry, rz, col, null);          // right
        quad(A, cx - Rx, cy - Ry, cz - Rz, Ox, 0, Oz, Ux, Uy, Uz, -rx, -ry, -rz, col, null);         // left
        quad(A, cx + Ux, cy + Uy, cz + Uz, Rx, Ry, Rz, -Ox, 0, -Oz, ux, uy, uz, col, null);          // top
        quad(A, cx - Ux, cy - Uy, cz - Uz, Rx, Ry, Rz, Ox, 0, Oz, -ux, -uy, -uz, col, null);         // bottom
        continue;
      }
      if (t >= 8) {                                      // logo quad (colour atlas)
        const su = g[6 * e + 3] / 2, sv = g[6 * e + 4] / 2, sd = t === 9 ? -1 : 1;
        const cx = X + rx * u + ux * v + ox * w, cy = Y + ry * u + uy * v, cz = Z + rz * u + uz * v + oz * w;
        const q = meta.logos.uv[s.num[e]];
        quad(A, cx, cy, cz, sd * rx * su, sd * ry * su, sd * rz * su, ux * sv, uy * sv, uz * sv, sd * ox, 0, sd * oz, col,
          [q[0] + 2, q[1] + 2, q[2] + 2, q[3] + 2]);
        continue;
      }
      // text run, centred on u, baseline at v
      const em = g[6 * e + 3], track = g[6 * e + 4];
      const n = s.num[e], g0 = s.gstart[e];
      let width = track * em * Math.max(n - 1, 0);
      for (let q = 0; q < n; q++) width += G[s.glyphs[g0 + q]][0] * em;
      const back = t === 5 || t === 7;
      const sgn = back ? -1 : 1;              // seen from behind, the reading direction flips
      let x = -width / 2;
      for (let q = 0; q < n; q++) {
        const gm = G[s.glyphs[g0 + q]];
        if (gm.length > 1) {
          const gu = u + sgn * (x + (gm[1] + gm[3]) / 2 * em);
          const gv = v + (gm[2] + gm[4]) / 2 * em;
          const su = (gm[3] - gm[1]) / 2 * em, sv = (gm[4] - gm[2]) / 2 * em;
          const cx = X + rx * gu + ux * gv + ox * w, cy = Y + ry * gu + uy * gv, cz = Z + rz * gu + uz * gv + oz * w;
          const uvr = [gm[5], gm[6], gm[7], gm[8]];
          const Ux = ux * sv, Uy = uy * sv, Uz = uz * sv;
          if (!back) quad(A, cx, cy, cz, rx * su, ry * su, rz * su, Ux, Uy, Uz, ox, 0, oz, col, uvr);
          else quad(A, cx, cy, cz, -rx * su, -ry * su, -rz * su, Ux, Uy, Uz, -ox, 0, -oz, col, uvr);
        }
        x += gm[0] * em + track * em;
      }
    }
  }
  return out;
}
