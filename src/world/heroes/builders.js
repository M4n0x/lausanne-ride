// Hero model builders (Node-safe; return triangle soups, see geom.js). index.js turns them into meshes.
import { Builder, rgb, frame, wallFrame, fbox, archOutline, archRise, circleOutline, fan, ring, cyl, obox } from './geom.js';
import { stairTreads, RISE } from './profile.js';
import { stairLayout } from './colliders.js';
import { STAIR_W, POST_OFFSET, ROOF_CLEAR, FOUNTAIN } from './layout.js';

const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ Escaliers du Marché
const C = {
  tread: '#aaa391', treadB: '#9d9684', riser: '#77705f', cheek: '#857e6e', sett: '#958e80',
  post: '#6a4930', beam: '#5f4029', brace: '#6f4d33', boards: '#80593c', tile: '#985539', tileB: '#8a4a33',
  ridge: '#6a3826', lamp: '#ffd59a', lampFrame: '#2e2a26',
};
const UNDER_GLOW = 0.05; // warm bounce from the lanterns on everything under the roof

export function buildEscaliers(pieces, hf, clear = []) {
  const B = new Builder();
  const info = [];
  const ceiling = []; // [x, z, yUnderside] per covered station (camera ceilings)
  for (const { piece, st, posts } of stairLayout(pieces, hf, clear)) {
    const half = STAIR_W / 2;
    const L = (i, o, y) => [st.x[i] + st.nx[i] * o, y, st.z[i] + st.nz[i] * o];
    const treads = stairTreads(st);
    const foot = (i) => st.ground[i] - 0.45; // skirts reach below the ground
    // --- stone treads (box per tread: top, riser on the downhill side, cheeks)
    let k = 0;
    for (const t of treads) {
      const lo = st.up > 0 ? t.i0 : t.i1, hi = st.up > 0 ? t.i1 : t.i0; // lo = downhill end (nosing)
      const g = st.roof[lo] ? UNDER_GLOW : 0;
      const top = rgb(hash(k) > 0.5 ? C.tread : C.treadB, 0.93 + 0.12 * hash(k + 17));
      // top surface (one quad per station interval keeps curved flights tidy)
      for (let i = t.i0; i < t.i1; i++) B.quad(L(i, -half, t.top), L(i + 1, -half, t.top), L(i + 1, half, t.top), L(i, half, t.top), top, g);
      // riser at the nosing, down to the previous tread / the ground
      const yb = Math.min(t.top - RISE * 1.05, foot(lo));
      B.quad(L(lo, -half, yb), L(lo, half, yb), L(lo, half, t.top), L(lo, -half, t.top), rgb(C.riser), g);
      // a nosing lip catches the light (2 cm proud, 4 cm high)
      const dir = st.up;
      const lip = (o, y) => [st.x[lo] + st.nx[lo] * o - st.tx[lo] * 0.025 * dir, y, st.z[lo] + st.nz[lo] * o - st.tz[lo] * 0.025 * dir];
      B.quad(lip(-half, t.top - 0.045), lip(half, t.top - 0.045), lip(half, t.top), lip(-half, t.top), rgb(C.tread, 1.12), g);
      B.quad(lip(-half, t.top), lip(half, t.top), L(lo, half, t.top + 0.001), L(lo, -half, t.top + 0.001), rgb(C.tread, 1.08), g);
      // cheeks (side walls) down into the ground
      for (const s of [-half, half]) for (let i = t.i0; i < t.i1; i++) {
        B.quad(L(i, s, foot(i)), L(i + 1, s, foot(i + 1)), L(i + 1, s, t.top), L(i, s, t.top), rgb(C.cheek), g);
      }
      k++;
    }
    // --- flat landings (sett)
    for (let i = 0; i + 1 < st.n; i++) {
      if (st.type[i] !== 'F' || st.type[i + 1] !== 'F') continue;
      const g = st.roof[i] ? UNDER_GLOW : 0;
      const y0 = st.deck[i], y1 = st.deck[i + 1];
      B.quad(L(i, -half, y0), L(i + 1, -half, y1), L(i + 1, half, y1), L(i, half, y0), rgb(C.sett, 0.96 + 0.08 * hash(i)), g);
      for (const s of [-half, half]) B.quad(L(i, s, foot(i)), L(i + 1, s, foot(i + 1)), L(i + 1, s, y1), L(i, s, y0), rgb(C.cheek), g);
    }
    // --- timber roof
    const roofInfo = buildRoof(B, st, posts, ceiling);
    info.push({ id: piece.id, length: +st.length.toFixed(1), treads: treads.length, rise: +(st.prof[st.up > 0 ? st.n - 1 : 0] - st.prof[st.up > 0 ? 0 : st.n - 1]).toFixed(2), ...roofInfo });
  }
  return { builder: B, info, ceiling, ceilingHalf: POST_OFFSET + 0.42 };
}

