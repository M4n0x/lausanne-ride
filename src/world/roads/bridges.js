// Roads: the three big Lausanne bridges as they really are (Wave 6). Pure JS, Node-safe.
//
//   Grand-Pont (1839–44)        19 round arches of grey Meillerie limestone (coursed rubble), 7.2 m openings, concrete slab cantilevered
//                               past the stone (2022), cast-iron balustrade 1.1 m (1892, Bezencenet & Girardet): measured in
//                               grandpont.js, with the bar under its vaults (w19).
//   Pont Chauderon (1904–05)    reinforced-concrete (Melan) segmental arches of 28.75 m springing low from
//                               rough masonry piers, two parallel ribs, spandrel arcades of small
//                               round-headed openings, cornice, dark cast-iron railing.
//   Pont Bessières (1908–10)    120 m: two-hinged steel arch of 80 m between the hinges (81.2 m between the
//                               abutment faces, 20 panels of 4 m), five riveted plate-girder ribs 3 m apart under
//                               a 15 m deck (bessieres-arch.js);
//                               4 m masonry abutment piers with the m2 portals at their feet (2006-07; the northern
//                               one: bessieres-pier.js),
//                               a 15 m stone vault beyond each; four 11 m Louis XVI obelisks on the piers; deck
//                               ~515 m (23 m over the Rue Saint-Martin); railing and obelisks: bessieres-top.js.
//                               The m2 crosses below on its own box girder on
//                               Y-shaped piers (Pont Saint-Martin, 2007: metro/structures.js).
//
// CHECKLIST for a real bridge (round 6, learnt on the Pont Bessières):
//   1. Extent: the OSM bridge ways often cover only the main span; read the man_made=bridge outline and the
//      named approach ways (side vaults, abutments stand beyond them: extChain()).
//   2. Deck height: never trust the DTM at an OSM end node (it sits on the valley cliff); pin the ends to the
//      street level beyond the abutment from the raw DTM (data-raw/terrain/height.orig.bin), not from the
//      corridor-conditioned terrain, which was carved down to the old deck (build_roads.py DECK_ENDS).
//   3. Structure: type, span layout, rib count and depth, springing level, materials and paint from photos whose
//      camera is fitted to something surveyed (here the posts of the railing); no generic stone parapet where the
//      real one is a steel railing or screen.
//   4. Underneath: keep every street / path clearance; piers must not stand on a way (cutPiers/slidePiers);
//      something that passes through an abutment gets an opening, not a solid block.
//   5. Ends: abutments and side walls meet the terrain cleanly (faces from the ground to the road, no
//      floating slabs); if the street is lower than the deck, that is a terrain (ground) fix, not a ramp.
//   6. Colliders follow what is drawn: piers, obelisks, side walls (yMax at road level), railings; way decks
//      at least 3.5 m wide so a rider 1-2 m off the line does not drop under the bridge (colliders.js).
//   7. Data baked from roads.json heights (traffic network, trolleybus wires) must be regenerated when a
//      deck moves; the parked cars (parked.json) need their validator, so keep that file as it is.
//   8. Shoot side, below and deck views against real photos; keep the triangles flat (inner members coarser).
// Sources: fr.wikipedia (Grand-Pont, Pont Chauderon, Pont Charles-Bessières), Commons photos
// (reports/realism/ref/grand-pont-*.jpg and data-raw/roads-real/photos, not committed).
//
// bridgeLayout() is shared with colliders.js so riders hit the piers that are drawn.
import { stationChain, pierBox, COLORS } from './build.js';
import { FROM, W, drawVault } from './vault.js';
import { grandPont, drawGrandPont } from './grandpont.js';
import { bessieresTop, drawBessieresTop, middle } from './bessieres-top.js';
import { ARCH, drawArch, under } from './bessieres-arch.js';
import { drawNorthPier, northFoot } from './bessieres-pier.js';

export function bridgeLook(struct) {
  const n = struct.name || '';
  if (struct.style === 'arch' && /Grand-Pont/.test(n)) return 'grandpont';
  if (/^Pont Chauderon/.test(n)) return 'chauderon';
  if (/Bessi[eè]res/.test(n)) return 'bessieres';
  return null;
}

