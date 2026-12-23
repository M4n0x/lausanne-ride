// Palais de Rumine, Place de la Riponne (Gaspard André, 1898–1906, neo-Florentine Renaissance). Built in the LOD2
// frame from palud.json: u along the Riponne front of the wings (0 = north end, right = south when facing it), y
// absolute, c outward towards the square (c = 0: the wing front). The plan (u, c) comes from the LOD2 walls
// (pipeline/hero-palud/analyze.mjs); proportions and details from Commons photos (reports/hero-palud/README.md).
// The generic building (footprint 621) is hidden; its colliders stay (the model keeps to the LOD2 walls).
import { box, archOutline, rectOutline, wallWithHoles, moulding, bandAlong, revolve, frustum, planeFan, subFrame, inscription, rgb, mix, scale, hash } from './geom.js';

// plan (frame metres): wings, central pavilion, towers, end blocks, courts (LOD2)
export const PLAN = {
  wingN: [0, 34.6], wingS: [73.0, 107.2], wingDepth: 10.5, rear: -36.6,
  pav: { u0: 39.0, u1: 68.5, c0: 2.1, c1: 15.0 }, towerZone: { c0: -5.4, c1: 2.1 },
  towers: [[34.6, 42.3], [65.3, 73.0]],
  endN: { u0: -12.8, u1: 0, c0: -37.6, c1: 2.2 }, endS: { u0: 107.2, u1: 120.4, c0: -37.6, c1: 2.2 },
  centre: { u0: 40.7, u1: 66.9, c0: -23.8, c1: -5.4 }, rearWingFront: -23.9,
  portico: { c1: 6.0, col: 5.55 }, parapetC: 7.3,
  // portico and parapet runs (frame u): kept clear of the OSM footways at u ≈ 33.1 and u ≈ 73.8 (robot routes)
  porticoN: [0.5, 32.2], porticoS: [75.0, 106.7], parapetN: [-0.5, 32.4], parapetS: [74.8, 107.7],
  steps: [42.0, 69.5],
};
/** Portico column positions (frame u) of one run. */
export function porticoColumns([u0, u1]) {
  const n = Math.round((u1 - u0) / 1.95), step = (u1 - u0) / n;
  return Array.from({ length: n + 1 }, (_, i) => u0 + i * step);
}
// heights (absolute) from LOD2
const TOP = { wing: 525.4, wingBack: 526.2, end: 529.5, pav: 531.9, tower: 541.4, centre: 528.7, rear: 529.5 };

const C = {
  stone: rgb('#aca089'), stoneLight: rgb('#b4a992'), rustic: rgb('#8f897c'), rusticDark: rgb('#7c776c'), dressed: rgb('#b1a692'),
  reveal: rgb('#8f836c'), interior: rgb('#1c1a18'), door: rgb('#3a2c20'), glass: rgb('#141a1e'), frame: rgb('#6a4a38'),
  white: rgb('#d8d2c4'), bronze: rgb('#5d8c7c'), bronzeDark: rgb('#3f6457'), tile: rgb('#6f4437'), tileDark: rgb('#603a2f'),
  skylight: rgb('#7f8b90'), skyFrame: rgb('#5e6567'), letters: rgb('#4a4030'), marble: rgb('#a8786a'), red: rgb('#8e2a26'),
  lead: rgb('#6d6f6c'), column: rgb('#9c978b'),
};

