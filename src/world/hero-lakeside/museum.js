// Musée Olympique (Pedro Ramírez Vázquez & Jean-Pierre Cahen, 1993; renovated 2013), Quai d'Ouchy 1, and the
// pieces of the Parc Olympique around its entrance. Node-safe. Owner: hero-lakeside agent.
// After the Commons photos (reports/hero-lakeside/ref/), the orthophoto and swissBUILDINGS3D id 2540 (flat roofs at
// 399.5 / 408.0 / 408.6 / 409.2 m). Local plan frame: a along the long façade (ESE), b towards the lake (SSW).
//   - the lower front block (terrace roof at 399.5 m, planted edge) in square white marble panels, cut by the glazed
//     entrance recess with the white attic panel carrying the Olympic rings,
//   - the main hall behind it: glazed south front under the grey louvre grid that frames the whole roof and casts the
//     dark band seen from the park; marble side and north walls with a glazed band; the north entrance block,
//   - green (sedum) roofs, the terrace with its clipped hedges, the Olympic flame cauldron (fluted bronze bowl),
//   - the forecourt with pools and columns, the sails and the canal in the park: olympic-court.js.
// w19 (report 122, photos 2016 to 2025): the rings hang on the white wall of the hall above the hedge, the name over the door; the louvres are pale.
import earcut from 'earcut';
import { hex, mix, rnd, localFrame, outwardNormals } from './kit.js';
import { buildCourt, courtColliders } from './olympic-court.js';
import { buildKiosk, kioskColliders } from './kiosk.js';
import { inscription } from '../hero-palud/geom.js';

const C = {
  marble: hex('#dedcd6'), marble2: hex('#d0cec7'), glass: hex('#8b9194'), glassLow: hex('#3d423b'), mullion: hex('#3a3d40'),
  louvre: hex('#9da1a1'), louvreTop: hex('#c2c5c4'), pillar: hex('#7f8481'), roof: hex('#746459'), terrace: hex('#7b807f'), hedge: hex('#2c3719'), hedge2: hex('#3b4320'),
  bronze: hex('#6e5434'), stele: hex('#c9c7c1'), plinth: hex('#b9b6ae'),
  rings: [hex('#0081c8'), hex('#000000'), hex('#ee334e'), hex('#fcb131'), hex('#00a651')],
};
/** Measured heights (m a.s.l.) and plan (local metres). */
export const MUS = {
  base: 391.4, floor: 394.3, terrace: 399.5, wingRoof: 399.2, hall: 408.6, crown: 409.2, north: 408.0, northFloor: 403.4,
  hallA0: -2.4, hallA1: 69.3, hallB0: 18.7, hallB1: 39.8,
  northA0: 0, northA1: 32.9, northB0: 0,
  front: [[6.3, 39.8], [69.3, 39.8], [69.3, 52.0], [55.0, 52.0], [55.0, 46.7], [49.4, 46.7], [49.4, 52.0], [33.5, 52.0], [33.5, 46.7],
    [27.8, 46.7], [27.8, 45.2], [24.6, 45.2], [24.6, 46.7], [17.7, 46.7], [17.7, 52.0], [6.3, 52.0]],
  wing: { a0: -0.1, a1: 13.8, b0: 39.8, b1: 43.1 },
  entrance: { a0: 17.7, a1: 33.5, b: 46.7 },
  wall: 403.4, gaps: [[16.6, 18.9], [33.6, 36.2]], // top of the white wall on the terrace; where the glass comes down between its three pieces (aerial photo)
};

/** Glass faces of the front block: the entrance recess and the notch (edge index → glazed). */
const glazedEdge = (p, q) => Math.abs(p[1] - q[1]) < 0.01 && p[1] < 51 && p[1] > 44 || (Math.abs(p[0] - q[0]) < 0.01 && Math.min(p[1], q[1]) >= 44.9 && Math.max(p[1], q[1]) <= 52.1 && [17.7, 24.6, 27.8, 33.5, 49.4, 55.0].includes(+p[0].toFixed(1)));

