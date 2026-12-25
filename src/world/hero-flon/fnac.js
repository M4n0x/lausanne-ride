// The Fnac: house 800 under the Terrasse Jean-Monnet (Rue de Genève 2-6), its three floors between the street and the square (w19, report 62).
// Street: grey stone pillars, an arcade in the west with the main entrance, belt, two pale storeys with grooved pilasters, black hanging banners; court at the
// foot of the escalators: glass front, canopy, dark panel with the white logo; Route de Bel-Air: big openings of the café; the three-sided totem.
// Data: pipeline/hero-flon/{fnac,fnac_letters}.json → flon.json `fnac`. Drawn instead of the generic house. Node-safe (no three.js, no DOM). Owner: hero-flon agent.
import earcut from 'earcut';
import { hex, mul, rnd, outwardNormals } from './kit.js';
import { SHOP } from './layout.js';

const N = {
  pale: hex('#cbc2af'), panel: hex('#d5cdbc'), block: hex('#c8bfab'), cornice: hex('#d0c8b7'), grey: hex('#8f897d'), greyBlock: hex('#99938a'), belt: hex('#c1b8a5'), dark: hex('#2b2c2d'),
  black: hex('#141516'), white: hex('#f6f6f4'), orange: hex('#eb9b00'), frame: hex('#24272a'), casement: hex('#dfe0da'), brick: hex('#c3cbc4'), green: hex('#2c3b38'), glass: hex('#5b6a70'),
  blind: hex('#e6e6e1'), red: hex('#b3203a'), steel: hex('#8d9194'), pipe: hex('#6f706d'), soffit: hex('#6b6862'), wood: hex('#8a5a36'), concrete: hex('#b1aca1'), leaf: hex('#4d6b35'),
};
const HALF = 0.5;                     // m: half a pillar or pilaster, from the edge of the bay
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const along = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
/** Frame of a front a → b, left to right for who stands before it; heights above sea level. */
const front = (k, a, b) => { const l = len(a, b); return Object.assign(k.frame(a, b, [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], 0), { kit: k }); };
const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Corners of the bays along the street front. */
export function streetBays(d) {
  const p = d.street.p, S = [0]; for (let i = 1; i < p.length; i++) S.push(S[i - 1] + len(p[i - 1], p[i]));
  const L = S[S.length - 1], w = []; for (const [n, m] of d.street.bays) { const used = w.reduce((a, b) => a + b, 0); for (let i = 0; i < n; i++) w.push(m || (L - used) / n); }
  const at = (s) => { let i = 1; while (i < p.length - 1 && S[i] < s) i++; return along(p[i - 1], p[i], (s - S[i - 1]) / (S[i] - S[i - 1])); };
  let s = 0; const out = [at(0)]; for (const m of w) { s += m; out.push(at(Math.min(L, s))); }
  return out;
}

/** The word "fnac", h metres high from the base line to the top of the f, `depth` thick, its back at w; upright: read from bottom to top. */
export function logo(k, F, L, u, y, h, w, { depth = 0.06, col = N.white, side = N.white, upright = false, flat = false } = {}) {
  const M = upright ? ([a, b], o) => F.P(u - b * h, y + a * h, o) : ([a, b], o) => F.P(u + a * h, y + b * h, o), f = w + depth;
  for (const { outer, holes } of L.letters) {
    const all = [...outer, ...holes.flat()], cut = []; let n = outer.length; for (const q of holes) { cut.push(n); n += q.length; }
    const t = earcut(all.flat(), cut);
    for (let i = 0; i < t.length; i += 3) k.tri('paint', M(all[t[i]], f), M(all[t[i + 1]], f), M(all[t[i + 2]], f), col, F.n);
    if (flat) continue;
    [outer, ...holes].forEach((r, j) => {
      const s = Math.sign(area(r)) * (j ? -1 : 1);
      r.forEach((a, i) => { const b = r[(i + 1) % r.length], n0 = M([(b[1] - a[1]) * s, -(b[0] - a[0]) * s], 0), o = M([0, 0], 0); k.quad('paint', M(a, w), M(b, w), M(b, f), M(a, f), side, [n0[0] - o[0], n0[1] - o[1], n0[2] - o[2]]); });
    });
  }
}