/**
 * Eave line (underside of the eave beams) per station: deck + ROOF_CLEAR, max over ±1.5 m then averaged over ±3 m
 * so the roof runs as one calm slope over the flights. (The LOD2 canopies of swissBUILDINGS3D over the stairs are
 * not followed: they sit at 1.6–4 m above the steps and should be dropped by the buildings layer.)
 */
function eaveLine(st) {
  const raw = Float64Array.from(st.deck, (d) => d + ROOF_CLEAR);
  const win = (src, h, f) => {
    const out = new Float64Array(st.n);
    for (let i = 0; i < st.n; i++) {
      let acc = f === 'max' ? -Infinity : 0, c = 0;
      for (let k = Math.max(0, i - h); k <= Math.min(st.n - 1, i + h); k++) { if (f === 'max') acc = Math.max(acc, src[k]); else { acc += src[k]; c++; } }
      out[i] = f === 'max' ? acc : acc / c;
    }
    return out;
  };
  const sm = win(win(raw, 6, 'max'), 12, 'avg');
  for (let i = 0; i < st.n; i++) sm[i] = Math.max(sm[i], raw[i] - 0.1);
  return sm;
}

function buildRoof(B, st, postList, ceiling) {
  const eave = eaveLine(st);
  for (let i = 0; i < st.n; i++) if (st.roof[i]) ceiling.push([st.x[i], st.z[i], eave[i]]); // eave-beam underside = lowest timber
  const W = POST_OFFSET, OVER = 0.42, PITCH = 1.05; // eave overhang, ridge height above the eave line
  const E = W + OVER;
  const L = (i, o, y) => [st.x[i] + st.nx[i] * o, y, st.z[i] + st.nz[i] * o];
  // stations of each covered run, every ~1 m (+ run ends)
  const runs = [];
  let cur = null;
  for (let i = 0; i < st.n; i++) {
    if (st.roof[i]) { if (!cur) runs.push((cur = [])); if (cur.length === 0 || st.s[i] - st.s[cur[cur.length - 1]] >= 0.99 || i === st.n - 1 || !st.roof[i + 1]) cur.push(i); }
    else cur = null;
  }
  let posts = 0, lamps = 0;
  for (const run of runs) {
    if (run.length < 2) continue;
    // extend the roof 0.5 m beyond the end posts
    for (let r = 0; r + 1 < run.length; r++) {
      const i = run[r], j = run[r + 1];
      const ei = eave[i], ej = eave[j];
      // eave beams (both sides), 0.14 × 0.22
      for (const s of [-1, 1]) {
        const o0 = s * (W - 0.07), o1 = s * (W + 0.07);
        B.hexa([L(i, o0, ei), L(j, o0, ej), L(j, o1, ej), L(i, o1, ei), L(i, o0, ei + 0.22), L(j, o0, ej + 0.22), L(j, o1, ej + 0.22), L(i, o1, ei + 0.22)], rgb(C.beam), { glow: 0.03, bottom: true });
      }
      // roof slabs: tiled top in 3 overlapping courses per side, boarded underside, fascia.
      // top surface: yT(e, f) with f = 0 at the eave edge (|o| = E) … 1 at the ridge
      const yT = (e, f) => e + 0.2 + PITCH * f;
      for (const s of [-1, 1]) {
        const courses = 3, lip = 0.045;
        for (let c = 0; c < courses; c++) {
          const f0 = c / courses, f1 = (c + 1) / courses;
          const o0 = s * E * (1 - f0), o1 = s * E * (1 - f1);
          const col = rgb(c % 2 ? C.tile : C.tileB, 0.95 + 0.1 * hash(i * 3 + c + (s > 0 ? 7 : 0)));
          // each course is tilted a little steeper than the roof so its lower edge stands proud (tile lip)
          const a0 = L(i, o0, yT(ei, f0)), a1 = L(i, o1, yT(ei, f1) + lip);
          const b0 = L(j, o0, yT(ej, f0)), b1 = L(j, o1, yT(ej, f1) + lip);
          B.quad(a0, b0, b1, a1, col);
          B.quad(L(i, o0, yT(ei, f0) - 0.03 + (c ? lip : 0)), L(j, o0, yT(ej, f0) - 0.03 + (c ? lip : 0)), b0, a0, rgb(C.tileB, 0.72));
        }
        // underside (boards) from the eave edge to the ridge
        B.quad(L(i, s * E, yT(ei, 0) - 0.1), L(j, s * E, yT(ej, 0) - 0.1), L(j, 0, yT(ej, 1) - 0.1), L(i, 0, yT(ei, 1) - 0.1), rgb(C.boards), 0.12);
        // fascia board
        B.quad(L(i, s * E, yT(ei, 0) - 0.14), L(j, s * E, yT(ej, 0) - 0.14), L(j, s * E, yT(ej, 0) + 0.02), L(i, s * E, yT(ei, 0) + 0.02), rgb(C.beam));
      }
      // ridge cap
      const rTop = (e) => e + 0.2 + PITCH + 0.1;
      B.hexa([L(i, -0.12, rTop(ei) - 0.12), L(j, -0.12, rTop(ej) - 0.12), L(j, 0.12, rTop(ej) - 0.12), L(i, 0.12, rTop(ei) - 0.12),
        L(i, -0.07, rTop(ei) + 0.03), L(j, -0.07, rTop(ej) + 0.03), L(j, 0.07, rTop(ej) + 0.03), L(i, 0.07, rTop(ei) + 0.03)], rgb(C.ridge), { sides: [true, false, true, false] });
      // tie beams + lanterns every ~3 / ~7 m
      if (r % 3 === 0) {
        const y = ei + 0.12;
        const p0 = L(i, -W, y), p1 = L(i, W, y);
        const d = [st.tx[i] * 0.06, 0, st.tz[i] * 0.06];
        const q = (p, dy, sgn) => [p[0] + d[0] * sgn, p[1] + dy, p[2] + d[2] * sgn];
        B.hexa([q(p0, 0, -1), q(p1, 0, -1), q(p1, 0, 1), q(p0, 0, 1), q(p0, 0.16, -1), q(p1, 0.16, -1), q(p1, 0.16, 1), q(p0, 0.16, 1)], rgb(C.beam), { glow: 0.06, bottom: true });
        // king post to the ridge
        const k0 = L(i, 0, y + 0.16), k1 = L(i, 0, y + PITCH + 0.1);
        obox(B, k0[0], k0[2], k0[1], k1[1], 0.05, 0.05, Math.atan2(st.tz[i], st.tx[i]), rgb(C.beam), { glow: 0.06 });
      }
      if (r % 6 === 4) {
        const c = L(i, 0, ei + 0.62); // hangs in the gable void, above the eave line (clear of the chase camera)
        const h = Math.atan2(st.tz[i], st.tx[i]);
        obox(B, c[0], c[2], c[1] - 0.04, ei + 0.2 + PITCH, 0.012, 0.012, h, rgb(C.lampFrame)); // hanger
        obox(B, c[0], c[2], c[1] - 0.36, c[1] - 0.04, 0.11, 0.11, h, rgb(C.lamp), { glow: 1.8 });
        obox(B, c[0], c[2], c[1] - 0.06, c[1] - 0.02, 0.14, 0.14, h, rgb(C.lampFrame), { bottom: true });
        obox(B, c[0], c[2], c[1] - 0.4, c[1] - 0.36, 0.13, 0.13, h, rgb(C.lampFrame), { bottom: true });
        lamps++;
      }
    }
  }
  // posts + knee braces
  for (const p of postList) {
    const i = p.i;
    const yb = st.deck[i] - RISE - 0.05, yt = eave[i];
    const h = Math.atan2(st.tz[i], st.tx[i]);
    obox(B, p.x, p.z, yb, yt, 0.08, 0.08, h, rgb(C.post), { glow: 0.03 });
    obox(B, p.x, p.z, yb - 0.1, yb + 0.12, 0.12, 0.12, h, rgb(C.cheek)); // stone base
    // knee braces along the beam, both directions
    for (const d of [-1, 1]) {
      const ax = p.x + st.tx[i] * 0.08 * d, az = p.z + st.tz[i] * 0.08 * d;
      const bx = p.x + st.tx[i] * 0.62 * d, bz = p.z + st.tz[i] * 0.62 * d;
      const y0 = yt - 0.62, y1 = yt + 0.02;
      const w = 0.045;
      const n = [st.nx[i] * w, 0, st.nz[i] * w];
      const A = [ax, y0, az], Bt = [bx, y1, bz];
      const A2 = [ax, y0 + 0.12, az], B2 = [bx - st.tx[i] * 0.12 * d, y1, bz - st.tz[i] * 0.12 * d];
      const sh = (q, sg) => [q[0] + n[0] * sg, q[1], q[2] + n[2] * sg];
      B.hexa([sh(A, -1), sh(Bt, -1), sh(Bt, 1), sh(A, 1), sh(A2, -1), sh(B2, -1), sh(B2, 1), sh(A2, 1)], rgb(C.brace), { glow: 0.03 });
    }
    posts++;
  }
  return { posts, lamps };
}

