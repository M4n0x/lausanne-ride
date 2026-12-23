// Roads: the three big Lausanne bridges as they really are (Wave 6). Pure JS, Node-safe.
//
//   Grand-Pont (1839–44)        19 round arches of grey Meillerie limestone (rubble ashlar), 7.2 m openings,
//                               light impost bands, concrete deck slab cantilevered past the spandrels
//                               (2022), cast-iron balustrade 1.1 m (1892, Bezencenet & Girardet).
//   Pont Chauderon (1904–05)    reinforced-concrete (Melan) segmental arches of 28.75 m springing low from
//                               rough masonry piers, two parallel ribs, spandrel arcades of small
//                               round-headed openings, cornice, dark cast-iron railing.
//   Pont Bessières (1910)       two-hinged steel arch of 80 m (five ribs, 3 m apart, under the deck), posts
//                               every 4 m with diagonal bracing, reseda-green paint; masonry abutments,
//                               four 11 m stone obelisks; grey sheet-metal parapet screens (2003).
// Sources: fr.wikipedia (Grand-Pont, Pont Chauderon, Pont Charles-Bessières), Commons photos
// (reports/realism/ref/grand-pont-*.jpg and data-raw/roads-real/photos, not committed).
//
// bridgeLayout() is shared with colliders.js so riders hit the piers that are drawn.
import { stationChain, pierBox, COLORS } from './build.js';

export function bridgeLook(struct) {
  const n = struct.name || '';
  if (struct.style === 'arch' && /Grand-Pont/.test(n)) return 'grandpont';
  if (/^Pont Chauderon/.test(n)) return 'chauderon';
  if (/Bessi[eè]res/.test(n)) return 'bessieres';
  return null;
}

const GP = { pier: 2.0, open: 7.2, inset: 0.9, slab: 0.85, overCrown: 0.9, end: 2.0 };
const CH = { pier: 3.0, span: 28.75, inset: 0.3, slab: 1.0, overCrown: 0.3, clear: 6 };
const BS = { abut: 3.0, girder: 1.3, ribs: 5 };

/** Ground under station s at lateral offset u (heightfield). */
function groundAt(hf, chain, s, u) {
  const st = chain.at(s);
  return hf.getHeight(st.x + st.nx * u, st.z + st.nz * u);
}

/** Split piers where a ground way crossing under the deck passes through them (struct.under: [hw, x0, z0, x1, z1, ...] from
 *  pipeline/roads/bridge_fix.py): pieces shorter than 0.6 m are dropped. */
function cutPiers(piers, under) {
  if (!under?.length) return piers;
  const out = [];
  const segDist = (px, pz, l) => {
    let d = Infinity;
    for (let i = 1; i + 3 < l.length; i += 2) {
      const ax = l[i], az = l[i + 1], bx = l[i + 2], bz = l[i + 3];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      const f = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
      d = Math.min(d, Math.hypot(px - ax - dx * f, pz - az - dz * f));
    }
    return d;
  };
  for (const p of piers) {
    const nx = -p.tz, nz = p.tx;
    let run = null;
    const flush = (u) => { if (run !== null && u - run > 0.6) out.push({ ...p, u0: run, u1: u }); run = null; };
    for (let u = p.u0; u <= p.u1 + 1e-6; u += 0.2) {
      const px = p.x + nx * u, pz = p.z + nz * u;
      const blocked = under.some((l) => segDist(px, pz, l) < Math.min(l[0], 1.5) + p.t / 2 + 0.3);
      if (blocked) flush(u - 0.1);
      else if (run === null) run = u;
    }
    flush(p.u1);
  }
  return out;
}

/** Slide each interior arch pier (every clear opening kept within [openLo, openHi]; end piers stay on
 *  the abutments) so ground ways in struct.under pass through an opening rather than a pier. */