/** The faces of a box that can be seen: f front, l r its sides, t top, b bottom. */
function part(F, mat, u0, u1, y0, y1, w0, w1, col, see = 'f') {
  const p = F.P, k = F.kit, m = (v, s) => [v[0] * s, 0, v[2] * s];
  if (see.includes('f')) F.rect(mat, u0, u1, y0, y1, w1, col);
  if (see.includes('l')) k.quad(mat, p(u0, y0, w0), p(u0, y0, w1), p(u0, y1, w1), p(u0, y1, w0), col, m(F.t, -1));
  if (see.includes('r')) k.quad(mat, p(u1, y0, w0), p(u1, y0, w1), p(u1, y1, w1), p(u1, y1, w0), col, m(F.t, 1));
  if (see.includes('t')) k.quad(mat, p(u0, y1, w0), p(u1, y1, w0), p(u1, y1, w1), p(u0, y1, w1), col, [0, 1, 0]);
  if (see.includes('b')) k.quad(mat, p(u0, y0, w0), p(u1, y0, w0), p(u1, y0, w1), p(u0, y0, w1), col, [0, -1, 0]);
}
/** Grooved stone: blocks one over the other between the heights a and b, standing out of the wall; see: the sides that are free. */
function blocks(F, u0, u1, a, b, w0, w1, col, h = 0.47, see = 'lr', mat = col === N.greyBlock ? 'ashlar' : 'paint') {
  const n = Math.max(1, Math.round((b - a) / h)), H = (b - a) / n;
  for (let i = 0; i < n; i++) part(F, mat, u0, u1, a + i * H + 0.035, a + (i + 1) * H - 0.035, w0, w1, col, `fb${see}`);
}
/** The cornice under the terrace. */
function cornice(kits, a, b, v) { for (const k of kits) { const F = front(k, a, b); for (const [y0, y1, w] of [[v.eave, 493.02, 0.2], [493.02, 493.3, 0.42], [493.3, v.top, 0.66]]) part(F, 'paint', 0, F.len, y0, y1, 0, w, N.cornice, 'fbtlr'.slice(0, y1 === v.top ? 5 : 2)); } }

/** A window: jambs, glass, two casements with a transom; round: radius of its upper corners. */
function pane(F, h, { deep = 0.34, round = 0, frame = N.casement, wall = N.pale, cols = 2, transom = 0.72, glass = N.glass } = {}) {
  F.reveal('paint', h, deep, N.brick); F.rect('glass', h.u0, h.u1, h.y0, h.y1, -deep, glass);
  const H = h.y1 - h.y0, W = h.u1 - h.u0, b = (u0, u1, y0, y1, see = 'f') => part(F, 'metal', u0, u1, y0, y1, -deep, -deep + 0.09, frame, see);
  b(h.u0, h.u0 + 0.08, h.y0, h.y1); b(h.u1 - 0.08, h.u1, h.y0, h.y1); b(h.u0, h.u1, h.y0, h.y0 + 0.09); b(h.u0, h.u1, h.y1 - 0.09, h.y1);
  for (let i = 1; i < cols; i++) b(h.u0 + (W * i) / cols - 0.05, h.u0 + (W * i) / cols + 0.05, h.y0, h.y1, 'flr');
  if (transom) b(h.u0, h.u1, h.y0 + H * transom, h.y0 + H * transom + 0.07);
  if (round) corners(F, h, round, wall);
}
function corners(F, h, r, col) {
  for (const [u, s] of [[h.u0, 1], [h.u1, -1]]) {
    const c = [u + s * r, h.y1 - r], q = [0, 1, 2, 3].map((i) => [c[0] - s * r * Math.cos((i * Math.PI) / 6), c[1] + r * Math.sin((i * Math.PI) / 6)]);
    for (let i = 0; i < 3; i++) F.tri('paint', [u, h.y1, 0], [...q[i], 0], [...q[i + 1], 0], col);
  }
}
/** Shop glass between u0 and u1 with dark frames every `step` metres and a rail over the doors. */
function shopGlass(k, F, u0, u1, y0, y1, w, floor, { kind = SHOP.shop, step = 1.6, rail = 2.45, frame = N.frame } = {}) {
  k.shop = { kind, floor }; F.rect('glass', u0, u1, y0, y1, w, N.glass); k.shop = null;
  const n = Math.max(1, Math.round((u1 - u0) / step)), b = (a, c, d, e, see) => part(F, 'metal', a, c, d, e, w, w + 0.09, frame, see);
  for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; b(Math.max(u0, u - 0.04), Math.min(u1, u + 0.04), y0, y1, 'flr'); }
  b(u0, u1, y0, y0 + 0.12); b(u0, u1, y1 - 0.09, y1); if (rail && y0 + rail < y1 - 0.3) b(u0, u1, y0 + rail, y0 + rail + 0.09, 'fb');
}
/** A pair of glazed doors around u, w metres wide. */
function doors(F, u, w, y, o, h = 2.4) {
  const b = (a, c, d, e, f = 0.12, col = N.black) => F.box('metal', a, c, d, e, o, o + f, col);
  b(u - w / 2 - 0.07, u - w / 2, y, y + h); b(u + w / 2, u + w / 2 + 0.07, y, y + h); b(u - w / 2 - 0.07, u + w / 2 + 0.07, y + h, y + h + 0.14); b(u - 0.05, u + 0.05, y, y + h);
  b(u - w / 2, u + w / 2, y, y + 0.1);
  for (const s of [-1, 1]) b(u + s * 0.13 - 0.02, u + s * 0.13 + 0.02, y + 0.85, y + 1.45, 0.2, N.steel);
}

