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
export const SM_PLAN = { yM: 556.3, co: 0.35, eave: 562.0, turretR: 2.1, turretOff: 0.75 };

export function buildStMaire(B, F, d, { lod = 'near', hf = null } = {}) {
  const near = lod === 'near';
  const ctx = { B, near };
  const L = d.frame.len, D = d.D;
  const { yM, co, eave, turretR: R } = SM_PLAN;
  const g = (Fs, u, c = 0.6) => (hf ? hf.getHeight(...xz(Fs, u, c)) : d.ground[0]);
  const base = d.ground[0] - 1.2;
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
      if (side === 0 && k === 1) return; // portal bay
      if (h < 0.75) ops.push({ uc, w: 1.0, y0: 544.3, ys: 546.0, depth: 0.45, back: 'window', sill: true });
      if (h > 0.3) ops.push({ uc: uc + (h - 0.5) * 0.8, w: 1.05, y0: 547.6, ys: 549.2, arch: h > 0.6, depth: 0.45, back: 'window' });
      if (h > 0.2 && k % 2 === side % 2) ops.push({ uc: uc + 0.9, w: 0.62, y0: 551.9, ys: 553.0, depth: 0.45, back: 'window', sill: true }); // small lights under the corbels
      if (gu < 540.5 && h > 0.45) ops.push({ uc, w: 0.55, y0: Math.max(gu + 2.6, 538.6), ys: Math.max(gu + 3.6, 539.6), depth: 0.5, back: 'dark' });
    });
    if (side === 0) {
      // the arched entrance on Place du Château
      const uc = 0.36 * len, gy = g(Fs, uc, 0.8) - 0.05;
      ops.push({ uc, w: 2.4, y0: gy, ys: gy + 2.7, arch: true, depth: 0.9, back: 'dark' });
      zone(ctx, Fs, 0, len, base, yM - 1.2, 1, SM.molasse, ops);
      if (near) {
        portalDoor(B, Fs, uc, gy, gy + 2.7, -0.85, 1.12);
        bandAlong(B, Fs, archOutline(uc - 1.32, uc + 1.32, gy, gy + 2.7, 12).slice(1).concat([[uc - 1.32, gy]]).reverse(), 0.28, 0.1, SM.molasseDark);
      }
    } else zone(ctx, Fs, 0, len, base, yM - 1.2, 1, SM.molasse, ops);
    // corbel table (machicolation): stepped corbels, soffit; the brick storey sits co further out
    B.use('stone'); B.pat = 1;
    box(B, Fs, 0, len, yM - 1.2, yM, -0.02, 0.0, SM.molasse, 'f');
    B.pat = 0;
    if (near) {
      // long stepped corbels, close together, the wall between them in deep shade
      box(B, Fs, 0.9, len - 0.9, yM - 1.1, yM - 0.3, 0, 0.012, SM.shade, 'f');
      const nk = Math.round((len - 2.4) / 0.78);
      for (let k = 0; k <= nk; k++) {
        const u = 1.2 + (k * (len - 2.4)) / nk;
        [[1.95, 1.45, 0.1], [1.45, 0.95, 0.19], [0.95, 0.5, 0.28], [0.5, 0.0, co]].forEach(([a, b, out], i) => box(B, Fs, u - 0.17, u + 0.17, yM - a, yM - b, 0, out, i % 2 ? SM.molasse : SM.molasseDark, 'flrd'));
      }
      box(B, Fs, -co, len + co, yM - 0.3, yM, 0, co, SM.molasse, 'f');
      box(B, Fs, -co, len + co, yM - 0.3, yM, 0, co, SM.shade, 'd');
    } else box(B, Fs, -co, len + co, yM - 0.6, yM, 0, co, SM.molasseDark, 'fd');
    const Fb = subFrame(Fs, -co, co, 1, 0);
    B.F = Fb;
    const bops = [];
    // the watch gallery: small round-headed windows high up under the eaves
    const n = Math.round((len - 5.4) / 2.0), yw = eave - 2.35;
    for (let k = 0; k <= n; k++) bops.push({ uc: co + 2.7 + (k * (len - 5.4)) / n, w: 0.72, y0: yw, ys: yw + 1.05, arch: true, depth: 0.34, back: 'window' });
    zone(ctx, Fb, 0, len + 2 * co, yM, eave + 0.4, 5, SM.brick, bops); // up under the roof plane at the wall
    if (near) {
      B.use('stone'); B.pat = 0;
      moulding(B, Fb, -0.3, len + 2 * co + 0.3, [[0, eave + 0.08], [0.12, eave + 0.2], [0.12, eave + 0.28], [0.3, eave + 0.4]], SM.molasseDark);
      moulding(B, Fb, 0, len + 2 * co, [[0, yw - 0.42], [0.09, yw - 0.36], [0.09, yw - 0.2]], SM.molasse);
      moulding(B, Fb, 0, len + 2 * co, [[0, yM + 0.02], [0.05, yM + 0.06], [0.05, yM + 0.24]], SM.molasse);
      // lime-washed heads and jambs around the gallery windows
      for (const o of bops) bandAlong(B, Fb, archOutline(o.uc - 0.42, o.uc + 0.42, o.y0, o.ys, 8).slice(1).concat([[o.uc - 0.42, o.y0]]).reverse(), 0.2, 0.05, SM.lime);
    }
  });

  // corner turrets: stone corbel cone, brick drum, tile cone, finial
  const corners = [[0, 0, -1, 1], [L, 0, 1, 1], [L, -D, 1, -1], [0, -D, -1, -1]];
  for (const [u, c, su, sc] of corners) {
    const off = SM_PLAN.turretOff;
    const [x, z] = xz(F, u + su * off, c + sc * off);
    const [cx, cz] = xz(F, L / 2, -D / 2);
    const back = Math.atan2(cz - z, cx - x);
    const top = eave + 2.6;
    B.use('stone');
    B.uvp = cylUv(x, z, R, back);
    B.pat = 1; revolve(B, x, z, [[0.25, yM - 3.4], [0.62, yM - 2.95], [0.72, yM - 2.6], [1.12, yM - 2.15], [1.22, yM - 1.75], [1.6, yM - 1.3], [1.7, yM - 0.9], [R - 0.05, yM - 0.42], [R + 0.05, yM]], seg, SM.molasseDark, { cap: false });
    B.pat = 5; revolve(B, x, z, [[R, yM], [R, top]], seg, SM.brick, { cap: false });
    B.pat = 0; revolve(B, x, z, [[R, top - 0.5], [R + 0.06, top - 0.45], [R + 0.06, top - 0.1], [R + 0.16, top + 0.02], [R + 0.16, top + 0.3]], seg, SM.lime, { cap: true });
    if (near) for (const yy of [yM + 0.05, eave - 0.55]) revolve(B, x, z, [[R, yy], [R + 0.07, yy + 0.05], [R + 0.07, yy + 0.2], [R, yy + 0.24]], seg, SM.molasse, { cap: false });
    B.uvp = null;
    B.use('roof');
    revolve(B, x, z, [[R + 0.42, top + 0.22], [R + 0.05, top + 0.75], [0.03, 570.9]], seg, SM.tile, { cap: false });
    B.use('paint');
    revolve(B, x, z, [[0.1, 570.7], [0.1, 571.0], [0.16, 571.15], [0.05, 571.35], [0.025, 572.1]], near ? 8 : 4, SM.copper, { cap: false });
    if (near) {
      B.use('glass');
      for (const da of [-0.9, 0, 0.9]) {
        const Ft = tangentFrame(x, z, R, back + Math.PI + da);
        // two tiers of lights: a barred window, and a round-headed one with a pale head right under the cone
        planeFan(B, Ft, rectOutline(-0.27, 0.27, yM + 1.9, yM + 2.8), 0.05, SM.interior);
        planeFan(B, Ft, archOutline(-0.25, 0.25, eave + 0.75, eave + 1.55, 6), 0.05, SM.interior);
        B.use('stone'); B.pat = 0;
        bandAlong(B, Ft, archOutline(-0.27, 0.27, eave + 0.75, eave + 1.55, 6).slice(1).concat([[-0.27, eave + 0.75]]).reverse(), 0.17, 0.07, SM.lime);
        for (const [a, b, y0, y1] of [[-0.42, 0.42, yM + 1.75, yM + 1.9], [-0.42, 0.42, yM + 2.8, yM + 2.95], [-0.42, -0.27, yM + 1.9, yM + 2.8], [0.27, 0.42, yM + 1.9, yM + 2.8]]) box(B, Ft, a, b, y0, y1, -0.05, 0.08, SM.molasse, 'flrtd');
        B.use('glass');
      }
    }
  }

  // hipped roof over the brick storey, dormers, chimneys
  B.use('roof');
  const ov = co + 0.6, W = L + 2 * ov, Dd = D + 2 * ov;
  const apex = d.apex + 0.4;
  frustum(B, F, -ov, L + ov, -D - ov, ov, eave, apex, W / 2 - 0.1, SM.tile, { insetC: Dd / 2 - 2.1 });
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
  stepRun: 0.36, landing: 2.8, atticBack: -3.1,
};
/** Top of the stair landing and the foot of the flight (frame c, y), from the heightfield samples. */
export function stLaurentSteps(d) {
  const T = Math.max(d.steps[0], d.steps[1]) + 0.2;
  const n = Math.max(2, Math.round((T - d.steps[0]) / 0.15));
  const rise = (T - d.steps[0]) / n;
  return { T, n, rise, c0: SL_PLAN.landing, c1: SL_PLAN.landing + n * SL_PLAN.stepRun };
}