function slidePiers(cs, chain, t, inset, under, openLo, openHi) {
  if (!under?.length || cs.length < 3) return cs;
  const blocked = (c) => {
    const st = chain.at(c);
    const p = { x: st.x, z: st.z, tx: st.tx, tz: st.tz, u0: st.uL + inset, u1: st.uR - inset, t };
    return (p.u1 - p.u0) - cutPiers([p], under).reduce((a, q) => a + q.u1 - q.u0, 0);
  };
  // the whole arcade first (≤ ±half a pitch, inside the deck), then each interior pier
  const pitch = (cs[cs.length - 1] - cs[0]) / (cs.length - 1);
  let shift = 0, sh = Infinity;
  for (let d = -pitch / 2; d <= pitch / 2 + 1e-6; d += 0.1) {
    if (cs[0] + d < t / 2 || cs[cs.length - 1] + d > chain.L - t / 2) continue;
    const h = cs.reduce((a, c) => a + blocked(c + d), 0) + 0.01 * Math.abs(d);
    if (h < sh) { sh = h; shift = d; }
  }
  cs = cs.map((c) => c + shift);
  const out = cs.slice();
  // interior piers by dynamic programming over 0.1 m positions (±half a pitch around the even layout):
  // every opening within [openLo, openHi], least pier width blocked by ground ways, then least displacement.
  // (a greedy slide got stuck when the chain ends moved by 2 m: one pier fully on a way and removed)
  const n = out.length - 1, step = 0.1, half = Math.ceil(pitch / 2 / step);
  const memo = new Map();
  const cost = (c) => { const key = Math.round(c / step); if (!memo.has(key)) memo.set(key, blocked(c)); return memo.get(key); };
  let prev = [{ c: out[0], f: 0, from: -1 }];
  const layers = [prev];
  for (let k = 1; k <= n; k++) {
    const cands = k === n ? [out[n]] : Array.from({ length: 2 * half + 1 }, (_, i) => cs[k] + (i - half) * step);
    const cur = [];
    for (const c of cands) {
      let bf = Infinity, bi = -1;
      for (let i = 0; i < prev.length; i++) {
        const o = c - prev[i].c - t;
        if (o < openLo - 1e-6 || o > openHi + 1e-6) continue;
        if (prev[i].f < bf) { bf = prev[i].f; bi = i; }
      }
      if (bi < 0) continue;
      cur.push({ c, f: bf + (k === n ? 0 : cost(c) + 0.001 * Math.abs(c - cs[k])), from: bi });
    }
    if (!cur.length) return out;   // no layout within the limits: keep the even arcade
    layers.push(cur); prev = cur;
  }
  let node = layers[n][0];
  for (let k = n; k > 0; k--) { out[k] = node.c; node = layers[k - 1][node.from]; }
  return out;
}

function pierRecord(chain, s, t, u0, u1, y0, y1) {
  const st = chain.at(s);
  return { s, x: st.x, z: st.z, tx: st.tx, tz: st.tz, u0, u1, t, y0, y1 };
}

/**
 * Layout of a named bridge, or null (generic bridges keep the pipeline's piers/arches):
 * { look, piers: [{ s, x, z, tx, tz, u0, u1, t, y0, y1 }], spans: [{ a0, a1, spring, crown }],
 *   covered: [s0, s1] (no abutment walls inside), posts: [{ x, z, r, y0, y1 }] (obelisks) }
 */