export function buildRumine(B, F, data, { lod = 'near', hf = null } = {}) {
  const near = lod === 'near';
  const T = data.terrace;
  const gAt = (p) => (hf ? hf.getHeight(p[0], p[2]) : T);
  const ground = (u, c) => gAt(F(u, 0, c));
  const minGround = (Fs, len, c = 0.5) => { let m = Infinity; for (let u = 0; u <= len; u += 2) m = Math.min(m, hf ? hf.getHeight(...xz(Fs, u, c)) : T); return m; };
  const P = PLAN;
  const ctx = { B, near, T, hf, gAt };

  // ---------------------------------------------------------------- front wings
  for (const [ua, ub] of [P.wingN, P.wingS]) {
    const Fs = subFrame(F, ua, 0, 1, 0);
    const len = ub - ua, nb = 9, bay = len / nb;
    const g0 = minGround(Fs, len) - 1.5;
    B.F = Fs;
    const bays = Array.from({ length: nb }, (_, i) => (i + 0.5) * bay);
    zone(ctx, Fs, 0, len, g0, T + 5.6, 2, C.rustic, bays.map((uc) => ({ uc, w: 2.3, y0: T - 0.6, ys: T + 3.5, arch: true, depth: 0.6, back: 'dark' })));
    zone(ctx, Fs, 0, len, T + 5.6, T + 10.4, 2, C.rustic, bays.map((uc) => ({ uc, w: 1.25, y0: T + 7.0, ys: T + 8.6, arch: true, depth: 0.35, back: 'window', frame: true })));
    band(ctx, Fs, 0, len, T + 10.4, 0.55, 0.14);
    zone(ctx, Fs, 0, len, T + 10.95, T + 17.1, 3, C.stone, bays.map((uc) => ({ uc, w: 2.05, y0: T + 11.9, ys: T + 15.0, arch: true, depth: 0.35, back: 'window', frame: true, mullion: true, keystone: true, sill: true })));
    if (near) for (let i = 0; i <= nb; i++) box(B, Fs, i * bay - 0.3, i * bay + 0.3, T + 10.95, T + 17.1, 0, 0.07, C.dressed, 'flr');
    zone(ctx, Fs, 0, len, T + 17.1, TOP.wing, 0, C.stoneLight, []);
    cornice(ctx, Fs, -0.2, len + 0.2, TOP.wing, 1.25, true);
    // portico (colonnade) on the terrace, in front of the ground floor
    const pr = ua === 0 ? P.porticoN : P.porticoS, pp = ua === 0 ? P.parapetN : P.parapetS;
    portico(ctx, Fs, pr[0] - ua, pr[1] - ua, T);
    // parapet at the terrace edge with the retaining wall below
    B.use('stone'); B.pat = 2;
    const pc = P.parapetC;
    box(B, Fs, pp[0] - ua, pp[1] - ua, minGround(Fs, len, pc + 1.5) - 1.0, T + 0.55, pc - 0.45, pc, C.rusticDark, 'fblrt', C.dressed);
    B.pat = 0;
    if (near) moulding(B, Fs, pp[0] - ua - 0.05, pp[1] - ua + 0.05, [[0.05, T + 0.55], [0.05, T + 0.72], [0, T + 0.75]], C.dressed, { c: pc });
    // the wing's court-side wall (c = −wingDepth), simple
    const Fb = subFrame(F, ub, -P.wingDepth, -1, 0);
    B.F = Fb;
    plainWall(ctx, Fb, 0, len, T - 1, TOP.wingBack, nb, T);
  }

  // ---------------------------------------------------------------- tower zone front (between wings and pavilion)
  {
    const z = P.towerZone;
    for (const [ua, ub] of P.towers) {
      // tower faces from the ground: front (c = z.c1), outer side above the wing roof, back, inner side
        const faces = [subFrame(F, ua, z.c1, 1, 0), subFrame(F, ub, z.c1, 0, -1), subFrame(F, ub, z.c0, -1, 0), subFrame(F, ua, z.c0, 0, 1)];
      const dz = z.c1 - z.c0;
      const lens = [ub - ua, dz, ub - ua, dz];
      // the part of the side faces standing proud of the wing front (c 0..2.1) goes down to the ground
      const proud = [null, [0, z.c1], null, [dz - z.c1, dz]];
      faces.forEach((Fs, k) => tower(ctx, Fs, lens[k], T, k, proud[k]));
      towerRoof(ctx, F, ua, ub, z.c0, z.c1);
    }
    // front wall between the wing and the pavilion (u 34.6..39 and 68.5..73 at c = 2.1 are the towers' fronts)
  }

  // ---------------------------------------------------------------- central pavilion
  {
    const { u0, u1, c0, c1 } = P.pav;
    const Ff = subFrame(F, u0, c1, 1, 0);
    pavilionFront(ctx, Ff, u1 - u0);
    for (const [Fs, side] of [[subFrame(F, u1, c1, 0, -1), 1], [subFrame(F, u0, c0, 0, 1), -1]]) pavilionSide(ctx, Fs, c1 - c0, side);
    // cornice returns around the pavilion
    B.F = Ff;
    steps(ctx, F, P.steps[0], P.steps[1], c1, ground);
    sphinxColumns(ctx, F);
  }

  // ---------------------------------------------------------------- end blocks
  for (const [e, side] of [[P.endN, -1], [P.endS, 1]]) endBlock(ctx, F, e, side);

  // ---------------------------------------------------------------- rear façade (Rue Pierre-Viret), courts, centre block
  {
    const Fr = subFrame(F, 107.2, P.rear, -1, 0);
    B.F = Fr;
    const len = 107.2, nb = 28, bay = len / nb;
    const gb = minGround(Fr, len, 1.0);
    const bays = Array.from({ length: nb }, (_, i) => (i + 0.5) * bay);
    zone(ctx, Fr, 0, len, gb - 1.5, gb + 4.6, 2, C.rustic, bays.map((uc) => ({ uc, w: 1.5, y0: gb + 1.0, ys: gb + 3.2, arch: true, depth: 0.3, back: 'window' })));
    band(ctx, Fr, 0, len, gb + 4.6, 0.4, 0.1);
    zone(ctx, Fr, 0, len, gb + 5.0, TOP.rear - 2.0, 3, C.stone, bays.map((uc) => ({ uc, w: 1.6, y0: gb + 6.2, ys: gb + 9.4, arch: true, depth: 0.3, back: 'window', frame: true, mullion: true, sill: true })));
    zone(ctx, Fr, 0, len, TOP.rear - 2.0, TOP.rear, 0, C.stoneLight, []);
    cornice(ctx, Fr, -0.2, len + 0.2, TOP.rear, 1.0, near);
    // courts: rear wing front (c = −23.9), centre block sides, light-well walls (plain, cheap)
    for (const [ua, ub] of [[0, P.centre.u0], [P.centre.u1, 107.2]]) {
      const Fc = subFrame(F, ua, P.rearWingFront, 1, 0); B.F = Fc;
      plainWall(ctx, Fc, 0, ub - ua, T - 1, TOP.rear, Math.round((ub - ua) / 3.6), T);
    }
    for (const [Fc, len2] of [[subFrame(F, P.centre.u0, P.centre.c0, 0, 1), P.centre.c1 - P.centre.c0], [subFrame(F, P.centre.u1, P.centre.c1, 0, -1), P.centre.c1 - P.centre.c0]]) {
      B.F = Fc;
      plainWall(ctx, Fc, 0, len2, T - 1, TOP.centre, Math.round(len2 / 3.6), T);
    }
  }

  // ---------------------------------------------------------------- roofs (LOD2 shape): tiles, skylights
  roofs(ctx, F, data.roof);
  return { triangles: B.triangles };
}

const xz = (F, u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };

/** Wall zone [y0,y1] over [u0,u1] with openings; ops: {uc, w, y0, ys, arch, depth, back, frame, mullion, keystone, sill}. */
export function zone({ B, near }, Fs, u0, u1, y0, y1, pat, col, ops) {
  B.use('stone'); B.pat = pat;
  const outl = (o) => (o.arch ? archOutline(o.uc - o.w / 2, o.uc + o.w / 2, o.y0, o.ys, near ? 10 : 5) : rectOutline(o.uc - o.w / 2, o.uc + o.w / 2, o.y0, o.ys));
  if (near) {
    const holes = ops.map(outl);
    wallWithHoles(B, Fs, u0, u1, y0, y1, 0, holes, col, { depth: 0 });
    B.pat = 0;
    ops.forEach((o, i) => {
      reveal(B, Fs, holes[i], 0, o.depth, C.reveal, o.y0 <= y0 + 0.01);
      const cb = -o.depth;
      if (o.back === 'dark') { B.use('paint'); planeFan(B, Fs, holes[i], cb, C.interior); B.use('stone'); }
      else if (o.back === 'window') glazed(B, Fs, o, cb, near);
      if (o.frame) {
        const r = o.w / 2, arc = [];
        if (o.arch) for (let k = 0; k <= 10; k++) { const t = Math.PI - (Math.PI * k) / 10; arc.push([o.uc + (r + 0.01) * Math.cos(t), o.ys + (r + 0.01) * Math.sin(t)]); }
        const pts = o.arch ? [[o.uc - r - 0.01, o.y0], ...arc, [o.uc + r + 0.01, o.y0]] : [[o.uc - r, o.y0], [o.uc - r, o.ys], [o.uc + r, o.ys], [o.uc + r, o.y0]];
        bandAlong(B, Fs, pts, 0.16, 0.06, C.dressed);
      }
      if (o.keystone) box(B, Fs, o.uc - 0.18, o.uc + 0.18, o.ys + o.w / 2 - 0.05, o.ys + o.w / 2 + 0.5, 0, 0.12, C.dressed, 'fblrt');
      if (o.sill) box(B, Fs, o.uc - o.w / 2 - 0.2, o.uc + o.w / 2 + 0.2, o.y0 - 0.16, o.y0, 0, 0.14, C.dressed, 'fblrt');
    });
  } else {
    // far: flat wall, dark openings just in front
    box(B, Fs, u0, u1, y0, y1, -0.01, 0, col, 'f');
    B.use('glass');
    for (const o of ops) planeFan(B, Fs, outl(o), 0.03, o.back === 'dark' ? C.interior : C.glass);
    B.use('stone');
  }
  B.pat = 0;
}