// ------------------------------------------------------------------ Cathédrale: lancets, rose, portal, buttresses
const K = {
  surround: '#8f937d', tracery: '#a3a68f', glass: '#283039', glassB: '#2f3541', buttress: '#8b8f78', cap: '#777b67',
  recess: '#2b2723', red: '#8e3a2e', blue: '#3a5478', gold: '#b39248', jamb: '#959882',
};

export function buildCathedral(features) {
  const B = new Builder();
  const counts = {};
  for (const f of features) {
    counts[f.t] = (counts[f.t] || 0) + 1;
    if (f.t === 'lancet') lancet(B, f);
    else if (f.t === 'buttress') buttress(B, f);
    else if (f.t === 'rose') rose(B, f);
    else if (f.t === 'portal') portal(B, f);
    else if (f.t === 'band') band(B, f);
  }
  return { builder: B, counts };
}

function lancet(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const { w, h } = f;
  const hs = h - archRise(w);
  const seg = 5;
  const m = Math.min(0.32, 0.12 + w * 0.08);
  const glass = archOutline(w, hs, { seg });
  const inner = archOutline(w, hs, { seg, grow: 0 });
  const outer = archOutline(w, hs, { seg, grow: m });
  // glass (slightly tinted towards the top), stone surround with a deep reveal, a sill
  fan(B, F, glass, 0.04, rgb(f.twin ? K.glassB : K.glass));
  ring(B, F, inner, outer, 0.0, 0.2, rgb(K.surround), { cIn: 0.04, side: rgb(K.surround, 0.82) });
  // hood mould (label) over the arch only
  const hood0 = archOutline(w, hs, { seg, grow: m + 0.02 }), hood1 = archOutline(w, hs, { seg, grow: m + 0.17 });
  ring(B, F, hood0, hood1, 0.0, 0.27, rgb(K.surround, 0.92), { closed: false, skip: (i) => i < 2 });
  fbox(B, F, -w / 2 - m - 0.12, w / 2 + m + 0.12, -m - 0.14, -m + 0.02, 0, 0.3, rgb(K.tracery)); // sill
  if (f.twin) {
    // mullion, two sub-arches and an oculus
    const mw = 0.12;
    fbox(B, F, -mw / 2, mw / 2, 0, hs + 0.05, 0.04, 0.16, rgb(K.tracery));
    const sw = (w - mw) / 2;
    for (const s of [-1, 1]) {
      const c = s * (sw + mw) / 2;
      const sub = archOutline(sw, hs, { seg: 4 }).map(([a, b]) => [a + c, b]);
      const subO = archOutline(sw, hs, { seg: 4, grow: 0.07 }).map(([a, b]) => [a + c, b]);
      ring(B, F, sub, subO, 0.04, 0.15, rgb(K.tracery), { closed: false, skip: (i) => i < 2 });
    }
    const top = hs + archRise(sw);
    const apex = hs + archRise(w);
    const rr = Math.max(0.12, Math.min((apex - top) * 0.42, sw * 0.42));
    const cy = (top + apex) / 2 - 0.05;
    const o0 = circleOutline(rr, 10, cy), o1 = circleOutline(rr + 0.07, 10, cy);
    ring(B, F, o0, o1, 0.04, 0.15, rgb(K.tracery));
  }
}