export function buildFnac(near, far, d, groundAt) {
  const both = [near, far], v = d.levels, info = { logos: [] }, L = d.letters;
  const put = (what, k, F, ...a) => { logo(k, F, L, ...a); if (k === near) info.logos.push({ what, at: F.P(a[0], a[1], a[3]).map((q) => +q.toFixed(2)), h: a[2], n: [F.n[0], F.n[2]] }); };
  const low = (a, b, o = 0.7) => { const l = len(a, b), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; return Math.min(...[0, 0.33, 0.67, 1].map((u) => { const q = along(a, b, u); return groundAt(q[0] + n[0] * o, q[1] + n[1] * o); })); };
  street(near, far, d, low, put, groundAt); tip(near, far, d, low, put); slope(near, far, d, low); deck(near, far, d, groundAt); court(near, far, d, groundAt, put); west(near, far, d, low); totem(near, far, d, put);
  // what is left of the outline: plain walls (round the lift, beside the escalators, in the pavement)
  for (const [a, b] of d.rest) { const y = low(a, b, 0.25) - 0.5; if (y < 492.6) for (const k of both) { const F = front(k, a, b); F.rect('paint', 0, F.len, y, v.top - 0.12, 0, N.pale); } }
  return info;
}

function street(near, far, d, low, put, groundAt) {
  const c = streetBays(d), S = d.street, v = d.levels, m = c.length - 1;
  const pipes = new Set(S.pipes);
  for (let i = 0; i < m; i++) {
    const a = c[i], b = c[i + 1], F = front(near, a, b), G = front(far, a, b), W = F.len, g = low(a, b), y0 = g - 0.4;
    const open = i === S.passage, arcade = i < S.arcade, h = open ? 0.38 : HALF, D = arcade ? 0.6 : 0.32, u0 = h, u1 = W - h;
    // the threshold covers what the ground does inside the outline
    const sill = open ? g : Math.max(...[0.05, 0.35, 0.65].flatMap((w) => [0.15, 0.4, 0.6, 0.85].map((u) => { const q = F.P(W * u, 0, -w); return Math.min(g + 0.35, groundAt(q[0], q[2])); }))) + 0.04;
    if (!open) part(F, 'ashlar', u0, u1, y0, sill, -D, -0.03, N.greyBlock, 'ft');
    // grey pillars
    for (const [p, q, see] of [[0, h, 'r'], [W - h, W, 'l']]) {
      part(F, 'ashlar', p, q, y0, v.lintel, -D, -0.02, N.grey, `f${see}`); blocks(F, p, q, g, v.lintel - 0.05, -0.02, 0.06, N.greyBlock, 0.66, see);
    }
    G.rect('ashlar', 0, W, y0, v.lintel, 0, N.grey);
    if (!open) G.rect('glass', u0, u1, y0, v.lintel - 0.1, 0.03, mul(N.glass, arcade ? 0.35 : 0.7)); else G.rect('paint', u0, u1, y0, v.lintel - 0.9, 0.03, N.dark);
    // belt
    for (const k of [F, G]) { k.rect('paint', 0, W, v.lintel, v.lintel + 0.2, 0, N.belt); part(k, 'paint', 0, W, v.lintel + 0.2, v.lintel + 0.52, 0, 0.12, N.belt, 'fb'); part(k, 'paint', 0, W, v.lintel + 0.52, v.belt, 0, 0.3, N.belt, 'ftb'); }
    part(F, 'ashlar', 0, W, v.lintel, v.lintel + 0.01, -D, 0, N.soffit, 'b');
    const under = arcade && !open;
    if (open) { F.rect('ashlar', u0, u1, v.lintel - 0.8, v.lintel, -0.05, N.grey); F.rect('ashlar', u0, u1, v.lintel - 0.8, v.lintel, -0.3, N.grey, -1); }
    else if (under) {
      shopGlass(near, F, u0, u1, sill, v.lintel, -D, sill, { step: 1.5, frame: N.black });
      if (i === S.entrance) {
        F.box('metal', u0, u1, v.lintel - 1.05, v.lintel - 0.02, -0.34, -0.22, N.black, true); F.box('metal', u0, u1, v.lintel - 1.11, v.lintel - 1.05, -0.34, -0.2, N.orange, true);
        const H = Math.min(0.72, (u1 - u0 - 0.3) / d.letters.width); put('entrance', near, F, W / 2 - (H * d.letters.width) / 2, v.lintel - 0.9, H, -0.22);
        doors(F, W / 2, 2.0, sill, -D);
      }
    } else {
      shopGlass(near, F, u0, u1, sill, v.lintel, -D, sill, { step: 1.4 });
      if (i >= S.shop[0] && i < S.shop[1]) { // the windows of the Fnac: white blinds, red posters
        F.rect('paint', u0 + 0.08, u1 - 0.08, v.lintel - 1.5, v.lintel - 0.08, -D + 0.1, N.blind);
        if (i % 2) { F.box('paint', u0 + 0.25, u0 + 1.35, g + 0.35, g + 1.95, -D + 0.1, -D + 0.13, N.red); for (const [y, w] of [[1.55, 0.6], [1.35, 0.75], [0.6, 0.4]]) F.rect('paint', u0 + 0.42, u0 + 0.42 + w, g + y, g + y + 0.09, -D + 0.135, N.white); }
      }
      if (S.doors.includes(i)) doors(F, W / 2, 1.8, sill, -D);
    }
    // two storeys between grooved pilasters
    const s = 0.62, H1 = { u0: s, u1: W - s, y0: 485.35, y1: 487.95 }, H2 = { u0: s, u1: W - s, y0: 489.65, y1: 492.35 };
    F.wall('paint', 0, W, v.belt, v.eave, [H1, H2], N.pale); pane(F, H1); pane(F, H2, { round: 0.42 });
    for (const q of [H1, H2]) { part(F, 'paint', q.u0 - 0.08, q.u1 + 0.08, q.y0 - 0.12, q.y0, 0, 0.1, N.cornice, 'ftb'); G.rect('glass', q.u0, q.u1, q.y0, q.y1, 0.03, mul(N.glass, 0.7)); }
    part(F, 'paint', s, W - s, 488.12, 488.24, 0, 0.09, N.cornice, 'fb'); part(F, 'paint', s + 0.12, W - s - 0.12, 488.42, 489.4, 0, 0.04, N.panel, 'fb');
    for (const [p, q, see] of [[0, 0.42, 'r'], [W - 0.42, W, 'l']]) {
      blocks(F, p, q, v.belt, 488.15, 0, 0.12, N.block, 0.66, see); part(F, 'paint', p, q, 488.15, 488.85, 0, 0.1, N.panel, `f${see}`); blocks(F, p, q, 488.85, 491.75, 0, 0.12, N.block, 0.66, see); part(F, 'paint', p, q, 491.8, v.eave, 0, 0.26, N.panel, `fb${see}`);
    }
    G.rect('paint', 0, W, v.belt, v.eave, 0, N.pale); cornice([near, far], a, b, v);
    if (pipes.has(i)) { const t = F.t, n = F.n, q = [a[0] + n[0] * 0.24, a[1] + n[2] * 0.24]; near.beam('metal', [q[0] - t[0] * 0.05, q[1] - t[2] * 0.05], [q[0] + t[0] * 0.05, q[1] + t[2] * 0.05], 0.1, g, 493.0, N.pipe); }
    if (S.banners.includes(i)) banner(near, far, d, a, [F.n[0], F.n[2]], put);
  }
}