export function bridgeLayout(struct, chain, hf) {
  const look = bridgeLook(struct);
  if (!look || !hf || chain.S.length < 2) return null;
  const L = chain.L;
  const piers = [], spans = [], posts = [];
  const width = (s) => { const st = chain.at(s); return [st.uL, st.uR]; };
  if (look === 'grandpont') {
    const sA = GP.end, sB = L - GP.end;
    let n = Math.max(1, Math.round((sB - sA - GP.pier) / (GP.open + GP.pier)));
    const pitch = (sB - sA - GP.pier) / n;
    const cs = [];
    for (let k = 0; k <= n; k++) cs.push(sA + GP.pier / 2 + k * pitch);
    cs.splice(0, cs.length, ...slidePiers(cs, chain, GP.pier, GP.inset, struct.under, 6.6, 7.7));
    for (const c of cs) {
      const [uL, uR] = width(c);
      const u0 = uL + GP.inset, u1 = uR - GP.inset;
      const g = Math.min(groundAt(hf, chain, c, u0), groundAt(hf, chain, c, u1));
      piers.push(pierRecord(chain, c, GP.pier, u0, u1, g - 0.5, chain.at(c).y - GP.slab));
    }
    piers.splice(0, piers.length, ...cutPiers(piers, struct.under));
    cs.splice(0, cs.length, ...cs.filter((c, k) => k === 0 || k === cs.length - 1 || piers.some((p) => p.s === c)));
    n = cs.length - 1;
    for (let k = 0; k < n; k++) {
      const a0 = cs[k] + GP.pier / 2, a1 = cs[k + 1] - GP.pier / 2;
      const crown = chain.at((a0 + a1) / 2).y - GP.slab - GP.overCrown;
      spans.push({ a0, a1, crown, spring: crown - (a1 - a0) / 2, round: true });
    }
    return { look, piers, spans, covered: [sA, sB], posts };
  }
  if (look === 'chauderon') {
    let sA = null, sB = null;
    for (let s = 0; s <= L; s += 1) {
      const c = chain.at(s).y - Math.min(groundAt(hf, chain, s, chain.at(s).uL), groundAt(hf, chain, s, chain.at(s).uR));
      if (c > CH.clear) { if (sA === null) sA = s; sB = s; }
    }
    if (sA === null || sB - sA < CH.span) return null;
    let n = Math.max(1, Math.round((sB - sA - CH.pier) / CH.span));
    const pitch = (sB - sA - CH.pier) / n;
    const cs = [];
    for (let k = 0; k <= n; k++) cs.push(sA + CH.pier / 2 + k * pitch);
    cs.splice(0, cs.length, ...slidePiers(cs, chain, CH.pier, CH.inset, struct.under, 0.6 * CH.span - CH.pier, 1.4 * CH.span - CH.pier));
    for (const c of cs) {
      const [uL, uR] = width(c);
      const u0 = uL + CH.inset, u1 = uR - CH.inset;
      const g = Math.min(groundAt(hf, chain, c, u0), groundAt(hf, chain, c, u1));
      piers.push(pierRecord(chain, c, CH.pier, u0, u1, g - 0.5, chain.at(c).y - CH.slab));
    }
    piers.splice(0, piers.length, ...cutPiers(piers, struct.under));
    cs.splice(0, cs.length, ...cs.filter((c, k) => k === 0 || k === cs.length - 1 || piers.some((p) => p.s === c)));
    n = cs.length - 1;
    for (let k = 0; k < n; k++) {
      const a0 = cs[k] + CH.pier / 2, a1 = cs[k + 1] - CH.pier / 2;
      const crown = chain.at((a0 + a1) / 2).y - CH.slab - CH.overCrown;
      const g = Math.max(groundAt(hf, chain, a0, 0), groundAt(hf, chain, a1, 0));
      const spring = Math.min(crown - 2.5, g + 1.2);
      spans.push({ a0, a1, crown, spring, round: false });
    }
    return { look, piers, spans, covered: [cs[0] - CH.pier / 2, cs[n] + CH.pier / 2], posts };
  }
  // bessieres: masonry abutment blocks at both ends, one steel arch in between, obelisks at the corners
  for (const c of [BS.abut / 2, L - BS.abut / 2]) {
    const [uL, uR] = width(c);
    const g = Math.min(groundAt(hf, chain, c, uL), groundAt(hf, chain, c, uR));
    piers.push(pierRecord(chain, c, BS.abut, uL, uR, g - 0.5, chain.at(c).y - 0.4));
  }
  const a0 = BS.abut, a1 = L - BS.abut;
  const crown = chain.at((a0 + a1) / 2).y - BS.girder;
  const gs = Math.max(groundAt(hf, chain, a0, 0), groundAt(hf, chain, a1, 0));
  spans.push({ a0, a1, crown, spring: Math.max(gs + 1.5, crown - 11), round: false });
  for (const s of [0.9, L - 0.9]) {
    const st = chain.at(s);
    for (const u of [st.uL + 0.8, st.uR - 0.8]) posts.push({ x: st.x + st.nx * u, z: st.z + st.nz * u, tx: st.tx, tz: st.tz, r: 0.7, y0: st.y - 0.1, y1: st.y + 11 });
  }
  return { look, piers, spans, covered: [0, L], posts };
}

/** Arch intrados height at s inside a span (round: semicircle; else segmental through spring/crown). */
export function archY(sp, s) {
  const mid = (sp.a0 + sp.a1) / 2, c = sp.a1 - sp.a0, f = sp.crown - sp.spring;
  if (f <= 0.05) return sp.crown;
  const R = (c * c / 4 + f * f) / (2 * f), cy = sp.crown - R;
  return cy + Math.sqrt(Math.max(0, R * R - (s - mid) * (s - mid)));
}