function buttress(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const hw = f.w / 2, d = f.d, h = f.h;
  const h1 = h * 0.58, h2 = h * 0.86;
  const col = rgb(K.buttress), cap = rgb(K.cap);
  // lower stage, full depth, plinth
  fbox(B, F, -hw - 0.08, hw + 0.08, 0, 0.9, -0.05, d + 0.12, rgb(K.cap, 0.95));
  fbox(B, F, -hw, hw, 0.9, h1, -0.05, d, col);
  // set-off: a sloped weathering
  const sl = (a0, a1, y, dd, dd2, rise) => B.hexa([F(a0, y, -0.05), F(a1, y, -0.05), F(a1, y, dd), F(a0, y, dd), F(a0, y + rise, -0.05), F(a1, y + rise, -0.05), F(a1, y, dd2 + 0.001), F(a0, y, dd2 + 0.001)], cap, { sides: [false, true, true, true] });
  sl(-hw, hw, h1, d, d * 0.62, 0.45);
  // upper stage
  fbox(B, F, -hw * 0.88, hw * 0.88, h1, h2, -0.05, d * 0.62, col);
  // gabled top
  const c0 = F(-hw * 0.88, h2, -0.05), c1 = F(hw * 0.88, h2, -0.05), c2 = F(hw * 0.88, h2, d * 0.62), c3 = F(-hw * 0.88, h2, d * 0.62);
  const t0 = F(0, h2 + 0.9, -0.05), t1 = F(0, h2 + 0.35, d * 0.62);
  B.quad(c0, c3, t1, t0, cap); B.quad(c2, c1, t0, t1, cap); B.tri(c3, c2, t1, cap);
}

