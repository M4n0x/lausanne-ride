// Château Saint-Maire and Église Saint-Laurent (visual QA w9: oldtown-09, oldtown-10). Owner: hero-palud agent.
// Procedural, like the Rumine: frames and heights from swissBUILDINGS3D LOD2 (pipeline/hero-palud/build.mjs), the
// architecture from the reference photos (reports/hero-palud/ref/stmaire-*, stlaurent-*).
// - Saint-Maire (1397–1427): square keep, molasse lower body, corbelled machicolation table, red-brick upper storey
//   (pattern 5 in the stone shader) with a row of small arched windows, four round brick corner turrets on stone
//   corbels with conical tile roofs, hipped tile roof with dormers; the lower 16th-century west wing, rendered.
// - Saint-Laurent (1716–1719 façade): west front on Rue Saint-Laurent with a projecting centre (paired pilasters,
//   central door, clock attic, bell dome and lantern), curved gables over the wings, a stair across the front; nave
//   with arched windows, polygonal east end, hipped roof.
import { box, archOutline, rectOutline, wallWithHoles, moulding, bandAlong, revolve, frustum, planeFan, subFrame, makeFrame, rgb, hash } from './geom.js';
import { zone, portalDoor } from './rumine.js';

const SM = {
  // real albedos: grey-beige molasse, dark red-brown medieval brick, brown-red old tiles, lime-washed window heads
  molasse: rgb('#8e887b'), molasseDark: rgb('#7a7468'), shade: rgb('#4a463f'), brick: rgb('#6f4b3f'), brickDark: rgb('#573930'),
  tile: rgb('#704638'), tileDark: rgb('#5c3a2f'), render: rgb('#ad9d7f'), trim: rgb('#bdb5a4'), lime: rgb('#b9b1a2'),
  interior: rgb('#1c1a18'), glass: rgb('#141a1e'), copper: rgb('#5f8c7a'), lead: rgb('#5e625f'),
};
const SL = {
  stone: rgb('#928975'), stoneLight: rgb('#9e9582'), stoneDark: rgb('#7a7261'), step: rgb('#98938a'),
  tile: rgb('#6b493d'), lead: rgb('#5b625f'), gold: rgb('#b8913f'), dial: rgb('#2b3843'), interior: rgb('#1c1a18'),
};

/** Walls around a plan polygon (frame coords [u, c]) whose outside lies right of each edge (n = (−dc, du)). */
function edges(F, poly) {
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    return { Fs: subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]), len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
}
const xz = (Fs, u, c) => { const p = Fs(u, 0, c); return [p[0], p[2]]; };
/** Tangent frame on a cylinder (world centre x, z) facing angle a: u along the tangent, c outward from the surface. */
const tangentFrame = (x, z, r, a) => makeFrame([x + r * Math.cos(a), z + r * Math.sin(a)], [Math.sin(a), -Math.cos(a)], [Math.cos(a), Math.sin(a)]);
/** Cylindrical metre UVs (seam on the hidden side, `back` = world angle facing the building). */
const cylUv = (x, z, r, back) => (p) => { let a = Math.atan2(p[2] - z, p[0] - x) - back; a -= Math.round(a / (2 * Math.PI)) * 2 * Math.PI; if (a < 0) a += 2 * Math.PI; return [a * r, p[1]]; };

// ------------------------------------------------------------------------------------------- Château Saint-Maire
// (w19, report 54) Heights and turrets from the laser: the roof planes meet the walls at 556.7 m and climb 1.17 to the ridge at 570.0; the four
// cones have their eaves at 561.4, apex 566.0, spike to 567.9, and their middles lie 1.55-2.1 m INSIDE both faces of the keep. The brick
// storey between them starts at 551.4 (photos). turrets: [u from the corner inwards, c from the corner inwards], corners as in `keep`
export const SM_PLAN = { yM: 551.4, co: 0.35, eave: 555.6, turretR: 2.15, turretTop: 561.4, turretApex: 566.0, turretSpike: 567.9, turrets: [[1.83, 1.72], [1.7, 1.65], [1.55, 2.1], [1.94, 2.1]] };

