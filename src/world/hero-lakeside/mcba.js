// MCBA — Musée cantonal des Beaux-Arts (Barozzi Veiga, 2019), Plateforme 10, west of Lausanne station, and the
// surviving gable of the 1911 locomotive hall on its trackside. Node-safe. Owner: hero-lakeside agent.
// After the Commons photos (reports/fix-w11/mcba/ref/), swissBUILDINGS3D id 1216 (LOD2: one flat roof at 469.1 m over
// a 145.6 × 20.6 m box) and OSM ways 421614066 (museum, 22.1 m) and 44180511 (the hall fragment: 16 m, gabled, tiled,
// ridge across). Local plan frame: origin at the museum's south-west corner, a east along the tracks (19° from +x),
// b towards the tracks (south); the plaza façade is at b = bN.
//   - one closed volume in long-format pale grey brick; the plaza (north) façade is a dense rhythm of full-height brick
//     fins (real relief, 0.85 m deep) with a few tall bays glazed between them, the fair-faced concrete entrance box in
//     the middle (fins continue above it) and a tall door slot at the east corner,
//   - blind trackside (south) wall on a concrete plinth; blind gables, the east one carrying the incised outline of
//     the old locomotive hall; flat roof behind the parapet with long roof-light strips,
//   - the 1911 hall gable against the south wall: ashlar walls, tiled saddle roof, the big round-arched window.
import earcut from 'earcut';
import { hex, mul, rnd, localFrame } from './kit.js';

const C = {
  brick: hex('#a19c90'), finA: hex('#a7a296'), finB: hex('#9b9689'), farN: hex('#8e897e'), bay: hex('#7d786d'),
  concrete: hex('#a5a196'), soffit: hex('#8f8c85'), groove: hex('#7f7c75'),
  glass: hex('#7a868b'), frame: hex('#3a3c3e'), dark: hex('#151617'),
  roof: hex('#7d7a73'), skylight: hex('#7a868b'),
  hall: hex('#b4ab98'), hallTrim: hex('#a09784'), tiles: hex('#5e4c42'),
};
/** Measured plan (local metres) and heights (m a.s.l.). */
export const MCBA = {
  a0: 0.3, a1: 145.9, bN: -20.4, bS: 0.2, top: 469.1, roof: 467.5,
  /** roof terrace sunk into the west end (laser 2025): 19.4 × 17.8 m, floor 2.5 m under the roof */
  well: { a0: 4.9, a1: 24.3, b0: -19.4, b1: -1.6, y: 464.95 },
  fin: { pitch: 1.5, w: 0.4, d: 1.0, edge: 1.4 },
  entrance: { a0: 63.6, a1: 76.4, out: 4.2, h: 8.6, side: 1.7, hole: 6.9 },
  door: { a0: 141.4, a1: 143.8, h: 7.6, d: 1.4 },
  /** glazed bays between the fins: a-range, heights above the plaza */
  windows: [[98.5, 129.5, 0.35, 4.7], [98.5, 129.5, 6.3, 10.7], [17.5, 32.5, 0.35, 4.7], [86, 92, 13.5, 18.2]],
  hall: { a0: 79.3, a1: 100.2, b1: 9.1, eave: 457.0, ridge: 463.0, over: 0.45 },
  /** the old hall's outline on the east gable: (u from the south corner, height above ground) */
  outline: [[9.0, 0], [9.0, 8.0], [13.1, 9.6], [13.1, 10.5], [14.8, 10.5], [14.8, 9.6], [18.8, 8.0], [18.8, 0.6]],
};