export function buildMuseum(kit, site, lod, ground) {
  const near = lod === 'near';
  const M = MUS;
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
  const fac = (a0, b0, a1, b1, na, nb) => kit.frame(LF.W(a0, b0), LF.W(a1, b1), LF.D(na, nb), 0);
  const W3 = (a, b, y) => { const p = LF.W(a, b); return [p[0], y, p[1]]; };
  const marble = (F, u0, u1, y0, y1, col = C.marble) => F.wall('marble', u0, u1, y0, y1, [], col);

  /** curtain wall u0..u1 × y0..y1 with mullions every mu m and transoms at ts (near) */
  const curtain = (F, u0, u1, y0, y1, mu = 1.8, ts = []) => {
    if (!near) { F.rect('glass', u0, u1, y0, y1, -0.15, C.glass); return; }
    const n = Math.max(1, Math.round((u1 - u0) / mu));
    // pane by pane: no two panes hang exactly in one plane, so the reflections break at the mullions
    const ys = [y0, ...ts, y1];
    for (let i = 0; i < n; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n;
      const du = (rnd(i, j, 11) - 0.5) * 0.03, dy = (rnd(i, j, 13) - 0.5) * 0.03, k = rnd(i, j, 17) * 0.4;
      const nn = [F.n[0] + F.t[0] * du, dy, F.n[2] + F.t[2] * du], vn = [nn, nn, nn];
      // the park's trees in the lower part of the reflection, sky above
      const at = (y) => mix(mix(C.glassLow, C.glass, Math.min(1, Math.max(0, (y - y0) / 4.5)) ** 1.4), C.mullion, k), lo = at(ys[j]), hi = at(ys[j + 1]);
      kit.tri('glass', F.P(a, ys[j], -0.15), F.P(b, ys[j], -0.15), F.P(b, ys[j + 1], -0.15), [lo, lo, hi], F.n, vn);
      kit.tri('glass', F.P(a, ys[j], -0.15), F.P(b, ys[j + 1], -0.15), F.P(a, ys[j + 1], -0.15), [lo, hi, hi], F.n, vn);
    }
    for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; F.box('metal', u - 0.05, u + 0.05, y0, y1, -0.15, 0.02, C.mullion, false, false, false); }
    for (const y of [y0, ...ts, y1]) F.box('metal', u0, u1, y - 0.06, y + 0.06, -0.15, 0.02, C.mullion);
  };

  // ---- main hall (a -2.4 → 69.3, b 18.7 → 39.8)
  {
    const L = M.hallA1 - M.hallA0;
    // south: marble below the terrace, glazed above, marble fascia behind the louvres
    const Fs = fac(M.hallA1, M.hallB1, M.hallA0, M.hallB1, 0, 1);
    marble(Fs, 0, L, M.base, M.terrace + 0.1);
    curtain(Fs, 0.6, L - 0.6, M.terrace + 0.1, M.hall - 1.6, 1.85, [M.wall]);
    marble(Fs, 0, 0.6, M.terrace + 0.1, M.hall - 1.6); marble(Fs, L - 0.6, L, M.terrace + 0.1, M.hall - 1.6);
    const cut = [M.hallA0 + 0.6, ...M.gaps.flat(), M.hallA1 - 0.6].map((a) => M.hallA1 - a); // (this face runs from east to west)
    for (let i = 0; i < cut.length; i += 2) Fs.box('marble', cut[i + 1], cut[i], M.terrace, M.wall, -0.1, 0.45, C.marble, false, false);
    if (near) {
      const uc = M.hallA1 - (M.entrance.a0 + M.entrance.a1) / 2, yc = 402.4, R = 0.6, gap = 1.32;
      kit.uvConst = [0.45 / 3.6, 0.45 / 3.6]; // inside one marble panel: smooth painted metal
      // (blue on the left for who looks at it: this face runs from right to left)
      [[uc + gap, yc + 0.29], [uc, yc + 0.29], [uc - gap, yc + 0.29], [uc + gap / 2, yc - 0.29], [uc - gap / 2, yc - 0.29]].forEach(([u, y], i) => torus(kit, Fs, u, y, 0.52 + i * 0.015, R, 0.07, C.rings[i]));
      kit.uvConst = null;
    }
    marble(Fs, 0, L, M.hall - 1.6, M.hall);
    // east and west: marble, a tall glazed slot near the south corner
    const D = M.hallB1 - M.hallB0;
    const Fe = fac(M.hallA1, M.hallB0, M.hallA1, M.hallB1, 1, 0);
    marble(Fe, 0, D, M.base, M.hall);
    const Fw = fac(M.hallA0, M.hallB1, M.hallA0, M.hallB0, -1, 0);
    marble(Fw, 0, D, M.base, M.hall);
    if (near) {
      Fe.wall('glass', D - 6.2, D - 1.2, 400.6, 406.4, [], C.glass, 0.02);
      Fw.wall('glass', 1.2, 6.2, 400.6, 406.4, [], C.glass, 0.02);
    }
    // north: marble, a glazed office band east of the north block
    const Fn = fac(M.hallA0, M.hallB0, M.hallA1, M.hallB0, 0, -1);
    marble(Fn, 0, L, M.base, M.hall);
    curtain(Fn, M.northA1 - M.hallA0 + 1.5, L - 1.2, 403.6, 406.6, 1.85);
    // roof: sedum, with a few roof lights
    kit.uvScale = 3;
    kit.flat('rubble', [[M.hallA0, M.hallB0], [M.hallA1, M.hallB0], [M.hallA1, M.hallB1], [M.hallA0, M.hallB1]].map(([a, b]) => LF.W(a, b)), M.hall, C.roof);
    kit.uvScale = 1;
    if (near) for (let i = 0; i < 6; i++) kit.beam('glass', LF.W(8 + i * 9.5, 24), LF.W(8 + i * 9.5, 33), 2.2, M.hall, M.hall + 0.35, C.glass);
    // the louvre grid framing the roof: fins across the band, rails along it (overhangs the walls by 2.4 m, photo 2025_12)
    louvreGrid(kit, LF, M, near);
  }

  // ---- north entrance block (a 0 → 32.9, b 0 → 18.7)
  {
    const L = M.northA1 - M.northA0, D = M.hallB0 - M.northB0;
    const Fn = fac(M.northA0, M.northB0, M.northA1, M.northB0, 0, -1);
    marble(Fn, 0, L, M.base + 9, M.north);
    curtain(Fn, 4, L - 4, M.northFloor, M.north - 1.3, 1.8);
    Fn.wall('marble', 0, 4, M.northFloor, M.north - 1.3, [], C.marble);
    Fn.wall('marble', L - 4, L, M.northFloor, M.north - 1.3, [], C.marble);
    if (near) Fn.box('metal', 3.5, L - 3.5, M.north - 1.3, M.north - 1.05, 0, 2.2, C.louvre); // entrance canopy
    marble(fac(M.northA1, M.northB0, M.northA1, M.hallB0, 1, 0), 0, D, M.base + 9, M.north);
    marble(fac(M.northA0, M.hallB0, M.northA0, M.northB0, -1, 0), 0, D, M.base + 9, M.north);
    kit.uvScale = 3;
    kit.flat('rubble', [[M.northA0, M.northB0], [M.northA1, M.northB0], [M.northA1, M.hallB0], [M.northA0, M.hallB0]].map(([a, b]) => LF.W(a, b)), M.north, C.roof);
    kit.uvScale = 1;
    kit.beam('marble', LF.W(M.northA0, M.northB0 + 0.15), LF.W(M.northA1, M.northB0 + 0.15), 0.3, M.north - 0.1, M.north + 0.35, C.marble2);
  }

  // ---- front block (terrace at 399.5) and the west wing (399.2)
  {
    const ring = M.front;
    const nr = outwardNormals(ring);
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      if (Math.abs(p[1] - M.hallB1) < 0.01 && Math.abs(q[1] - M.hallB1) < 0.01) continue; // against the hall
      const F = fac(p[0], p[1], q[0], q[1], nr[i][0], nr[i][1]);
      if (glazedEdge(p, q)) {
        marble(F, 0, F.len, M.base, M.floor - 0.05, C.marble2);
        const door = Math.abs(p[1] - M.entrance.b) < 0.01 || Math.abs(p[1] - 45.2) < 0.01;
        curtain(F, 0, F.len, M.floor - 0.05, M.terrace - 0.2, door ? 1.15 : 1.6, [397.0]);
        marble(F, 0, F.len, M.terrace - 0.2, M.terrace + 0.2);
        if (near && door && F.len > 4) for (const u of [0.05, F.len - 0.55]) F.box('metal', u, u + 0.5, M.floor - 0.3, M.terrace - 0.1, -0.15, 0.32, C.pillar, false, false);
      } else {
        marble(F, 0, F.len, M.base, M.terrace + 0.45);
      }
      // coping on the parapet
      if (near) F.box('marble', -0.02, F.len + 0.02, M.terrace + 0.45, M.terrace + 0.55, -0.35, 0.04, C.marble2);
    }
    // terrace surface (earcut: the outline is not convex)
    const flat = ring.flatMap(([a, b]) => LF.W(a, b));
    const idx = earcut(flat);
    kit.uvScale = 2;
    for (let i = 0; i < idx.length; i += 3) {
      const P = (k) => [flat[2 * idx[i + k]], M.terrace, flat[2 * idx[i + k] + 1]];
      kit.tri('rubble', P(0), P(1), P(2), C.terrace, [0, 1, 0]);
    }
    kit.uvScale = 1;
    // west wing (rounded east end)
    const w = M.wing;
    const wr = [[w.a0, w.b0], [w.a1 - 1.6, w.b0]];
    for (let k = 0; k <= 6; k++) { const t = -Math.PI / 2 + (k / 6) * Math.PI; wr.push([w.a1 - 1.6 + Math.cos(t) * 1.65, (w.b0 + w.b1) / 2 + Math.sin(t) * 1.65]); }
    wr.push([w.a0, w.b1]);
    const wn = outwardNormals(wr);
    for (let i = 0; i < wr.length; i++) {
      const p = wr[i], q = wr[(i + 1) % wr.length];
      if (Math.abs(p[1] - w.b0) < 0.01 && Math.abs(q[1] - w.b0) < 0.01) continue;
      marble(fac(p[0], p[1], q[0], q[1], wn[i][0], wn[i][1]), 0, Math.hypot(q[0] - p[0], q[1] - p[1]), M.base + 3, M.wingRoof);
    }
    kit.uvScale = 2;
    kit.flat('rubble', wr.map(([a, b]) => LF.W(a, b)), M.wingRoof, C.terrace);
    kit.uvScale = 1;
  }

  // ---- the name over the door (photo 2016): bright letters before the glass, read from the forecourt
  if (near) {
    const F = fac(17.7, 46.7, 33.5, 46.7, 0, 1), at = (u, y, c) => F.P(u, y, c);
    inscription({ quad: (p, q, r, t, col) => kit.quad('metal', p, q, r, t, col, F.n) }, at, 'MUSEE OLYMPIQUE', F.len / 2 + 0.6, 397.12, 0.3, 0.06, C.louvreTop);
  }

  buildCourt(kit, site, near, ground);
  buildKiosk(kit, near, ground);

  // ---- the Olympic flame cauldron on its round of pale stone (the slab with the motto beside it: props/statues.js, measured by the laser)
  if (site.flame) {
    const [x, z] = site.flame;
    const g = ground(x, z);
    const prof = [[0.5, g - 0.2], [0.5, g + 0.25], [0.32, g + 0.34], [0.24, g + 0.75], [0.42, g + 0.95], [0.9, g + 1.3], [1.3, g + 1.68], [1.45, g + 1.86], [1.36, g + 1.9], [1.0, g + 1.66], [0.25, g + 1.45], [0.001, g + 1.42]];
    kit.lathe('metal', x, z, prof, near ? 26 : 8, C.bronze, { rFn: near ? (r, ang, i, j) => (j >= 4 && j <= 7 ? r * (i % 2 ? 1.05 : 0.97) : r) : null });
  }
}