function rose(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const R = f.r, seg = 28;
  // dark glass disc with a hint of colour in the lights
  fan(B, F, circleOutline(R, seg), 0.04, rgb(K.glassB));
  // outer mouldings (two steps)
  ring(B, F, circleOutline(R, seg), circleOutline(R + 0.35, seg), 0, 0.32, rgb(K.surround), { cIn: 0.04, side: rgb(K.surround, 0.82) });
  ring(B, F, circleOutline(R + 0.35, seg), circleOutline(R + 0.62, seg), 0, 0.2, rgb(K.surround, 0.9));
  // central oculus and the inner ring of the wheel
  const r0 = R * 0.22, r1 = R * 0.62;
  ring(B, F, circleOutline(r0, 14), circleOutline(r0 + 0.14, 14), 0.04, 0.22, rgb(K.tracery));
  ring(B, F, circleOutline(r1, 24), circleOutline(r1 + 0.12, 24), 0.04, 0.2, rgb(K.tracery));
  fan(B, F, circleOutline(r0, 14), 0.06, rgb(K.gold, 0.55));
  // spokes (12) and small roundels between them in the outer ring
  const nS = 12;
  for (let i = 0; i < nS; i++) {
    const t = (i / nS) * Math.PI * 2, ca = Math.cos(t), sa = Math.sin(t);
    const T = [ca, sa], N = [-sa, ca];
    const p = (rad, off) => [T[0] * rad + N[0] * off, T[1] * rad + N[1] * off];
    const a = p(r0 + 0.1, -0.06), b = p(R, -0.06), c = p(R, 0.06), d = p(r0 + 0.1, 0.06);
    B.hexa([F(a[0], a[1], 0.04), F(b[0], b[1], 0.04), F(c[0], c[1], 0.04), F(d[0], d[1], 0.04), F(a[0], a[1], 0.2), F(b[0], b[1], 0.2), F(c[0], c[1], 0.2), F(d[0], d[1], 0.2)], rgb(K.tracery));
    const tm = t + Math.PI / nS, rc = (r1 + R) / 2 + 0.05, rr = (R - r1) * 0.34;
    const cx = Math.cos(tm) * rc, cy = Math.sin(tm) * rc;
    const ri = circleOutline(rr, 8).map(([x, y]) => [x + cx, y + cy]), ro = circleOutline(rr + 0.06, 8).map(([x, y]) => [x + cx, y + cy]);
    ring(B, F, ri, ro, 0.04, 0.16, rgb(K.tracery));
    fan(B, F, ri, 0.05, rgb(i % 3 === 0 ? K.red : i % 3 === 1 ? K.blue : K.gold, 0.42));
  }
}

