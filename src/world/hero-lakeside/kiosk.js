// The kiosk of the Olympic park, beside the long stairs (w20, report 122): a small coral pavilion, four pale columns before its door on the terrace, arched
// windows with dark green shutters, grey corner stones, a hipped roof of brown tiles, and a lower annex on the slope behind it.
// Size and heights: laser survey of 2025, walls: swissBUILDINGS3D 2640; looks: free photos of 2015 and 2022, taken from the north and the north-east.
// Guessed: the south window (like the north one) and the door behind the columns (seen only from the side). Node-safe.
import { hex } from './kit.js';

const C = {
  wall: hex('#d0856d'), stone: hex('#a8a296'), pale: hex('#d5ccb9'), soffit: hex('#b9aa93'), roof: hex('#6f5b4c'), ridge: hex('#5f4d41'), gutter: hex('#4b4139'),
  shutter: hex('#22332b'), bar: hex('#dcdad2'), glass: [0.03, 0.035, 0.04], bench: hex('#8c3a2f'),
};
const PLAIN = [0.1, 0.0833];      // one smooth patch of the stone set: plaster

/** Plan: s along the east front from its south corner to the north, d out of it to the east (m); heights in metres over sea. */
export const KIOSK = {
  id: 2640, at: [-49.29, 724.87], u: [0.3554, -0.9347], v: [0.9347, 0.3554],
  floor: 382.45, body: [0, -5.12, 5.18, 0], foot: 380.4, eaves: 386.05,
  roof: [-0.55, -5.35, 5.72, 2.48], ridge: [2.585, -2.3, -0.4, 387.85],                // s, d from, d to, height
  annex: { body: [0.3, -7.0, 4.85, -5.12], roof: [-0.1, -7.55, 5.25], eaves: 383.7, top: [2.2, 2.95, 384.8] },
  columns: { s: [0.2, 1.79, 3.39, 4.98], d: 2.0, r: 0.15 },
};
const at = (s, d) => [KIOSK.at[0] + KIOSK.u[0] * s + KIOSK.v[0] * d, KIOSK.at[1] + KIOSK.u[1] * s + KIOSK.v[1] * d];