// ---------------------------------------------------------------------------------------------- geometry
const P = (st, u, y) => [st.x + st.nx * u, y, st.z + st.nz * u];

/** Vertical face in the plane u (an offset along the station normals) between the profile bottom(s)
 *  and top(s), over [s0, s1] sampled at `ts` (sorted). Duplicate t with different bottoms = a step. */
function face(geo, chain, u, ts, bottom, top, color) {
  for (let i = 0; i < ts.length - 1; i++) {
    const [ta, ba] = ts[i], [tb, bb] = ts[i + 1];
    if (tb - ta < 1e-4) continue;
    const A = chain.at(ta), B = chain.at(tb);
    const ua = typeof u === 'function' ? u(A) : u, ub = typeof u === 'function' ? u(B) : u;
    const ya = top(ta), yb = top(tb);
    if (ya - ba < 0.01 && yb - bb < 0.01) continue;
    geo.quad(P(A, ua, ba), P(B, ub, bb), P(B, ub, yb), P(A, ua, ya), color);
  }
}

/** Box along the chain between s0 and s1 (straight), u0..u1 across, y0..y1 (each per end). */
function slab(geo, chain, s0, s1, u0, u1, y0a, y1a, y0b, y1b, color, sides = 'all') {
  const A = chain.at(s0), B = chain.at(s1);
  const c = [P(A, u0, y0a), P(B, u0, y0b), P(B, u1, y0b), P(A, u1, y0a), P(A, u0, y1a), P(B, u0, y1b), P(B, u1, y1b), P(A, u1, y1a)];
  geo.quad(c[0], c[1], c[5], c[4], color);              // u0 side
  geo.quad(c[3], c[2], c[6], c[7], color);              // u1 side
  geo.quad(c[4], c[5], c[6], c[7], color);              // top
  geo.quad(c[0], c[1], c[2], c[3], color);              // bottom
  if (sides === 'all') { geo.quad(c[0], c[3], c[7], c[4], color); geo.quad(c[1], c[2], c[6], c[5], color); }
}

/** Railing panel (procedural cast iron / screen) from s0..s1 at u, height h; info: along-metres, height. */
function railPanel(geo, chain, s0, s1, u, h, color, step = 2) {
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  for (let i = 0; i < n; i++) {
    const ta = s0 + ((s1 - s0) * i) / n, tb = s0 + ((s1 - s0) * (i + 1)) / n;
    const A = chain.at(ta), B = chain.at(tb);
    const ua = typeof u === 'function' ? u(A) : u, ub = typeof u === 'function' ? u(B) : u;
    geo.quadI(P(A, ua, A.y - 0.03), P(B, ub, B.y - 0.03), P(B, ub, B.y - 0.03 + h), P(A, ua, A.y - 0.03 + h), color,
      [ta, 0], [tb, 0], [tb, h], [ta, h]);
  }
}

function sampleTs(a, b, step) {
  const n = Math.max(1, Math.ceil((b - a) / step));
  const out = [];
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
  return out;
}

/**
 * Named bridge structure: g = { ashlar, concrete, steel, iron, structure } geometry groups.
 * Returns false when the structure has no special look (caller draws the generic one).
 */