export function buildStLaurent(B, F, d, { lod = 'near', hf = null } = {}) {
  const near = lod === 'near';
  const ctx = { B, near };
  const L = d.frame.len;
  const [f0, f1, fc] = d.front;
  const { T, n, rise, c0 } = stLaurentSteps(d);
  const base = d.ground[0] - 0.8, eave = d.eave, cor0 = eave - 2.0, top = d.attic;
  const g = (Fs, u, c = 0.6) => (hf ? hf.getHeight(...xz(Fs, u, c)) : d.ground[0]);
  const seg = near ? 18 : 8;
  const ent = [[0, cor0], [0.12, cor0 + 0.1], [0.12, cor0 + 1.25], [0.3, cor0 + 1.45], [0.32, cor0 + 1.7], [0.5, eave]];

  // nave walls
  edges(F, SL_PLAN.poly).forEach(({ Fs, len }, side) => {
    B.F = Fs;
    const ops = [];
    if (side === 0) {
      for (const uc of [1.95, L - 1.95]) {
        ops.push({ uc, w: 1.5, y0: T, ys: T + 2.6, arch: true, depth: 0.5, back: 'dark' });
        ops.push({ uc, w: 1.3, y0: T + 4.4, ys: T + 6.8, arch: true, depth: 0.35, back: 'window', frame: true, keystone: true, sill: true });
      }
      zone(ctx, Fs, 0, len, base, cor0, 1, SL.stone, ops);
      if (near) {
        for (const uc of [1.95, L - 1.95]) portalDoor(B, Fs, uc, T, T + 2.6, -0.48, 0.72);
        B.use('stone'); B.pat = 0;
        for (const [a, b] of [[0, 0.6], [f0 - 0.6, f0], [f1, f1 + 0.6], [L - 0.6, L]]) pilaster(B, Fs, a, b, T, cor0, 0.18);
      }
      B.use('stone'); B.pat = 0;
      moulding(B, Fs, 0, f0, ent, SL.stoneLight);
      moulding(B, Fs, f1, len, ent, SL.stoneLight);
      // curved gables over the wings, rising to the centre
      for (const [a, b] of [[0, f0], [len, f1]]) {
        const curve = [];
        const m = near ? 12 : 5;
        for (let k = 0; k <= m; k++) { const t = k / m; curve.push([a + (b - a) * t, eave + 0.3 + (d.gable - eave - 0.3) * (0.5 - 0.5 * Math.cos(Math.PI * t))]); }
        const outline = [[a, eave], [b, eave], ...curve.slice().reverse()];
        B.pat = 1;
        wallWithHoles(B, Fs, 0, 0, 0, 0, 0, [], SL.stone, { depth: 0, outline: a < b ? outline : outline.slice().reverse() });
        B.pat = 0;
        bandAlong(B, Fs, a < b ? curve : curve.slice().reverse(), 0.28, 0.32, SL.stoneLight);
        if (near) { // volute at the foot of the gable
          const ua = b > a ? a : a - 0.6;
          box(B, Fs, ua, ua + 0.6, eave, eave + 0.62, 0, 0.36, SL.stoneLight, 'flrt');
        }
      }
    } else {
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
      zone(ctx, Fs, 0, len, eave, top - 0.6, 1, SL.stone, []);
      B.use('stone'); B.pat = 0;
      if (near) {
        portalDoor(B, Fs, uc, T, T + 2.9, -0.58, 0.95);
        for (const [a, b] of [[0, 0.5], [0.62, 1.12], [W - 1.12, W - 0.62], [W - 0.5, W]]) pilaster(B, Fs, a, b, T, cor0, 0.22);
        for (const [a, b] of [[0.15, 0.6], [W - 0.6, W - 0.15]]) pilaster(B, Fs, a, b, eave, top - 0.6, 0.15);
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
  const [dx, dz] = xz(F, f0 + uc, (fc + SL_PLAN.atticBack) / 2);
  B.use('paint');
  revolve(B, dx, dz, [[2.45, top], [2.4, top + 0.45], [2.05, top + 1.15], [1.45, top + 1.65], [0.82, top + 1.95]], seg, SL.lead, { cap: false });
  B.use('stone');
  const nA = Math.atan2(F.n[1], F.n[0]);
  revolve(B, dx, dz, [[0.82, top + 1.95], [0.82, top + 4.1]], 8, SL.stoneLight, { cap: false, rot: nA + Math.PI / 8 });
  revolve(B, dx, dz, [[0.82, top + 4.1], [0.97, top + 4.22], [0.97, top + 4.4]], 8, SL.stoneLight, { rot: nA + Math.PI / 8 });
  if (near) {
    B.use('glass');
    for (let k = 0; k < 4; k++) planeFan(B, tangentFrame(dx, dz, 0.82 * Math.cos(Math.PI / 8), nA + (k * Math.PI) / 2), archOutline(-0.24, 0.24, top + 2.3, top + 3.5, 6), 0.02, SL.interior);
  }
  B.use('paint');
  revolve(B, dx, dz, [[0.97, top + 4.4], [0.7, top + 4.9], [0.15, top + 5.45]], seg, SL.lead, { cap: false });
  revolve(B, dx, dz, [[0.06, top + 5.4], [0.06, top + 6.0], [0.13, top + 6.12], [0.03, top + 6.3], [0.02, d.lantern + 0.6]], near ? 8 : 4, SL.gold, { cap: false });
  if (near) box(B, makeFrame([dx, dz], F.t, F.n), -0.25, 0.3, d.lantern + 0.1, d.lantern + 0.45, -0.02, 0.02, SL.gold, 'fb');

  // hipped roof: ridge on the axis from the gable back to the hip over the polygonal east end
  B.use('roof');
  const P = [[-0.4, 0], [-0.4, -19.8], [3.9, -24.0], [9.9, -24.0], [13.9, -19.9], [13.9, 0]].map(([u, c]) => F(u, eave, c));
  const R0 = F(L / 2, d.ridge, 0), R1 = F(L / 2, d.ridge, -17.6), up = [0, 1, 0];
  B.oquad(P[0], P[1], R1, R0, SL.tile, up);
  B.oquad(P[4], P[5], R0, R1, SL.tile, up);
  for (let k = 1; k < 4; k++) B.otri(P[k], P[k + 1], R1, SL.tile, up);
  B.use('stone'); B.pat = 1;
  B.otri(F(-0.4, eave, -0.05), F(13.9, eave, -0.05), F(L / 2, d.ridge, -0.05), SL.stone, F.dir(0, 0, 1));

  // the stair across the front (landing at T, n steps down to the square)
  B.pat = 0; B.F = F;
  const lo = Math.min(base, d.steps[0] - 0.6);
  box(B, F, -0.6, L + 0.6, lo, T, 0, c0, SL.step, 'ftlr');
  for (let k = 0; k < n; k++) box(B, F, -0.6 - 0.1 * (k + 1), L + 0.6 + 0.1 * (k + 1), lo, T - rise * (k + 1), c0 + SL_PLAN.stepRun * k, c0 + SL_PLAN.stepRun * (k + 1), SL.step, 'ftlr');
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