/** Torus in a façade frame F: centre (u, y), w out of the wall, radius R, tube rt, facing out of the wall. */
function torus(kit, F, u, y, w, R, rt, col, seg = 18, tseg = 6) {
  const P = (i, j) => {
    const a = (i / seg) * Math.PI * 2, b = (j / tseg) * Math.PI * 2;
    const rr = R + rt * Math.cos(b);
    return { p: F.P(u + Math.cos(a) * rr, y + Math.sin(a) * rr, w + rt * Math.sin(b)), a, b };
  };
  const nrm = (q) => {
    const c = [Math.cos(q.a) * Math.cos(q.b), Math.sin(q.a) * Math.cos(q.b), Math.sin(q.b)]; // (u, y, w)
    return [F.t[0] * c[0] + F.n[0] * c[2], c[1], F.t[2] * c[0] + F.n[2] * c[2]];
  };
  for (let i = 0; i < seg; i++) for (let j = 0; j < tseg; j++) {
    if (j === 4 && tseg === 6) continue; // (flat against the wall)
    const A = P(i, j), B = P(i + 1, j), Cc = P(i + 1, j + 1), D = P(i, j + 1);
    const nA = nrm(A), nB = nrm(B), nC = nrm(Cc), nD = nrm(D);
    const hint = [nA[0] + nC[0], nA[1] + nC[1], nA[2] + nC[2]];
    kit.tri('marble', A.p, B.p, Cc.p, col, hint, [nA, nB, nC]);
    kit.tri('marble', A.p, Cc.p, D.p, col, hint, [nA, nC, nD]);
  }
}