/** A black cloth across the wall between two rods, the word upright on both sides. */
function banner(near, far, d, p, n, put) {
  const q = (w) => [p[0] + n[0] * w, p[1] + n[1] * w], y0 = 486.3, y1 = 491.7, W = 1.15, h = 0.92, D = 0.03;
  for (const k of [near, far]) k.beam('paint', q(0.42), q(0.42 + W), 2 * D, y0, y1, N.black);
  for (const y of [y0 - 0.06, y1]) near.beam('metal', q(0), q(0.42 + W + 0.1), 0.06, y, y + 0.06, N.dark);
  for (const [a, b] of [[q(0.42), q(0.42 + W)], [q(0.42 + W), q(0.42)]]) for (const k of [near, far]) {
    const F = front(k, a, b); put('banner', k, F, W / 2 + h / 2, (y0 + y1) / 2 - (h * d.letters.width) / 2, h, D + 0.004, { depth: 0.006, upright: true, flat: true });
  }
}

function tip(near, far, d, low, put) {
  const [a, b] = d.tip.p, v = d.levels, F = front(near, a, b), G = front(far, a, b), W = F.len, y0 = low(a, b) - 0.6, m = W / 2;
  const wins = [[489.55, 492.35], [485.3, 487.6]].flatMap(([p, q]) => [{ u0: m - 1.75, u1: m - 0.15, y0: p, y1: q }, { u0: m + 0.15, u1: m + 1.75, y0: p, y1: q }]);
  F.wall('paint', 0, W, y0, v.eave, wins, N.pale); G.rect('paint', 0, W, y0, v.eave, 0, N.pale);
  wins.forEach((h, i) => { pane(F, h, i < 2 ? { round: 0.55 } : { transom: 0 }); G.rect('glass', h.u0, h.u1, h.y0, h.y1, 0.03, mul(N.glass, 0.7)); F.box('paint', h.u0 - 0.05, h.u1 + 0.05, h.y0 - 0.14, h.y0, 0, 0.1, N.cornice); });
  for (const [p, q] of [[0, 1.95], [W - 1.95, W]]) { blocks(F, p, q, 484.4, 488.6, 0, 0.07, N.block, 0.55); F.box('paint', p, q, 488.6, 488.95, 0, 0.12, N.cornice); blocks(F, p, q, 488.95, 491.45, 0, 0.07, N.block, 0.5); F.box('paint', p, q, 491.5, 491.65, 0, 0.12, N.cornice); F.box('paint', p + 0.3, q - 0.3, 491.85, 492.45, 0, 0.09, N.panel); }
  for (const K of [F, G]) K.box('paint', 0, W, 484.0, 484.4, 0, 0.2, N.belt);
  cornice([near, far], a, b, v);
  // the letters on the ledge, before the railing
  const h = 0.95; for (const k of [near, far]) put('tip', k, front(k, a, b), 2.35, v.top + 0.06, h, 0.24, { depth: 0.32, side: N.black, flat: k === far });
  for (const u of [2.7, 4.9]) near.beam('metal', (() => { const q = F.P(u - 0.2, 0, 0.36); return [q[0], q[2]]; })(), (() => { const q = F.P(u + 0.2, 0, 0.36); return [q[0], q[2]]; })(), 0.1, v.top, v.top + 0.1, N.dark);
}