function portal(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const w = f.w, h = f.h, k = 0.72, seg = 7;
  const rise = archRise(w, k);
  const hs = Math.max(2.6, h - rise);
  // dark recess (the painted portal inside the porch)
  fan(B, F, archOutline(w, hs, { k, seg }), 0.03, rgb(K.recess));
  // archivolts: 4 receding orders, the inner ones painted (red / blue / gold, faded)
  const orders = [K.gold, K.blue, K.red, K.surround];
  for (let o = 0; o < 4; o++) {
    const g0 = o * 0.28, g1 = g0 + 0.28;
    const c1 = 0.12 + o * 0.16;
    const inner = archOutline(w, hs, { k, seg, grow: g0 }), outer = archOutline(w, hs, { k, seg, grow: g1 });
    const col = o < 3 ? rgb(orders[o], 0.85) : rgb(K.surround);
    ring(B, F, inner, outer, 0.0, c1, col, { closed: false, skip: (i) => i < 1, cIn: o === 0 ? 0.03 : c1 - 0.16, side: o < 3 ? rgb(orders[o], 0.6) : rgb(K.surround, 0.8) });
  }
  // jamb colonnettes (3 per side) with capitals at the springing line
  for (const s of [-1, 1]) for (let c = 0; c < 3; c++) {
    const a = s * (w / 2 + 0.14 + c * 0.28), dc = 0.14 + c * 0.16;
    fbox(B, F, a - 0.09, a + 0.09, 0, hs - 0.25, dc - 0.14, dc, rgb(c === 1 ? K.blue : K.jamb, c === 1 ? 0.8 : 1));
    fbox(B, F, a - 0.14, a + 0.14, hs - 0.25, hs, dc - 0.16, dc + 0.04, rgb(K.gold, 0.9));
  }
  // gable (wimperg) over the arch
  const gw = w / 2 + 1.25, gy = hs + rise + 0.15, ga = gy + gw * 0.8;
  const strip = (x0, y0, x1, y1) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = (-dy / l) * 0.24, ny = (dx / l) * 0.24;
    B.hexa([F(x0, y0, 0), F(x1, y1, 0), F(x1, y1, 0.3), F(x0, y0, 0.3), F(x0 + nx, y0 + ny, 0), F(x1 + nx, y1 + ny, 0), F(x1 + nx, y1 + ny, 0.3), F(x0 + nx, y0 + ny, 0.3)], rgb(K.surround));
  };
  strip(-gw, gy - 0.9, 0, ga); strip(0, ga, gw, gy - 0.9);
  // trefoil oculus in the gable
  const oc = circleOutline(0.55, 12, gy + (ga - gy) * 0.38), oo = circleOutline(0.7, 12, gy + (ga - gy) * 0.38);
  fan(B, F, oc, 0.03, rgb(K.recess));
  ring(B, F, oc, oo, 0, 0.18, rgb(K.tracery));
  // threshold step
  fbox(B, F, -w / 2 - 0.9, w / 2 + 0.9, -0.3, 0.12, -0.05, 0.75, rgb(K.cap));
}

function band(B, f) {
  const n = [f.n[0], 0, f.n[1]];
  const o = (p, c, dy) => [p[0] + n[0] * c, p[1] + dy, p[2] + n[2] * c];
  B.hexa([o(f.a, 0, 0), o(f.b, 0, 0), o(f.b, 0.18, 0), o(f.a, 0.18, 0), o(f.a, 0, 0.22), o(f.b, 0, 0.22), o(f.b, 0.12, 0.22), o(f.a, 0.12, 0.22)], rgb(K.surround), { bottom: true });
}

// ------------------------------------------------------------------ Fontaine de la Justice
const J = { basin: '#a9a28e', basinD: '#8f8875', water: '#3f7d93', column: '#b6ad98', gold: '#d2a33a', red: '#b2302a', blue: '#2d4f92', skin: '#e2b994', white: '#e9e4d6', dark: '#3b3631' };