export function buildStMaire(B, F, d, { lod = 'near', hf = null } = {}) {
  const near = lod === 'near';
  const ctx = { B, near };
  const L = d.frame.len, D = d.D;
  const { yM, co, eave, turretR: R } = SM_PLAN;
  const g = (Fs, u, c = 0.6) => (hf ? hf.getHeight(...xz(Fs, u, c)) : d.ground[0]);
  const base = d.ground[0] - 1.2, tin = 2.0;          // tin: the walls between the turrets start this far from the corners
  const seg = near ? 20 : 8;

  // keep walls: molasse body with irregular windows, corbel table, projecting brick storey
  const keep = [[0, 0], [L, 0], [L, -D], [0, -D]];
  edges(F, keep).forEach(({ Fs, len }, side) => {
    B.F = Fs;
    const ops = [];
    const cols = [0.17, 0.36, 0.55, 0.74, 0.86];
    cols.forEach((t, k) => {
      const uc = t * len, h = hash(side * 7 + k, 31);
      const gu = g(Fs, uc);
      if (side === 0 && k === 1) { ops.push({ uc: t * len + 1.4, w: 1.05, y0: 547.7, ys: 549.5, depth: 0.45, back: 'window' }); return; } // over the monument
      if (h < 0.75) ops.push({ uc, w: 1.0, y0: 543.4, ys: 544.7, arch: true, depth: 0.45, back: 'window', sill: true });
      if (h > 0.3) ops.push({ uc: uc + (h - 0.5) * 0.8, w: 1.05, y0: 547.7, ys: 549.5, depth: 0.45, back: 'window' });
      if (h > 0.2 && k % 2 === side % 2) ops.push({ uc: uc + 0.9, w: 0.62, y0: 541.0, ys: 542.0, depth: 0.45, back: 'window', sill: true }); // small lights low in the wall
      if (gu < 540.5 && h > 0.45) ops.push({ uc, w: 0.55, y0: Math.max(gu + 2.6, 538.6), ys: Math.max(gu + 3.6, 539.6), depth: 0.5, back: 'dark' });
    });
    if (side === 0) {
      // the monument to Major Davel: a pale niche in the wall, the bronze figure on its plinth in front of it
      const uc = 0.36 * len, gy = g(Fs, uc, 1.0) - 0.05;
      zone(ctx, Fs, 0, len, base, yM - 1.2, 1, SM.molasse, ops);
      B.use('stone'); B.pat = 0;
      planeFan(B, Fs, archOutline(uc - 1.35, uc + 1.35, gy + 0.6, gy + 3.7, near ? 12 : 6), 0.05, SM.lime);
      box(B, Fs, uc - 1.7, uc + 1.7, gy - 0.5, gy + 0.55, 0, 1.5, SM.lime, 'fblrt'); box(B, Fs, uc - 0.6, uc + 0.6, gy + 0.55, gy + 1.6, 0.35, 1.35, SM.lime, 'flrt');
      if (near) {
        bandAlong(B, Fs, archOutline(uc - 1.42, uc + 1.42, gy + 0.6, gy + 3.7, 12).slice(1).concat([[uc - 1.42, gy + 0.6]]).reverse(), 0.2, 0.12, SM.lime);
        const [sx, sz] = xz(Fs, uc, 0.85); B.use('paint');
        revolve(B, sx, sz, [[0.3, gy + 1.6], [0.24, gy + 2.3], [0.34, gy + 2.75], [0.3, gy + 3.05], [0.1, gy + 3.15], [0.15, gy + 3.3], [0.12, gy + 3.48], [0.02, gy + 3.55]], 10, SM.copper, { cap: false });
      }
    } else zone(ctx, Fs, 0, len, base, yM - 1.2, 1, SM.molasse, ops);
    // corbel table (machicolation): stepped corbels, soffit; the brick storey sits co further out
    B.use('stone'); B.pat = 1;
    box(B, Fs, 0, len, yM - 1.2, yM, -0.02, 0.0, SM.molasse, 'f');
    B.pat = 0;
    if (near) {
      // long stepped corbels, close together, the wall between them in deep shade
      box(B, Fs, 0.4, len - 0.4, yM - 1.1, yM - 0.3, 0, 0.012, SM.shade, 'f');
      const nk = Math.round((len - 2 * (tin + 1.9)) / 0.78);
      for (let k = 0; k <= nk; k++) {
        const u = tin + 1.9 + (k * (len - 2 * (tin + 1.9))) / nk;
        [[1.95, 1.45, 0.1], [1.45, 0.95, 0.19], [0.95, 0.5, 0.28], [0.5, 0.0, co]].forEach(([a, b, out], i) => box(B, Fs, u - 0.17, u + 0.17, yM - a, yM - b, 0, out, i % 2 ? SM.molasse : SM.molasseDark, 'flrd'));
      }
      // under the turrets the corbels reach further down
      for (const u of [0.32, 1.2, 2.1, 3.0]) for (const e of [u, len - u]) {
        [[3.2, 2.5, 0.1], [2.5, 1.8, 0.2], [1.8, 1.0, 0.3], [1.0, 0.0, 0.4]].forEach(([a, b, out], i) => box(B, Fs, e - 0.2, e + 0.2, yM - a, yM - b, 0, out, i % 2 ? SM.molasse : SM.molasseDark, 'flrd'));
      }
      box(B, Fs, -co, len + co, yM - 0.3, yM, 0, co, SM.molasse, 'ft');
      box(B, Fs, -co, len + co, yM - 0.3, yM, 0, co, SM.shade, 'd');
    } else box(B, Fs, -co, len + co, yM - 0.6, yM, 0, co, SM.molasseDark, 'fd');
    const Fb = subFrame(Fs, -co, co, 1, 0);
    B.F = Fb;
    const bops = [];
    // the watch gallery: small round-headed windows high up under the eaves
    const n = Math.round((len - 8.6) / 2.2), yw = eave - 2.15;
    for (let k = 0; k <= n; k++) bops.push({ uc: co + 4.3 + (k * (len - 8.6)) / n, w: 0.72, y0: yw, ys: yw + 1.05, arch: true, depth: 0.34, back: 'window' });
    zone(ctx, Fb, tin, len + 2 * co - tin, yM, eave + 0.7, 5, SM.brick, bops); // up under the roof plane at the wall
    if (near) {
      B.use('stone'); B.pat = 0;
      moulding(B, Fb, tin, len + 2 * co - tin, [[0, eave + 0.08], [0.12, eave + 0.2], [0.12, eave + 0.28], [0.3, eave + 0.4]], SM.molasseDark);
      moulding(B, Fb, tin, len + 2 * co - tin, [[0, yw - 0.42], [0.09, yw - 0.36], [0.09, yw - 0.2]], SM.molasse);
      moulding(B, Fb, tin, len + 2 * co - tin, [[0, yM + 0.02], [0.05, yM + 0.06], [0.05, yM + 0.24]], SM.molasse);
      // lime-washed heads and jambs around the gallery windows
      for (const o of bops) bandAlong(B, Fb, archOutline(o.uc - 0.42, o.uc + 0.42, o.y0, o.ys, 8).slice(1).concat([[o.uc - 0.42, o.y0]]).reverse(), 0.2, 0.05, SM.lime);
    }
  });

  // corner turrets: stone corbel cone, brick drum, tile cone, finial
  const corners = [[0, 0, -1, 1], [L, 0, 1, 1], [L, -D, 1, -1], [0, -D, -1, -1]];
  corners.forEach(([u, c, su, sc], i) => {
    const [du, dc] = SM_PLAN.turrets[i], [x, z] = xz(F, u - su * du, c - sc * dc);
    const [cx, cz] = xz(F, L / 2, -D / 2);
    const back = Math.atan2(cz - z, cx - x);
    const { turretTop: top, turretApex: tip, turretSpike: spike } = SM_PLAN;
    B.use('stone');
    B.uvp = cylUv(x, z, R, back);
    B.pat = 1; revolve(B, x, z, [[1.5, yM - 2.9], [1.72, yM - 2.2], [1.8, yM - 1.6], [1.95, yM - 0.9], [R - 0.05, yM - 0.42], [R + 0.05, yM]], seg, SM.molasseDark, { cap: false });
    B.pat = 5; revolve(B, x, z, [[R, yM], [R, top]], seg, SM.brick, { cap: false });
    B.pat = 0; revolve(B, x, z, [[R, top - 0.25], [R + 0.06, top - 0.2], [R + 0.06, top - 0.06], [R + 0.14, top], [R + 0.14, top + 0.12]], seg, SM.molasse, { cap: true });
    if (near) for (const yy of [yM + 0.05, top - 1.95]) revolve(B, x, z, [[R, yy], [R + 0.07, yy + 0.05], [R + 0.07, yy + 0.2], [R, yy + 0.24]], seg, SM.molasse, { cap: false });
    B.uvp = null;
    B.use('roof');
    revolve(B, x, z, [[R + 0.3, top - 0.02], [R - 0.1, top + 0.62], [0.04, tip]], seg, SM.tile, { cap: false });
    B.use('paint');
    revolve(B, x, z, [[0.26, tip - 0.5], [0.1, tip + 0.1], [0.05, tip + 0.8], [0.13, tip + 0.95], [0.04, tip + 1.1], [0.02, spike]], near ? 8 : 4, SM.copper, { cap: false });
    if (near) {
      B.use('glass');
      for (let q = 0; q < 8; q++) {
        const da = (q - 3.5) * (Math.PI / 4);
        const Ft = tangentFrame(x, z, R, back + Math.PI + da);
        // two tiers of lights: a barred window, and a round-headed one with a pale head right under the cone
        const low = q === 3 || q === 4;
        if (low) planeFan(B, Ft, rectOutline(-0.27, 0.27, yM + 1.9, yM + 2.8), 0.05, SM.interior);
        planeFan(B, Ft, archOutline(-0.25, 0.25, top - 1.4, top - 0.6, 6), 0.05, SM.interior);
        B.use('stone'); B.pat = 0;
        bandAlong(B, Ft, archOutline(-0.27, 0.27, top - 1.4, top - 0.6, 6).slice(1).concat([[-0.27, top - 1.4]]).reverse(), 0.14, 0.07, SM.molasse);
        if (low) for (const [a, b, y0, y1] of [[-0.42, 0.42, yM + 1.75, yM + 1.9], [-0.42, 0.42, yM + 2.8, yM + 2.95], [-0.42, -0.27, yM + 1.9, yM + 2.8], [0.27, 0.42, yM + 1.9, yM + 2.8]]) box(B, Ft, a, b, y0, y1, -0.05, 0.08, SM.molasse, 'flrtd');
        B.use('glass');
      }
    }
  });

  // hipped roof over the brick storey, dormers, chimneys
  B.use('roof');
  const ov = co + 0.6, W = L + 2 * ov, Dd = D + 2 * ov;
  const apex = d.apex + 0.4;
  // four planes; the corners of the eaves end at the turrets, the hips run on inside them
  {
    const ku = (apex - eave) / (W / 2 - 0.1), kc = (apex - eave) / (Dd / 2 - 1), u2 = [L / 2 - 0.1, L / 2 + 0.1], c2 = [-D / 2 - 1, -D / 2 + 1], m = tin + 0.3 + ov, t = m / (W / 2 - 0.1);
    const U = (v) => v - ov, V = (v) => ov - v, hu = m, hc = t * (Dd / 2 - 1), y = eave + t * (apex - eave), uv = (o) => { B.uvp = (p) => { const q = F.inv(p); return o === 'u' ? [q[0], q[2] * Math.hypot(1, kc)] : [q[2], q[0] * Math.hypot(1, ku)]; }; };
    const plane = (pts, n) => { for (let i = 1; i + 1 < pts.length; i++) B.otri(F(...pts[0]), F(...pts[i]), F(...pts[i + 1]), SM.tile, F.dir(...n)); };
    for (const s of [0, 1]) {
      const c = (v) => (s ? -D - ov + v : V(v)), w = (v) => (s ? U(v) : L + ov - v), x = (v) => (s ? L + ov - v : U(v));
      uv('u'); plane([[x(m), eave, c(0)], [w(m), eave, c(0)], [w(hu), y, c(hc)], [s ? u2[0] : u2[1], apex, s ? c2[0] : c2[1]], [s ? u2[1] : u2[0], apex, s ? c2[0] : c2[1]], [x(hu), y, c(hc)]], [0, 1, s ? -1 : 1]);
      const e = (v) => (s ? U(v) : L + ov - v);
      uv('c'); plane([[e(0), eave, V(m)], [e(0), eave, -D - ov + m], [e(hu), y, -D - ov + hc], [s ? u2[0] : u2[1], apex, c2[0]], [s ? u2[0] : u2[1], apex, c2[1]], [e(hu), y, V(hc)]], [s ? -1 : 1, 1, 0]);
    }
    B.uvp = null;
  }
  if (near) {
    const k = (apex - eave) / (W / 2 - 0.1);
    edges(F, keep).forEach(({ Fs, len }) => {
      B.F = Fs;
      for (const t of [0.3, 0.5, 0.7]) {
        const uc = t * len, cf = ov - 3.0, yf = eave + 3.0 * k;
        const cb = cf - 2.0, yb = eave + (ov - cb) * k;
        B.use('roof');
        box(B, Fs, uc - 0.55, uc + 0.55, yf - 0.1, yf + 1.15, cb, cf, SM.tileDark, 'flr');
        B.oquad(Fs(uc - 0.72, yf + 1.3, cf + 0.18), Fs(uc + 0.72, yf + 1.3, cf + 0.18), Fs(uc + 0.72, yb + 0.05, cb), Fs(uc - 0.72, yb + 0.05, cb), SM.tile, Fs.dir(0, 1, 0));
        B.use('glass');
        planeFan(B, Fs, rectOutline(uc - 0.36, uc + 0.36, yf + 0.08, yf + 0.95), cf + 0.01, SM.glass);
      }
    });
  }
  B.use('stone'); B.pat = 1; B.F = F;
  for (const [u, c] of [[0.33 * L, -0.42 * D], [0.68 * L, -0.6 * D]]) box(B, F, u - 0.45, u + 0.45, eave + 2, apex + 0.8, c - 0.7, c + 0.7, SM.molasse, 'fblrt', SM.molasseDark);

  // west wing (16th c.), rendered, framed windows, hipped roof
  const A = d.annex, aBase = d.annexGround[0] - 1.0, aTop = d.annexTop;
  edges(F, A).forEach(({ Fs, len }, side) => {
    if (side === 1) return; // against the keep
    B.F = Fs;
    const ops = [];
    const n = Math.max(1, Math.round((len - 2.8) / 2.6));
    for (let k = 0; k <= n; k++) {
      const uc = 1.4 + (k * (len - 2.8)) / n, gu = g(Fs, uc);
      for (const y0 of [542.4, 545.7, 548.9]) if (y0 > gu + 1.0) ops.push({ uc, w: 1.0, y0, ys: y0 + 1.6, depth: 0.22, back: 'window', frame: true, sill: true });
    }
    zone(ctx, Fs, 0, len, aBase, aTop, 0, SM.render, ops);
    if (near) { B.use('stone'); B.pat = 0; moulding(B, Fs, -0.2, len + 0.2, [[0, aTop - 0.35], [0.15, aTop - 0.2], [0.3, aTop]], SM.trim); }
  });
  B.use('roof');
  const au0 = Math.min(A[0][0], A[3][0]) - 0.5, au1 = Math.max(A[1][0], A[2][0]), ac0 = Math.min(A[2][1], A[3][1]) - 0.5, ac1 = Math.max(A[0][1], A[1][1]) + 0.5;
  frustum(B, F, au0, au1, ac0, ac1, aTop, d.annexRidge + 0.3, (au1 - au0) / 2 - 0.05, SM.tile, { insetC: (ac1 - ac0) / 2 - 1.2 });
  B.use('stone'); B.pat = 0; B.F = null;
}