function slope(near, far, d, low) {
  const v = d.levels, P = d.slope.p; let s0 = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], F = front(near, a, b), G = front(far, a, b), W = F.len, y0 = low(a, b) - 0.6;
    const wins = d.slope.openings.filter(([s]) => s >= s0 && s < s0 + W).map(([s, w]) => {
      const u0 = s - s0, u1 = Math.min(W - 0.2, u0 + w), q = [0, 0.5, 1].map((t) => along(a, b, (u0 + (u1 - u0) * t) / W)); return { u0, u1, y0: Math.max(...q.map((p, j) => low(p, q[(j + 1) % 3] === p ? b : along(p, b, 0.02)))) + 0.05, y1: 492.35 };
    });
    F.wall('paint', 0, W, y0, v.eave, wins, N.pale); G.rect('paint', 0, W, y0, v.eave, 0, N.pale);
    let u = 0;
    for (const h of [...wins, null]) {
      const q = h ? h.u0 : W;
      if (q - u > 0.8) { const g = low(along(a, b, u / W), along(a, b, q / W)); if (491.3 - g > 0.5) blocks(F, u + 0.06, q - 0.06, g, 491.3, 0, 0.09, N.block, 0.6); F.box('paint', u + 0.02, q - 0.02, 491.36, 491.52, 0, 0.13, N.cornice); const c = (u + q) / 2, w = Math.min(0.85, (q - u) / 2 - 0.3); F.box('paint', c - w, c + w, 491.8, 492.35, 0, 0.09, N.panel); }
      if (!h) break;
      F.reveal('paint', h, 0.5, N.pale); corners(F, h, 0.5, N.pale); shopGlass(near, F, h.u0, h.u1, h.y0, h.y1, -0.5, h.y0, { kind: SHOP.cafe, step: 1.7, rail: 2.5 });
      G.rect('glass', h.u0, h.u1, h.y0, h.y1, 0.03, mul(N.glass, 0.5)); u = h.u1;
    }
    cornice([near, far], a, b, v); s0 += W;
  }
}