/** Fountain base height: same rule as the props layer (highest ground under the basin, at most +0.3). */
export function fountainBase(f, hf) {
  let y = hf.getHeight(f.x, f.z);
  const r = f.r;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, Math.min(y + 0.3, hf.getHeight(f.x + dx * r, f.z + dz * r)));
  return y;
}

export function buildFountain(f, hf) {
  const B = new Builder();
  const y = fountainBase(f, hf);
  const { x, z } = f;
  const R = FOUNTAIN.basinR, rim = FOUNTAIN.rimH;
  // octagonal basin: wall, rim, water
  const oct = (r) => { const p = []; for (let i = 0; i < 8; i++) { const t = (i + 0.5) * Math.PI / 4; p.push([x + r * Math.cos(t), z + r * Math.sin(t)]); } return p; };
  const o0 = oct(R), o1 = oct(R - 0.28), oRim = oct(R + 0.06);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    B.quad([o0[i][0], y - 0.6, o0[i][1]], [o0[j][0], y - 0.6, o0[j][1]], [o0[j][0], y + rim - 0.12, o0[j][1]], [o0[i][0], y + rim - 0.12, o0[i][1]], rgb(J.basin, i % 2 ? 1 : 0.94));
    // rim slab (slightly proud)
    B.hexa([[oRim[i][0], y + rim - 0.12, oRim[i][1]], [oRim[j][0], y + rim - 0.12, oRim[j][1]], [o1[j][0], y + rim - 0.12, o1[j][1]], [o1[i][0], y + rim - 0.12, o1[i][1]],
      [oRim[i][0], y + rim, oRim[i][1]], [oRim[j][0], y + rim, oRim[j][1]], [o1[j][0], y + rim, o1[j][1]], [o1[i][0], y + rim, o1[i][1]]], rgb(J.basin, 1.08));
    // inner wall to the water
    B.quad([o1[i][0], y + rim - 0.2, o1[i][1]], [o1[j][0], y + rim - 0.2, o1[j][1]], [o1[j][0], y + rim, o1[j][1]], [o1[i][0], y + rim, o1[i][1]], rgb(J.basinD));
    B.tri([x, y + rim - 0.2, z], [o1[j][0], y + rim - 0.2, o1[j][1]], [o1[i][0], y + rim - 0.2, o1[i][1]], rgb(J.water));
  }
  // square pedestal with spouts (encloses the props layer's generic column)
  const P = FOUNTAIN.pedestal;
  obox(B, x, z, y, y + 0.35, P + 0.1, P + 0.1, Math.PI / 4, rgb(J.basinD));
  obox(B, x, z, y + 0.35, y + 2.3, P, P, Math.PI / 4, rgb(J.column));
  obox(B, x, z, y + 2.3, y + 2.5, P + 0.1, P + 0.1, Math.PI / 4, rgb(J.basinD));
  for (let i = 0; i < 4; i++) {
    const t = Math.PI / 4 + (i * Math.PI) / 2, cx = x + Math.cos(t) * (P + 0.05), cz = z + Math.sin(t) * (P + 0.05);
    obox(B, cx + Math.cos(t) * 0.2, cz + Math.sin(t) * 0.2, y + 1.15, y + 1.22, 0.25, 0.03, t, rgb(J.gold)); // spout
    // water jet arcs (thin pale strips)
    const sx = cx + Math.cos(t) * 0.45, sz = cz + Math.sin(t) * 0.45;
    obox(B, sx + Math.cos(t) * 0.15, sz + Math.sin(t) * 0.15, y + rim - 0.2, y + 1.15, 0.03, 0.03, t, rgb('#cfe6ee'), { glow: 0.15 });
  }
  // column: base, shaft, capital
  const c0 = y + 2.5, c1 = y + FOUNTAIN.columnTop;
  cyl(B, x, z, c0, c0 + 0.25, 0.42, 0.36, 10, rgb(J.column));
  cyl(B, x, z, c0 + 0.25, c1 - 0.35, 0.3, 0.26, 10, rgb(J.column, 1.04));
  cyl(B, x, z, c1 - 0.35, c1 - 0.15, 0.27, 0.42, 10, rgb(J.gold, 0.85));
  obox(B, x, z, c1 - 0.15, c1, 0.46, 0.46, 0.0, rgb(J.basin));
  // Justice: painted statue facing south-west (towards the square)
  const h = -0.65; // heading of her front (radians clockwise from north); dir = (sin h, −cos h)
  const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
  const S = (a, b, yy) => [x + rx * a + fx * b, yy, z + rz * a + fz * b];
  const base = c1;
  // robe (red), flaring skirt
  const skirt = (y0, y1, r0, r1, col) => {
    const seg = 8;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      B.quad(S(Math.cos(a) * r0, Math.sin(a) * r0 * 0.8, y0), S(Math.cos(b) * r0, Math.sin(b) * r0 * 0.8, y0), S(Math.cos(b) * r1, Math.sin(b) * r1 * 0.8, y1), S(Math.cos(a) * r1, Math.sin(a) * r1 * 0.8, y1), col);
    }
  };
  skirt(base, base + 0.9, 0.34, 0.24, rgb(J.red));
  skirt(base + 0.9, base + 1.35, 0.24, 0.2, rgb(J.red, 0.92));
  // blue mantle over the shoulders and back
  skirt(base + 0.35, base + 1.38, 0.36, 0.25, rgb(J.blue));
  // gold belt
  skirt(base + 0.88, base + 0.95, 0.245, 0.245, rgb(J.gold));
  // head + crown
  const hc = S(0, 0.02, base + 1.52);
  cyl(B, hc[0], hc[2], base + 1.38, base + 1.44, 0.07, 0.07, 6, rgb(J.skin));
  cyl(B, hc[0], hc[2], base + 1.44, base + 1.62, 0.11, 0.1, 8, rgb(J.skin));
  cyl(B, hc[0], hc[2], base + 1.62, base + 1.7, 0.1, 0.03, 8, rgb('#5a3a22'));
  cyl(B, hc[0], hc[2], base + 1.6, base + 1.7, 0.115, 0.12, 8, rgb(J.gold), { cap: false });
  // right arm raised with the sword (blade up), left arm holding the scales
  const arm = (a0, b0, y0, a1, b1, y1, r, col) => {
    const p = S(a0, b0, y0), q = S(a1, b1, y1);
    const dx = q[0] - p[0], dz = q[2] - p[2], dy = q[1] - p[1];
    const hd = Math.atan2(dz, dx);
    // a thin box from p to q
    const L = Math.hypot(dx, dy, dz);
    const ux = dx / L, uy = dy / L, uz = dz / L;
    const sx = -Math.sin(hd) * r, sz = Math.cos(hd) * r;
    const v = (pt, s1, s2) => [pt[0] + sx * s1, pt[1] + r * s2, pt[2] + sz * s1];
    void ux; void uy; void uz;
    B.hexa([v(p, -1, -1), v(p, 1, -1), v(q, 1, -1), v(q, -1, -1), v(p, -1, 1), v(p, 1, 1), v(q, 1, 1), v(q, -1, 1)], col, { bottom: true });
  };
  arm(0.24, 0, base + 1.3, 0.38, 0.1, base + 1.05, 0.055, rgb(J.red, 0.9));   // right upper arm, down-out
  arm(0.38, 0.1, base + 1.05, 0.4, 0.3, base + 1.12, 0.05, rgb(J.skin));       // forearm forward
  arm(0.4, 0.3, base + 1.08, 0.4, 0.34, base + 1.95, 0.025, rgb('#d9dde0'));   // sword blade, up
  arm(0.32, 0.3, base + 1.12, 0.48, 0.3, base + 1.12, 0.03, rgb(J.gold));      // cross-guard
  arm(-0.24, 0, base + 1.3, -0.4, 0.05, base + 1.32, 0.055, rgb(J.blue));      // left arm out
  arm(-0.4, 0.05, base + 1.32, -0.55, 0.12, base + 1.45, 0.045, rgb(J.skin));  // raised forearm
  // scales: beam + two pans on chains
  const sc = S(-0.58, 0.12, base + 1.5);
  obox(B, sc[0], sc[2], base + 1.48, base + 1.52, 0.24, 0.015, -h, rgb(J.gold));
  for (const s of [-1, 1]) {
    const pc = S(-0.58 + s * 0.22, 0.12, 0);
    obox(B, pc[0], pc[2], base + 1.22, base + 1.48, 0.006, 0.006, 0, rgb(J.dark));
    cyl(B, pc[0], pc[2], base + 1.18, base + 1.23, 0.04, 0.09, 8, rgb(J.gold));
  }
  return { builder: B, y };
}