// -------------------------------------------------------------------------------------- Église Saint-Laurent
export const SL_PLAN = {
  poly: [[0, 0], [13.52, 0], [13.44, -19.9], [9.82, -23.6], [4.01, -23.6], [-0.07, -19.7]],
  atticBack: -3.1, fc: 2.4, top: 519.3, eave: 511.0,              // (w19: all heights and the front's plan from the 2019 laser scan)
  screen: { u0: -0.5, u1: 14.0, c: 1.7, back: -0.6 },             // the front stands before the nave like a screen, wider than it
  // top edge of its wings, from the corner to the centre
  wing: [[-0.5, 512.9], [0.3, 513.25], [1.5, 513.6], [2.1, 513.95], [2.7, 514.45], [3.3, 515.0], [3.9, 515.4]],
  hood: { half: 3.55, y0: 511.0, y1: 512.5, c: 3.8 }, clockArch: { half: 2.95, y1: 520.7, c: 2.85 },   // arched cornices over the door bay and over the clock
  dome: [[2.75, 519.3], [2.62, 519.6], [2.48, 520.2], [2.22, 520.7], [2.03, 521.05], [1.68, 521.65], [1.1, 522.2], [0.8, 522.6]],
  hat: [[1.35, 524.95], [0.95, 525.25], [0.88, 525.55], [1.0, 525.65], [0.8, 525.9], [0.35, 526.2], [0.08, 526.6]], ball: 527.6, vane: 530.2,
  steps: { u0: 1.1, u1: 12.4, c0: 3.5, c1: 6.45, T: 500.1, foot: 498.5, n: 10 },
};
/** The flight before the front: landing at T, n steps down to the square. */
export function stLaurentSteps() {
  const S = SL_PLAN.steps;
  return { ...S, rise: (S.T - S.foot) / S.n, run: (S.c1 - S.c0) / S.n };
}