export function buildKiosk(kit, near, ground) {
  const K = KIOSK, [s0, d0, s1, d1] = K.body, top = K.eaves - K.floor - 0.1, low = K.foot - K.floor, { u, v } = K;
  const P = (s, d, y) => { const [x, z] = at(s, d); return [x, y, z]; };
  kit.uvConst = PLAIN;
  const sides = [
    { F: kit.frame(at(s0, d1), at(s1, d1), v, K.floor), open: 'door' },                         // east: behind the columns
    { F: kit.frame(at(s1, d1), at(s1, d0), u, K.floor), open: 'window', bench: true },           // north
    { F: kit.frame(at(s1, d0), at(s0, d0), v.map((q) => -q), K.floor) },                         // west: over the annex
    { F: kit.frame(at(s0, d0), at(s0, d1), u.map((q) => -q), K.floor), open: 'window' },         // south
  ];
  for (const { F, open, bench } of sides) {
    const L = F.len, m = L / 2, door = open === 'door', w = 0.62, y0 = door ? 0.1 : 0.75, y1 = 2.25;      // half the opening, its foot, where the arch springs
    F.wall('ashlar', 0, L, low, top, open && near ? [{ u0: m - w, u1: m + w, y0, y1 }] : [], C.wall);
    if (!near) continue;
    F.box('ashlar', 0, L, low, 0.32, 0, 0.05, C.stone, false, false);                            // foot
    F.box('ashlar', 0, L, top - 0.28, top, 0, 0.06, C.pale, false, true, false);                 // under the eaves
    for (const [a, b] of [[-0.05, 0.4], [L - 0.4, L + 0.05]]) F.box('ashlar', a, b, 0.32, top - 0.28, 0, 0.05, C.stone, false, false, false);
    if (!open) continue;
    const arc = Array.from({ length: 7 }, (_, i) => { const t = Math.PI * i / 6; return [m + w * Math.cos(t), y1 + w * Math.sin(t)]; });
    F.rect('glass', m - w, m + w, y0, y1, -0.05, C.glass); kit.poly('glass', arc.map(([a, b]) => F.P(a, b, 0.012)), C.glass, F.n);     // (the opening lies in the wall, its arch on it)
    F.reveal('ashlar', { u0: m - w, u1: m + w, y0, y1 }, 0.06, C.pale, true, false);
    for (let i = 0; i < 6; i++) { const [a, b] = arc[i], [c, e] = arc[i + 1], q = (x, y, k) => F.P(m + (x - m) * k, y1 + (y - y1) * k, 0.03); kit.quad('ashlar', q(a, b, 1), q(c, e, 1), q(c, e, 1.17), q(a, b, 1.17), C.pale, F.n); }
    F.box('ashlar', m - 0.025, m + 0.025, y0, y1 + w * 0.96, -0.05, 0.03, C.bar, false, false, false);
    for (const y of [door ? 1.0 : 1.5, y1]) F.box('ashlar', m - w, m + w, y - 0.025, y + 0.025, -0.05, 0.03, C.bar, false, true, true);
    for (const k of [-1, 1]) { const a = m + k * (w + 0.04), b = m + k * (w + 0.66); F.box('ashlar', Math.min(a, b), Math.max(a, b), y0, y1 + w * 0.8, 0, 0.055, C.shutter); }
    if (!door) F.box('ashlar', m - w - 0.08, m + w + 0.08, y0 - 0.1, y0, 0, 0.1, C.pale);
    if (bench) {      // on the ground before the wall
      const g = Math.max(...[-0.8, 0.8].map((x) => { const p = F.P(m + x, 0, 0.4); return ground(p[0], p[2]); })) - K.floor;
      F.box('ashlar', m - 0.85, m + 0.85, g + 0.42, g + 0.48, 0.18, 0.62, C.bench); F.box('ashlar', m - 0.85, m + 0.85, g + 0.6, g + 0.82, 0.12, 0.16, C.bench);
      for (const x of [-0.75, 0.7]) F.box('ashlar', m + x, m + x + 0.06, g - 0.4, g + 0.42, 0.2, 0.58, C.shutter, true, false, false);
    }
  }

  // ---- the columns and the beam they carry
  { const { s, d, r } = K.columns, y = K.floor, h = K.eaves - 0.1;
    if (near) for (const q of s) {
      const [x, z] = at(q, d);
      kit.lathe('ashlar', x, z, [[r * 1.35, y - 0.3], [r * 1.35, y + 0.15], [r, y + 0.25], [r * 0.86, h - 0.45], [r * 1.35, h - 0.35], [r * 1.35, h - 0.25]], 8, C.pale);
    }
    const beam = (a, b, n) => { const F = kit.frame(at(...a), at(...b), n); F.box('ashlar', 0, F.len, h - 0.26, h, -0.3, 0, C.pale, true, true, false); };
    if (near) { beam([s[0] - 0.15, d + 0.15], [s[3] + 0.15, d + 0.15], v); beam([s[3] + 0.15, d + 0.15], [s[3] + 0.15, 0], u); beam([s[0] - 0.15, 0], [s[0] - 0.15, d + 0.15], u.map((q) => -q)); }
  }

  // ---- roofs: hipped, brown tiles; the boards under the eaves, a gutter round them
  const tile = (pts, col = C.roof) => kit.poly('slate', pts.map((p) => P(...p)), col, [0, 1, 0]);
  { const [a, b, c, d] = K.roof, [m, r0, r1, h] = K.ridge, y = K.eaves;
    kit.uvConst = near ? null : PLAIN;
    tile([[a, b, y], [a, d, y], [m, r1, h], [m, r0, h]]); tile([[c, d, y], [c, b, y], [m, r0, h], [m, r1, h]]); tile([[a, b, y], [c, b, y], [m, r0, h]]); tile([[a, d, y], [c, d, y], [m, r1, h]]);
    kit.uvConst = PLAIN;
    if (near) kit.quad('ashlar', P(a, b, y - 0.1), P(c, b, y - 0.1), P(c, d, y - 0.1), P(a, d, y - 0.1), C.soffit, [0, -1, 0]);
    if (near) for (const [p, q, n] of [[[a, b], [c, b], v.map((k) => -k)], [[c, b], [c, d], u], [[c, d], [a, d], v], [[a, d], [a, b], u.map((k) => -k)]]) kit.quad('ashlar', P(...p, y - 0.12), P(...q, y - 0.12), P(...q, y + 0.03), P(...p, y + 0.03), C.gutter, [n[0], 0, n[1]]);
    if (near) for (const [p, q] of [[[a, b, y], [m, r0, h]], [[c, b, y], [m, r0, h]], [[a, d, y], [m, r1, h]], [[c, d, y], [m, r1, h]], [[m, r0, h], [m, r1, h]]]) {
      const A = P(...p), B = P(...q); kit.strut('ashlar', [A[0], A[1] + 0.02, A[2]], [B[0], B[1] + 0.02, B[2]], 0.13, C.ridge);
    }
  }
  { const { body, roof, eaves: y, top: [t0, t1, h] } = K.annex, [a, b, c] = roof, e = body[3];
    const F = [kit.frame(at(body[2], body[1]), at(body[0], body[1]), v.map((q) => -q)), kit.frame(at(body[2], e), at(body[2], body[1]), u), kit.frame(at(body[0], body[1]), at(body[0], e), u.map((q) => -q))];
    for (const f of F) f.rect('ashlar', 0, f.len, K.foot, y, 0, C.wall);
    kit.uvConst = near ? null : PLAIN;
    tile([[a, b, y], [c, b, y], [t1, e, h], [t0, e, h]]); tile([[a, b, y], [a, e, y], [t0, e, h]]); tile([[c, b, y], [c, e, y], [t1, e, h]]);
    kit.uvConst = PLAIN;
    if (near) {
      kit.quad('ashlar', P(a, b, y - 0.08), P(c, b, y - 0.08), P(c, e, y - 0.08), P(a, e, y - 0.08), C.soffit, [0, -1, 0]);
      for (const [p, q, n] of [[[a, b], [c, b], v.map((k) => -k)], [[c, b], [c, e], u], [[a, e], [a, b], u.map((k) => -k)]]) kit.quad('ashlar', P(...p, y - 0.1), P(...q, y - 0.1), P(...q, y + 0.03), P(...p, y + 0.03), C.gutter, [n[0], 0, n[1]]);
    }
  }
  kit.uvConst = null;
}

/** What stops a rider beside the walls (these are the footprint's): the four columns. */
export const kioskColliders = () => KIOSK.columns.s.map((s, i) => ({ id: `kiosk${i}`, circle: [...at(s, KIOSK.columns.d), KIOSK.columns.r + 0.05], yMin: KIOSK.floor - 1, yMax: KIOSK.eaves }));