export function buildMcba(kit, site, lod, ground) {
  const near = lod === 'near';
  const M = MCBA;
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
  const fac = (a0, b0, a1, b1, na, nb) => kit.frame(LF.W(a0, b0), LF.W(a1, b1), LF.D(na, nb), 0);
  const gAt = (a, b) => { const p = LF.W(a, b); return ground(p[0], p[1]); };
  const along = (a0, a1, b) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i <= 12; i++) { const g = gAt(a0 + ((a1 - a0) * i) / 12, b); lo = Math.min(lo, g); hi = Math.max(hi, g); } return { lo, hi }; };
  const gN = along(M.a0, M.a1, M.bN - 2), gS = along(M.a0, M.a1, M.bS + 1.5);
  const base = Math.min(gN.lo, gS.lo) - 1.2;
  const L = M.a1 - M.a0, D = M.bS - M.bN;
  const smooth = (fn) => { const s = kit.uvConst; kit.uvConst = [0.37, 0.61]; fn(); kit.uvConst = s; };

  // ---- plaza (north) façade: back wall, glazed bays, fins
  const Fn = fac(M.a0, M.bN, M.a1, M.bN, 0, -1);
  const E = M.entrance, gE = gAt((E.a0 + E.a1) / 2, M.bN - E.out);
  const nFin = Math.floor((L - 2 * M.fin.edge) / M.fin.pitch);
  const fu0 = (L - nFin * M.fin.pitch) / 2; // fin centres at fu0 + i·pitch, i = 0..nFin
  const finU = (i) => fu0 + i * M.fin.pitch;
  const holes = [];
  if (near) {
    for (const [wa0, wa1, y0, y1] of M.windows) {
      for (let i = 0; i < nFin; i++) {
        const u0 = finU(i) + M.fin.w / 2, u1 = finU(i + 1) - M.fin.w / 2, uc = (u0 + u1) / 2 + M.a0;
        if (uc < wa0 || uc > wa1) continue;
        const g = gAt(uc, M.bN - 1);
        holes.push({ u0, u1, y0: g + y0, y1: g + y1 });
      }
    }
    holes.push({ u0: M.door.a0 - M.a0, u1: M.door.a1 - M.a0, y0: base, y1: gAt(M.door.a0, M.bN - 1) + M.door.h });
  }
  Fn.wall('brick', 0, L, base, M.top, holes, near ? C.bay : C.farN); // the bays lie in the fins' shade
  if (near) {
    for (const h of holes) {
      const door = h.u1 - h.u0 > 2;
      const d = door ? M.door.d : 0.3;
      const hy = door ? { ...h, y0: h.y1 - M.door.h } : h;
      smooth(() => Fn.reveal('marble', hy, d, C.soffit, !door, true));
      if (door) { Fn.rect('glass', h.u0, h.u1, hy.y0, h.y1, -d, C.dark); continue; }
      Fn.rect('glass', h.u0, h.u1, h.y0, h.y1, -d, C.glass);
      const mid = h.y1 - h.y0 > 3 ? (h.y0 + h.y1) / 2 + 0.6 : null;
      for (const y of [h.y0, h.y1, ...(mid ? [mid] : [])]) Fn.box('metal', h.u0, h.u1, y - 0.05, y + 0.05, -d, -d + 0.06, C.frame, false, false);
      Fn.box('metal', (h.u0 + h.u1) / 2 - 0.03, (h.u0 + h.u1) / 2 + 0.03, h.y0, h.y1, -d, -d + 0.06, C.frame, false, false);
    }
    // the fins: full height, a little tone per fin; above the entrance box only; none across the east door
    for (let i = 0; i <= nFin; i++) {
      const u = finU(i), a = u + M.a0;
      if (a > M.door.a0 - 0.4 && a < M.door.a1 + 0.4) continue;
      const overBox = a > E.a0 - 0.3 && a < E.a1 + 0.3;
      const y0 = overBox ? gE + E.h : gAt(a, M.bN - 1) - 0.4;
      Fn.box('brick', u - M.fin.w / 2, u + M.fin.w / 2, y0, M.top, 0, M.fin.d, rnd(i, 3) < 0.5 ? C.finA : C.finB, false, false);
      // cast-concrete foot of the fin (photos: about 1.1 m)
      if (!overBox) smooth(() => Fn.box('marble', u - M.fin.w / 2 - 0.01, u + M.fin.w / 2 + 0.01, y0, y0 + 1.5, 0, M.fin.d + 0.01, C.concrete, false, false));
    }
  } else {
    // far: the fins' front faces only (the striped plaza façade still reads from Montbenon)
    for (let i = 0; i <= nFin; i++) {
      const a = finU(i) + M.a0;
      const y0 = a > E.a0 - 0.3 && a < E.a1 + 0.3 ? gE + E.h : gAt(a, M.bN - 1) - 0.4;
      Fn.rect('brick', finU(i) - M.fin.w / 2, finU(i) + M.fin.w / 2, y0, M.top, M.fin.d, C.finA);
    }
  }

  // ---- entrance box (fair-faced concrete), its passage and the glazed doors at the back
  {
    const W = E.a1 - E.a0, top = gE + E.h;
    const Fx = fac(E.a0, M.bN - E.out, E.a1, M.bN - E.out, 0, -1);
    const hole = { u0: E.side, u1: W - E.side, y0: base - 1, y1: gE + E.hole };
    smooth(() => {
      Fx.wall('marble', 0, W, base, top, near ? [hole] : [], C.concrete);
      if (near) Fx.reveal('marble', { ...hole, y0: gE }, E.out, C.soffit, false, true);
      fac(E.a0, M.bN, E.a0, M.bN - E.out, -1, 0).wall('marble', 0, E.out, base, top, [], C.concrete);
      fac(E.a1, M.bN - E.out, E.a1, M.bN, 1, 0).wall('marble', 0, E.out, base, top, [], C.concrete);
      kit.flat('marble', [[E.a0, M.bN], [E.a1, M.bN], [E.a1, M.bN - E.out], [E.a0, M.bN - E.out]].map(([a, b]) => LF.W(a, b)), top, C.concrete);
    });
    if (near) {
      const u0 = E.a0 - M.a0 + E.side, u1 = E.a1 - M.a0 - E.side;
      Fn.rect('glass', u0, u1, gE, gE + E.hole, 0.03, C.glass);
      for (let k = 0; k <= 6; k++) { const u = u0 + ((u1 - u0) * k) / 6; Fn.box('metal', u - 0.05, u + 0.05, gE, gE + E.hole, 0.03, 0.1, C.frame, false, false); }
      Fn.box('metal', u0, u1, gE + 3.0, gE + 3.12, 0.03, 0.1, C.frame, false, false);
    }
  }

  // ---- trackside (south) wall on its concrete plinth, the two gables
  const Fs = fac(M.a1, M.bS, M.a0, M.bS, 0, 1);
  const plinth = gS.hi + 0.55;
  Fs.wall('brick', 0, L, plinth, M.top, [], C.brick);
  smooth(() => Fs.wall('marble', 0, L, base, plinth, [], C.concrete));
  const Fe = fac(M.a1, M.bS, M.a1, M.bN, 1, 0);
  const Fw = fac(M.a0, M.bN, M.a0, M.bS, -1, 0);
  Fe.wall('brick', 0, D, base, M.top, [], C.brick);
  Fw.wall('brick', 0, D, base, M.top, [], C.brick);
  if (near) {
    // the incised outline of the old locomotive hall on the east gable
    const gG = gAt(M.a1 + 1, (M.bS + M.bN) / 2);
    const o = M.outline;
    for (let i = 0; i + 1 < o.length; i++) {
      const [u0, y0] = o[i], [u1, y1] = o[i + 1];
      const l = Math.hypot(u1 - u0, y1 - y0), nu = (-(y1 - y0) / l) * 0.06, ny = ((u1 - u0) / l) * 0.06;
      smooth(() => Fe.poly('marble', [[u0 - nu, gG + y0 - ny, 0.015], [u1 - nu, gG + y1 - ny, 0.015], [u1 + nu, gG + y1 + ny, 0.015], [u0 + nu, gG + y0 + ny, 0.015]], C.groove));
    }
  }

  // ---- flat roof behind the parapet, coping, roof-light strips
  smooth(() => {
    const w = M.well, flat = (a0, b0, a1, b1, y) => kit.flat('marble', [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => LF.W(a, b)), y, C.roof);
    flat(M.a0, M.bN, M.a1, w.b0, M.roof); flat(M.a0, w.b1, M.a1, M.bS, M.roof); flat(M.a0, w.b0, w.a0, w.b1, M.roof); flat(w.a1, w.b0, M.a1, w.b1, M.roof);
    flat(w.a0, w.b0, w.a1, w.b1, w.y);
    for (const [a0, b0, a1, b1, na, nb] of [[w.a1, w.b0, w.a0, w.b0, 0, 1], [w.a0, w.b1, w.a1, w.b1, 0, -1], [w.a0, w.b0, w.a0, w.b1, 1, 0], [w.a1, w.b1, w.a1, w.b0, -1, 0]]) fac(a0, b0, a1, b1, na, nb).wall('marble', 0, Math.hypot(a1 - a0, b1 - b0), w.y, M.roof, [], C.concrete);
    const cope = [[M.a0, M.bN, M.a1, M.bN], [M.a1, M.bN, M.a1, M.bS], [M.a1, M.bS, M.a0, M.bS], [M.a0, M.bS, M.a0, M.bN]];
    if (near) for (const [a0, b0, a1, b1] of cope) kit.beam('marble', LF.W(a0, b0), LF.W(a1, b1), 0.32, M.top - 0.05, M.top + 0.06, C.concrete, false);
  });
  if (near) for (const b of [-5.6, -10.2, -14.8]) kit.beam('glass', LF.W(M.well.a1 + 2, b), LF.W(L - 6, b), 1.8, M.roof, M.roof + 0.3, C.skylight, false);

  // ---- the 1911 locomotive hall gable on the trackside
  buildHall(kit, M.hall, LF, fac, gAt, base, near);
}