export function buildStLaurent(B, F, d, { lod = 'near', hf = null } = {}) {
  const near = lod === 'near';
  const ctx = { B, near };
  const L = d.frame.len;
  const [f0, f1] = d.front, SP = SL_PLAN, fc = SP.fc, W0 = SP.screen;
  const { T, n, rise, run, c0, u0: su0, u1: su1 } = stLaurentSteps();
  const base = d.ground[0] - 0.8, eave = d.eave, ef = SP.eave, cor0 = ef - 2.0, top = SP.top;
  const g = (Fs, u, c = 0.6) => (hf ? hf.getHeight(...xz(Fs, u, c)) : d.ground[0]);
  const seg = near ? 18 : 8;
  const ent = [[0, cor0], [0.12, cor0 + 0.1], [0.12, cor0 + 1.25], [0.4, cor0 + 1.45], [0.45, cor0 + 1.7], [1.1, ef]];

  // nave walls
  // the front: two wings of one storey more than the nave, the centre before them (below)
  {
    const { u0, u1, c, back } = W0, Fs = F.o && makeFrame([F(u0, 0, c)[0], F(u0, 0, c)[2]], F.t, F.n), len = u1 - u0, o = -u0, ops = [];
    B.F = Fs;
    for (const uc of [1.95 + o, L - 1.95 + o]) {
      ops.push({ uc, w: 1.5, y0: T, ys: T + 2.6, arch: true, depth: 0.5, back: 'dark' });
      ops.push({ uc, w: 1.3, y0: T + 4.4, ys: T + 6.8, arch: true, depth: 0.35, back: 'window', frame: true, keystone: true, sill: true });
    }
    zone(ctx, Fs, 0, len, base, cor0, 1, SL.stone, ops);
    if (near) {
      for (const uc of [1.95 + o, L - 1.95 + o]) portalDoor(B, Fs, uc, T, T + 2.6, -0.48, 0.72);
      B.use('stone'); B.pat = 0;
      for (const [a, b] of [[0, 0.6], [f0 + o - 0.6, f0 + o], [f1 + o, f1 + o + 0.6], [len - 0.6, len]]) pilaster(B, Fs, a, b, T, cor0, 0.18);
    }
    B.use('stone'); B.pat = 0;
    moulding(B, Fs, 0, f0 + o, ent, SL.stoneLight); moulding(B, Fs, f1 + o, len, ent, SL.stoneLight);
    // curved wings, rising to the centre: front, back and the edge between them
    const cu = L / 2, depth = c - back;
    for (const s of [1, -1]) {
      const curve = SP.wing.filter((_, i) => near || i % 2 === 0).map(([u, y]) => [(s > 0 ? u : 2 * cu - u) + o, y]), e = curve.at(-1)[0], a = curve[0][0];
      const outline = [[a, ef], [e, ef], ...curve.slice().reverse()], ccw = s > 0 ? outline : outline.slice().reverse();
      B.pat = 1; wallWithHoles(B, Fs, 0, 0, 0, 0, 0, [], SL.stone, { depth: 0, outline: ccw });
      const Fb = makeFrame([Fs(0, 0, -depth)[0], Fs(0, 0, -depth)[2]], F.t.map((v) => -v), F.n.map((v) => -v));
      wallWithHoles(B, Fb, 0, 0, 0, 0, 0, [], SL.stone, { depth: 0, outline: outline.map(([u, y]) => [-u, y]) });
      for (let i = 1; i < curve.length; i++) { const [p, q] = [curve[i - 1], curve[i]]; B.oquad(Fs(p[0], p[1], -depth), Fs(p[0], p[1], 0), Fs(q[0], q[1], 0), Fs(q[0], q[1], -depth), SL.stoneLight, [0, 1, 0]); }
      box(B, Fs, Math.min(a, a + s * 0.01), Math.max(a, a + s * 0.01), base, curve[0][1], -depth, 0, SL.stone, s > 0 ? 'l' : 'r');
      B.pat = 0; bandAlong(B, Fs, s > 0 ? curve : curve.slice().reverse(), 0.28, 0.32, SL.stoneLight);
    }
    B.F = F; B.pat = 1; box(B, F, u0, 0, base, ef, back, back + 0.02, SL.stone, 'b'); box(B, F, L, u1, base, ef, back, back + 0.02, SL.stone, 'b'); B.pat = 0;
  }
  edges(F, SL_PLAN.poly).forEach(({ Fs, len }, side) => {
    if (side === 0) return;
    B.F = Fs;
    const ops = [];
    {
      // long sides: tall arched windows, small windows below where the ground allows; east end: arched windows
      const bays = len > 15 ? [0.16, 0.39, 0.61, 0.84].map((t) => t * len) : [len / 2];
      for (const uc of bays) {
        ops.push({ uc, w: len > 15 ? 1.5 : 1.3, y0: 503.4, ys: 507.3, arch: true, depth: 0.35, back: 'window', frame: true, sill: true });
        const gu = g(Fs, uc);
        if (len > 15 && gu < 499.6) ops.push({ uc, w: 1.0, y0: Math.max(500.4, gu + 1.2), ys: Math.max(500.4, gu + 1.2) + 1.6, depth: 0.3, back: 'window', frame: true });
      }
      zone(ctx, Fs, 0, len, base, eave - 0.5, 1, SL.stone, ops);
      B.use('stone'); B.pat = 0;
      moulding(B, Fs, -0.02, len + 0.02, [[0, eave - 0.5], [0.15, eave - 0.35], [0.15, eave - 0.2], [0.35, eave]], SL.stoneLight, { caps: false });
      if (near) for (const u of [0.0, len - 0.55]) pilaster(B, Fs, u, u + 0.55, base + 0.6, eave - 0.5, 0.12);
    }
  });

  // projecting centre: paired pilasters, door, window, entablature, clock attic, dome, lantern
  const front = [[f0, fc], [f1, fc], [f1, SL_PLAN.atticBack], [f0, SL_PLAN.atticBack]];
  const W = f1 - f0, uc = W / 2;
  edges(F, front).forEach(({ Fs, len }, side) => {
    B.F = Fs;
    if (side === 0) {
      const ops = [
        { uc, w: 2.0, y0: T, ys: T + 2.9, arch: true, depth: 0.6, back: 'dark' },
        { uc, w: 1.5, y0: T + 4.4, ys: T + 7.0, arch: true, depth: 0.35, back: 'window', frame: true, keystone: true, sill: true },
      ];
      zone(ctx, Fs, 0, len, base, cor0, 1, SL.stone, ops);
      zone(ctx, Fs, 0, len, ef, top - 0.6, 1, SL.stone, []);
      B.use('stone'); B.pat = 0;
      if (near) {
        portalDoor(B, Fs, uc, T, T + 2.9, -0.58, 0.95);
        for (const [a, b] of [[0, 0.5], [0.62, 1.12], [W - 1.12, W - 0.62], [W - 0.5, W]]) pilaster(B, Fs, a, b, T, cor0, 0.22);
        for (const [a, b] of [[0.15, 0.6], [W - 0.6, W - 0.15]]) pilaster(B, Fs, a, b, ef, top - 0.6, 0.15);
        box(B, Fs, uc - 1.1, uc + 1.1, T + 4.15, T + 4.3, 0, 0.45, SL.stoneLight, 'fblrtd'); // balcony slab
        clock(B, Fs, uc, 515.5, 0.17);
      }
    } else {
      zone(ctx, Fs, 0, len, side === 2 ? eave - 1 : base, top - 0.6, 1, SL.stone, []);
    }
    B.use('stone'); B.pat = 0;
    const span = side === 0 ? [-0.5, len + 0.5] : side === 1 ? [-0.5, fc + 0.1] : [len - fc - 0.1, len + 0.5];
    if (side !== 2) moulding(B, Fs, span[0], span[1], ent, SL.stoneLight);
    moulding(B, Fs, -0.05, len + 0.05, [[0, top - 0.6], [0.12, top - 0.48], [0.12, top - 0.3], [0.38, top - 0.05], [0.38, top]], SL.stoneLight);
  });
  B.F = F;
  box(B, F, f0, f1, top - 0.05, top, SL_PLAN.atticBack, fc, SL.stoneDark, 't');
  // the arched cornices, over the bay of the door and over the clock: a segment of wall under a slab
  for (const [A, wall, y0] of [[SP.hood, fc, SP.hood.y0], [SP.clockArch, fc, top - 0.05]]) {
    const m = near ? 10 : 4, um = f0 + uc, arc = Array.from({ length: m + 1 }, (_, k) => { const t = -1 + (2 * k) / m; return [um + A.half * t, y0 + (A.y1 - y0) * (1 - t * t)]; });
    B.pat = 0; planeFan(B, F, [[um - A.half, y0 - 0.02], [um + A.half, y0 - 0.02], ...arc.slice(1, -1).reverse()], wall + 0.03, SL.stone);
    for (let k = 1; k <= m; k++) {
      const [p, q] = [arc[k - 1], arc[k]], up = F.dir(p[1] - q[1], q[0] - p[0], 0);
      B.oquad(F(p[0], p[1], wall - 0.6), F(p[0], p[1], A.c), F(q[0], q[1], A.c), F(q[0], q[1], wall - 0.6), SL.lead, up);
      B.oquad(F(p[0], p[1] - 0.3, wall), F(p[0], p[1] - 0.3, A.c), F(q[0], q[1] - 0.3, A.c), F(q[0], q[1] - 0.3, wall), SL.stoneLight, up.map((v) => -v));
      B.oquad(F(p[0], p[1] - 0.3, A.c), F(q[0], q[1] - 0.3, A.c), F(q[0], q[1], A.c), F(p[0], p[1], A.c), SL.stoneLight, F.dir(0, 0, 1));
    }
  }
  // dome in the shape of a bell, open lantern on eight posts, hat, ball and vane
  const [dx, dz] = xz(F, 6.77, -0.4), nA = Math.atan2(F.n[1], F.n[0]), y0 = SP.dome.at(-1)[1], y1 = SP.hat[0][1];
  B.use('paint'); revolve(B, dx, dz, SP.dome, seg, SL.lead, { cap: false });
  B.use('stone'); revolve(B, dx, dz, [[0.95, y0 - 0.1], [0.95, y0 + 0.25]], 8, SL.stoneLight, { rot: nA + Math.PI / 8 });
  if (near) {
    for (let k = 0; k < 8; k++) { const S = tangentFrame(dx, dz, 0.86, nA + Math.PI / 8 + (k * Math.PI) / 4); box(B, S, -0.1, 0.1, y0 + 0.25, y1 - 0.25, -0.12, 0.08, SL.stoneLight, 'fblr'); }
    B.use('paint'); revolve(B, dx, dz, [[0.42, y0 + 0.9], [0.4, y0 + 1.1], [0.26, y0 + 1.5], [0.1, y0 + 1.7]], 10, SL.gold, { cap: true }); B.use('stone');      // the bell
  } else revolve(B, dx, dz, [[0.85, y0 + 0.2], [0.85, y1 - 0.2]], 8, SL.stoneLight, { cap: false });
  revolve(B, dx, dz, [[0.8, y1 - 0.25], [1.0, y1 - 0.25], [1.35, y1]], 8, SL.stoneLight, { cap: false, rot: nA + Math.PI / 8 });
  B.use('paint'); revolve(B, dx, dz, SP.hat, seg, SL.lead, { cap: false });
  revolve(B, dx, dz, [[0.05, SP.hat.at(-1)[1] - 0.1], [0.05, SP.ball - 0.3], [0.22, SP.ball - 0.18], [0.3, SP.ball], [0.22, SP.ball + 0.18], [0.04, SP.ball + 0.3], [0.03, SP.vane]], near ? 8 : 4, SL.gold, { cap: false });
  if (near) box(B, makeFrame([dx, dz], F.t, F.n), -0.35, 0.4, SP.vane - 0.45, SP.vane - 0.1, -0.02, 0.02, SL.gold, 'fb');

  // hipped roof: ridge on the axis from the gable back to the hip over the polygonal east end
  B.use('roof');
  const P = [[-1.15, -0.6], [-1.15, -20.1], [3.6, -24.7], [10.1, -24.7], [14.65, -20.2], [14.65, -0.6]].map(([u, c]) => F(u, ef + 0.25, c));
  const R0 = F(L / 2, d.ridge, -0.6), R1 = F(L / 2, d.ridge, -17.6), up = [0, 1, 0];
  B.oquad(P[0], P[1], R1, R0, SL.tile, up);
  B.oquad(P[4], P[5], R0, R1, SL.tile, up);
  for (let k = 1; k < 4; k++) B.otri(P[k], P[k + 1], R1, SL.tile, up);
  B.use('stone'); B.pat = 1;
  B.otri(F(-0.8, ef + 0.25, -0.62), F(14.3, ef + 0.25, -0.62), F(L / 2, d.ridge - 0.05, -0.62), SL.stone, F.dir(0, 0, 1));

  // the stair across the front (landing at T, n steps down to the square)
  B.pat = 0; B.F = F;
  const lo = d.ground[0] - 0.6;
  box(B, F, su0, su1, lo, T, W0.c - 0.1, c0, SL.step, 'ftlr');
  for (let k = 0; k < n; k++) box(B, F, su0, su1, lo, T - rise * (k + 1), c0 + run * k, c0 + run * (k + 1), SL.step, 'ftlr');
  B.F = null;
}