/** Boards before the café, lying on the ground as it falls; plant boxes under the first windows. The tables stand in the venues layer. */
function deck(near, far, d, groundAt) {
  const [a, b] = d.slope.p, F = front(near, a, b), G = front(far, a, b), { u: [u0, u1], w: [w0, w1] } = d.slope.deck, y = (q) => groundAt(q[0], q[2]) + 0.12, P = (K, u, w) => { const q = K.P(u, 0, w); return [q[0], y(q), q[2]]; };
  const n = Math.round((w1 - w0) / 0.2), m = Math.ceil((u1 - u0) / 1.6);
  for (let i = 0; i < m; i++) {
    const p = u0 + ((u1 - u0) * i) / m, q = u0 + ((u1 - u0) * (i + 1)) / m;
    far.quad('paint', P(G, p, w0), P(G, q, w0), P(G, q, w1), P(G, p, w1), N.wood, [0, 1, 0]);
    for (let j = 0; j < n; j++) { const e = w0 + ((w1 - w0) * j) / n, f = e + (w1 - w0) / n - 0.012; near.quad('paint', P(F, p, e), P(F, q, e), P(F, q, f), P(F, p, f), mul(N.wood, 0.78 + 0.3 * rnd(i, j, 5)), [0, 1, 0]); }
    const c = P(F, p, w1), e = P(F, q, w1); near.quad('paint', [c[0], c[1] - 0.3, c[2]], [e[0], e[1] - 0.3, e[2]], e, c, mul(N.wood, 0.6), F.n);
  }
  for (const [u] of d.slope.openings.slice(0, 2)) for (const t of [0.5, 1.9]) {
    const h = Math.max(y(F.P(u + t, 0, 0.25)), y(F.P(u + t + 1, 0, 0.25)));
    F.box('paint', u + t, u + t + 1, h - 0.1, h + 0.36, 0.1, 0.42, N.wood); F.box('paint', u + t + 0.05, u + t + 0.95, h + 0.36, h + 0.62, 0.14, 0.38, N.leaf);
  }
}