export function buildNamedBridge(g, hf, struct, runs) {
  const chain = stationChain(struct.stations);
  const lay = bridgeLayout(struct, chain, hf);
  if (!lay) return false;
  const L = chain.L, S = chain.S;
  const C = COLORS;
  const deckSlab = (u0f, u1f, depth, sideColor, grp) => {
    // top of the structure under the way ribbons + the slab edges (fascia) + soffit
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1];
      const ya = a.y - 0.03, yb = b.y - 0.03;
      g.structure.quad(P(a, a.uL, ya), P(b, b.uL, yb), P(b, b.uR, yb), P(a, a.uR, ya), C.deck);
      grp.quad(P(a, a.uL, ya), P(b, b.uL, yb), P(b, b.uL, yb - depth), P(a, a.uL, ya - depth), sideColor);
      grp.quad(P(a, a.uR, ya), P(b, b.uR, yb), P(b, b.uR, yb - depth), P(a, a.uR, ya - depth), sideColor);
      grp.quad(P(a, a.uL, ya - depth), P(b, b.uL, yb - depth), P(b, u0f(b), yb - depth), P(a, u0f(a), ya - depth), sideColor);
      grp.quad(P(a, u1f(a), ya - depth), P(b, u1f(b), yb - depth), P(b, b.uR, yb - depth), P(a, a.uR, ya - depth), sideColor);
    }
  };
  const railings = (h, color, outset, grp = g.iron) => {
    for (const side of [-1, 1]) {
      const key = side < 0 ? 'uL' : 'uR';
      for (const run of runs[side]) railPanel(grp, chain, run[0], run[1], (st) => st[key] - side * outset, h, color);
    }
  };

  if (lay.look === 'grandpont' || lay.look === 'chauderon') {
    const gp = lay.look === 'grandpont';
    const K = gp ? GP : CH;
    const wall = gp ? g.ashlar : g.concrete;            // spandrels + arches
    const pierG = g.ashlar;                             // piers: stone on both bridges
    const pierTint = gp ? C.tint : C.pierStone;
    const uIn0 = (st) => st.uL + K.inset, uIn1 = (st) => st.uR - K.inset;
    deckSlab(uIn0, uIn1, K.slab, gp ? C.fascia : C.tint, g.concrete);
    // cornice under the slab edge on the Chauderon (a moulded band)
    if (!gp) for (const u of [(st) => st.uL + 0.05, (st) => st.uR - 0.05]) {
      face(g.concrete, chain, u, sampleTs(0, L, 3).map((t) => [t, chain.at(t).y - K.slab - 0.45]), null, (t) => chain.at(t).y - K.slab, C.tint);
    }
    // spandrel faces (both outer planes; the Chauderon also has the two inner faces of its twin ribs)
    const ribW = (st) => (st.uR - st.uL - 2 * K.inset) * 0.4;
    const planes = gp ? [uIn0, uIn1] : [uIn0, uIn1, (st) => uIn0(st) + ribW(st), (st) => uIn1(st) - ribW(st)];
    const top = (t) => chain.at(t).y - K.slab;
    for (const sp of lay.spans) {
      const ts = sampleTs(sp.a0, sp.a1, (sp.a1 - sp.a0) / (gp ? 14 : 22)).map((t) => [t, archY(sp, t)]);
      for (const u of planes) face(wall, chain, u, ts, null, top, C.tint);
      // intrados (barrel vault underside): full width (Grand-Pont) / two ribs (Chauderon)
      const bands = gp ? [[uIn0, uIn1]] : [[uIn0, planes[2]], [planes[3], uIn1]];
      for (let i = 0; i < ts.length - 1; i++) {
        const A = chain.at(ts[i][0]), B = chain.at(ts[i + 1][0]);
        for (const [f0, f1] of bands) wall.quad(P(A, f0(A), ts[i][1]), P(B, f0(B), ts[i + 1][1]), P(B, f1(B), ts[i + 1][1]), P(A, f1(A), ts[i][1]), C.tint);
      }
      if (gp) {
        // dressed voussoirs: a ring of radial blocks 0.75 m deep, 6 cm proud of both spandrel faces, alternate
        // blocks a shade apart so the radial joints read (QA w11 flon-14: "radial voussoirs, not rubble")
        const mid = (sp.a0 + sp.a1) / 2, c = sp.a1 - sp.a0, f = sp.crown - sp.spring;
        if (f > 0.3) {
          const R = (c * c / 4 + f * f) / (2 * f), cy = sp.crown - R, a0 = Math.atan2(sp.spring - cy, -c / 2);
          const span = a0 - Math.atan2(sp.spring - cy, c / 2), n = Math.max(7, Math.round((span * R) / 0.5) | 1);
          for (const [u, sgn] of [[uIn0, -1], [uIn1, 1]]) {
            for (let k = 0; k < n; k++) {
              const t0 = a0 - (span * k) / n, t1 = a0 - (span * (k + 1)) / n;
              const pt = (a, r) => { const s = mid + r * Math.cos(a), st = chain.at(s); return P(st, u(st) + sgn * 0.06, Math.min(top(s) - 0.05, cy + r * Math.sin(a))); };
              wall.quad(pt(t0, R), pt(t1, R), pt(t1, R + 0.75), pt(t0, R + 0.75), k === (n >> 1) ? C.impost : (k & 1 ? C.vouA : C.vouB));
            }
          }
        }
      }
      if (!gp) {
        // arch ring standing 12 cm proud of the spandrel faces, 0.9 m deep
        for (const [u, sgn] of [[uIn0, -1], [uIn1, 1]]) {
          const ring = (st) => u(st) + sgn * 0.12;
          face(g.concrete, chain, ring, ts, null, (t) => Math.min(top(t), archY(sp, t) + 0.9), C.tint);
          for (let i = 0; i < ts.length - 1; i++) {
            const A = chain.at(ts[i][0]), B = chain.at(ts[i + 1][0]);
            const ya = Math.min(top(ts[i][0]), ts[i][1] + 0.9), yb = Math.min(top(ts[i + 1][0]), ts[i + 1][1] + 0.9);
            g.concrete.quad(P(A, u(A), ya), P(B, u(B), yb), P(B, ring(B), yb), P(A, ring(A), ya), C.tint);
            g.concrete.quad(P(A, u(A), ts[i][1]), P(B, u(B), ts[i + 1][1]), P(B, ring(B), ts[i + 1][1]), P(A, ring(A), ts[i][1]), C.tint);
          }
        }
        // soffit of the deck slab between the twin ribs
        const A = chain.at(sp.a0), B = chain.at(sp.a1);
        g.concrete.quad(P(A, planes[2](A), top(sp.a0)), P(B, planes[2](B), top(sp.a1)), P(B, planes[3](B), top(sp.a1)), P(A, planes[3](A), top(sp.a0)), C.tint);
        // spandrel arcade: small round-headed openings over the haunches (dark recesses), both outer faces
        const gap = (t) => top(t) - archY(sp, t);
        for (let t = sp.a0 + 1.2; t < sp.a1 - 1.2; t += 1.7) {
          const h = gap(t) - 1.2;
          if (h < 1.6) continue;
          const y0 = archY(sp, t) + 0.5, y1 = Math.min(top(t) - 0.7, y0 + h - 0.2);
          if (y1 - y0 < 1.2) continue;
          for (const [u, sgn] of [[uIn0, -1], [uIn1, 1]]) {
            const A = chain.at(t - 0.5), B = chain.at(t + 0.5), M = chain.at(t);
            const o = sgn * 0.015;
            g.concrete.quad(P(A, u(A) + o, y0), P(B, u(B) + o, y0), P(B, u(B) + o, y1 - 0.5), P(A, u(A) + o, y1 - 0.5), C.recess);
            // round head: a fan of 4 slices over the 1 m opening (radius 0.5 m)
            for (let k = 0; k < 4; k++) {
              const a0 = Math.PI * (1 - k / 4), a1 = Math.PI * (1 - (k + 1) / 4);
              const Q0 = chain.at(t + 0.5 * Math.cos(a0)), Q1 = chain.at(t + 0.5 * Math.cos(a1));
              g.concrete.quad(P(Q0, u(Q0) + o, y1 - 0.5 + 0.5 * Math.sin(a0)), P(M, u(M) + o, y1 - 0.5), P(M, u(M) + o, y1 - 0.5),
                P(Q1, u(Q1) + o, y1 - 0.5 + 0.5 * Math.sin(a1)), C.recess);
            }
          }
        }
      }
    }
    // piers: full-width blocks from the ground to the springing, the spandrel faces above them
    for (const p of lay.piers) {
      const s0 = p.s - p.t / 2, s1 = p.s + p.t / 2;
      const left = lay.spans.find((sp) => Math.abs(sp.a1 - s0) < 0.01), right = lay.spans.find((sp) => Math.abs(sp.a0 - s1) < 0.01);
      const springL = left ? left.spring : top(s0), springR = right ? right.spring : top(s1);
      // pier body up to the lower springing on its sides; spandrel/pier faces up to the slab
      const A = chain.at(s0), B = chain.at(s1);
      const u0 = (st) => uIn0(st) - (gp ? 0 : 0.25), u1 = (st) => uIn1(st) + (gp ? 0 : 0.25);   // Chauderon pilasters stand proud
      for (const u of [u0, u1]) face(pierG, chain, u, [[s0, p.y0], [s1, p.y0]], null, (t) => (gp ? top(t) : top(t) - 0.0), pierTint);
      // side faces inside the openings (ground → springing)
      g.ashlar.quad(P(A, u0(A), p.y0), P(A, u1(A), p.y0), P(A, u1(A), springL), P(A, u0(A), springL), pierTint);
      g.ashlar.quad(P(B, u0(B), p.y0), P(B, u1(B), p.y0), P(B, u1(B), springR), P(B, u0(B), springR), pierTint);
      if (!gp) slab(pierG, chain, s0, s1, u0(A), u1(A), top(s0) - 0.02, top(s0), top(s1) - 0.02, top(s1), pierTint, 'none');
      // Grand-Pont: light impost band at the springing, proud of the faces
      if (gp) {
        const y = Math.min(springL, springR);
        slab(g.ashlar, chain, s0 - 0.12, s1 + 0.12, uIn0(A) - 0.12, uIn1(A) + 0.12, y - 0.32, y, y - 0.32, y, C.impost);
      }
    }
    // abutment ends: solid masonry from the slab to the ground outside the arched part
    for (const [a, b] of [[0, Math.max(0, lay.piers[0].s - lay.piers[0].t / 2)], [lay.piers[lay.piers.length - 1].s + lay.piers[0].t / 2, L]]) {
      if (b - a < 0.3) continue;
      const ts = sampleTs(a, b, 3).map((t) => [t, Math.min(groundAt(hf, chain, t, chain.at(t).uL), groundAt(hf, chain, t, chain.at(t).uR)) - 0.5]);
      for (const u of [uIn0, uIn1]) face(g.ashlar, chain, u, ts, null, top, pierTint);
    }
    // coping stones on top of the Grand-Pont spandrel walls (light band right under the slab)
    if (gp) for (const u of [(st) => uIn0(st) - 0.06, (st) => uIn1(st) + 0.06]) {
      face(g.ashlar, chain, u, sampleTs(0, L, 3).map((t) => [t, top(t) - 0.35]), null, top, C.coping);
    }
    // cast-iron balustrade on the slab edges (Grand-Pont: painted light grey; Chauderon: dark)
    railings(gp ? 1.1 : 1.15, gp ? C.castIron : C.castIronDark, 0.08);
    // posts every ~12 m (the balustrade's pillars), solid
    for (const side of [-1, 1]) {
      const key = side < 0 ? 'uL' : 'uR';
      for (const run of runs[side]) for (let t = run[0] + 0.3; t < run[1]; t += gp ? 9.4 : 12) {
        const st = chain.at(t);
        pierBox(g.steel, { x: st.x + st.nx * (st[key] - side * 0.1), z: st.z + st.nz * (st[key] - side * 0.1), tx: st.tx, tz: st.tz },
          -0.11, 0.11, 0.22, st.y - 0.05, st.y + 1.2, gp ? C.castIron : C.castIronDark);
      }
    }
    return true;
  }

  // ------------------------------------------------------------------ Pont Bessières (steel arch)
  const sp = lay.spans[0];
  const uRib = (k) => (st) => st.uL + 1.2 + ((st.uR - st.uL - 2.4) * k) / (BS.ribs - 1);
  deckSlab((st) => st.uL + 0.5, (st) => st.uR - 0.5, 0.35, C.tint, g.concrete);
  // longitudinal girders under the deck (outer ones visible), steel
  for (const u of [(st) => st.uL + 0.5, (st) => st.uR - 0.5]) {
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1];
      if (b.s < sp.a0 - 0.5 || a.s > sp.a1 + 0.5) continue;
      slab(g.steel, chain, a.s, b.s, u(a) - 0.25, u(a) + 0.25, a.y - BS.girder, a.y - 0.38, b.y - BS.girder, b.y - 0.38, C.reseda, 'none');
    }
  }
  // arch ribs (box sections 0.5 × 1.1 m) along the segmental curve
  const ts = sampleTs(sp.a0, sp.a1, 2.0);
  for (let k = 0; k < BS.ribs; k++) {
    const u = uRib(k);
    for (let i = 0; i < ts.length - 1; i++) {
      const ya = archY(sp, ts[i]), yb = archY(sp, ts[i + 1]);
      const A = chain.at(ts[i]);
      slab(g.steel, chain, ts[i], ts[i + 1], u(A) - 0.25, u(A) + 0.25, ya - 0.55, ya + 0.55, yb - 0.55, yb + 0.55, C.reseda, 'none');
    }
    // posts every 4 m from the arch to the girders, diagonals on the outer planes
    let prev = null;
    for (let t = sp.a0 + 4; t < sp.a1 - 1; t += 4) {
      const st = chain.at(t), yA = archY(sp, t) + 0.55, yT = st.y - BS.girder;
      if (yT - yA > 0.3) pierBox(g.steel, { x: st.x + st.nx * u(st), z: st.z + st.nz * u(st), tx: st.tx, tz: st.tz }, -0.18, 0.18, 0.3, yA, yT, C.reseda);
      if ((k === 0 || k === BS.ribs - 1) && prev && yT - yA > 1.2 && prev.yT - prev.yA > 1.2) {
        // X brace between this post and the previous one (flat bars in the rib plane)
        const B0 = chain.at(prev.t), B1 = st;
        for (const [p0, p1] of [[[B0, prev.yA], [B1, yT]], [[B0, prev.yT], [B1, yA]]]) {
          const [s0, y0] = p0, [s1, y1] = p1;
          g.steel.quad(P(s0, u(s0) - 0.04, y0 - 0.09), P(s1, u(s1) - 0.04, y1 - 0.09), P(s1, u(s1) - 0.04, y1 + 0.09), P(s0, u(s0) - 0.04, y0 + 0.09), C.reseda);
          g.steel.quad(P(s0, u(s0) + 0.04, y0 - 0.09), P(s1, u(s1) + 0.04, y1 - 0.09), P(s1, u(s1) + 0.04, y1 + 0.09), P(s0, u(s0) + 0.04, y0 + 0.09), C.reseda);
        }
      }
      prev = { t, yA, yT };
    }
  }
  // cross girders under the deck every 4 m (dark in the shadow, steel)
  for (let t = sp.a0 + 2; t < sp.a1; t += 4) {
    const st = chain.at(t);
    slab(g.steel, chain, t - 0.15, t + 0.15, st.uL + 0.5, st.uR - 0.5, st.y - 1.0, st.y - 0.38, st.y - 1.0, st.y - 0.38, C.reseda, 'all');
  }
  // masonry abutments (light limestone) from the ground to the deck
  for (const p of lay.piers) {
    const s0 = Math.max(0, p.s - p.t / 2), s1 = Math.min(L, p.s + p.t / 2);
    const A = chain.at(s0), B = chain.at(s1);
    const ga = groundAt(hf, chain, s0, 0) - 0.5, gb = groundAt(hf, chain, s1, 0) - 0.5;
    slab(g.ashlar, chain, s0, s1, A.uL, A.uR, ga, A.y - 0.38, gb, B.y - 0.38, C.pierStone);
  }
  // obelisks (stone): plinth, tapering shaft, pyramidion
  for (const o of lay.posts) {
    const ctr = { x: o.x, z: o.z, tx: o.tx, tz: o.tz };
    pierBox(g.ashlar, ctr, -0.7, 0.7, 1.4, o.y0, o.y0 + 1.3, C.pierStone);
    const n = 6;
    for (let k = 0; k < n; k++) {
      const w0 = 0.45 - (0.2 * k) / n, w1 = 0.45 - (0.2 * (k + 1)) / n;
      const y0 = o.y0 + 1.3 + (8.9 * k) / n, y1 = o.y0 + 1.3 + (8.9 * (k + 1)) / n;
      taperBox(g.ashlar, ctr, w0, w1, y0, y1, C.pierStone);
    }
    taperBox(g.ashlar, ctr, 0.25, 0.01, o.y0 + 10.2, o.y1, C.pierStone);
  }
  // sheet-metal parapet screens, 1.3 m (solid, light grey)
  railings(1.3, C.screen, 0.05, g.steel);
  return true;
}

/** Square frustum centred on p (half widths w0 at y0 → w1 at y1), 4 sides (+ top when flat). */
function taperBox(geo, p, w0, w1, y0, y1, color) {
  const nx = -p.tz, nz = p.tx;
  const c = (u, v, y) => [p.x + nx * u + p.tx * v, y, p.z + nz * u + p.tz * v];
  const r = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const a = r[i], b = r[(i + 1) % 4];
    geo.quad(c(a[0] * w0, a[1] * w0, y0), c(b[0] * w0, b[1] * w0, y0), c(b[0] * w1, b[1] * w1, y1), c(a[0] * w1, a[1] * w1, y1), color);
  }
}