const CH = { pier: 3.0, span: 28.75, inset: 0.3, slab: 1.0, overCrown: 0.3, clear: 6 };
// Bessières (fr.wikipedia, lausanne.ch): 81.2 m between the abutment faces, 80 m between the hinges, 20 panels of
// 4 m, five plate-girder ribs 3 m apart under a 15 m deck, 4 m abutment piers, a 15 m masonry vault each side.
// m2Rail: the Pont Saint-Martin track level at the east / west pier (pipeline/metro/build.py BRIDGE_Y).
const BS = { at: 2.84, span: 81.2, post: 1.65, hinge: 0.6, pier: 4.0, vault: 15.0, endWall: 3.0,
  deckD: 0.45, m2Rail: [500.6, 500.2],
  // mouths of the m2: across from, to (from the pier's middle), height over the rail, the concrete round them to the left, to the right, over them (the northern one: photograph of 2020)
  mouth: [{ u: [-5.0, 4.5], h: 4.6, wall: [0.45, 0.45, 0.45] }, { u: [-3.275, 3.05], h: 4.1, wall: [1.0, 1.9, 1.35] }],
  // where the dark tunnel of the metro (metro/structures.js portal) goes through the wall behind them: across, from its floor to its ceiling over the rail
  tunnel: { u: [[-3.31, 3.69], [-3.755, 3.245]], y: [-0.12, 4.05] },
  out: 0.15, outStair: 0.35,
  foot: { plinth: 2.48, front: 1.48, wide: 3.2, y0: 491, base: 497.4, deck: 498.65, top: 504.45 }, toe: [506.2, 0.35, 495, 2.5] };   // out: pier and vault faces beyond the deck's edge (they hide the walls 'bessieres-*' behind the abutments);
// outStair: the same beside the stairs from the Rue Saint-Martin to the metro. foot: what stands before the south pier (laser 2025, photos): a concrete
// plinth over its whole width, on it the wall under the m2's deck and an ashlar block on either side; m before the face, m wide, heights
// at: the face of the south pier from the start of the deck, post: the middle of an obelisk behind the face of its pier (laser 2025, w20: piers and obelisks stood 1.7 m too far
// south, in the middle of a deck mapped too short). toe: the north pier widens below a ledge: [height, m before the face, height, m before the face]

const FRONT = 2.2;   // m before the open face where the ground of the terrace is read: at the face the 2 m grid climbs to the street already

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
  /** Does a way of `under` pass closer than its half width (≤ 1.5 m) + r to the point? */
  const hit = (px, pz, r) => {
    for (const l of under) {
      const reach = (Math.min(l[0], 1.5) + r) ** 2;
      for (let i = 1; i + 3 < l.length; i += 2) {
        const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], qx = px - l[i], qz = pz - l[i + 1], dot = qx * dx + qz * dz;
        const f = dot <= 0 ? 0 : Math.min(1, dot / (dx * dx + dz * dz || 1e-9)), ex = qx - dx * f, ez = qz - dz * f;
        if (ex * ex + ez * ez < reach) return true;
      }
    }
    return false;
  };
  for (const p of piers) {
    const nx = -p.tz, nz = p.tx;
    let run = null;
    const flush = (u) => { if (run !== null && u - run > 0.6) out.push({ ...p, u0: run, u1: u }); run = null; };
    for (let u = p.u0; u <= p.u1 + 1e-6; u += 0.2) {
      const px = p.x + nx * u, pz = p.z + nz * u;
      if (hit(px, pz, p.t / 2 + 0.3)) flush(u - 0.1);
      else if (run === null) run = u;
    }
    flush(p.u1);
  }
  return out;
}

/** The pieces of the ways in `under` that come near the deck at all (the search below asks for each 10^5 times). */
function near(under, chain) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const st of chain.S) for (const u of [st.uL, st.uR]) {
    const x = st.x + st.nx * u, z = st.z + st.nz * u;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  const out = [], m = 6;     // more than any reach used in cutPiers
  for (const l of under) for (let i = 1; i + 3 < l.length; i += 2) {
    if (Math.max(l[i], l[i + 2]) < x0 - m || Math.min(l[i], l[i + 2]) > x1 + m || Math.max(l[i + 1], l[i + 3]) < z0 - m || Math.min(l[i + 1], l[i + 3]) > z1 + m) continue;
    out.push([l[0], l[i], l[i + 1], l[i + 2], l[i + 3]]);
  }
  return out;
}