/** Shallow pilaster with base and capital on a wall plane. */
function pilaster(B, Fs, u0, u1, y0, y1, d) {
  box(B, Fs, u0, u1, y0 + 0.35, y1 - 0.4, 0, d, SL.stoneLight, 'flr');
  box(B, Fs, u0 - 0.06, u1 + 0.06, y0, y0 + 0.35, 0, d + 0.06, SL.stoneLight, 'flrt');
  box(B, Fs, u0 - 0.08, u1 + 0.08, y1 - 0.4, y1, 0, d + 0.08, SL.stoneLight, 'flrtd');
}

/** Clock dial: gilt ring, dark face, hour marks and hands. */
function clock(B, Fs, uc, yc, c) {
  const disc = (r, n = 24) => Array.from({ length: n }, (_, k) => [uc + r * Math.cos((2 * Math.PI * k) / n), yc + r * Math.sin((2 * Math.PI * k) / n)]);
  B.use('paint');
  planeFan(B, Fs, disc(1.18), c, SL.gold);
  planeFan(B, Fs, disc(1.0), c + 0.015, SL.dial);
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6, s = Math.sin(a), co = Math.cos(a), r0 = k % 3 === 0 ? 0.7 : 0.8;
    const p = (r, w) => [uc + r * s + w * co, yc + r * co - w * s];
    planeFan(B, Fs, [p(r0, -0.035), p(0.93, -0.035), p(0.93, 0.035), p(r0, 0.035)], c + 0.03, SL.gold);
  }
  const hand = (a, r, w) => { const s = Math.sin(a), co = Math.cos(a); planeFan(B, Fs, [[uc + w * co, yc - w * s], [uc + r * s, yc + r * co], [uc - w * co, yc + w * s], [uc - 0.1 * s, yc - 0.1 * co]], c + 0.045, SL.gold); };
  hand(5.2, 0.55, 0.05); hand(1.1, 0.85, 0.035);
  B.use('stone');
}