function reveal(B, Fs, h, c, depth, col, openBottom) {
  let s = 0;
  const n = h.length;
  for (let i = 0; i < n; i++) { const p = h[i], q = h[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; }
  for (let i = 0; i < n; i++) {
    const p = h[i], q = h[(i + 1) % n];
    if (openBottom && i === 0) continue;
    const a = Fs(p[0], p[1], c), b = Fs(q[0], q[1], c), a2 = Fs(p[0], p[1], c - depth), b2 = Fs(q[0], q[1], c - depth);
    if (s > 0) B.quad(a, b, b2, a2, col); else B.quad(a, a2, b2, b, col);
  }
}

/** Glass + frame of an (arched) window at depth cb: dark glass, bronze-brown frame, central mullion, transom. */
export function glazed(B, Fs, o, cb, near) {
  const prev = B.use('glass');
  const outl = o.arch ? archOutline(o.uc - o.w / 2, o.uc + o.w / 2, o.y0, o.ys, near ? 10 : 5) : rectOutline(o.uc - o.w / 2, o.uc + o.w / 2, o.y0, o.ys);
  planeFan(B, Fs, outl, cb, mix(C.glass, C.interior, hash(Math.round(o.uc * 7), Math.round(o.y0)) * 0.5));
  if (near) {
    B.use('paint');
    const r = o.w / 2, d = cb + 0.03;
    box(B, Fs, o.uc - 0.04, o.uc + 0.04, o.y0, o.ys + (o.arch ? r : 0), cb, d, C.frame, 'flr');
    box(B, Fs, o.uc - r, o.uc + r, o.ys - 0.04, o.ys + 0.04, cb, d, C.frame, 'ftd');
    if (o.w > 1.5) for (const s of [-1, 1]) box(B, Fs, o.uc + s * r * 0.5 - 0.025, o.uc + s * r * 0.5 + 0.025, o.y0, o.ys, cb, d - 0.01, C.frame, 'f');
    for (let k = 1; k < 4; k++) { const y = o.y0 + ((o.ys - o.y0) * k) / 4; box(B, Fs, o.uc - r, o.uc + r, y - 0.02, y + 0.02, cb, d - 0.01, C.frame, 'f'); }
  }
  B.use(prev);
}

function band({ B, near }, Fs, u0, u1, y, h, d) {
  B.use('stone'); B.pat = 0;
  if (near) moulding(B, Fs, u0 - 0.05, u1 + 0.05, [[0, y], [d * 0.6, y + 0.04], [d * 0.6, y + h * 0.6], [d, y + h * 0.75], [d, y + h], [0, y + h + 0.02]], C.dressed);
  else box(B, Fs, u0, u1, y, y + h, 0, d, C.dressed, 'ftd');
}

/** Bracketed cornice at the wall top `top`, projecting `proj`, with a tiled lip. */
function cornice({ B, near }, Fs, u0, u1, top, proj, brackets) {
  B.use('stone'); B.pat = 0;
  const y0 = top - 1.3;
  if (near) {
    moulding(B, Fs, u0, u1, [[0, y0], [0.12, y0 + 0.08], [0.12, y0 + 0.5], [0.22, y0 + 0.58], [0.22, y0 + 0.72], [proj, y0 + 0.82], [proj, top - 0.12], [proj + 0.06, top - 0.06], [proj + 0.06, top]], C.dressed);
    if (brackets) for (let u = u0 + 0.45; u < u1 - 0.3; u += 0.9) box(B, Fs, u - 0.11, u + 0.11, y0 + 0.5, y0 + 0.82, 0.2, proj - 0.08, C.stoneLight, 'fblrd');
  } else {
    moulding(B, Fs, u0, u1, [[0, y0 + 0.6], [proj, y0 + 0.82], [proj, top]], C.dressed);
  }
  // tiled lip on top, down to the cornice edge
  B.use('roof');
  B.uvp = (p) => { const q = Fs.inv(p); return [q[0], q[2] * 1.05]; };
  B.quad(Fs(u0, top + 0.22, 0), Fs(u0, top + 0.02, proj + 0.1), Fs(u1, top + 0.02, proj + 0.1), Fs(u1, top + 0.22, 0), C.tile);
  B.uvp = null;
  B.use('stone');
}

/** Colonnade in front of the wing ground floor: columns on bay halves, entablature, flat roof, coffered ceiling. */
function portico({ B, near }, Fs, u0, u1, T) {
  const c1 = PLAN.portico.c1, H = 4.75;
  const cols = porticoColumns([u0, u1]);
  const n = cols.length - 1, step = (u1 - u0) / n;
  B.use('stone'); B.pat = 0;
  for (const u of cols) {
    const p = Fs(u, 0, PLAN.portico.col);
    box(B, Fs, u - 0.38, u + 0.38, T - 0.4, T + 0.35, c1 - 0.83, c1 - 0.07, C.dressed, 'fblrt');
    if (near) {
      revolve(B, p[0], p[2], [[0.32, T + 0.35], [0.3, T + 0.5], [0.27, T + 0.6], [0.26, T + H - 0.55], [0.23, T + H - 0.45], [0.3, T + H - 0.3], [0.36, T + H - 0.1]], 12, C.stoneLight, { cap: false });
      box(B, Fs, u - 0.4, u + 0.4, T + H - 0.12, T + H, c1 - 0.85, c1 - 0.05, C.dressed, 'fblrd');
    } else box(B, Fs, u - 0.26, u + 0.26, T + 0.35, T + H, c1 - 0.71, c1 - 0.19, C.stoneLight, 'fblr');
  }
  // entablature (architrave + frieze + cornice) along the front, flat roof slab back to the wall
  B.pat = 3;
  box(B, Fs, u0 - 0.45, u1 + 0.45, T + H, T + H + 0.95, c1 - 0.85, c1, C.stone, 'fblrd');
  B.pat = 0;
  if (near) moulding(B, Fs, u0 - 0.5, u1 + 0.5, [[0, T + H + 0.95], [0.2, T + H + 1.05], [0.2, T + H + 1.2]], C.dressed, { c: c1 });
  box(B, Fs, u0 - 0.45, u1 + 0.45, T + H + 0.95, T + H + 1.2, 0, c1, C.dressed, 'tlr', rgb('#8f8676'));
  // ceiling (soffit) and the end walls
  box(B, Fs, u0 - 0.45, u1 + 0.45, T + H + 0.4, T + H + 0.45, 0, c1 - 0.85, mix(C.stone, C.interior, 0.15), 'd');
  if (near) for (let i = 0; i < n; i++) { const u = u0 + (i + 0.5) * step; box(B, Fs, u - 0.06, u + 0.06, T + H + 0.25, T + H + 0.45, 0, c1 - 0.85, C.stone, 'dlr'); }
}

/** Underside of the portico ceilings (camera ceiling, §5.6): (x, z) → y | null. */
export function porticoCeiling(F, data) {
  const T = data.terrace, y = T + 4.7;
  const c1 = PLAN.portico.c1;
  return (x, z) => {
    const p = F.inv([x, 0, z]);
    if (p[2] < 0 || p[2] > c1) return null;
    const u = p[0];
    if ((u > PLAN.porticoN[0] - 0.5 && u < PLAN.porticoN[1] + 0.5) || (u > PLAN.porticoS[0] - 0.5 && u < PLAN.porticoS[1] + 0.5)) return y;
    return null;
  };
}

/** Court-facing wall: ashlar with rows of rectangular windows (cheap). */
function plainWall({ B, near }, Fs, u0, u1, y0, y1, nb, T) {
  const bay = (u1 - u0) / Math.max(1, nb);
  const rows = [];
  for (let y = T + 1.2; y + 2.2 < y1 - 1.0; y += 4.2) rows.push(y);
  B.use('stone'); B.pat = 3;
  box(B, Fs, u0, u1, y0, y1, -0.02, 0, C.stone, 'f');
  B.pat = 0;
  B.use('glass');
  for (let i = 0; i < nb; i++) for (const y of rows) {
    const uc = u0 + (i + 0.5) * bay;
    box(B, Fs, uc - 0.6, uc + 0.6, y, y + 2.2, 0, 0.02, C.glass, 'f');
  }
  B.use('stone');
  if (near) moulding(B, Fs, u0, u1, [[0, y1 - 0.6], [0.4, y1 - 0.3], [0.4, y1]], C.dressed);
}

/** Tower face k (0 front, 1 outer side, 2 back, 3 inner side): shaft, relief band, open loggia (two arches). */
function tower({ B, near }, Fs, len, T, k, proud) {
  B.F = Fs;
  // open belvedere: 5.9 m high arches on all four sides, one looks right through it (photo rum-roof)
  const yL0 = 533.9, yL1 = 540.0, top = TOP.tower, wt = 0.75;
  const shaftBottom = k === 0 ? T - 1 : TOP.wing - 1.0;
  B.use('stone'); B.pat = 3;
  box(B, Fs, 0, len, shaftBottom, yL0 - 1.1, -0.02, 0, C.stone, 'f');
  if (proud) { B.pat = 2; box(B, Fs, proud[0], proud[1], T - 1, TOP.wing - 1.0, -0.02, 0, C.rustic, 'f'); }
  B.pat = 0;
  // relief band (garlands / lion heads) under the loggia
  box(B, Fs, -0.1, len + 0.1, yL0 - 1.1, yL0 - 0.15, 0, 0.12, C.dressed, 'fd');
  if (near) for (let i = 0; i < 5; i++) box(B, Fs, len * (i + 0.5) / 5 - 0.35, len * (i + 0.5) / 5 + 0.35, yL0 - 0.95, yL0 - 0.3, 0.12, 0.25, mix(C.dressed, C.rusticDark, 0.45), 'fblrtd');
  moulding(B, Fs, -0.2, len + 0.2, [[0.12, yL0 - 0.15], [0.3, yL0], [0, yL0 + 0.02]], C.dressed);
  // loggia: corner piers, central column, two arches; dark interior behind
  const pw = 1.45, mid = len / 2;
  box(B, Fs, 0, pw, yL0, top - 1.5, -0.02, 0.05, C.stoneLight, 'flr');
  box(B, Fs, len - pw, len, yL0, top - 1.5, -0.02, 0.05, C.stoneLight, 'flr');
  const r = (mid - pw - 0.25) / 2;
  const spring = yL1 - r - 0.2;
  // spandrel wall with two arch holes
  // the holes stay inside the wall's outline (earcut fills a hole that crosses it: the loggias were walled up)
  const holes = [archOutline(pw, mid - 0.25, yL0 + 0.02, spring, near ? 10 : 5), archOutline(mid + 0.25, len - pw, yL0 + 0.02, spring, near ? 10 : 5)];
  wallWithHoles(B, Fs, pw, len - pw, yL0, top - 1.5, 0.0, holes, C.stoneLight, { depth: 0 });
  for (const h of holes) reveal(B, Fs, h, 0, wt, C.reveal, true);
  // inside face of the wall, floor and ceiling of the belvedere
  if (near) {
    const Fi = subFrame(Fs, len, -wt, -1, 0);
    wallWithHoles(B, Fi, wt, len - wt, yL0, top - 1.2, 0, holes.map((h) => h.map(([u, y]) => [len - u, y])), C.reveal, { depth: 0 });
  }
  if (k === 0) {
    box(B, Fs, 0.02, len - 0.02, yL0 - 0.05, yL0 + 0.01, -len + 0.2, -0.02, C.dressed, 't');
    box(B, Fs, 0.02, len - 0.02, top - 1.3, top - 1.25, -len + 0.2, -0.02, mix(C.reveal, C.interior, 0.35), 'd');
  }
  // parapet between the piers, moulded archivolts and impost band
  box(B, Fs, pw, len - pw, yL0, yL0 + 0.75, -0.5, -0.2, C.stoneLight, 'fbt');
  if (near) {
    const rr = r + 0.02;
    for (const cu of [(pw + mid - 0.25) / 2, (mid + 0.25 + len - pw) / 2]) {
      const arc = []; for (let i = 0; i <= 10; i++) { const t = Math.PI - (Math.PI * i) / 10; arc.push([cu + rr * Math.cos(t), spring + rr * Math.sin(t)]); }
      bandAlong(B, Fs, arc, 0.2, 0.08, C.dressed);
    }
    for (const [a, b] of [[-0.03, pw], [len - pw, len + 0.03]]) moulding(B, Fs, a, b, [[0.05, spring - 0.3], [0.14, spring - 0.22], [0.14, spring - 0.05], [0.05, spring]], C.dressed);
  }
  // central column
  const p = Fs(mid, 0, -wt / 2);
  revolve(B, p[0], p[2], [[0.2, yL0], [0.17, yL0 + 0.15], [0.16, spring - 0.3], [0.24, spring]], near ? 10 : 5, C.stoneLight, { cap: true });
  // entablature + bracketed eave
  box(B, Fs, -0.05, len + 0.05, top - 1.5, top, 0, 0.08, C.stone, 'f');
  if (near) moulding(B, Fs, -0.1, len + 0.1, [[0.08, top - 0.6], [0.3, top - 0.45], [0.3, top - 0.3], [0.9, top - 0.15], [0.9, top]], C.dressed);
  else moulding(B, Fs, -0.1, len + 0.1, [[0.08, top - 0.5], [0.9, top - 0.15], [0.9, top]], C.dressed);
  if (near) for (let u = 0.35; u < len; u += 0.75) box(B, Fs, u - 0.08, u + 0.08, top - 0.45, top - 0.15, 0.3, 0.85, C.stoneLight, 'fblrd');
}

function towerRoof({ B, near }, F, u0, u1, c0, c1) {
  B.F = F;
  const y = TOP.tower, o = 0.95;
  B.use('roof');
  B.uvp = (p, nx, ny, nz) => { const q = F.inv(p); return [q[0] + q[2], q[1] * 2.2]; };
  frustum(B, F, u0 - o, u1 + o, c0 - o, c1 + o, y, y + 2.9, (u1 - u0) / 2 + o - 0.12, C.tile, { top: false });
  B.uvp = null;
  B.use('paint');
  // lead hip rolls from the eave corners to the apex (the bare pyramid read as one flat orange solid: QA oldtown-32)
  const um = (u0 + u1) / 2, cm = (c0 + c1) / 2, ap = F(um, y + 2.9, cm);
  for (const [cu, cc] of [[u0 - o, c0 - o], [u1 + o, c0 - o], [u1 + o, c1 + o], [u0 - o, c1 + o]]) {
    const e = F(cu, y, cc), dx = ap[0] - e[0], dz = ap[2] - e[2], L = Math.hypot(dx, dz) || 1, w = 0.11;
    const sx = (-dz / L) * w, sz = (dx / L) * w, lift = 0.07;
    const top0 = [e[0], e[1] + lift, e[2]], top1 = [ap[0], ap[1] + lift, ap[2]];
    B.oquad([e[0] + sx, e[1], e[2] + sz], [ap[0] + sx, ap[1], ap[2] + sz], top1, top0, C.lead, [sx, 0.5, sz]);
    B.oquad([e[0] - sx, e[1], e[2] - sz], [ap[0] - sx, ap[1], ap[2] - sz], top1, top0, C.lead, [-sx, 0.5, -sz]);
  }
  const p = F(um, 0, cm);
  revolve(B, p[0], p[2], [[0.18, y + 2.7], [0.18, y + 3.0], [0.12, y + 3.15], [0.13, y + 3.3], [0.0, y + 3.5]], near ? 8 : 4, C.lead, { cap: false });
}

function pavilionFront(ctx, Fs, len) {
  const { B, near, T } = ctx;
  B.F = Fs;
  const mid = len / 2;
  let gmin = Infinity;
  for (let u = 0; u <= len; u += 2) gmin = Math.min(gmin, ctx.gAt(Fs(u, 0, 0.5)));
  // rusticated base with the portal
  const portal = { uc: mid, w: 2.9, y0: gmin - 0.5, ys: T + 3.2, arch: true, depth: 0.9, back: 'door' };
  B.use('stone'); B.pat = 4;
  const hp = archOutline(portal.uc - portal.w / 2, portal.uc + portal.w / 2, portal.y0, portal.ys, near ? 12 : 6);
  if (near) wallWithHoles(B, Fs, 0, len, gmin - 1.5, T + 10.9, 0, [hp], C.rustic, { depth: 0 });
  else box(B, Fs, 0, len, gmin - 1.5, T + 10.9, -0.01, 0, C.rustic, 'f');
  B.pat = 0;
  if (near) reveal(B, Fs, hp, 0, portal.depth, C.reveal, true);
  B.use('paint');
  planeFan(B, Fs, hp, near ? -portal.depth : 0.03, near ? C.glass : C.door);
  if (near) portalDoor(B, Fs, mid, gmin, T + 3.2, -portal.depth);
  B.use('stone');
  // aedicule: columns on pedestals, entablature, segmental pediment
  for (const s of [-1, 1]) {
    const cu = mid + s * 2.15;
    box(B, Fs, cu - 0.42, cu + 0.42, gmin - 0.5, T + 1.4, 0, 0.75, C.dressed, 'fblrt');
    const p = Fs(cu, 0, 0.38);
    if (near) revolve(B, p[0], p[2], [[0.3, T + 1.4], [0.28, T + 1.6], [0.26, T + 5.0], [0.36, T + 5.3], [0.4, T + 5.5]], 14, C.stoneLight, { cap: true });
    else box(B, Fs, cu - 0.28, cu + 0.28, T + 1.4, T + 5.5, 0.1, 0.66, C.stoneLight, 'flr');
  }
  box(B, Fs, mid - 2.75, mid + 2.75, T + 5.5, T + 6.3, 0, 0.82, C.dressed, 'fblrtd');
  {
    const seg = near ? 10 : 4, pr = 2.95, rise = 1.0, ped = [];
    for (let k = 0; k <= seg; k++) { const t = -1 + (2 * k) / seg; ped.push([mid + t * pr, T + 6.3 + rise * Math.cos((t * Math.PI) / 2)]); }
    bandAlong(B, Fs, ped, 0.25, 0.85, C.dressed);
    planeFan(B, Fs, [[mid - pr, T + 6.3], ...ped.slice(1, -1), [mid + pr, T + 6.3]], 0.3, C.stoneLight);
  }
  // cartouches with coats of arms (relief) and the plaques
  for (const s of [-1, 1]) {
    const cu = mid + s * 8.2;
    box(B, Fs, cu - 1.0, cu + 1.0, T + 5.8, T + 8.6, 0, 0.22, C.dressed, 'fblrtd');
    box(B, Fs, cu - 0.62, cu + 0.62, T + 6.2, T + 8.0, 0.22, 0.32, mix(C.dressed, C.rusticDark, 0.5), 'fblrtd');
    if (near) vaudArms(B, Fs, cu, T + 6.3, 0.32);
    box(B, Fs, cu - 1.4, cu + 1.4, T + 2.0, T + 3.4, 0, 0.12, mix(C.dressed, C.rusticDark, 0.25), 'fblrt');
  }
  band(ctx, Fs, -0.3, len + 0.3, T + 10.9, 0.7, 0.25);
  // piano nobile: three tall arched windows between paired columns
  const pitch = 6.1; // photo rum-5: the three windows form one arcade in the middle of the front
  const wins = [-1, 0, 1].map((k) => ({ uc: mid + k * pitch, w: 3.4, y0: T + 12.4, ys: T + 18.1, arch: true, depth: 0.55, back: 'window', frame: true, keystone: true, sill: true, mullion: true }));
  zone(ctx, Fs, 0, len, T + 11.6, T + 20.6, 3, C.stone, wins);
  if (near) {
    const ySpr = T + 18.1, R0 = 1.95;
    for (const k of [-1.5, -0.5, 0.5, 1.5]) {
      const cb = mid + k * pitch, out = Math.abs(k) > 1;
      // pedestal, paired columns (one at the ends) and the impost block the arches spring from
      const a = out && k < 0 ? cb + 0.1 : cb - 0.95, b = out && k > 0 ? cb - 0.1 : cb + 0.95;
      box(B, Fs, a, b, T + 11.6, T + 12.75, 0, 0.78, C.dressed, 'flrt');
      box(B, Fs, a, b, ySpr - 0.55, ySpr, 0, 0.7, C.dressed, 'flrtd');
      for (const s of [-1, 1]) {
        if (out && s * k > 0) continue;
        const p = Fs(cb + s * 0.52, 0, 0.4);
        revolve(B, p[0], p[2], [[0.34, T + 12.75], [0.3, T + 12.95], [0.27, T + 13.05], [0.24, ySpr - 1.15], [0.27, ySpr - 1.05], [0.38, ySpr - 0.55]], 12, C.stoneLight, { cap: false });
      }
      // carved spandrel ornament
      const pts = []; for (let i = 0; i < 12; i++) { const t = (2 * Math.PI * i) / 12; pts.push([cb + 0.5 * Math.cos(t), T + 19.75 + 0.55 * Math.sin(t)]); }
      planeFan(B, Fs, pts, 0.16, C.rustic);
      bandAlong(B, Fs, [...pts, pts[0]], 0.12, 0.24, C.dressed);
    }
    for (const w of wins) {
      for (const [rr, wd, d] of [[R0, 0.3, 0.3], [R0 + 0.3, 0.22, 0.42]]) {
        const arc = []; for (let i = 0; i <= 14; i++) { const t = Math.PI - (Math.PI * i) / 14; arc.push([w.uc + rr * Math.cos(t), ySpr + rr * Math.sin(t)]); }
        bandAlong(B, Fs, arc, wd, d, wd > 0.25 ? C.stoneLight : C.dressed);
      }
    }
    // corner pilasters and the carved trophies beside the arcade
    for (const s of [-1, 1]) {
      const e = mid + s * (len / 2 - 0.75);
      box(B, Fs, e - 0.6, e + 0.6, T + 11.6, T + 20.6, 0, 0.14, C.dressed, 'flr');
      const cu = mid + s * 12.0;
      box(B, Fs, cu - 0.75, cu + 0.75, T + 14.4, T + 18.6, 0, 0.1, C.stoneLight, 'flrtd');
      for (let i = 0; i < 9; i++) { const a = cu - 0.5 + hash(i, 31) * 0.6, y = T + 14.7 + i * 0.41; box(B, Fs, a, a + 0.35, y, y + 0.36, 0.1, 0.18 + 0.12 * hash(i, 37), mix(C.stoneLight, C.rustic, hash(i, 41)), 'flrtd'); }
    }
  }
  // frieze with the inscription, cornice (deep, bracketed)
  zone(ctx, Fs, 0, len, T + 20.6, TOP.pav, 0, C.stoneLight, []);
  band(ctx, Fs, -0.2, len + 0.2, T + 20.6, 0.3, 0.16);
  if (near) { B.use('paint'); inscription(B, Fs, 'UNIVERSITE · MUSEES · BIBLIOTHEQUE', mid, T + 21.2, 0.62, 0.02, C.letters); B.use('stone'); }
  band(ctx, Fs, -0.2, len + 0.2, T + 22.1, 0.3, 0.2);
  cornice(ctx, Fs, -1.4, len + 1.4, TOP.pav, 1.8, true);
}

function pavilionSide(ctx, Fs, len, side) {
  const { B, T } = ctx;
  B.F = Fs;
  const uc = len / 2 + 1.0;
  zone(ctx, Fs, 0, len, T - 3, T + 10.9, 4, C.rustic, [{ uc, w: 1.6, y0: T + 4.0, ys: T + 7.2, arch: true, depth: 0.4, back: 'window', frame: true }]);
  band(ctx, Fs, -0.3, len + 0.3, T + 10.9, 0.7, 0.25);
  zone(ctx, Fs, 0, len, T + 11.6, T + 20.6, 3, C.stone, [{ uc, w: 3.0, y0: T + 12.4, ys: T + 18.1, arch: true, depth: 0.5, back: 'window', frame: true, keystone: true, sill: true }]);
  zone(ctx, Fs, 0, len, T + 20.6, TOP.pav, 0, C.stoneLight, []);
  band(ctx, Fs, -0.2, len + 0.2, T + 20.6, 0.3, 0.16);
  band(ctx, Fs, -0.2, len + 0.2, T + 22.1, 0.3, 0.2);
  if (side > 0) cornice(ctx, Fs, -1.4, len + 0.2, TOP.pav, 1.8, true);
  else cornice(ctx, Fs, -0.2, len + 1.4, TOP.pav, 1.8, true);
}

/** Front steps of the pavilion, treads at the terrain heights (the bike rides the terrain). */
export const STAIR = { rise: 0.16, run: 0.38 };

/**
 * The perron in front of the pavilion: fixed 0.16 m risers on 0.38 m treads from the terrace (T) down to where the
 * stair line meets the square. ground(u, c) = terrain height. Returns [[c, y], ...] (tread fronts; last = foot).
 * Shared by the model and the colliders (a deck along the flight).
 */
export function stairLine(T, ground, u0 = PLAN.steps[0], u1 = PLAN.steps[1], c0 = PLAN.pav.c1) {
  const g = (c) => { let s = 0, n = 0; for (let u = u0 + 1; u <= u1 - 1; u += 1.5) { s += ground(u, c); n++; } return s / n; };
  const line = [];
  let c = c0, y = T;
  while (y > g(c) - 0.02 && c < c0 + 16) { line.push([c, y]); c += STAIR.run; y -= STAIR.rise; }
  line.push([c, y + STAIR.rise]);
  return line;
}

function steps({ B, near, T }, F, u0, u1, c0, ground) {
  // the DTM models the flight as a smooth bank; the treads sit on top of it
  B.F = F;
  B.use('stone'); B.pat = 0;
  const gmin = (c) => { let m = Infinity; for (let u = u0; u <= u1; u += 1.5) m = Math.min(m, ground(u, c)); return m; };
  const riser = mix(C.rusticDark, C.stone, 0.35), tread = C.dressed;
  const line = stairLine(T, ground, u0, u1, c0);
  for (let i = 0; i < line.length - 1; i++) {
    const [c, y] = line[i], run = STAIR.run;
    box(B, F, u0, u1, gmin(c + run) - 0.4, y, c, c + run + 0.02, riser, 'ft', tread);
    if (near) box(B, F, u0, u1, y - 0.03, y + 0.015, c + run - 0.04, c + run + 0.05, tread, 'ft'); // nosing
  }
  // cheek walls with a coping that follows the flight
  for (const [a, b] of [[u0 - 0.7, u0], [u1, u1 + 0.7]]) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ca, ya] = line[i], [cb] = line[i + 1];
      box(B, F, a, b, gmin(cb) - 0.4, ya + 0.75, ca, cb, C.rustic, 'flrt', C.dressed);
    }
  }
}