function court(near, far, d, groundAt, put) {
  const both = [near, far], C = d.court, v = d.levels, [a, b] = C.p, F = front(near, a, b), G = front(far, a, b), W = F.len, y = v.floor, y0 = y - 0.9, [p0, p1] = C.panel, O = 0.56;   // (O: the panel before the coping of the terrace, which runs up to half a metre before the wall)
  // glass from the floor to the panel, dark frames, a stone foot in the wall behind it
  shopGlass(near, F, 0.15, W - 0.15, y0, p0, -0.02, y, { step: 1.65, rail: 0.9 + 2.45 });
  F.box('metal', 0, W, y0, y + 0.14, -0.02, 0.1, N.frame); G.rect('glass', 0, W, y0, p0, 0, mul(N.glass, 0.6));
  for (const u of [0, W - 0.3]) F.box('ashlar', u, u + 0.3, y0, p0, -0.1, 0.16, N.green);
  // the stone corner between the front and the escalators, level with the pavement
  for (const k of both) {
    const n = outwardNormals(C.corner); k.flat('paint', C.corner, v.top - 0.1, N.concrete, 1);
    C.corner.forEach((p, i) => { const q = C.corner[(i + 1) % C.corner.length]; k.frame(p, q, n[i], y0).rect('paint', 0, len(p, q), 0, v.top - 0.1 - y0, 0, N.concrete); });
  }
  // the dark panel with the word
  for (const k of [F, G]) { k.box('metal', 0, W, p0, p1, -0.02, O, N.black, true); k.box('metal', W - 0.42, W, p0, p1, O, O + 0.04, N.orange); k.box('metal', 0, W, p0 - 0.07, p0, 0.1, O + 0.04, N.orange, true); }
  const h = 1.12; for (const k of [near, far]) put('court', k, k === near ? F : G, C.logo - (h * d.letters.width) / 2, p0 + (p1 - p0 - h) / 2, h, O, { depth: 0.1, flat: k === far });
  // the flat roof over the doors
  const [u0, u1, w, c0, c1] = C.canopy; for (const k of [F, G]) k.box('metal', u0, u1, c0, c1, 0.1, w, N.steel, true);
  for (const [u, q] of C.doors) doors(F, u, q, y, 0.0);
  for (const u of C.posters) { F.box('paint', u, u + 1.5, y + 0.45, y + 2.3, 0.08, 0.12, N.red); for (const [e, m] of [[1.45, 0.9], [1.2, 1.1], [0.2, 0.6]]) F.rect('paint', u + 0.2, u + 0.2 + m, y + 0.45 + e, y + 0.57 + e, 0.125, N.white); }
}

function west(near, far, d, low) {
  const [a, b] = d.west.p, v = d.levels, F = front(near, a, b), G = front(far, a, b), W = F.len, n = 6;
  for (const [k, K] of [[near, F], [far, G]]) for (let i = 0; i < n; i++) { // the ground falls by a storey and a half along it
    const p = (W * i) / n, q = (W * (i + 1)) / n; K.rect('paint', p, q, low(along(a, b, p / W), along(a, b, q / W)) - 0.6, v.eave, 0, N.pale);
    if (k === near && !i) K.box('metal', 0, 4, 489.4, v.eave, 0, 0.05, N.green);
  }
  F.box('paint', 4.2, W, 484.2, 484.7, 0, 0.12, N.belt); blocks(F, W - 1.4, W, 480.6, 484.2, 0, 0.07, N.greyBlock, 0.55); blocks(F, W - 1.4, W, 484.7, v.eave, 0, 0.09, N.block);
  cornice([near, far], a, b, v);
}

/** The column with three sides in the court: black between orange edges, the word upright on each. */
function totem(near, far, d, put) {
  const { p, top, face, foot } = d.totem, c = [0, 1].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3), h = 0.98;
  const ring = area(p) > 0 ? p : [...p].reverse();
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 3];
    for (const k of [near, far]) {
      let F = front(k, a, b); if (F.n[0] * (c[0] - a[0]) + F.n[2] * (c[1] - a[1]) > 0) F = front(k, b, a);
      const W = F.len, e = 0.3;
      F.rect('metal', 0, W, foot - 0.2, face, 0, N.dark); F.rect('paint', e, W - e, face, top, 0, N.black);
      for (const u of [0, W - e]) F.rect('paint', u, u + e, face, top, 0.004, N.orange);
      put('totem', k, F, W / 2 + h / 2 - 0.04, face + (top - face - h * d.letters.width) / 2, h, 0.004, { depth: 0.02, upright: true, flat: true });
    }
  });
  for (const k of [near, far]) k.flat('metal', p, top, N.dark, 1);
}

/** What stands outside the outline of the house and can be run into: the column, the corner beside the escalators. */
export const fnacColliders = (d) => [{ ring: d.totem.p, yMin: d.totem.foot - 0.5, yMax: d.totem.top, id: 'hero-flon:fnac-totem' },
  { ring: d.court.corner, yMin: d.levels.floor - 0.5, yMax: d.levels.top - 0.1, id: 'hero-flon:fnac-corner' }];
