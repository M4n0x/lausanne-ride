// Tour Haldimand (1824–25, William Haldimand's romantic "fausse ruine" in the Parc du Denantou), Node-safe.
// Owner: hero-lakeside agent. After the Commons photos (reports/hero-lakeside/ref/, git-ignored) and the
// swissBUILDINGS3D footprint (id 2752, 4.7 m across, top 380.9 m):
//   - a round tower, battered base of random rubble (grey tuff and limestone, mossy joints) up to ~3.2 m,
//   - coursed grey-beige ashlar above (paler blocks mixed in), then a smooth rendered band to the broken crown,
//   - a pointed-arch doorway at the foot, small square windows (four in the top band), loopholes and a slit,
//   - a ragged, broken top (the ruin), a 0.7 m wall with the hollow interior open to the sky.
import { hex, mix, rnd } from './kit.js';

const RUBBLE = hex('#8d887a');
const ASHLAR = hex('#a59f8f');
const ASHLAR_PALE = hex('#bdb7a6');
const RENDER = hex('#a8a090');
const VOID = hex('#141414');
const INNER = hex('#6f6a5e');
const EARTH = hex('#3c3a2c');

/** a texel inside one ashlar block: the smooth rendered band */
const RENDER_UV = [0.3 / 3, 0.25 / 3];
const T = { thick: 0.7, rubbleTop: 3.2, ashlarTop: 6.0 };

/** outer radius at height h above the ground: battered rubble base, near-vertical shaft */
export function haldimandRadius(r0, h) {
  if (h <= 0) return r0 + 0.12;
  if (h <= T.rubbleTop) return r0 + 0.12 - (0.26 * h) / T.rubbleTop;
  return r0 - 0.16 - (0.06 * Math.min(h - T.rubbleTop, 5)) / 5;
}

/** height of the broken crown above the ground at angle k/seg */
function crown(k, seg) {
  const a = (k / seg) * Math.PI * 2;
  let h = 7.25 + 0.22 * Math.sin(a * 2 + 0.7) + 0.12 * Math.sin(a * 5 + 2.1);
  // two broken bites out of the wall (the ruin), a few loose stones
  const d1 = Math.cos(a - 0.9), d2 = Math.cos(a - 3.9);
  if (d1 > 0.93) h -= 0.55 * (d1 - 0.93) / 0.07;
  if (d2 > 0.95) h -= 0.38 * (d2 - 0.95) / 0.05;
  h += (rnd(k, 77) - 0.5) * 0.22;
  return h;
}

/**
 * Build the tower into kit. site: { center:[x,z], r: footprint radius, g: ground (m a.s.l.), doorAngle }.
 * lod: 'near' | 'far'.
 */