/** Panelled double door (oak, raised fielded panels, rails, bronze ring pulls) under a glazed fanlight with a
 *  radiating iron grille; c = the door plane (inside the reveal). */
export function portalDoor(B, Fs, mid, y0, ys, c, half = 1.25) {
  const oak = rgb('#4a3424'), oakLight = rgb('#5d4330'), oakDark = rgb('#2e2016'), iron = rgb('#24221f');
  B.use('paint');
  for (const s of [-1, 1]) {
    const ua = s < 0 ? mid - half : mid + 0.02, ub = s < 0 ? mid - 0.02 : mid + half;
    box(B, Fs, ua, ub, y0, ys, c, c + 0.07, oak, 'flr');
    // stiles / rails frame, then three fielded panels (the middle one tallest)
    const rows = [[y0 + 0.25, y0 + 1.05], [y0 + 1.25, ys - 1.1], [ys - 0.9, ys - 0.2]].filter(([a, b]) => b - a > 0.2);
    for (const [ya, yb] of rows) {
      box(B, Fs, ua + 0.16, ub - 0.16, ya, yb, c + 0.07, c + 0.1, oakDark, 'f');            // sunk field shadow
      box(B, Fs, ua + 0.22, ub - 0.22, ya + 0.06, yb - 0.06, c + 0.1, c + 0.13, oakLight, 'flrtd'); // raised panel
    }
    // studs on the rails
    for (const yr of [y0 + 1.15, ys - 1.0]) for (let k = 0; k < 4; k++) { const u = ua + 0.2 + (k * (ub - ua - 0.4)) / 3; box(B, Fs, u - 0.025, u + 0.025, yr - 0.025, yr + 0.025, c + 0.07, c + 0.11, iron, 'flrtd'); }
    // ring pull
    const ur = s < 0 ? ub - 0.18 : ua + 0.18, yr = y0 + 1.15;
    box(B, Fs, ur - 0.06, ur + 0.06, yr + 0.08, yr + 0.2, c + 0.07, c + 0.12, C.bronze, 'flrtd');
    box(B, Fs, ur - 0.09, ur + 0.09, yr - 0.12, yr - 0.08, c + 0.1, c + 0.13, C.bronzeDark, 'flrtd');
  }
  box(B, Fs, mid - half - 0.07, mid + half + 0.07, ys - 0.06, ys + 0.06, c, c + 0.14, oakDark, 'fbt'); // transom
  for (let k = -4; k <= 4; k++) { const t = (k / 9) * Math.PI; box(B, Fs, mid + Math.sin(t) * 0.56 * half - 0.02, mid + Math.sin(t) * 0.56 * half + 0.02, ys, ys + Math.cos(t) * 1.04 * half, c + 0.03, c + 0.06, iron, 'f'); }
  B.use('stone');
}

