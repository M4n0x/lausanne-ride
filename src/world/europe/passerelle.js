// The model of the Passerelle Lucy-Dutoit: slab, two lattice girders joined below, the rod on its struts, tubes, railings, stair, hall of the lift (w19).
// Node-safe. The surface one rides on is a street like any other (src/world/roads); numbers: bridge-plan.js.
import { Shapes, hex, mul } from './kit.js';
import { at, DECK, deckY, TRUSS, chordY, ROD, TUBES, tubeAt, HALL, RAIL, STAIR } from './bridge-plan.js';

const STEEL = hex('#7d8b89'), POST = hex('#6c7477'), DARK = hex('#3b4144'), CONCRETE = hex('#8b8880'), STAIN = hex('#bdb9ae'), SHADE = hex('#6d6a62'), STAIRS = hex('#98958b'), LOUVRE = hex('#8d9293'), PLATE = hex('#a5a9aa'), GLASS = hex('#a9bab8');
const steps = (a, b, d) => { const n = Math.max(1, Math.round((b - a) / d)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
const each = (L, f) => { for (let i = 0; i + 1 < L.length; i++) f(L[i], L[i + 1], i); };

/** → { near, far } of Shapes. ground(x, z): height of the terrain */
export function buildPasserelle(ground) {
  const near = new Shapes(at), far = new Shapes(at), both = [near, far];
  const edge = (s, west) => (west && s > DECK.notch[0] && s < DECK.notch[1] ? DECK.notch[2] : (west ? 1 : -1) * DECK.half);

  // ---- slab: its edges of concrete with a pale run-off under every post
  const cuts = [DECK.s0, DECK.notch[0], DECK.notch[1], DECK.s1];
  each(cuts, (a, b) => { for (const k of both) k.wedge(a, b, -DECK.half, edge((a + b) / 2, true), [deckY(a) - DECK.thick, deckY(a) - 0.03], [deckY(b) - DECK.thick, deckY(b) - 0.03], CONCRETE, 'sS'); });
  for (const s of [DECK.s0, DECK.s1]) for (const k of both) k.block(s - 0.01, s + 0.01, -DECK.half, DECK.half, deckY(s) - DECK.thick, deckY(s) - 0.03, CONCRETE, { skip: 'uUtb' });
  for (const [s, d] of [[DECK.notch[0], 1], [DECK.notch[1], -1]]) near.quad('solid', ...[[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => near.p(s, i ? DECK.half : DECK.notch[2], deckY(s) - (j ? 0.03 : DECK.thick))), CONCRETE, near.dir(d, 0));

  // ---- railings: bars on the west, panes on the east, clear and red by turns
  const bays = Math.round((DECK.s1 - 1.2) / RAIL.post), S = Array.from({ length: bays + 1 }, (_, i) => 1.2 + i * RAIL.post);
  S.forEach((s, i) => {
    for (const west of [true, false]) {
      const m = west ? 1 : -1, y = deckY(s), next = S[i + 1], inHall = west && s > HALL.s0 - 0.4 && s < HALL.s1 + 0.1;
      if (west && s > DECK.step[0] + 0.05 && s < DECK.step[1] - 0.05) continue;
      const u = edge(s, west) - 0.06 * m, h = west ? RAIL.west : RAIL.glass - 0.06;
      if (!inHall) near.block(s - 0.03, s + 0.03, u - 0.025, u + 0.025, y - 0.28, y + (west ? h : RAIL.east), POST, { skip: 'b' });
      near.quad('solid', near.p(s - 0.07, m * (DECK.half + 0.004), y - 0.4), near.p(s + 0.07, m * (DECK.half + 0.004), y - 0.4), near.p(s + 0.11, m * (DECK.half + 0.004), y - 0.03), near.p(s - 0.09, m * (DECK.half + 0.004), y - 0.03), STAIN, near.dir(0, m));
      if (!next || inHall || (west && next > HALL.s0 && s < HALL.s0) || Math.abs(edge(next, west) - edge(s, west)) > 0.01 || (west && next > DECK.step[0] + 0.05 && s < DECK.step[1] - 0.05)) return;
      const p = (t, v, h1) => near.p(t, v, deckY(t) + h1), out = near.dir(0, m);
      if (west) { near.pic('mesh', p(s, u, 0.1), p(next, u, 0.1), p(next, u, h - 0.06), p(s, u, h - 0.06), out); near.tube(p(s, u, h), p(next, u, h), 0.03, POST, 4); }
      else {
        const v = u - 0.045;
        if (i % 2) near.pic('red', p(s + 0.03, v, 0.06), p(next - 0.03, v, 0.06), p(next - 0.03, v, h), p(s + 0.03, v, h), out);
        else near.quad('glass', p(s + 0.03, v, 0.06), p(next - 0.03, v, 0.06), p(next - 0.03, v, h), p(s + 0.03, v, h), GLASS, out);
        near.tube(p(s, u + 0.07, RAIL.east), p(next, u + 0.07, RAIL.east), 0.028, POST, 4);
        near.tube(p(s, u + 0.03, 0.14), p(next, u + 0.03, 0.14), 0.015, POST, 4);
      }
    }
  });
  for (const [a, b, west] of [[1.2, 2.1, true], [11.0, HALL.s0, true], [HALL.s1, DECK.s1, true], [1.2, DECK.s1, false]]) {
    const u = (west ? 1 : -1) * (DECK.half - 0.06), h = west ? RAIL.west : RAIL.glass, p = (s, y) => far.p(s, u, deckY(s) + y);
    if (west) far.pic('mesh', p(a, 0.1), p(b, 0.1), p(b, h), p(a, h)); else far.quad('solid', p(a, 0.9), p(b, 0.9), p(b, 1.05), p(a, 1.05), POST);
    if (!west) for (let i = 1; i + 1 < S.length; i += 6) far.quad('solid', p(S[i], 0.1), p(S[i + 1], 0.1), p(S[i + 1], h), p(S[i], h), hex('#a8323c'));
  }

  // ---- the girders: a chord below on either side, bars up to the slab, cross bars between the chords
  const { s0, s1, node, u: U, top, chord, bar } = TRUSS, nodes = steps(s0, s1, node), low = (s, m) => near.p(s, m * U, chordY(s)), high = (s, m) => near.p(s, m * top, deckY(s) - DECK.thick - 0.06);
  for (const m of [-1, 1]) {
    each(steps(s0, s1, 2.5 * 3), (a, b) => near.tube(low(a, m), low(b, m), chord, STEEL, 8));
    each(steps(s0, s1, 2.5 * 3), (a, b) => near.tube(high(a, m), high(b, m), 0.07, SHADE, 4));
    far.block(s0, s1, m * U - 0.1, m * U + 0.1, chordY(41) - 0.1, chordY(41) + 0.1, STEEL, { skip: 'sS' });
    each(nodes, (a, b, i) => {
      const c = (a + b) / 2;
      near.tube(low(a, m), high(c, m), bar, STEEL, 6); near.tube(high(c, m), low(b, m), bar, STEEL, 6);
      if (i % 2 === 0) { const w = near.dir(0.1, 0), l = low(a, m), h = high((a + b) / 2 + 1.25, m), e = low(b + 2.5 > s1 ? b : b + 2.5, m), q = (v, k) => [v[0] + w[0] * k, v[1], v[2] + w[2] * k]; far.quad('solid', q(l, -1), q(l, 1), q(h, 1), q(h, -1), STEEL); far.quad('solid', q(h, -1), q(h, 1), q(e, 1), q(e, -1), STEEL); }
    });
  }
  each(nodes, (a, b, i) => near.tube(low(a, i % 2 ? -1 : 1), low(b, i % 2 ? 1 : -1), 0.055, STEEL, 5));
  for (const s of steps(s0, s1, 7.5)) near.tube(low(s, -1), low(s, 1), 0.075, STEEL, 6);

  // ---- the rod: flat steel between pins, on each pin two struts up to the chords
  each(ROD, ([a, ya], [b, yb]) => { for (const k of both) k.wedge(a, b, -0.05, 0.05, [ya - 0.1, ya + 0.1], [yb - 0.1, yb + 0.1], STEEL, 'sS'); });
  ROD.forEach(([s, y], i) => {
    near.tube(near.p(s, -0.09, y), near.p(s, 0.09, y), 0.14, STEEL, 8);
    if (i === 0 || i === ROD.length - 1) { for (const m of [-1, 1]) near.tube(near.p(s, 0, y), low(s, m), 0.1, STEEL, 6); return; }
    for (const m of [-1, 1]) { near.tube(near.p(s, 0.05 * m, y + 0.06), low(s, m), 0.06, STEEL, 6); }
  });

  // ---- the tubes it stands on, each on a round plate; at the head a stub with the pin
  for (const t of TUBES) {
    const g = ground(...at(...t.foot)), yg = Math.max(480, g), foot = tubeAt(t, yg - 0.3), base = tubeAt(t, yg);
    for (const k of both) k.tube(k.p(...foot, yg - 0.3), k.p(...t.head), t.r, STEEL, k === near ? 10 : 4);
    near.tube(near.p(...base, yg - 0.1), near.p(...base, yg + 0.05), t.r + 0.13, POST, 10);
    if (/-(west|foot)$/.test(t.id)) near.tube(near.p(t.head[0], t.head[1] - 0.16, t.head[2]), near.p(t.head[0], t.head[1] + 0.16, t.head[2]), 0.24, STEEL, 10);
  }

  drawStair(near, far);
  drawHall(near, far);
  return { near, far };
}

/** Flights of concrete, solid underneath, with a landing that sticks out over the lower one; steps and landings themselves: src/world/roads */
function drawStair(near, far) {
  const { half: H, depth, flights, landing: [l0, l1, v0, v1, yl] } = STAIR;
  const railing = (a, b, ya, yb, u, w = u) => {                     // posts, bars, handrail from (a, u) to (b, w)
    const p = (t, h) => near.p(a + (b - a) * t, u + (w - u) * t, ya + (yb - ya) * t + h), L = Math.hypot(b - a, w - u), n = Math.max(1, Math.round(L / 0.13)), d = near.dir((b - a) / L * 0.011, (w - u) / L * 0.011);
    near.tube(p(0, 1.02), p(1, 1.02), 0.022, POST, 4); near.tube(p(0, 0.12), p(1, 0.12), 0.012, POST, 4);
    for (let i = 0; i <= n; i++) { const post = i % 8 === 0 || i === n, k = post ? 1.9 : 1, q = p(i / n, post ? -0.12 : 0.12), t = p(i / n, 1.02), m = (v, f) => [v[0] + d[0] * f * k, v[1], v[2] + d[2] * f * k]; near.quad('solid', m(q, -1), m(q, 1), m(t, 1), m(t, -1), POST); }
  };
  flights.forEach(([a, b, u, ya, yb], i) => {
    const up = i === 3;                                             // the lower flight comes back under the deck
    const flat = i === 1, da = depth, db = up ? 0.9 : depth;
    for (const k of [near, far]) k.wedge(a, b, u - H + 0.1, u + H - 0.1, [ya - da, ya - 0.2], [yb - db, yb - 0.2], STAIRS, i === 0 || flat ? 'S' : '');
    for (const m of [-1, 1]) {                                      // a string on either side, level with the noses of the steps
      const e = u + m * H, w = [Math.min(e, e - 0.14 * m), Math.max(e, e - 0.14 * m)];
      near.wedge(a, b, ...w, [ya - da, ya + 0.02], [yb - db, yb + 0.02], STAIRS);
    }
    if (i < 3) { railing(a, b, ya, yb, u + H - 0.05); railing(a, b, ya, yb, u - H + 0.05); }
    else { railing(a - 0.9, b, ya - 0.45, yb, u - H + 0.05); railing(a - 0.9, b, ya - 0.45, yb, u + H - 0.05); }
  });
  for (const k of [near, far]) k.block(l0, l1, v0, v1, yl - 0.22, yl - 0.02, STAIRS);
  railing(l1 - 0.05, l1 - 0.05, yl, yl, v0 + 0.05, v1 - 0.05); railing(l0, l1 - 0.05, yl, yl, v1 - 0.05); railing(l0, l1 - 0.05, yl, yl, v0 + 0.05);
}

/** The hall at the head of the lift: a floor of steel plate, louvres at both ends and along the edge of the roof, the closed doors at the back */
function drawHall(near, far) {
  const { s0, s1, u0, u1, top, band } = HALL, y = deckY(54) + 0.005;
  for (const k of [near, far]) {
    k.block(s0, s1, u0, u1, top - 0.1, top, LOUVRE);                                                     // roof
    k.block(s0, s1, DECK.half, u1, y - 0.3, y, DARK, { top: PLATE });                                    // floor beyond the deck
    for (const [s, m] of [[s0, -1], [s1, 1]]) k.pic('louvre', k.p(s, u0, y), k.p(s, u1, y), k.p(s, u1, top - 0.1), k.p(s, u0, top - 0.1), k.dir(m, 0));
    k.pic('louvre', k.p(s0, u0, top - band), k.p(s1, u0, top - band), k.p(s1, u0, top - 0.1), k.p(s0, u0, top - 0.1), k.dir(0, -1));
    k.quad('solid', k.p(s0, u1 - 0.1, y), k.p(s1, u1 - 0.1, y), k.p(s1, u1 - 0.1, top - 0.1), k.p(s0, u1 - 0.1, top - 0.1), PLATE, k.dir(0, -1));
    k.quad('solid', k.p(s0, u0, top - band), k.p(s1, u0, top - band), k.p(s1, u1, top - band), k.p(s0, u1, top - band), DARK, [0, -1, 0]);
  }
  for (const s of [s0 + 0.12, s1 - 0.12]) near.tube(near.p(s, u0 + 0.12, y), near.p(s, u0 + 0.12, top - band), 0.05, POST, 8);
  for (const s of steps(s0 + 0.7, s1 - 0.7, 0.62)) near.block(s - 0.012, s + 0.012, u1 - 0.125, u1 - 0.1, y, y + 2.15, mul(PLATE, 0.45), { skip: 'Ubt' });   // joints of the doors
  near.block(s0 + 0.7, s1 - 0.7, u1 - 0.14, u1 - 0.1, y + 2.15, y + 2.2, mul(PLATE, 0.5), { skip: 'U' });
}

/** What one runs into: [{ x, z, r, y0, y1 }] of the tubes, a metre at a time, as high as a rider reaches */
export function tubeColliders(ground) {
  const out = [];
  for (const t of TUBES) {
    const g = ground(...at(...t.foot));
    for (let k = 0; k < 3; k++) { const y = g + k, [x, z] = at(...tubeAt(t, y + 0.5)); out.push({ x, z, r: t.r + 0.1, y0: k ? y : y - 0.5, y1: y + 1, id: `europe:${t.id}` }); }
  }
  return out;
}
/** The foot of the lower flight, as far up as a rider would hit it: [{ ring, y0, y1 }] */
export function stairColliders(ground) {
  const [a, b, u, ya, yb] = STAIR.flights[3], out = [];
  for (let s = b + 0.6; s < a; s += 0.6) {
    const y1 = yb + ((ya - yb) * (s - b)) / (a - b) - 0.35, g = ground(...at(s, u)); if (y1 - (STAIR.depth - 0.35) > g + 2) break;
    if (y1 > g + 0.3) out.push({ ring: [[s, u - STAIR.half], [s + 0.6, u - STAIR.half], [s + 0.6, u + STAIR.half], [s, u + STAIR.half]].map((p) => at(...p)), y0: y1 - 0.8, y1 });
  }
  return out;
}
