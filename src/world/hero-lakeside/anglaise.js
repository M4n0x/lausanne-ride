// Église Anglaise — Christ Church Lausanne (Anglican, Gothic Revival, 1878), Avenue de l'Église-Anglaise 1.
// Node-safe. Owner: hero-lakeside agent. After the Commons photos (reports/hero-lakeside/ref/) and swissBUILDINGS3D
// (id 1760: nave ridge 440.4 m, eaves 433.1 m at 55°, lean-to aisles, cross gables with ridge 435.1 m, a slender
// flèche to 451.1 m over the crossing). Local plan frame: a along the nave (ESE), b across (b = 0 north side).
//   - grey-beige rock-faced ashlar, paler smooth dressings: plinth, window surrounds, copings, buttress set-offs,
//     corbelled eaves courses; dark blue-grey slate roofs with zinc ridges and gutters,
//   - west front: three-light traceried window over the pointed door, lancets in the aisle ends, two buttresses,
//   - aisles with paired lancets between buttresses, the clerestory band and corbel table under the nave eaves,
//   - cross gables (north and south) with three-light windows, the south one over the porch door,
//   - a tall east bay with two-light windows and the east gable with a four-light window with a roundel; a low vestry,
//   - the slate-hung flèche: square base, open octagonal belfry with gablets, octagonal spire and cross.
import { hex, mix, localFrame } from './kit.js';
import { archHole, archOpening, buttress } from './gothic.js';

const C = {
  wall: hex('#a8a292'), wall2: hex('#9d9787'), dress: hex('#bcb7a9'), plinth: hex('#8b877c'),
  slate: hex('#5b5f68'), zinc: hex('#9ba1a4'), glass: hex('#4c5358'), door: hex('#6a3a1d'), step: hex('#8b8a85'),
  came: hex('#0b0b0b'),
};
/** Measured plan (local metres) and heights (m a.s.l.). */
export const ANG = {
  base: 423.9, floorW: 425.9, floorS: 424.9,
  bN: 2.2, bS: 12.4, bC: 7.3, eave: 433.1, ridge: 440.4,
  aisleN: -0.3, aisleS: 14.9, aisleTop: 430.3, aisleRoof: 432.0, aisleEnd: 24.5,
  crossA0: 24.5, crossA1: 28.4, crossN: -1.6, crossS: 16.9, crossEave: 431.2, crossRidge: 435.1,
  eastA: 30.5, vestA: 32.2, vestB0: 4.2, vestB1: 10.1, vestTop: 428.8,
  fleche: { a: 22.4, base: 437.2, bel: 442.0, spire: 444.1, apex: 450.5, top: 451.1 },
};

/** Plan outline of the church (local a, b), anticlockwise from the west-north corner. */
export function anglaisePlan() {
  const A = ANG;
  return [[0, A.aisleN], [A.crossA0, A.aisleN], [A.crossA0, A.crossN], [A.crossA1, A.crossN], [A.crossA1, A.bN], [A.eastA, A.bN],
    [A.eastA, A.vestB0], [A.vestA, A.vestB0], [A.vestA, A.vestB1], [A.eastA, A.vestB1], [A.eastA, A.bS], [A.crossA1, A.bS],
    [A.crossA1, A.crossS], [A.crossA0, A.crossS], [A.crossA0, A.aisleS], [0, A.aisleS]];
}

/** Buttresses deeper than 0.6 m (local [a0, b0, a1, b1] boxes) for the colliders. */
export function anglaiseButtresses() {
  const A = ANG;
  return [
    [-0.8, A.bN - 0.3, 0, A.bN + 0.3], [-0.8, A.bS - 0.3, 0, A.bS + 0.3],
    [A.eastA, A.bN, A.eastA + 0.9, A.bN + 0.7], [A.eastA, A.bS - 0.7, A.eastA + 0.9, A.bS],
    [A.crossA0 + 0.05, A.crossN - 0.7, A.crossA0 + 0.55, A.crossN], [A.crossA1 - 0.55, A.crossN - 0.7, A.crossA1 - 0.05, A.crossN],
    [A.crossA0 + 0.05, A.crossS, A.crossA0 + 0.55, A.crossS + 0.7], [A.crossA1 - 0.55, A.crossS, A.crossA1 - 0.05, A.crossS + 0.7],
  ];
}