/** Vaud arms carved in relief and painted: per fess argent (with "LIBERTE ET PATRIE") and vert, on a slightly
 *  convex shield (the centre stands proud, so the faces catch the light differently), with a moulded border. */
function vaudArms(B, Fs, uc, y0, c) {
  const W = 0.47, H = 1.5, yd = y0 + 0.55;      // half width, height, fess line
  const ring = [];
  ring.push([uc - W, y0 + H], [uc + W, y0 + H]);
  for (let k = 0; k <= 10; k++) { const t = k / 10; ring.push([uc + W * Math.cos(t * Math.PI / 2), y0 + 0.5 - 0.5 * Math.sin(t * Math.PI / 2)]); }
  for (let k = 9; k >= 0; k--) { const t = k / 10; ring.push([uc - W * Math.cos(t * Math.PI / 2), y0 + 0.5 - 0.5 * Math.sin(t * Math.PI / 2)]); }
  const bulge = (u) => c + 0.06 + 0.03 * (1 - Math.abs(u - uc) / W);
  const P = (u, y) => Fs(u, y, bulge(u));
  // stone body (sides) so it reads as a carved relief
  B.use('stone'); B.pat = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    B.oquad(Fs(a[0], a[1], c), Fs(b[0], b[1], c), P(b[0], b[1]), P(a[0], a[1]), C.dressed, Fs.dir((a[1] + b[1]) / 2 > y0 + 0.75 ? 0 : (a[0] + b[0]) / 2 - uc, (a[1] + b[1]) / 2 > y0 + 0.75 ? 1 : -0.6, 0.2));
  }
  B.use('paint');
  // faces: fan from points on the centre line, split at the fess line (argent above, vert below)
  const argent = rgb('#e3ddcf'), vert = rgb('#2e7a3f');
  const clipY = (pts, lo, hi) => pts.map(([u, y]) => [u, Math.min(hi, Math.max(lo, y))]);
  for (const [lo, hi, col] of [[yd, y0 + H, argent], [y0 - 0.01, yd, vert]]) {
    const pts = clipY(ring, lo, hi), cx = uc, cy = (lo + hi) / 2;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) continue;
      B.otri(P(cx, cy), P(a[0], a[1]), P(b[0], b[1]), scale(col, 0.92 + 0.08 * (1 - Math.abs((a[0] + b[0]) / 2 - uc) / W)), Fs.dir(0, 0, 1));
    }
  }
  // moulded border and the motto
  B.use('stone');
  const border = ring.map(([u, y]) => [u, y]);
  bandAlong(B, Fs, border, 0.05, 0.03, mix(C.dressed, C.stoneLight, 0.5), { closed: true, c: c + 0.06 });
  B.use('paint');
  inscription(B, Fs, 'LIBERTE', uc, y0 + 1.18, 0.11, bulge(uc) + 0.004, rgb('#3d3a33'));
  inscription(B, Fs, 'ET PATRIE', uc, y0 + 0.92, 0.11, bulge(uc) + 0.004, rgb('#3d3a33'));
  B.use('stone');
}

