// The new wing of the eye hospital Jules-Gonin along the Avenue de France (w28): a white box over a grey-green base, before its two upper floors a skin of glass 54 m long, between box and base
// a dark ribbon of windows, an eye round the corner, the name in white letters. The game showed a row of colourful old town houses with shutters there.
// Model: src/world/hero-palud/eye-hospital.js, eye-hospital-plan.js.
// eye-hospital.points.json: places on its walls and roofs in the laser survey of 2025, one per cell of 1 to 2 m: [x + 888, z + 1168, height - 500] in cm.
// Skin, windows, sign and letters: a free photograph from the corner, its scale from corners of the laser survey (they agree within 5 cm). No picture shows the garage door and the south-east end:
// the door stands where the plants before the wall leave a gap, its height is a guess; the windows of that end are gaps in the laser points of the wall with hits on their sills.
// The base along the avenue has no hit of its own: its sill keeps the steep beams off it, before it stands a hedge, and what the survey shows up to 1.2 m behind it are mirror images of ground and hedge in the glass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import { inRing } from '../src/world/buildings/hide.js';
import { parseHedges } from '../src/world/grass/format.js';
import { triangles, look, gap } from './rays.js';

const PLACES = JSON.parse(readFileSync(new URL('./eye-hospital.points.json', import.meta.url), 'utf8')), house = KNOWN.eyeHospital, near = triangles(house, 'near'), far = triangles(house, 'far');
// s along the front from its north-west corner, c before it; both walls fitted to the points of plain wall
const O = [-917.256, -1170.347], T = [0.82294, 0.56813], N = [-T[1], T[0]], LONG = 56.4, DEEP = 14.73, on = (s, c) => [O[0] + s * T[0] + c * N[0], O[1] + s * T[1] + c * N[1]];
/** What somebody meets who stands at (s, c) and looks along (ds, dc), level: metres on the way, material, colour. `skip`: materials looked through. */
function meet(s, c, ds, dc, y, { L = near, skip = [] } = {}) { const [x, z] = on(s, c), l = Math.hypot(ds, dc), h = look(skip.length ? L.filter((P) => !skip.includes(P.part)) : L, [x, y, z], [(ds * T[0] + dc * N[0]) / l, 0, (ds * T[1] + dc * N[1]) / l]); return { t: h?.t ?? Infinity, part: h?.part, col: h?.col ?? [0, 0, 0] }; }
const clear = near.filter((P) => P.part !== 'pane');
/** Depth of the front at (s, y): metres before its plane; `clear`: looked at through the glass skin. */
const front = (s, y, o) => { const m = meet(s, 1.5, 0, -1, y, o); return { ...m, c: 1.5 - m.t }; }, through = (s, y) => front(s, y, { L: clear });
const endNW = (c, y) => { const m = meet(-1.5, c, 1, 0, y); return { ...m, c: 1.5 - m.t }; }, endSE = (c, y) => { const m = meet(LONG + 1.5, c, -1, 0, y); return { ...m, c: 1.5 - m.t }; };
const over = (L, s, c, y = 540) => { const [x, z] = on(s, c), h = look(L, [x, y, z], [0, -1, 0]); return h ? y - h.t : -Infinity; };
const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${Number(v).toFixed(2)}, not ${a} to ${b}`), pale = (m) => Math.min(...m.col), JOINT = (k) => 1.96 + 1.52 * k;

test('the new wing of the eye hospital has a model of its own', () => { assert.ok(house, 'no entry "eyeHospital" in known.js'); assert.ok(near.length > 3000 && far.length > 100, `${near.length} and ${far.length} triangles`); });

for (const [name, P] of Object.entries(PLACES)) test(`${name}: what the laser saw is there`, () => {
  const e = []; for (let i = 0; i < P.length; i += 3) { const p = [P[i] / 100 - 888, 500 + P[i + 2] / 100, P[i + 1] / 100 - 1168]; e.push([gap(near, p), ...p]); }
  e.sort((p, q) => p[0] - q[0]); const share = e.filter((v) => v[0] < 0.12).length / e.length, mid = e[e.length >> 1]?.[0];
  if (process.env.HOLES) console.log(name, e.length, 'median', mid.toFixed(3), 'share', share.toFixed(2), e.filter((v) => v[0] >= 0.12).map((v) => v.map((x) => x.toFixed(2)).join('/')).join(' '));
  assert.ok(mid < 0.06, `median ${mid.toFixed(3)} m`); assert.ok(share > (name.startsWith('link') ? 0.7 : 0.9), `only ${(100 * share).toFixed(0)} % of the places within 12 cm`); // (inside the links the laser also met what stands behind their glass)
});

test('no part of the roof stands a hand too high or too low', () => {
  for (const [lod, L] of [['near', near], ['far', far]]) for (let i = 0; i < PLACES.roof.length; i += 3) { const [x, z, y] = PLACES.roof.slice(i, i + 3), h = look(L, [x / 100 - 888, 540, z / 100 - 1168], [0, -1, 0]); between(540 - (h?.t ?? Infinity) - (500 + y / 100), -0.15, 0.15, `${lod}: roof at ${(x / 100 - 888).toFixed(1)}, ${(z / 100 - 1168).toFixed(1)}`); }
});

test('thirty-five panes of glass two storeys high, a white window on each floor behind every one of them', () => {
  for (let k = 0; k < 35; k++) {
    const s = JOINT(k) + 0.76, skin = front(s, 506.2); assert.equal(skin.part, 'pane', `no glass before the wall at ${s.toFixed(2)}`); between(skin.c, -0.08, 0.02, `glass at ${s.toFixed(2)}`);
    for (const y of [504.6, 508.25]) { const w = through(s, y); assert.ok(w.part === 'glass' || pale(w) > 0.7, `no window at ${s.toFixed(2)}, ${y}`); between(w.c, -0.78, -0.55, `window at ${s.toFixed(2)}, ${y}`); assert.equal(through(s + 0.66, y).part, 'stone', `no wall after the window at ${s.toFixed(2)}, ${y}`); between(through(s + 0.66, y).c, -0.72, -0.62, `wall after the window at ${s.toFixed(2)}, ${y}`); }
    for (const y of [503.5, 505.9, 507.2, 509.8]) between(through(s, y).c, -0.72, -0.6, `wall above and below the windows at ${s.toFixed(2)}, ${y}`);
    between(through(s, 506.88).c, -0.2, -0.02, `walkway between the floors at ${s.toFixed(2)}`);
  }
  for (let k = 0; k < 35; k++) { const m = meet(JOINT(k) - 0.6, -0.12, 1, 0, 508.6, { L: near.filter((P) => P.part === 'pane') }); between(m.t, 0.55, 0.65, `glass fin ${k + 1}`); }
  const open = [504.6, 508.25].map((y) => Array.from({ length: 35 }, (_, k) => through(JOINT(k) + 0.5, y).part).filter((p) => p === 'glass').length); assert.ok(open.every((n) => n > 8 && n < 30), `${open} windows without a blind: some have it down, some not`);
});

test('the skin lies in a white frame, louvres over and under it', () => {
  for (const [s, y] of [[0.7, 508], [0.7, 503], [55.8, 506], [20, 502.1], [44, 501.6]]) { const m = front(s, y); between(m.c, -0.03, 0.05, `frame at ${s}, ${y}`); assert.ok(pale(m) > 0.5, `frame at ${s}, ${y} not white: ${m.col.map((v) => v.toFixed(2))}`); }
  for (const s of [5.3, 27.7, 50.2]) for (const y of [502.93, 510.78]) { const m = front(s, y); assert.notEqual(m.part, 'pane', `glass instead of louvres at ${s}, ${y}`); between(m.c, -0.12, 0.05, `louvres at ${s}, ${y}`); }
});

test('between the box and the base runs a dark ribbon of windows, set back, with a white piece at either end', () => {
  for (let k = -1; k < 35; k++) { const s = JOINT(k) + 0.76, m = front(s, 500.8); assert.equal(m.part, 'glass', `no window at ${s.toFixed(2)}`); between(m.c, -0.36, -0.2, `window at ${s.toFixed(2)}`); between(front(JOINT(k), 500.8).c, -0.3, -0.15, `bar at ${JOINT(k).toFixed(2)}`); }
  for (const s of [0.22, 56.2]) { const m = front(s, 500.8); assert.ok(m.part !== 'glass' && pale(m) > 0.6, `no white end at ${s}: ${m.part} ${m.col.map((v) => v.toFixed(2))}`); between(m.c, -0.36, -0.2, `white end at ${s}`); }
  for (const s of [3, 25, 50]) { between(front(s, 500.1).c, -0.04, 0.04, `base under the ribbon at ${s}`); between(over(near.filter((P) => Math.max(P[1], P[4], P[7]) < 500.6), s, -0.12), 500.25, 500.4, `sill at ${s}`); }
});

test('a white eye looks round the corner', () => {
  for (const [name, at] of [['front', (d, y) => front(d, y)], ['north-west end', (d, y) => endNW(-d, y)]]) {
    for (const [d, y, what] of [[0.12, 499, 'iris'], [0.6, 499, 'iris'], [0.3, 498.62, 'iris'], [0.3, 499.75, 'brow'], [0.9, 499.6, 'brow'], [1.22, 499.45, 'brow'], [0.3, 498.38, 'lower lid'], [0.85, 498.56, 'lower lid'], [1.25, 498.78, 'lower lid']]) assert.ok(pale(at(d, y)) > 0.7, `${name}: no white ${what} at ${d}, ${y}: ${at(d, y).col.map((v) => v.toFixed(2))}`);
    for (const [d, y, what] of [[0.95, 499, 'beside the iris'], [1.2, 499, 'beside the iris'], [0.62, 498.6, 'under the iris'], [1.5, 499, 'beside the eye'], [0.6, 498.2, 'under the eye'], [0.6, 500.1, 'over the eye']]) assert.ok(pale(at(d, y)) < 0.4, `${name}: white ${what} at ${d}, ${y}`);
  }
});

test('the name stands on the base in two lines of white letters', () => {
  const S = near.filter((P) => Math.min(...P.col) > 0.6 && P.part === 'paint').map((P) => [0, 3, 6].map((i) => { const x = P[i] - O[0], z = P[i + 2] - O[1]; return [x * T[0] + z * T[1], P[i + 1], x * N[0] + z * N[1]]; })).filter((q) => q.every(([s, y, c]) => s > 1.6 && s < 8 && y > 498.6 && y < 499.6 && c > 0));
  assert.ok(S.length > 250, `${S.length} triangles of letters`); const s = S.flat().map((v) => v[0]), line = (a, b) => S.flat().filter((v) => v[1] > a && v[1] < b).map((v) => v[0]);
  between(Math.min(...s), 1.76, 1.92, 'left end'); between(Math.max(...line(499.16, 499.6)), 6.4, 6.75, 'right end of the first line'); between(Math.max(...line(498.8, 499)), 7.05, 7.4, 'right end of the second line');
});

test('the base: a garage door where the plants leave a gap, white louvres of the cellar', () => {
  for (const s of [36.6, 39.2, 42]) { const m = front(s, 497.6); between(m.c, -0.5, -0.15, `garage door at ${s}`); between(front(s, 499.6).c, -0.03, 0.03, `wall over the garage door at ${s}`); } for (const s of [35.3, 43]) between(front(s, 497.6).c, -0.03, 0.03, `wall beside the garage door at ${s}`);
  for (const s of [3.87, 6.55, 9.23, 11.92]) { assert.ok(pale(front(s, 497.77)) > 0.35, `no louvre at ${s}`); between(front(s, 497.77).c, -0.12, 0.04, `louvre at ${s}`); assert.ok(pale(front(s + 0.6, 497.77)) < 0.35, `the louvre at ${s} is too wide`); }
  for (const [s, y] of [[20, 499], [30, 497.5], [50, 499]]) { const m = front(s, y); assert.ok(m.col[1] > m.col[2] && pale(m) < 0.4, `the base is not grey-green at ${s}, ${y}: ${m.col.map((v) => v.toFixed(2))}`); }
});

test('the ends: two tall windows to the north-west, three on each floor to the south-east', () => {
  assert.equal(endNW(-7.93, 507.7).part, 'glass', 'no upper window'); const shut = endNW(-7.93, 504); assert.notEqual(shut.part, 'glass', 'the lower window is not shut'); between(shut.c, -0.2, -0.02, 'the lower window');
  for (const c of [-7, -8.9, -2, -12]) for (const y of [504, 507.7]) { assert.equal(endNW(c, y).part, 'stone', `no plain wall at ${c}, ${y}`); between(endNW(c, y).c, -0.04, 0.04, `plain wall at ${c}, ${y}`); }
  for (const [y, at] of [[504, [-3.49, -5.58, -7.83]], [507.7, [-5.58, -7.83, -10.03]]]) for (const c of [-3.49, -5.58, -7.83, -10.03]) assert.equal(endSE(c, y).part, at.includes(c) ? 'glass' : 'stone', `south-east end at ${c}, ${y}`);
  for (const end of [endNW, endSE]) { assert.ok(pale(end(-12, 505)) > 0.5, 'the box is not white'); assert.ok(pale(end(-12, 500.7)) < 0.4, 'the base is not dark'); }
});

test('a glazed link joins the wing to the old hospital, which keeps its own walls', () => {
  assert.ok(house, 'no model'); for (const [name, end, y] of [['north-west', endNW, [500.5, 504.5, 508.5]], ['south-east', endSE, [504.5, 507.8]]]) for (const h of y) { const m = end(-16.6, h); assert.equal(m.part, 'glass', `${name}: no glass at ${h}`); between(m.c, -0.75, -0.3, `${name}: glass at ${h}`); }
  // (the link stands half a metre back from both ends: there the wing turns its corner)
  for (const [s, y] of [[0.26, [499.5, 504, 508.5, 510.5]], [LONG - 0.26, [503, 506, 509.5]]]) for (const L of [near, far]) for (const h of y) between(-17 + meet(s, -17, 0, 1, h, { L }).t, -DEEP - 0.04, -DEEP + 0.04, `back of the wing beside the link at ${s}, ${h}`);
  const R = house.hide().map((r) => r.ring ?? r); for (const s of [0, 10, 25, 28, 40, 55]) { const [x, z] = on(s, s < 26.5 ? -20.2 : -19.75); assert.ok(!R.some((r) => inRing(x, z, r)), `the model hides the old hospital at ${s}`); assert.equal(over(near, s, -20.6), -Infinity, `the model covers the old hospital at ${s}`); }
  // (its eaves hang over the roof of the link: a surveyed triangle goes by its middle, and theirs lies before the wall)
  for (const [s, c, what] of [[10.71, -19.83, 'eaves'], [19.82, -19.88, 'eaves'], [-0.05, -19.9, 'corner'], [26.8, -19.7, 'step in the wall']]) { const [x, z] = on(s, c); assert.ok(!R.some((r) => inRing(x, z, r)), `the model takes away the ${what} of the old hospital`); }
});

test('a rider meets the wing where its walls really stand', async () => {
  const hf = await Heightfield.load(), cw = new CollisionWorld(hf); for (const m of ['stairs', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(cw, { assets, heightfield: hf, config: {} });
  const hit = ([x, z]) => cw.collide(x, z, 0.35, hf.getHeight(x, z)).hit;
  for (let s = 0.6; s < LONG - 0.4; s += 0.9) { assert.equal(hit(on(s, 0.2)), true, `front: nothing at the wall at ${s.toFixed(1)}`); if (s > 36 && s < 42) assert.equal(hit(on(s, 1.1)), false, `front: something before the garage door at ${s.toFixed(1)}`); }
  for (let c = -0.6; c > -DEEP + 0.4; c -= 0.9) assert.equal(hit(on(LONG + 0.2, c)), true, `south-east end: nothing at the wall at ${c.toFixed(1)}`);
});

// ------------------------------------------------------------------ what stands round it (w28; photograph from the corner, laser of 2025)
const data = (p) => new URL(`../public/data/${p}`, import.meta.url), gz = (p) => gunzipSync(readFileSync(data(p)));
let ground_; const ground = async (s, c) => { ground_ ??= await Heightfield.load(); return ground_.getHeight(...on(s, c)); };
/** Where the line p (x, z, ...) crosses c = `at` in the wing's axes: s there and how far along it, as part of the stretch i. */
const crossing = (P, at) => { const q = P.map(([x, z]) => [(x - O[0]) * T[0] + (z - O[1]) * T[1], (x - O[0]) * N[0] + (z - O[1]) * N[1]]); for (let i = 0; i + 1 < q.length; i++) { const [a, b] = [q[i], q[i + 1]]; if ((a[1] - at) * (b[1] - at) <= 0 && a[1] !== b[1]) { const t = (at - a[1]) / (b[1] - a[1]); return { i, t, s: a[0] + (b[0] - a[0]) * t }; } } return null; };

test('two flights of stairs run right along the north-west end, a level place between them', async () => {
  const { flights } = JSON.parse(readFileSync(data('stairs/stairs.json'))), f = flights.find((q) => q.id === 1164435963), P = [[f.p[0], f.p[1]], [f.p[2], f.p[3]]];
  for (const c of [-3, -6, -10, -15]) { const s = crossing(P, c).s; between(s + f.w / 2, -0.12, 0.12, `edge of the treads at the wall, ${-c} m behind the corner`); between(s - f.w / 2, -3.35, -3.05, `edge at the parapet, ${-c} m behind the corner`); }
  for (const [c, y] of [[-2.4, 496.55], [-4.05, 497.23], [-5.4, 497.7], [-7.05, 498.22], [-9, 498.87], [-12, 498.9], [-16, 498.95]]) between(await ground(-1.6, c), y - 0.12, y + 0.12, `treads ${-c} m behind the corner`);
});

test('beside the stairs a parapet of concrete, level and falling in turn', () => {
  const walls = JSON.parse(gz('walls/walls.json.gz')).walls, w = walls.find((q) => q.id === 'gonin-treppe'); assert.ok(w, 'no such wall'); const rows = Array.isArray(w.p[0]) ? w.p : w.p.reduce((r, v, i) => (i % 4 ? r : [...r, w.p.slice(i, i + 4)]), []);
  assert.ok(!walls.some((q) => String(q.id).startsWith('1164435959')), 'the mapped wall beside it still stands'); const long = [0]; for (let i = 1; i < rows.length; i++) long.push(long[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]));
  for (const [c, y] of [[-2.85, 497.7], [-3.6, 498.1], [-5.5, 498.7], [-7.65, 499.2], [-9, 499.88], [-13, 499.98], [-16, 500.2]]) {
    const k = crossing(rows, c), at = long[k.i] + (long[k.i + 1] - long[k.i]) * k.t, extra = (w.t ?? []).find(([a, b]) => at >= a - 0.05 && at <= b + 0.05), top = rows[k.i][3] + (rows[k.i + 1][3] - rows[k.i][3]) * k.t + (extra ? extra[2] + ((extra[3] ?? extra[2]) - extra[2]) * ((at - extra[0]) / (extra[1] - extra[0] || 1)) : 0);
    between(top, y - 0.15, y + 0.15, `top of the parapet ${-c} m behind the corner`); between(k.s, -4.2, -3.2, `parapet ${-c} m behind the corner`);
  }
});

test('a clipped hedge 2 m high before the base, open at the garage', () => {
  const H = parseHedges(gz('grass/hedges.bin.gz')).map((h) => ({ ...h, a: [(h.x0 - O[0]) * T[0] + (h.z0 - O[1]) * T[1], (h.x0 - O[0]) * N[0] + (h.z0 - O[1]) * N[1]], b: [(h.x1 - O[0]) * T[0] + (h.z1 - O[1]) * T[1], (h.x1 - O[0]) * N[0] + (h.z1 - O[1]) * N[1]] })).filter((h) => Math.abs(h.a[1] - 1.3) < 1.6 && Math.abs(h.b[1] - 1.3) < 1.6);
  const over = (s) => H.some((h) => Math.min(h.a[0], h.b[0]) <= s && Math.max(h.a[0], h.b[0]) >= s);
  for (const s of [3, 8, 14, 20, 27, 34, 43.5, 48, 52]) assert.ok(over(s), `no hedge at ${s}`); for (const s of [1, 37, 39, 41.5]) assert.ok(!over(s), `a hedge at ${s}`);
});

test('at the foot of the stairs a low curved wall runs to an old pillar of stone', () => {
  const { solids } = JSON.parse(readFileSync(data('stairs/stairs.json'))), P = solids.find((q) => q.id === 'gonin-pfeiler'); assert.ok(P, 'no pillar'); const c = [0, 2, 4, 6].map((i) => [P.p[i], P.p[i + 1]]), mid = [c.reduce((s, q) => s + q[0], 0) / 4, c.reduce((s, q) => s + q[1], 0) / 4], [x, z] = on(-6.8, -0.12);
  assert.ok(Math.hypot(mid[0] - x, mid[1] - z) < 0.3, `pillar at ${mid.map((v) => v.toFixed(1))}`); between(P.y[1], 497.9, 498.1, 'its top');
  const L = JSON.parse(readFileSync(new URL('../pipeline/props/edges.json', import.meta.url))).lines.find((q) => q.name.startsWith('Eye hospital, low curved wall')); assert.ok(L, 'no low wall'); assert.equal(L.kind, 'wall'); between(L.h, 0.55, 0.75, 'its height');
});