/** Slide each interior arch pier (every clear opening kept within [openLo, openHi]; end piers stay on
 *  the abutments) so ground ways in struct.under pass through an opening rather than a pier. */
function slidePiers(cs, chain, t, inset, under, openLo, openHi) {
  if (!under?.length || cs.length < 3) return cs;
  under = near(under, chain);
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
 *   covered: [s0, s1] (no abutment walls inside), posts: the obelisks, top: what stands on the deck (bessieres-top.js) }
 */
export function bridgeLayout(struct, chain, hf) {
  const look = bridgeLook(struct);
  if (!look || !hf || chain.S.length < 2) return null;
  const L = chain.L;
  const piers = [], spans = [], posts = [];
  const width = (s) => { const st = chain.at(s); return [st.uL, st.uR]; };
  if (look === 'grandpont') return grandPont(chain, hf);
  if (look === 'chauderon') {
    let sA = null, sB = null;
    for (let s = 0; s <= L; s += 1) {
      const c = chain.at(s).y - Math.min(groundAt(hf, chain, s, chain.at(s).uL), groundAt(hf, chain, s, chain.at(s).uR));
      if (c > CH.clear) { if (sA === null) sA = s; sB = s; }
    }
    if (sA === null || sB - sA < CH.span) return null;
    let n = Math.max(1, Math.round((sB - sA - CH.pier) / (CH.span + CH.pier)));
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
  // bessieres: two masonry abutment piers 4 m thick standing in the valley (inner faces 81.2 m apart, centred on
  // the OSM steel span), one two-hinged steel arch of 80 m between the hinges, a 15 m stone vault beyond each
  // pier (drawn on the extended axis), obelisks on the piers. The m2 (Pont Saint-Martin, 2007) runs on its own
  // deck under the axis and through portals cut in the piers' feet.
  const X = extChain(chain);
  const fE = BS.at, fW = fE + BS.span;                          // valley faces of the two piers
  const yLo = Math.min(chain.at(0).y, chain.at(L).y);
  const spring = under(ARCH.half) + ARCH.deep / 2, crown = ARCH.crown + ARCH.deep / 2;       // middle of the ribs
  if (Math.abs(chain.at(L / 2).y - crown) > 2 || yLo < spring || yLo - spring > 14) return null;      // not the bridge this was measured for
  for (const [s0, s1, k] of [[fE - BS.pier, fE, 0], [fW, fW + BS.pier, 1]]) {
    const c = (s0 + s1) / 2, st = X.at(c);
    let g = Infinity;
    for (const t of [s0, c, s1]) for (const u of [st.uL, (st.uL + st.uR) / 2, st.uR]) g = Math.min(g, groundAt(hf, X, t, u));
    piers.push({ ...pierRecord(X, c, BS.pier, st.uL - BS.out, st.uR + (k ? BS.out : BS.outStair), g - 0.5, X.at(c).y - BS.deckD), m2: BS.m2Rail[k] });
  }
  spans.push({ a0: fE + BS.hinge, a1: fW - BS.hinge, crown, spring, round: false });
  // vaults beyond the piers (opening 15 m, then a 3 m end wall): faces on both sides, from the ground to the road
  const sides = [], batters = northFoot(X, fW, piers[1], mouthWall(BS.mouth[1]).map((u) => u + (piers[1].u0 + piers[1].u1) / 2), BS.toe), feet = [...southFeet(X, fE), ...batters.flatMap((b) => b.steps)];
  for (const [v0, v1, dir] of [[fE - BS.pier - BS.vault, fE - BS.pier, -1], [fW + BS.pier, fW + BS.pier + BS.vault, 1]]) {
    const w0 = dir < 0 ? v0 - BS.endWall : v0, w1 = dir < 0 ? v1 : v1 + BS.endWall;
    const yRoad = chain.at(dir < 0 ? 0 : L).y;
    const side = { w0, w1, v0, v1, top: yRoad - BS.deckD, crown: yRoad - BS.deckD - 1.2, open: null, outR: dir > 0 ? BS.out : BS.outStair };
    if (dir > 0) Object.assign(side, { v0: v0 + FROM, v1: v0 + FROM + W, w1: v0 + FROM + W + BS.endWall, open: 'uL' });   // w19: the terrace goes on under it (vault.js)
    sides.push(side);
  }
  const top = bessieresTop(X, hf);                                 // railing and obelisks
  posts.push(...top.obelisks);
  // side-vault faces as collider segments (riders below them, on the Escaliers des Grandes-Roches side, hit the
  // masonry they see; riders on the road above pass over: yMax = road level)
  const walls = [];
  for (const sd of sides) {
    for (const key of ['uL', 'uR']) {
      const o = key === 'uL' ? -BS.out : sd.outR;
      const cut = sd.open === key ? [[sd.w0, sd.v0], [sd.v1, sd.w1]] : [[sd.w0, sd.w1]];
      for (const [from, to] of cut) for (let t = from; t < to - 1e-6; t += 3) {
        const t1 = Math.min(to, t + 3), A = X.at(t), B = X.at(t1);
        const g = sd.open === key ? o - FRONT : o, gA = groundAt(hf, X, t, A[key] + g), gB = groundAt(hf, X, t1, B[key] + g);
        if (sd.top - Math.min(gA, gB) < 0.6) continue;
        walls.push({ a: [A.x + A.nx * (A[key] + o), A.z + A.nz * (A[key] + o)], b: [B.x + B.nx * (B[key] + o), B.z + B.nz * (B[key] + o)],
          y0: Math.min(gA, gB) - 1, y1: sd.top - 0.05 });
      }
    }
  }
  return { look, piers, spans, covered: [fE - 0.5, fW + 0.5], posts, sides, feet, batters, walls, ext: X, top };
}

const mouthWall = ({ u, wall }) => [u[0] - wall[0], u[1] + wall[1]];
const ringOf = (X, s0, s1, u0, u1) => [[s0, u0], [s1, u0], [s1, u1], [s0, u1]].map(([s, u]) => { const q = X.at(s); return [q.x + q.nx * u, q.z + q.nz * u]; });

/** Blocks before the south pier of the Pont Bessières and the corbel that carries its obelisk over the stairs: [{ s0, s1, u0, u1, y0, y1, stone, ring }] */
function southFeet(X, fE) {
  const F = BS.foot, st = X.at(fE - BS.pier / 2), L = st.uL - BS.out, R = st.uR + BS.outStair, top = st.y - BS.deckD, m = fE - BS.post;
  return [
    [fE, fE + F.plinth, L, R, F.y0, F.base, 0], [fE, fE + F.front, L + F.wide, R - F.wide, F.base, F.deck, 0],
    [fE, fE + F.front, L, L + F.wide, F.base, F.top, 1], [fE, fE + F.front, R - F.wide, R, F.base, F.top, 1],
    [m - 1, m + 1, R, R + 0.4, top - 1.5, top - 0.75, 1], [m - 1, m + 1, R, R + 0.8, top - 0.75, top, 1],
  ].map(([s0, s1, u0, u1, y0, y1, stone]) => ({ s0, s1, u0, u1, y0, y1, stone, ring: ringOf(X, s0, s1, u0, u1) }));
}

/** The station chain continued straight past both ends (flat, end widths): the Bessières piers and stone
 *  vaults stand beyond the OSM bridge ways, which only cover the steel span. */
export function extChain(chain) {
  const S = chain.S, A = S[0], B = S[S.length - 1], L = chain.L;
  const ext = (E, d) => ({ x: E.x + E.tx * d, z: E.z + E.tz * d, y: E.y, uL: E.uL, uR: E.uR, tx: E.tx, tz: E.tz, nx: E.nx, nz: E.nz });
  return { S, L, at: (t) => (t < 0 ? { ...ext(A, t), s: t } : t > L ? { ...ext(B, t - L), s: t } : chain.at(t)) };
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

  /** The balustrade's pillars, solid, every `each` m */
  const pillars = (each, color) => {
    for (const side of [-1, 1]) {
      const key = side < 0 ? 'uL' : 'uR';
      for (const run of runs[side]) for (let t = run[0] + 0.3; t < run[1]; t += each) {
        const st = chain.at(t);
        pierBox(g.steel, { x: st.x + st.nx * (st[key] - side * 0.1), z: st.z + st.nz * (st[key] - side * 0.1), tx: st.tx, tz: st.tz }, -0.11, 0.11, 0.22, st.y - 0.05, st.y + 1.2, color);
      }
    }
  };
  if (lay.look === 'grandpont') {
    drawGrandPont(g, hf, chain, C);
    railings(1.1, C.castIron, 0.08);                    // painted light grey
    pillars(9.174, C.castIron);
    return true;
  }
  if (lay.look === 'chauderon') {
    const K = CH, wall = g.concrete, pierG = g.ashlar, pierTint = C.pierStone;      // spandrels and arches of concrete, piers of stone
    const uIn0 = (st) => st.uL + K.inset, uIn1 = (st) => st.uR - K.inset;
    deckSlab(uIn0, uIn1, K.slab, C.tint, g.concrete);
    // cornice under the slab edge on the Chauderon (a moulded band)
    for (const u of [(st) => st.uL + 0.05, (st) => st.uR - 0.05]) {
      face(g.concrete, chain, u, sampleTs(0, L, 3).map((t) => [t, chain.at(t).y - K.slab - 0.45]), null, (t) => chain.at(t).y - K.slab, C.tint);
    }
    // spandrel faces (both outer planes; the Chauderon also has the two inner faces of its twin ribs)
    const ribW = (st) => (st.uR - st.uL - 2 * K.inset) * 0.4;
    const planes = [uIn0, uIn1, (st) => uIn0(st) + ribW(st), (st) => uIn1(st) - ribW(st)];
    const top = (t) => chain.at(t).y - K.slab;
    for (const sp of lay.spans) {
      const ts = sampleTs(sp.a0, sp.a1, (sp.a1 - sp.a0) / 22).map((t) => [t, archY(sp, t)]);
      for (const u of planes) face(wall, chain, u, ts, null, top, C.tint);
      // intrados (barrel vault underside) of the two ribs
      const bands = [[uIn0, planes[2]], [planes[3], uIn1]];
      for (let i = 0; i < ts.length - 1; i++) {
        const A = chain.at(ts[i][0]), B = chain.at(ts[i + 1][0]);
        for (const [f0, f1] of bands) wall.quad(P(A, f0(A), ts[i][1]), P(B, f0(B), ts[i + 1][1]), P(B, f1(B), ts[i + 1][1]), P(A, f1(A), ts[i][1]), C.tint);
      }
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
    // piers: full-width blocks from the ground to the springing, the spandrel faces above them
    for (const p of lay.piers) {
      const s0 = p.s - p.t / 2, s1 = p.s + p.t / 2;
      const left = lay.spans.find((sp) => Math.abs(sp.a1 - s0) < 0.01), right = lay.spans.find((sp) => Math.abs(sp.a0 - s1) < 0.01);
      const springL = left ? left.spring : top(s0), springR = right ? right.spring : top(s1);
      // pier body up to the lower springing on its sides; spandrel/pier faces up to the slab
      const A = chain.at(s0), B = chain.at(s1);
      const u0 = (st) => uIn0(st) - 0.25, u1 = (st) => uIn1(st) + 0.25;   // Chauderon pilasters stand proud
      for (const u of [u0, u1]) face(pierG, chain, u, [[s0, p.y0], [s1, p.y0]], null, top, pierTint);
      // side faces inside the openings (ground → springing)
      g.ashlar.quad(P(A, u0(A), p.y0), P(A, u1(A), p.y0), P(A, u1(A), springL), P(A, u0(A), springL), pierTint);
      g.ashlar.quad(P(B, u0(B), p.y0), P(B, u1(B), p.y0), P(B, u1(B), springR), P(B, u0(B), springR), pierTint);
      slab(pierG, chain, s0, s1, u0(A), u1(A), top(s0) - 0.02, top(s0), top(s1) - 0.02, top(s1), pierTint, 'none');
    }
    // abutment ends: solid masonry from the slab to the ground outside the arched part
    for (const [a, b] of [[0, Math.max(0, lay.piers[0].s - lay.piers[0].t / 2)], [lay.piers[lay.piers.length - 1].s + lay.piers[0].t / 2, L]]) {
      if (b - a < 0.3) continue;
      const ts = sampleTs(a, b, 3).map((t) => [t, Math.min(groundAt(hf, chain, t, chain.at(t).uL), groundAt(hf, chain, t, chain.at(t).uR)) - 0.5]);
      for (const u of [uIn0, uIn1]) face(g.ashlar, chain, u, ts, null, top, pierTint);
    }
    railings(1.15, C.castIronDark, 0.08);               // dark cast iron
    pillars(12, C.castIronDark);
    return true;
  }

  // ------------------------------------------------------------------ Pont Bessières (steel arch)
  const X = lay.ext, mid = (st) => (st.uL + st.uR) / 2;
  // deck: top under the way ribbons as far as the band along its edge, then the arch and what one sees of the deck from below
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1], [ma, mb] = [a, b].map((q) => middle(q.s)), y = 0.03;
    g.structure.quad(P(a, ma - 7.98, a.y - y), P(b, mb - 7.98, b.y - y), P(b, mb + 7.98, b.y - y), P(a, ma + 7.98, a.y - y), C.deck);
  }
  drawArch(g, X, C);
  // masonry abutment piers: rough-faced coursed stone from the valley floor to the cornice, pilasters at the
  // corners, and the m2 portal cut through the foot (2006-07) with the track's tunnel mouth behind it
  // (metro/structures.js portal)
  for (const p of lay.piers) {
    const s0 = p.s - p.t / 2, s1 = p.s + p.t / 2, A = X.at(s0), B = X.at(s1);
    const valley = p.s < L / 2 ? s1 : s0, back = p.s < L / 2 ? s0 : s1;
    const yTop = Math.min(A.y, B.y) - BS.deckD, m = mid(X.at(p.s));
    const north = p.s > L / 2, M = BS.mouth[north ? 1 : 0], [o0, o1] = M.u.map((u) => m + u), [wl, wr, wo] = M.wall, pb = p.m2 - 2.1, pt = p.m2 + M.h;
    const box = (u0, u1, y0, y1, col = C.pierStone, grp = g.ashlar) => slab(grp, X, s0, s1, u0, u1, y0, y1, y0, y1, col);
    // (the northern one has its own side over the stairs up to its cap)
    const west = p.u0 + (north ? 0.35 : 0); box(west, p.u1, p.y0, pb); box(west, o0, pb, pt); box(o1, p.u1, pb, pt);
    if (north) box(west, p.u1, pt, 506.4); box(p.u0, p.u1, north ? 506.4 : pt, yTop);
    // portal: concrete reveal on the valley face, dark back wall at the far face, open where the tunnel goes on (whoever rides along on the m2 looks out through it)
    const V = X.at(valley), Bk = X.at(back), dv = valley === s1 ? 1 : -1;
    for (const [u0, u1, y0, y1] of [[o0 - wl, o0, pb, pt + wo], [o1, o1 + wr, pb, pt + wo], [o0, o1, pt, pt + wo]]) {
      slab(g.concrete, X, valley - dv * 0.4, valley + dv * 0.06, u0, u1, y0, y1, y0, y1, C.tint, 'all');
    }
    const [t0, t1] = BS.tunnel.u[north ? 1 : 0].map((u) => m + u), [y0, y1] = BS.tunnel.y.map((y) => p.m2 + y), [i0, i1] = [Math.max(o0, t0), Math.min(o1, t1)];
    for (const [u0, u1, a, b] of [[o0, t0, pb, pt], [t1, o1, pb, pt], [i0, i1, pb, y0], [i0, i1, y1, pt]]) if (u1 > u0) g.concrete.quad(P(Bk, u0, a), P(Bk, u1, a), P(Bk, u1, b), P(Bk, u0, b), C.recess);
    // cornice cap, pilasters (over the stairs beside the north pier they begin on its cap)
    slab(g.ashlar, X, s0 - 0.1, s1 + 0.1, p.u0 - 0.1, p.u1 + 0.1, yTop - 0.5, yTop, yTop - 0.5, yTop, C.impost);
    for (const [u0, u1, y0] of [[p.u0 - 0.15, p.u0 + (north ? 1.1 : 0.6), north ? 506.4 : p.y0], [p.u1 - 0.6, p.u1 + 0.15, p.y0]]) {
      for (const [t0, t1] of [[s0 - 0.15, s0 + 0.7], [s1 - 0.7, s1 + 0.15]]) {
        slab(g.ashlar, X, t0, t1, u0, u1, y0, yTop - 0.5, y0, yTop - 0.5, C.vouA);
      }
    }
    if (north) drawNorthPier(g, X, lay.batters, p, s0, pt + wo, C, yTop);
  }
  for (const f of lay.feet.filter((q) => !q.hidden)) {
    slab(f.stone ? g.ashlar : g.concrete, X, f.s0, f.s1, f.u0, f.u1, f.y0, f.y1, f.y0, f.y1, f.stone ? C.pierStone : C.tint);
    if (f.y1 === BS.foot.top) slab(g.ashlar, X, f.s0, f.s1 + 0.12, f.u0 - 0.1, f.u1 + 0.1, f.y1 - 0.4, f.y1, f.y1 - 0.4, f.y1, C.impost);
  }
  // the 15 m stone vaults and end walls beyond the piers: face walls on both sides from the ground to the road,
  // a voussoir ring and a dark recess where the ground falls away below the arch (Escaliers des Grandes-Roches)
  for (const sd of lay.sides) {
    const vm = (sd.v0 + sd.v1) / 2, half = (sd.v1 - sd.v0) / 2, rise = 4.5;
    const R = (half * half + rise * rise) / (2 * rise), cy = sd.crown - R;
    const intr = (t, m) => (m > sd.v0 && m < sd.v1 ? cy + Math.sqrt(Math.max(0, R * R - (t - vm) * (t - vm))) : -Infinity);   // (m: the middle of the piece)
    for (const [key, o] of [['uL', -BS.out], ['uR', sd.outR]]) {
      const u = (st) => st[key] + o;
      const tsv = [...sampleTs(sd.w0, sd.v0, 1.5), ...sampleTs(sd.v0, sd.v1, 0.75), ...sampleTs(sd.v1, sd.w1, 1.5)].filter((t, i, T) => !i || t - T[i - 1] > 1e-6);
      for (let i = 0; i < tsv.length - 1; i++) {
        const ta = tsv[i], tb = tsv[i + 1], A = X.at(ta), B = X.at(tb);
        const f = sd.open === key ? FRONT : 0, ga = groundAt(hf, X, ta, u(A) - f) - 0.5, gb = groundAt(hf, X, tb, u(B) - f) - 0.5;
        // (w20: level with the pavement at its landward end the wall and its cornice lay on the street as a beam, 20 cm high)
        if (sd.top - Math.min(ga, gb) - 0.5 < 0.35) continue;
        face(g.ashlar, X, (st) => u(st) + Math.sign(o) * 0.12, [ta, tb].map((t) => [t, sd.top - 0.45]), null, () => sd.top, C.coping);      // the cornice goes on along the vault's walls
        const ia = intr(ta, (ta + tb) / 2), ib = intr(tb, (ta + tb) / 2);
        const ba = Math.max(ga, ia), bb = Math.max(gb, ib);
        if (sd.top - Math.min(ba, bb) > 0.02) g.ashlar.quad(P(A, u(A), Math.min(ba, sd.top)), P(B, u(B), Math.min(bb, sd.top)), P(B, u(B), sd.top), P(A, u(A), sd.top), C.pierStone);
        if (ia > -Infinity && ib > -Infinity && (ia > ga || ib > gb)) {
          // recess 1.2 m inside the face (dark), the soffit of the vault, and the voussoir ring
          const w = (st) => u(st) - Math.sign(o) * 1.2;
          if (sd.open !== key) {
            g.concrete.quad(P(A, w(A), Math.min(ga, ia)), P(B, w(B), Math.min(gb, ib)), P(B, w(B), ib), P(A, w(A), ia), C.recess);
            g.ashlar.quad(P(A, u(A), ia), P(B, u(B), ib), P(B, w(B), ib), P(A, w(A), ia), C.vouB);
          }
          g.ashlar.quad(P(A, u(A) + Math.sign(o) * 0.05, ia), P(B, u(B) + Math.sign(o) * 0.05, ib),
            P(B, u(B) + Math.sign(o) * 0.05, Math.min(sd.top, ib + 0.7)), P(A, u(A) + Math.sign(o) * 0.05, Math.min(sd.top, ia + 0.7)), i & 1 ? C.vouA : C.impost);
        }
      }
    }
  }
  if (lay.sides.some((sd) => sd.open)) drawVault(g, C);
  drawBessieresTop(g, lay.top, C);
  return true;
}