function sphinxColumns({ B, near, T }, F) {
  B.F = F;
  for (const u of SPHINX_U) {
    const c = SPHINX_C;
    const p = F(u, 0, c);
    B.use('stone'); B.pat = 0;
    box(B, F, u - 0.95, u + 0.95, T - 0.6, T + 2.2, c - 0.95, c + 0.95, C.dressed, 'fblrt');
    if (near) moulding(B, F, u - 1.0, u + 1.0, [[0, T + 2.2], [0.1, T + 2.3], [0.1, T + 2.45]], C.dressed, { c: c + 0.95 });
    revolve(B, p[0], p[2], [[0.75, T + 2.2], [0.72, T + 2.45], [0.6, T + 2.6], [0.56, T + 2.8], [0.5, T + 16.4], [0.58, T + 16.6], [0.72, T + 17.3], [0.85, T + 17.8]], near ? 18 : 8, C.column, { cap: false, colFn: (i) => (i >= 4 || i < 3 ? C.dressed : C.column) });
    box(B, F, u - 0.95, u + 0.95, T + 17.8, T + 18.25, c - 0.95, c + 0.95, C.dressed, 'fblrtd');
    // bronze winged sphinx (stylised: body, head, raised wings)
    B.use('paint');
    const y = T + 18.25;
    box(B, F, u - 0.35, u + 0.35, y, y + 0.9, c - 0.85, c + 0.6, C.bronze, 'fblrt');
    box(B, F, u - 0.25, u + 0.25, y + 0.6, y + 1.7, c + 0.35, c + 0.85, C.bronze, 'fblrt');
    box(B, F, u - 0.2, u + 0.2, y + 1.6, y + 2.05, c + 0.45, c + 0.9, C.bronzeDark, 'fblrt');
    for (const s of [-1, 1]) {
      const a = F(u + s * 0.3, y + 0.9, c - 0.4), b = F(u + s * 0.3, y + 1.0, c + 0.3), d = F(u + s * 0.9, y + 2.4, c - 0.2), e = F(u + s * 0.75, y + 2.0, c - 1.0);
      B.oquad(a, b, d, e, C.bronze, F.dir(s, 0.3, 0));
      B.oquad(a, e, d, b, C.bronzeDark, F.dir(-s, -0.3, 0));
    }
  }
}
// beside the pavilion at the front of the terrace (photos: ~4.5 m out from its sides); the south one sits 1.4 m
// further out so the footway from the south portico to the perron (u ≈ 73.8) stays free
export const SPHINX_U = [33.6, 75.3];
export const SPHINX_C = 8.6;