function buildHall(kit, H, LF, fac, gAt, base, near) {
  const w = H.a1 - H.a0, cu = w / 2;
  const g = gAt((H.a0 + H.a1) / 2, H.b1 + 1);
  const depth = H.b1 - MCBA.bS;
  // side walls (ashlar), two tall windows each
  const sideHoles = near ? [{ u0: 1.6, u1: 3.6, y0: g + 0.9, y1: g + 4.6 }, { u0: 5.0, u1: 7.0, y0: g + 0.9, y1: g + 4.6 }] : [];
  const sides = [fac(H.a0, H.b1, H.a0, MCBA.bS, -1, 0), fac(H.a1, H.b1, H.a1, MCBA.bS, 1, 0)];
  for (const F of sides) {
    F.wall('ashlar', 0, depth, base, H.eave, sideHoles, C.hall);
    for (const h of sideHoles) {
      F.reveal('ashlar', h, 0.35, C.hallTrim);
      F.rect('glass', h.u0, h.u1, h.y0, h.y1, -0.35, C.glass);
      F.box('metal', h.u0, h.u1, (h.y0 + h.y1) / 2 - 0.04, (h.y0 + h.y1) / 2 + 0.04, -0.35, -0.3, C.frame, false, false);
    }
    if (near) F.box('ashlar', -0.2, depth, H.eave - 0.45, H.eave, 0, 0.22, C.hallTrim); // cornice
  }
  // the trackside gable with the round-arched window (earcut: outline minus the arch)
  const Fg = fac(H.a0, H.b1, H.a1, H.b1, 0, 1);
  const R = 5.2, spring = g + 6.4, sill = g + 1.2, seg = 16;
  const arch = [[cu - R, sill], [cu + R, sill]];
  for (let k = 0; k <= seg; k++) { const t = (k / seg) * Math.PI; arch.push([cu + R * Math.cos(t), spring + R * Math.sin(t)]); }
  const outer = [[0, base], [w, base], [w, H.eave], [cu, H.ridge], [0, H.eave]];
  {
    const pts = near ? [...outer, ...arch] : outer;
    const idx = earcut(pts.flat(), near ? [outer.length] : null);
    for (let i = 0; i < idx.length; i += 3) Fg.tri('ashlar', [...pts[idx[i]], 0], [...pts[idx[i + 1]], 0], [...pts[idx[i + 2]], 0], C.hall);
  }
  if (near) {
    const dR = 0.45;
    // reveal around the arch, glazing, glazing bars, a stone archivolt
    for (let i = 0; i < arch.length; i++) {
      const p = arch[i], q = arch[(i + 1) % arch.length];
      Fg.poly('ashlar', [[p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], -dR], [p[0], p[1], -dR]], C.hallTrim);
    }
    const gl = earcut(arch.flat());
    for (let i = 0; i < gl.length; i += 3) Fg.tri('glass', [...arch[gl[i]], -dR], [...arch[gl[i + 1]], -dR], [...arch[gl[i + 2]], -dR], C.glass);
    for (let k = 1; k < 6; k++) {
      const u = cu - R + (2 * R * k) / 6, top = spring + Math.sqrt(Math.max(0, R * R - (u - cu) ** 2));
      Fg.box('metal', u - 0.06, u + 0.06, sill, top, -dR, -dR + 0.08, C.frame, false, false);
    }
    for (const y of [g + 3.8, spring]) Fg.box('metal', cu - R, cu + R, y - 0.06, y + 0.06, -dR, -dR + 0.08, C.frame, false, false);
    for (let k = 0; k < seg; k++) {
      const t0 = (k / seg) * Math.PI, t1 = ((k + 1) / seg) * Math.PI, r0 = R, r1 = R + 0.55;
      const P = (r, t) => [cu + r * Math.cos(t), spring + r * Math.sin(t)];
      const a = P(r0, t0), b = P(r1, t0), c = P(r1, t1), d = P(r0, t1);
      Fg.poly('ashlar', [[...a, 0.12], [...b, 0.12], [...c, 0.12], [...d, 0.12]], C.hallTrim);
      Fg.poly('ashlar', [[...b, 0], [...b, 0.12], [...c, 0.12], [...c, 0]], C.hallTrim);
    }
    Fg.box('ashlar', cu - R - 0.3, cu + R + 0.3, sill - 0.25, sill, 0, 0.18, C.hallTrim); // sill
    Fg.box('ashlar', 0, w, base, g + 0.7, 0, 0.12, mul(C.hallTrim, 0.92), false, false); // plinth
  }
  // saddle roof, ridge across (towards the tracks), eaves along the side walls
  const o = H.over, b0 = MCBA.bS, b1 = H.b1 + o;
  const eaveY = H.eave - o * ((H.ridge - H.eave) / cu);
  const P = (a, b, y) => { const p = LF.W(a, b); return [p[0], y, p[1]]; };
  for (const [ae, sgn] of [[H.a0 - o, 1], [H.a1 + o, -1]]) {
    const ar = H.a0 + cu;
    const up = LF.D(-sgn, 0);
    kit.quad('slate', P(ae, b0, eaveY), P(ar, b0, H.ridge), P(ar, b1, H.ridge), P(ae, b1, eaveY), C.tiles, [up[0] * 0.5, 1, up[1] * 0.5]);
    const s = LF.D(0, 1);
    if (near) kit.quad('slate', P(ae, b1, eaveY), P(ar, b1, H.ridge), P(ar, b1, H.ridge - 0.25), P(ae, b1, eaveY - 0.25), mul(C.tiles, 0.8), [s[0], 0, s[1]]);
  }
}

/** Collider shapes the generic footprint lacks: the fin zone, the entrance box's two walls. → [{ id, ring, yMin, yMax }] */
export function mcbaColliders(site, ground) {
  const M = MCBA, E = M.entrance;
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
  const rect = (a0, b0, a1, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].flatMap(([a, b]) => LF.W(a, b));
  const g = (() => { const p = LF.W((E.a0 + E.a1) / 2, M.bN - E.out); return ground(p[0], p[1]); })();
  return [
    { id: 'body', ring: rect(M.a0, M.bN - M.fin.d, M.a1, M.bS), yMin: g - 6, yMax: M.top },
    { id: 'entrance-w', ring: rect(E.a0, M.bN - E.out, E.a0 + E.side, M.bN), yMin: g - 2, yMax: g + E.h },
    { id: 'entrance-e', ring: rect(E.a1 - E.side, M.bN - E.out, E.a1, M.bN), yMin: g - 2, yMax: g + E.h },
    { id: 'entrance-roof', ring: rect(E.a0, M.bN - E.out, E.a1, M.bN), yMin: g + E.hole, yMax: g + E.h },
  ];
}