export function buildHaldimand(kit, site, lod) {
  const near = lod === 'near';
  const seg = near ? 40 : 14;
  const [cx, cz] = site.center;
  const g = site.g, r0 = site.r;
  const ang = (k) => (k / seg) * Math.PI * 2 + (site.doorAngle ?? 0) - Math.PI / 2; // k = seg/4 faces the door
  const P = (k, h, dr = 0) => { const a = ang(k), r = haldimandRadius(r0, h) + dr; return [cx + Math.cos(a) * r, g + h, cz + Math.sin(a) * r]; };
  const Nout = (k) => { const a = ang(k + 0.5); return [Math.cos(a), 0, Math.sin(a)]; };
  const vn = (k) => { const a = ang(k); return [Math.cos(a), 0.05, Math.sin(a)]; };

  // openings: segment ranges [k0, k1) × heights (above the ground); door at k = seg/4
  const s = seg / 40;
  const openings = [];
  const dk = Math.round(seg / 4);
  const door = { k0: dk - Math.max(1, Math.round(s)), k1: dk + Math.max(1, Math.round(2 * s)), y0: 0.05, y1: 2.0, apex: 2.55, kind: 'door' };
  if (near) {
    openings.push(door);
    for (const [k, y0, y1] of [[4, 6.45, 6.85], [14, 6.45, 6.85], [24, 6.4, 6.8], [33, 6.45, 6.85], // top band windows
      [7, 4.9, 5.25], [18, 3.9, 4.25], [27, 5.0, 5.35], [36, 4.2, 4.55], [21, 2.1, 2.4], [31, 1.6, 1.9], [2, 3.6, 3.9]]) {
      openings.push({ k0: k, k1: k + 1, y0, y1, kind: 'win' });
    }
    openings.push({ k0: 11, k1: 12, y0: 4.2, y1: 5.6, kind: 'slit' }); // the tall slit
  }
  const isOpen = (k, ya, yb) => openings.find((o) => k >= o.k0 && k < o.k1 && (ya + yb) / 2 > o.y0 && (ya + yb) / 2 < (o.apex ?? o.y1));

  // row breaks
  const ys = new Set([-0.7, 0, 1.0, 2.0, T.rubbleTop, 4.2, 5.1, T.ashlarTop]);
  for (const o of openings) { ys.add(o.y0); ys.add(o.y1); if (o.apex) ys.add(o.apex); }
  const Y = [...ys].filter((y) => y <= 6.9).sort((a, b) => a - b);

  const matAt = (h) => (h < T.rubbleTop ? 'rubble' : 'ashlar');
  const colAt = (k, h) => {
    if (h < T.rubbleTop) return mix(RUBBLE, hex('#6f6c5e'), 0.25 * rnd(k, 3));
    if (h < T.ashlarTop) return mix(ASHLAR, ASHLAR_PALE, 0.25 + 0.2 * Math.sin(k * 0.7) * Math.sin(h * 1.3));
    return mix(RENDER, hex('#8f897b'), 0.35 * rnd(k >> 2, 5)); // weathering streaks
  };

  for (let k = 0; k < seg; k++) {
    const top = Math.min(crown(k, seg), crown(k + 1, seg));
    for (let j = 0; j + 1 < Y.length; j++) {
      const ya = Y[j], yb = Y[j + 1];
      if (isOpen(k, ya, yb)) continue;
      const m = matAt((ya + yb) / 2);
      kit.uvScale = m === 'ashlar' ? 1.35 : 1.0;
      kit.uvConst = ya >= T.ashlarTop - 1e-6 ? RENDER_UV : null;
      kit.tri(m, P(k, ya), P(k + 1, ya), P(k + 1, yb), colAt(k, ya), Nout(k), [vn(k), vn(k + 1), vn(k + 1)]);
      kit.tri(m, P(k, ya), P(k + 1, yb), P(k, yb), colAt(k, ya), Nout(k), [vn(k), vn(k + 1), vn(k)]);
    }
    // rendered band up to the broken crown (per-vertex crown heights), smooth: a tiny uv patch
    kit.uvConst = RENDER_UV;
    const t0 = crown(k, seg), t1 = crown(k + 1, seg);
    const yb0 = Y[Y.length - 1];
    if (!isOpen(k, yb0, Math.min(t0, t1))) {
      const rc = colAt(k, 7);
      kit.tri('ashlar', P(k, yb0), P(k + 1, yb0), P(k + 1, t1), rc, Nout(k), [vn(k), vn(k + 1), vn(k + 1)]);
      kit.tri('ashlar', P(k, yb0), P(k + 1, t1), P(k, t0), rc, Nout(k), [vn(k), vn(k + 1), vn(k)]);
    }
    // wall top (broken) and inner face down to the interior floor
    const I = (kk, h) => P(kk, h, -T.thick);
    kit.uvScale = 1.0; kit.uvConst = null;
    const topCol = mix(RENDER, INNER, 0.5);
    kit.quad('rubble', P(k, t0), P(k + 1, t1), I(k + 1, t1 - 0.05), I(k, t0 - 0.05), topCol, [0, 1, 0]);
    const inN = [-Nout(k)[0], 0, -Nout(k)[2]];
    kit.quad('rubble', I(k, 4.6), I(k + 1, 4.6), I(k + 1, t1 - 0.05), I(k, t0 - 0.05), INNER, inN);
    void top;
  }
  kit.uvScale = 1;

  // the hollow interior: earth floor at 4.6 m (ruin rubble filled), open to the sky
  {
    const ring = [];
    for (let k = 0; k < seg; k++) { const p = P(k, 4.6, -T.thick); ring.push([p[0], p[2]]); }
    kit.flat('rubble', ring, g + 4.6, EARTH, 1);
  }

  // reveals and voids of the openings
  for (const o of openings) {
    const d = 0.55;
    const y0 = o.y0, y1 = o.y1;
    const jamb = o.kind === 'door' ? RUBBLE : ASHLAR_PALE;
    const m = o.kind === 'door' ? 'rubble' : 'ashlar';
    // side jambs (radial)
    for (const [k, sgn] of [[o.k0, 1], [o.k1, -1]]) {
      const a = ang(k);
      const tn = [-Math.sin(a) * sgn, 0, Math.cos(a) * sgn];
      kit.quad(m, P(k, y0), P(k, y0, -d), P(k, y1, -d), P(k, y1), jamb, tn);
    }
    for (let k = o.k0; k < o.k1; k++) {
      kit.quad(m, P(k, y0), P(k + 1, y0), P(k + 1, y0, -d), P(k, y0, -d), jamb, [0, 1, 0]); // sill
      if (o.kind !== 'door') kit.quad(m, P(k, y1), P(k + 1, y1), P(k + 1, y1, -d), P(k, y1, -d), jamb, [0, -1, 0]); // head
      kit.quad('glass', P(k, y0, -d), P(k + 1, y0, -d), P(k + 1, y1, -d), P(k, y1, -d), VOID, Nout(k));
    }
    if (o.kind === 'door') {
      // pointed head: spandrels fill the outer columns' upper corners, the void follows the arch
      const kL = o.k0, kR = o.k1, kM = (kL + kR) / 2, ap = o.apex;
      const arch = (t) => y1 + (ap - y1) * Math.sin((t * Math.PI) / 2) ** 0.8; // t = 0 at the jamb, 1 at the middle
      const steps = kR - kL;
      for (let k = kL; k < kR; k++) {
        const ta = 1 - Math.abs(k - kM) / (kM - kL), tb = 1 - Math.abs(k + 1 - kM) / (kM - kL);
        const ha = arch(Math.max(0, ta)), hb = arch(Math.max(0, tb));
        // spandrel above the arch line up to the apex row
        kit.poly('rubble', [P(k, ha), P(k + 1, hb), P(k + 1, ap), P(k, ap)], RUBBLE, Nout(k));
        // void and soffit
        kit.poly('glass', [P(k, y1, -d), P(k + 1, y1, -d), P(k + 1, hb, -d), P(k, ha, -d)], VOID, Nout(k));
        kit.quad('rubble', P(k, ha), P(k + 1, hb), P(k + 1, hb, -d), P(k, ha, -d), RUBBLE, [0, -1, 0]);
      }
      void steps;
      // dressed arch ring (paler voussoirs) proud of the rubble
      for (let k = kL; k < kR; k++) {
        const ta = 1 - Math.abs(k - kM) / (kM - kL), tb = 1 - Math.abs(k + 1 - kM) / (kM - kL);
        const ha = arch(Math.max(0, ta)), hb = arch(Math.max(0, tb));
        kit.quad('ashlar', P(k, ha, 0.04), P(k + 1, hb, 0.04), P(k + 1, hb + 0.3, 0.04), P(k, ha + 0.3, 0.04), ASHLAR_PALE, Nout(k));
      }
    }
  }
  if (!near) {
    // far: a dark door patch
    const k0 = door.k0, k1 = door.k1;
    for (let k = k0; k < k1; k++) kit.quad('glass', P(k, 0.05, 0.03), P(k + 1, 0.05, 0.03), P(k + 1, 2.2, 0.03), P(k, 2.2, 0.03), VOID, Nout(k));
  }
}

/** Collider (plan ring [x0, z0, ...]) of the battered base, a little inside the drawn wall. */
export function haldimandRing(site, n = 16) {
  const out = [];
  const r = haldimandRadius(site.r, 0.2) - 0.05;
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; out.push(site.center[0] + Math.cos(a) * r, site.center[1] + Math.sin(a) * r); }
  return out;
}