function endBlock(ctx, F, e, side) {
  const { B } = ctx;
  const T = ctx.T;
  // front (c = e.c1), outer end, rear, inner side (above the wing)
  const front = subFrame(F, e.u0, e.c1, 1, 0);
  const w = e.u1 - e.u0, d = e.c1 - e.c0;
  B.F = front;
  const mid = w / 2;
  zone(ctx, front, 0, w, T - 3, T + 10.4, 2, C.rustic, [{ uc: mid, w: 2.2, y0: T - 0.2, ys: T + 3.2, arch: true, depth: 0.6, back: 'window', frame: true }, ...[-1, 1].map((s) => ({ uc: mid + s * 4.0, w: 1.3, y0: T + 6.4, ys: T + 8.3, arch: true, depth: 0.35, back: 'window' }))]);
  band(ctx, front, -0.1, w + 0.1, T + 10.4, 0.55, 0.14);
  zone(ctx, front, 0, w, T + 10.95, T + 18.2, 3, C.stone, [{ uc: mid, w: 3.0, y0: T + 11.9, ys: T + 15.6, arch: true, depth: 0.45, back: 'window', frame: true, keystone: true, sill: true, mullion: true }]);
  // attic loggia: five small arches
  zone(ctx, front, 0, w, T + 18.2, TOP.end - 1.3, 3, C.stoneLight, [-2, -1, 0, 1, 2].map((k) => ({ uc: mid + k * 1.75, w: 1.0, y0: T + 18.9, ys: T + 20.2, arch: true, depth: 0.5, back: 'dark' })));
  cornice(ctx, front, -0.2, w + 0.2, TOP.end, 1.25, true);
  // outer end (39.8 m) and rear: wing-like bays
  const outer = side < 0 ? subFrame(F, e.u0, e.c0, 0, 1) : subFrame(F, e.u1, e.c1, 0, -1);
  B.F = outer;
  const nb = 10, bay = d / nb;
  const bays = Array.from({ length: nb }, (_, i) => (i + 0.5) * bay);
  let gm = Infinity;
  for (let u = 0; u <= d; u += 2) { const p = outer(u, 0, 1); gm = Math.min(gm, hfY(ctx, p)); }
  zone(ctx, outer, 0, d, gm - 1.5, T + 10.4, 2, C.rustic, bays.map((uc) => ({ uc, w: 1.4, y0: Math.max(gm + 0.6, T + 0.2), ys: T + 3.8, arch: true, depth: 0.35, back: 'window' })));
  band(ctx, outer, -0.1, d + 0.1, T + 10.4, 0.55, 0.14);
  zone(ctx, outer, 0, d, T + 10.95, T + 18.2, 3, C.stone, bays.map((uc) => ({ uc, w: 1.9, y0: T + 11.9, ys: T + 15.0, arch: true, depth: 0.35, back: 'window', frame: true, mullion: true, sill: true })));
  zone(ctx, outer, 0, d, T + 18.2, TOP.end - 1.3, 3, C.stoneLight, bays.map((uc) => ({ uc, w: 0.9, y0: T + 18.9, ys: T + 20.0, arch: true, depth: 0.3, back: 'window' })));
  cornice(ctx, outer, -0.2, d + 0.2, TOP.end, 1.25, true);
  // rear end of the block and the inner side above the wing roof
  const rear = subFrame(F, e.u1, e.c0, -1, 0);
  B.F = rear;
  B.use('stone'); B.pat = 3;
  box(B, rear, 0, w, T + 4, TOP.end, -0.02, 0, C.stone, 'f');
  cornice(ctx, rear, -0.2, w + 0.2, TOP.end, 1.0, false);
  const inner = side < 0 ? subFrame(F, e.u1, e.c1, 0, -1) : subFrame(F, e.u0, e.c0, 0, 1);
  B.F = inner;
  B.use('stone'); B.pat = 3;
  // full height over the 2.2 m that stand proud of the wing front, above the wing roof elsewhere
  const proud = e.c1 - 0;
  const ia = side < 0 ? 0 : d - proud, ib = side < 0 ? proud : d;
  box(B, inner, ia, ib, T - 3, TOP.end, -0.02, 0, C.rustic, 'f');
  box(B, inner, 0, d, TOP.wing - 1.0, TOP.end, -0.02, 0, C.stone, 'f');
  cornice(ctx, inner, -0.2, d + 0.2, TOP.end, 1.0, false);
}