export function buildAnglaise(kit, site, lod) {
  const near = lod === 'near';
  const A = ANG;
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
  const fac = (a0, b0, a1, b1, na, nb) => kit.frame(LF.W(a0, b0), LF.W(a1, b1), LF.D(na, nb), 0);
  const W3 = (a, b, y) => { const p = LF.W(a, b); return [p[0], y, p[1]]; };
  const S = 'ashlar';
  const wallUV = 1.35, dressUV = 0.3;
  const cols = { wall: C.wall, dress: C.dress, glass: C.glass, door: C.door, came: C.came };
  const mats = { stone: S, glass: 'glass', door: 'ashlar' };

  /** a wall with pointed openings, its dressings, an optional gable outline */
  const wallWith = (F, u1, yTop, opens, wcol, outline = null, yBot = A.base) => {
    kit.uvScale = wallUV;
    F.wall(S, 0, u1, yBot, yTop, near ? opens.map(archHole) : [], wcol, 0, outline);
    if (near) {
      for (const o of opens) {
        kit.uvScale = dressUV;
        archOpening(kit, F, o, { ...cols, wall: wcol }, mats, true);
      }
    } else {
      for (const o of opens) {
        const h = archHole(o);
        kit.uvScale = 1;
        F.rect('glass', h.u0, h.u1, h.y0, o.ys + (h.y1 - o.ys) * 0.6, 0.03, o.door ? C.door : C.glass);
        F.tri('glass', [h.u0, o.ys + (h.y1 - o.ys) * 0.6, 0.03], [h.u1, o.ys + (h.y1 - o.ys) * 0.6, 0.03], [(h.u0 + h.u1) / 2, h.y1, 0.03], o.door ? C.door : C.glass);
      }
    }
    kit.uvScale = 1;
  };
  const gable = (w, yE, yR) => ({ ys: [yE], lo: (y) => (y <= yE ? 0 : ((y - yE) / (yR - yE)) * (w / 2)), hi: (y) => (y <= yE ? w : w - ((y - yE) / (yR - yE)) * (w / 2)) });
  const band = (F, u0, u1, y0, y1, p, col = C.dress) => { if (!near) return; kit.uvScale = dressUV; F.box(S, u0, u1, y0, y1, 0, p, col); kit.uvScale = 1; };
  const corbels = (F, u0, u1, y, { tucked = false, col = C.dress } = {}) => { // tucked: close above a roof and under the eaves, their sides are never seen
    if (!near) return;
    kit.uvScale = dressUV;
    F.box(S, u0, u1, y - 0.16, y, 0, 0.24, col);
    for (let u = u0 + 0.2; u < u1 - 0.1; u += 0.55) {
      if (!tucked) { F.box(S, u, u + 0.16, y - 0.42, y - 0.16, 0, 0.16, col, false, true, false); continue; }
      F.rect(S, u, u + 0.16, y - 0.42, y - 0.16, 0.16, col);
      kit.quad(S, F.P(u, y - 0.42), F.P(u + 0.16, y - 0.42), F.P(u + 0.16, y - 0.42, 0.16), F.P(u, y - 0.42, 0.16), col, [0, -1, 0]);
    }
    kit.uvScale = 1;
  };
  const plinth = (F, u0, u1) => band(F, u0, u1, A.base, A.floorS + 0.9, 0.08, C.plinth);
  const lancetPair = (u, sill, ys, w = 1.05) => ({ u0: u - w / 2, u1: u + w / 2, y0: sill, ys, k: 0.72, lights: 2, depth: 0.28, frame: 0.15 });

  // ---- west front (a = 0), b from 14.9 (u = 0) to -0.3 (u = 15.2)
  {
    const w = A.aisleS - A.aisleN;
    const F = fac(0, A.aisleS, 0, A.aisleN, -1, 0);
    const bTo = (b) => A.aisleS - b;
    const ol = {
      ys: [A.aisleTop, A.aisleRoof, A.eave],
      lo: (y) => {
        if (y <= A.aisleTop) return 0;
        if (y <= A.aisleRoof) return ((y - A.aisleTop) / (A.aisleRoof - A.aisleTop)) * bTo(A.bS) * 1;
        if (y <= A.eave) return bTo(A.bS);
        return bTo(A.bS) + ((y - A.eave) / (A.ridge - A.eave)) * ((A.bS - A.bN) / 2);
      },
      hi: (y) => w - ol.lo(y),
    };
    const opens = [
      { u0: w / 2 - 0.8, u1: w / 2 + 0.8, y0: A.floorW, ys: 427.7, k: 0.62, door: true, depth: 0.45, frame: 0.22 },
      { u0: w / 2 - 1.5, u1: w / 2 + 1.5, y0: 429.4, ys: 433.9, k: 0.74, lights: 3, depth: 0.32, frame: 0.2 },
      { u0: bTo(A.bS) / 2 - 0.26, u1: bTo(A.bS) / 2 + 0.26, y0: 427.3, ys: 429.0, k: 0.9, depth: 0.25 },
      { u0: w - bTo(A.bS) / 2 - 0.26, u1: w - bTo(A.bS) / 2 + 0.26, y0: 427.3, ys: 429.0, k: 0.9, depth: 0.25 },
    ];
    wallWith(F, w, A.ridge, opens, C.wall, ol);
    plinth(F, 0, w);
    if (near) {
      kit.uvScale = wallUV;
      buttress(kit, F, S, bTo(A.bS), 0.6, 0.8, A.base, 432.6, C.wall2, near);
      buttress(kit, F, S, bTo(A.bN), 0.6, 0.8, A.base, 432.6, C.wall2, near);
      buttress(kit, F, S, 0.25, 0.5, 0.5, A.base, 429.6, C.wall2, near);
      buttress(kit, F, S, w - 0.25, 0.5, 0.5, A.base, 429.6, C.wall2, near);
      kit.uvScale = 1;
      // door steps
      kit.uvScale = 1; F.box('granite', w / 2 - 1.3, w / 2 + 1.3, A.base, A.floorW, 0, 0.7, C.step);
    }
  }

  // ---- aisle walls (north b = -0.3, south b = 14.9), a 0 → 24.5
  for (const side of ['N', 'S']) {
    const L = A.aisleEnd;
    const F = side === 'N' ? fac(0, A.aisleN, L, A.aisleN, 0, -1) : fac(L, A.aisleS, 0, A.aisleS, 0, 1);
    const uOf = (a) => (side === 'N' ? a : L - a);
    const opens = [2.3, 6.3, 10.3, 14.3, 18.3, 22.2].map((a) => lancetPair(uOf(a), 427.25, 428.75));
    wallWith(F, L, A.aisleTop, opens, C.wall);
    plinth(F, 0, L);
    corbels(F, 0, L, A.aisleTop);
    if (near) {
      kit.uvScale = wallUV;
      for (const a of [4.3, 8.3, 12.3, 16.3, 20.3]) buttress(kit, F, S, uOf(a), 0.45, 0.55, A.base, 429.3, C.wall2, near);
      kit.uvScale = 1;
    }
    // clerestory band above the aisle roof, corbel table under the nave eaves
    const bw = side === 'N' ? A.bN : A.bS;
    const G = side === 'N' ? fac(0, bw, L, bw, 0, -1) : fac(L, bw, 0, bw, 0, 1);
    kit.uvScale = wallUV;
    G.wall(S, 0, L, A.aisleRoof - 0.6, A.eave, [], C.wall);
    kit.uvScale = 1;
    corbels(G, 0, L, A.eave - 0.02, { tucked: true });
  }

  // ---- cross gables (north b = -1.6, south b = 16.9) and their side walls
  {
    const w = A.crossA1 - A.crossA0;
    const Fn = fac(A.crossA0, A.crossN, A.crossA1, A.crossN, 0, -1);
    wallWith(Fn, w, A.crossRidge - 0.2, [{ u0: w / 2 - 1.0, u1: w / 2 + 1.0, y0: 427.8, ys: 430.3, k: 0.8, lights: 3, depth: 0.3, frame: 0.18 }],
      C.wall, gable(w, A.crossEave, A.crossRidge - 0.2));
    plinth(Fn, 0, w);
    const Fs = fac(A.crossA1, A.crossS, A.crossA0, A.crossS, 0, 1);
    wallWith(Fs, w, A.crossRidge - 0.2, [
      { u0: w / 2 - 0.72, u1: w / 2 + 0.72, y0: A.floorS, ys: 427.1, k: 0.68, door: true, depth: 0.5, frame: 0.24 },
      { u0: w / 2 - 0.95, u1: w / 2 + 0.95, y0: 428.6, ys: 430.55, k: 0.8, lights: 3, depth: 0.3, frame: 0.18 },
    ], C.wall, gable(w, A.crossEave, A.crossRidge - 0.2));
    plinth(Fs, 0, w);
    if (near) {
      kit.uvScale = wallUV;
      for (const F of [Fn, Fs]) { buttress(kit, F, S, 0.3, 0.5, 0.7, A.base, 430.2, C.wall2, near); buttress(kit, F, S, w - 0.3, 0.5, 0.7, A.base, 430.2, C.wall2, near); }
      kit.uvScale = 1;
      Fs.box('granite', w / 2 - 1.1, w / 2 + 1.1, A.base, A.floorS - 0.25, 0, 0.95, C.step);
      Fs.box('granite', w / 2 - 1.0, w / 2 + 1.0, A.base, A.floorS, 0, 0.5, C.step);
      // hood over the porch door: a small gabled stone canopy
      kit.uvScale = dressUV;
      Fs.box(S, w / 2 - 1.0, w / 2 + 1.0, 428.05, 428.2, 0, 0.3, C.dress);
      kit.uvScale = 1;
    }
    // side walls (west a = 24.5, east a = 28.4)
    kit.uvScale = wallUV;
    fac(A.crossA0, A.bN, A.crossA0, A.crossN, -1, 0).wall(S, 0, A.bN - A.crossN, A.base, A.crossEave, [], C.wall);
    fac(A.crossA0, A.crossS, A.crossA0, A.bS, -1, 0).wall(S, 0, A.crossS - A.bS, A.base, A.crossEave, [], C.wall);
    fac(A.crossA1, A.crossN, A.crossA1, A.bN, 1, 0).wall(S, 0, A.bN - A.crossN, A.base, A.crossEave, [], C.wall);
    fac(A.crossA1, A.bS, A.crossA1, A.crossS, 1, 0).wall(S, 0, A.crossS - A.bS, A.base, A.crossEave, [], C.wall);
    kit.uvScale = 1;
    corbels(fac(A.crossA0, A.bN, A.crossA0, A.crossN, -1, 0), 0, A.bN - A.crossN, A.crossEave);
    corbels(fac(A.crossA1, A.crossN, A.crossA1, A.bN, 1, 0), 0, A.bN - A.crossN, A.crossEave);
    corbels(fac(A.crossA0, A.crossS, A.crossA0, A.bS, -1, 0), 0, A.crossS - A.bS, A.crossEave);
    corbels(fac(A.crossA1, A.bS, A.crossA1, A.crossS, 1, 0), 0, A.crossS - A.bS, A.crossEave);
  }

  // ---- tall east bay (a 28.4 → 30.5) and the east gable (a = 30.5)
  {
    const L = A.eastA - A.crossA1;
    const Fn = fac(A.crossA1, A.bN, A.eastA, A.bN, 0, -1);
    const Fs = fac(A.eastA, A.bS, A.crossA1, A.bS, 0, 1);
    for (const F of [Fn, Fs]) {
      wallWith(F, L, A.eave, [{ u0: L / 2 - 0.55, u1: L / 2 + 0.55, y0: 428.6, ys: 431.0, k: 0.75, lights: 2, depth: 0.3, frame: 0.16 }], C.wall);
      corbels(F, 0, L, A.eave - 0.02);
    }
    const w = A.bS - A.bN;
    const Fe = fac(A.eastA, A.bN, A.eastA, A.bS, 1, 0);
    wallWith(Fe, w, A.ridge, [{ u0: w / 2 - 1.8, u1: w / 2 + 1.8, y0: 429.3, ys: 434.2, k: 0.7, lights: 4, depth: 0.34, frame: 0.22 }],
      C.wall, gable(w, A.eave, A.ridge));
    plinth(Fe, 0, w);
    if (near) {
      kit.uvScale = wallUV;
      buttress(kit, Fe, S, 0.35, 0.7, 0.9, A.base, 432.4, C.wall2, near);
      buttress(kit, Fe, S, w - 0.35, 0.7, 0.9, A.base, 432.4, C.wall2, near);
      buttress(kit, Fn, S, L - 0.3, 0.5, 0.6, A.base, 431.8, C.wall2, near);
      buttress(kit, Fs, S, 0.3, 0.5, 0.6, A.base, 431.8, C.wall2, near);
      kit.uvScale = 1;
    }
  }

  // ---- vestry (a 30.5 → 32.2, b 4.2 → 10.1), lean-to roof
  {
    const d = A.vestA - A.eastA, w = A.vestB1 - A.vestB0;
    const yLow = A.vestTop - 1.05;
    kit.uvScale = wallUV;
    const Fe = fac(A.vestA, A.vestB0, A.vestA, A.vestB1, 1, 0);
    wallWith(Fe, w, yLow, [{ u0: w / 2 - 0.5, u1: w / 2 + 0.5, y0: 425.7, ys: 426.9, k: 0.7, lights: 2, depth: 0.22 }], C.wall2);
    kit.uvScale = wallUV;
    for (const [F, flip] of [[fac(A.eastA, A.vestB0, A.vestA, A.vestB0, 0, -1), false], [fac(A.vestA, A.vestB1, A.eastA, A.vestB1, 0, 1), true]]) {
      F.wall(S, 0, d, A.base, yLow, [], C.wall2);
      if (!flip) F.tri(S, [0, yLow, 0], [d, yLow, 0], [0, A.vestTop, 0], C.wall2);
      else F.tri(S, [0, yLow, 0], [d, yLow, 0], [d, A.vestTop, 0], C.wall2);
    }
    kit.uvScale = 1;
    kit.quad('slate', W3(A.eastA, A.vestB0 - 0.25, A.vestTop + 0.1), W3(A.vestA + 0.3, A.vestB0 - 0.25, yLow - 0.1), W3(A.vestA + 0.3, A.vestB1 + 0.25, yLow - 0.1), W3(A.eastA, A.vestB1 + 0.25, A.vestTop + 0.1), C.slate, [0, 1, 0]);
  }

  // ---- roofs
  const k = (A.ridge - A.eave) / (A.bC - A.bN); // nave roof rise per metre
  const ovh = 0.4;
  const yE = A.eave - ovh * k;
  const roof = (a0, a1, bEave, bRidge, yEave, yRidge) => kit.quad('slate', W3(a0, bEave, yEave), W3(a1, bEave, yEave), W3(a1, bRidge, yRidge), W3(a0, bRidge, yRidge), C.slate, [0, 1, 0]);
  roof(-0.4, A.eastA + 0.4, A.bN - ovh, A.bC, yE, A.ridge);
  roof(-0.4, A.eastA + 0.4, A.bS + ovh, A.bC, yE, A.ridge);
  // fascia / gutters (zinc)
  for (const b of [A.bN - ovh, A.bS + ovh]) {
    kit.beam('metal', LF.W(-0.4, b), LF.W(A.eastA + 0.4, b), 0.14, yE - 0.18, yE + 0.02, C.zinc);
  }
  // aisle lean-tos
  const ak = (A.aisleRoof - A.aisleTop) / (A.bN - A.aisleN);
  roof(-0.3, A.aisleEnd, A.aisleN - 0.35, A.bN, A.aisleTop - 0.35 * ak, A.aisleRoof);
  roof(-0.3, A.aisleEnd, A.aisleS + 0.35, A.bS, A.aisleTop - 0.35 * ak, A.aisleRoof);
  for (const b of [A.aisleN - 0.35, A.aisleS + 0.35]) kit.beam('metal', LF.W(-0.3, b), LF.W(A.aisleEnd, b), 0.12, A.aisleTop - 0.35 * ak - 0.16, A.aisleTop - 0.35 * ak + 0.02, C.zinc);
  // cross roofs (ridge along b at the middle of the cross block)
  {
    const am = (A.crossA0 + A.crossA1) / 2, hw = (A.crossA1 - A.crossA0) / 2 + 0.4;
    const ck = (A.crossRidge - A.crossEave) / hw;
    for (const [b0, b1] of [[A.crossN - 0.35, A.bN + 2.2], [A.bS - 2.2, A.crossS + 0.35]]) {
      kit.quad('slate', W3(am - hw, b0, A.crossEave), W3(am - hw, b1, A.crossEave), W3(am, b1, A.crossRidge), W3(am, b0, A.crossRidge), C.slate, [0, 1, 0]);
      kit.quad('slate', W3(am + hw, b0, A.crossEave), W3(am + hw, b1, A.crossEave), W3(am, b1, A.crossRidge), W3(am, b0, A.crossRidge), C.slate, [0, 1, 0]);
      if (near) kit.beam('metal', LF.W(am, b0), LF.W(am, b1), 0.16, A.crossRidge - 0.05, A.crossRidge + 0.12, C.zinc);
    }
    void ck;
  }
  // ridge cap
  kit.beam('metal', LF.W(-0.4, A.bC), LF.W(A.eastA + 0.4, A.bC), 0.2, A.ridge - 0.08, A.ridge + 0.14, C.zinc);
  // gable copings (pale stone along the rakes) and apex crosses
  if (near) {
    kit.uvScale = dressUV;
    const coping = (a, bL, bR, ye, yr) => {
      const bm = (bL + bR) / 2;
      kit.strut(S, W3(a, bL, ye + 0.15), W3(a, bm, yr + 0.22), 0.36, C.dress);
      kit.strut(S, W3(a, bR, ye + 0.15), W3(a, bm, yr + 0.22), 0.36, C.dress);
    };
    coping(0.05, A.bN - 0.25, A.bS + 0.25, A.eave, A.ridge);
    coping(A.eastA - 0.05, A.bN - 0.25, A.bS + 0.25, A.eave, A.ridge);
    for (const b of [A.crossN + 0.05, A.crossS - 0.05]) {
      const am = (A.crossA0 + A.crossA1) / 2, hw = (A.crossA1 - A.crossA0) / 2 + 0.2;
      kit.strut(S, [...LF.W(am - hw, b)].flatMap((v, i) => (i === 0 ? [v, A.crossEave + 0.1] : [v])), W3(am, b, A.crossRidge + 0.05), 0.3, C.dress);
      kit.strut(S, [...LF.W(am + hw, b)].flatMap((v, i) => (i === 0 ? [v, A.crossEave + 0.1] : [v])), W3(am, b, A.crossRidge + 0.05), 0.3, C.dress);
    }
    // stone crosses on the gable apexes
    for (const [a, y] of [[0.05, A.ridge + 0.35], [A.eastA - 0.05, A.ridge + 0.35]]) {
      kit.strut(S, W3(a, A.bC, y), W3(a, A.bC, y + 1.0), 0.16, C.dress);
      kit.strut(S, W3(a, A.bC - 0.3, y + 0.68), W3(a, A.bC + 0.3, y + 0.68), 0.14, C.dress);
    }
    kit.uvScale = 1;
  }

  // ---- the flèche over the crossing
  {
    const f = A.fleche;
    const ca = f.a, cb = A.bC;
    // square slate-hung base, slightly tapering
    const sq = (h0, y) => [[ca - h0, cb - h0], [ca + h0, cb - h0], [ca + h0, cb + h0], [ca - h0, cb + h0]].map(([a, b]) => W3(a, b, y));
    const lo = sq(1.05, f.base), hi = sq(0.9, f.bel);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const mid = [(lo[i][0] + lo[j][0]) / 2 - (lo[0][0] + lo[2][0]) / 2, 0, (lo[i][2] + lo[j][2]) / 2 - (lo[0][2] + lo[2][2]) / 2];
      kit.quad('slate', lo[i], lo[j], hi[j], hi[i], C.slate, mid);
    }
    // belfry: octagon of posts with dark pointed openings, zinc bands
    const n8 = 8, rB = 0.82;
    const oct = (r, y, rot = Math.PI / 8) => Array.from({ length: n8 }, (_, i) => { const t = rot + (i / n8) * Math.PI * 2; return LF.W(ca + Math.cos(t) * r, cb + Math.sin(t) * r).concat(y); }).map(([x, z, y]) => [x, y, z]);
    const centre = W3(ca, cb, 0);
    if (near) {
      const yb0 = f.bel, yb1 = f.spire;
      for (let i = 0; i < n8; i++) {
        const a0 = oct(rB, 0)[i], a1 = oct(rB, 0)[(i + 1) % n8];
        const F = kit.frame([a0[0], a0[2]], [a1[0], a1[2]], (() => { const mx = (a0[0] + a1[0]) / 2 - centre[0], mz = (a0[2] + a1[2]) / 2 - centre[2]; const L = Math.hypot(mx, mz); return [mx / L, mz / L]; })(), 0);
        const w = F.len;
        const o = { u0: 0.14, u1: w - 0.14, y0: yb0 + 0.3, ys: yb1 - 0.75, k: 0.7, depth: 0.25 };
        F.wall('metal', 0, w, yb0, yb1, [archHole(o)], C.zinc);
        archOpening(kit, F, o, { wall: C.zinc, dress: C.zinc, glass: C.glass, door: C.door }, { stone: 'metal', glass: 'glass', door: 'metal' }, false);
        // gablets on every other face
        if (i % 2 === 0) {
          F.tri('slate', [-0.05, yb1, 0.08], [w + 0.05, yb1, 0.08], [w / 2, yb1 + 0.75, 0.08], C.slate);
          kit.quad('slate', F.P(-0.05, yb1, 0.08), F.P(w / 2, yb1 + 0.75, 0.08), F.P(w / 2, yb1 + 0.75, -0.6), F.P(-0.05, yb1, -0.3), C.slate);
          kit.quad('slate', F.P(w + 0.05, yb1, 0.08), F.P(w / 2, yb1 + 0.75, 0.08), F.P(w / 2, yb1 + 0.75, -0.6), F.P(w + 0.05, yb1, -0.3), C.slate);
        }
      }
      // bands
      kit.lathe('metal', centre[0], centre[2], [[rB + 0.08, yb0 - 0.05], [rB + 0.08, yb0 + 0.12]], n8, C.zinc);
    } else {
      const ring0 = oct(rB, f.bel), ring1 = oct(rB, f.spire);
      for (let i = 0; i < n8; i++) kit.quad('metal', ring0[i], ring0[(i + 1) % n8], ring1[(i + 1) % n8], ring1[i], mix(C.zinc, C.glass, 0.5), [ring0[i][0] - centre[0], 0, ring0[i][2] - centre[2]]);
    }
    // octagonal spire
    const base = oct(0.98, f.spire), apex = W3(ca, cb, f.apex);
    for (let i = 0; i < n8; i++) {
      const p = base[i], q = base[(i + 1) % n8];
      kit.tri('slate', p, q, apex, C.slate, [(p[0] + q[0]) / 2 - centre[0], 0.3, (p[2] + q[2]) / 2 - centre[2]]);
    }
    // finial: ball and cross
    kit.strut('metal', apex, W3(ca, cb, f.top + 0.2), 0.07, C.zinc);
    if (near) kit.strut('metal', W3(ca - 0.22, cb, f.top - 0.05), W3(ca + 0.22, cb, f.top - 0.05), 0.06, C.zinc);
  }
  kit.uvScale = 1;
}