/** The grey louvre grid around the roof edge: band from 1.4 m outside to 2.4 m inside the walls, fins every 0.75 m. */
function louvreGrid(kit, LF, M, near) {
  const out = 2.4, inn = 2.4, y0 = M.hall - 1.75, y1 = M.crown;
  const a0 = M.hallA0, a1 = M.hallA1, b0 = M.hallB0, b1 = M.hallB1;
  const sides = [
    { p: [a0 - out, b1 + out], q: [a1 + out, b1 + out], n: [0, 1] },
    { p: [a1 + out, b1 + out], q: [a1 + out, b0 - out], n: [1, 0] },
    { p: [a1 + out, b0 - out], q: [a0 - out, b0 - out], n: [0, -1] },
    { p: [a0 - out, b0 - out], q: [a0 - out, b1 + out], n: [-1, 0] },
  ];
  const col = C.louvre, dark = mix(C.louvre, C.mullion, 0.25);
  kit.uvConst = [0.45 / 3.6, 0.45 / 3.6]; // painted, no joints
  for (const s of sides) {
    const F = kit.frame(LF.W(...s.p), LF.W(...s.q), LF.D(...s.n), 0);
    const L = F.len, depth = out + inn;
    // edge beams (outer fascia, inner rail), thin
    F.box('marble', 0, L, y1 - 0.32, y1, -0.25, 0, C.louvreTop, true);
    F.box('marble', 0, L, y1 - 0.22, y1, -depth, -depth + 0.2, dark, true);
    if (!near) { F.box('marble', 0, L, y0, y1, -depth + 0.2, -0.25, dark, true); continue; }
    F.box('marble', 0, L, y1 - 0.18, y1 - 0.02, -depth / 2 - 0.08, -depth / 2 + 0.08, dark, true);
    for (let u = 0.3; u < L - 0.2; u += 0.75) {
      F.box('marble', u - 0.04, u + 0.04, y0, y1 - 0.05, -depth, -0.25, col, false, true, false);
    }
  }
  kit.uvConst = null;
}

/** Collider pieces outside the footprint: columns (circles), cauldron, stele. */
export function museumColliders(site, ground) {
  const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
  const out = [];
  out.push(...courtColliders(site, ground), ...kioskColliders());
  if (site.flame) { const g = ground(...site.flame); out.push({ circle: [...site.flame, 1.45], yMin: g - 1, yMax: g + 1.9, id: 'flame' }); }
  if (site.stele) {
    const [x, z] = site.stele, [fx, fz] = site.flame ?? [x, z + 1];
    const dx = fx - x, dz = fz - z, L = Math.hypot(dx, dz) || 1;
    const n = [dx / L, dz / L], t = [-n[1], n[0]];
    const g = ground(x, z);
    const ring = [];
    for (const [u, w] of [[-1.9, -0.65], [1.9, -0.65], [1.9, 0.2], [-1.9, 0.2]]) ring.push(x + t[0] * u + n[0] * w, z + t[1] * u + n[1] * w);
    out.push({ ring, yMin: g - 1, yMax: g + 2.5, id: 'stele' });
  }
  return out;
}