function hfY(ctx, p) { return ctx.hf ? ctx.hf.getHeight(p[0], p[2]) : ctx.T; }

/** LOD2 roof triangles: pitched → tiles; flat (court halls) → glazed skylights with ridges. */
function roofs({ B, near }, F, R) {
  B.F = F;
  for (let i = 0; i < R.length; i += 9) {
    const V = (k) => F(R[i + 3 * k], R[i + 3 * k + 1], R[i + 3 * k + 2]);
    const a = V(0), b = V(1), c = V(2);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const L = Math.hypot(...n) || 1;
    const flat = Math.abs(n[1]) / L > 0.995;
    // skip the LOD2 tower caps (the model has its own roofs)
    const cu = (R[i] + R[i + 3] + R[i + 6]) / 3, cc = (R[i + 2] + R[i + 5] + R[i + 8]) / 3, cy = (R[i + 1] + R[i + 4] + R[i + 7]) / 3;
    if (cy > TOP.tower - 0.5 && PLAN.towers.some(([u0, u1]) => cu > u0 - 0.5 && cu < u1 + 0.5) && cc > PLAN.towerZone.c0 - 0.5 && cc < PLAN.towerZone.c1 + 0.5) continue;
    if (flat && cy < TOP.wing) {
      B.use('glass');
      B.uvp = null;
    } else {
      B.use('roof');
      const h = Math.hypot(n[0], n[2]) || 1, dx = n[0] / h, dz = n[2] / h;
      B.uvp = (p) => [p[0] * -dz + p[2] * dx, -(p[0] * dx + p[2] * dz) / Math.max(0.3, Math.abs(n[1]) / L)];
    }
    const col = flat && cy < TOP.wing ? C.skylight : scale(C.tile, 0.9 + 0.2 * hash(i, 5));
    if (n[1] < 0) B.tri(a, c, b, col); else B.tri(a, b, c, col);
    B.uvp = null;
  }
  // skylight glazing bars over the court halls
  if (near) {
    B.use('paint');
    for (const [u0, u1, c0, c1, y] of [[2.9, 39.9, -23.1, -12.1, 523.5], [79.5, 107.4, -21.7, -13.2, 524.6]]) {
      for (let u = u0 + 0.9; u < u1; u += 1.2) box(B, F, u - 0.04, u + 0.04, y + 0.01, y + 0.09, c0, c1, C.skyFrame, 'tlr');
      box(B, F, u0, u1, y + 0.01, y + 0.15, (c0 + c1) / 2 - 0.12, (c0 + c1) / 2 + 0.12, C.skyFrame, 'tfb');
    }
  }
}
