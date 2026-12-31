// The painted signs of the streets (w20x): shapes, sizes and places after the aerial photo of 2023 and street photos of 2024 (pipeline/roads/SURVEY.md, "Painted signs").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';
import { stencil, canPaint } from '../src/world/roads/stencils.js';

const marks = JSON.parse(new TextDecoder().decode(await assets.loadBinary('roads/markings.json.gz'))), survey = JSON.parse(await readFile(new URL('../pipeline/roads/street_survey.json', import.meta.url), 'utf8'));
const signs = marks.glyphs.map(([type, x, z, dx, dz, length, width, colour]) => ({ type, colour, dx, dz, length, width, x: x + dx * length / 2, z: z + dz * length / 2 }));
const at = (type, x, z, dx, dz, r = 0.3) => signs.filter((g) => g.type === type && Math.hypot(g.x - x, g.z - z) <= r && g.dx * dx + g.dz * dz > 0.95);
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + (a[0] * b[1] - b[0] * a[1]) / 2; }, 0), box = (S) => { const P = S.flat(), of = (i) => P.map((p) => p[i]); return [Math.min(...of(0)), Math.max(...of(0)), Math.min(...of(1)), Math.max(...of(1))]; };
const within = (p, u, v) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = (b[0] - a[0]) * (v - a[1]) - (b[1] - a[1]) * (u - a[0]); if (Math.abs(c) < 1e-12) continue; if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } return true; };
/** Is (u, v) of a sign painted? */
const painted = (S, u, v) => S.some((p) => within(p, u, v));

test('every sign on the streets has a shape, of convex pieces, that fills the size it was measured at', () => {
  const kinds = new Map(signs.map((g) => [`${g.type} ${g.colour} ${g.length} ${g.width}`, g]));
  for (const [k, g] of kinds) {
    const S = stencil(g.type, g.colour === 1, g.width, g.length); assert.ok(S.length, `nothing to paint for ${k}`);
    for (const p of S) {
      const s = Math.sign(area(p)); if (Math.abs(area(p)) < 1e-9) continue;
      for (let i = 0; i < p.length; i++) { const [a, b, c] = [p[i], p[(i + 1) % p.length], p[(i + 2) % p.length]], t = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); assert.ok(t * s > -1e-6, `${k}: a piece with a dent`); }
    }
    if (g.type.startsWith('arrow') || g.type.startsWith('barrow')) continue;
    const [a, b, c, d] = box(S); assert.ok(a > -0.52 && b < 0.52 && c > -0.02 && d < 1.02, `${k} leaves its box: ${[a, b, c, d].map((v) => v.toFixed(2))}`);
    if (canPaint(g.type)) assert.ok(a < -0.47 && b > 0.47 && c < 0.02 && d > 0.98, `${k} does not fill its box: ${[a, b, c, d].map((v) => v.toFixed(2))}`);
  }
});

test('the letters have the pen of the stencils: strokes of 9 to 20 cm', () => {
  // m of paint across the middle of an upright stroke
  const across = (S, wid, v, u0, u1) => { let n = 0; for (let u = u0; u < u1; u += 0.0005) n += painted(S, u, v); return n * 0.0005 * wid; };
  const thirty = stencil('30', false, 0.7, 1.27), zone = stencil('ZONE', false, 1.5, 1.22), bus = stencil('BUS', true, 1.55, 1.25), big = stencil('30', false, 1.15, 2);
  for (const [n, w] of [['the 0 of a small 30', across(thirty, 0.7, 0.5, 0.25, 0.5)], ['the 0 of a large 30', across(big, 1.15, 0.5, 0.25, 0.5)], ['the N of ZONE', across(zone, 1.5, 0.08, 0.02, 0.1)], ['the U of BUS', across(bus, 1.55, 0.6, 0, 0.17)]]) assert.ok(w > 0.09 && w < 0.2, `${n}: ${w.toFixed(3)} m`);
});

test('an I takes only the room of its stroke', () => {
  const S = stencil('TAXI', true, 1.87, 1.21), row = Array.from({ length: 400 }, (_, i) => painted(S, -0.5 + (i + 0.5) / 400, 0.5)), last = row.lastIndexOf(true), stroke = last - row.lastIndexOf(false, last); let gap = 0; while (!row[last - stroke - gap]) gap++;
  assert.ok(last > 396 && (stroke / 400) * 1.87 < 0.2, `its stroke is ${((stroke / 400) * 1.87).toFixed(2)} m wide`); assert.ok((gap / 400) * 1.87 < 0.4, `${((gap / 400) * 1.87).toFixed(2)} m to the X`);
});

test('a bicycle rides to the left, a turn to the right leans to the right', () => {
  const S = stencil('bike', true, 1.05), top = (u0, u1) => { for (let v = 1; v > 0; v -= 0.004) for (let u = u0; u < u1; u += 0.01) if (painted(S, u, v)) return v; return 0; };
  assert.ok(top(-0.2, 0) > top(0.1, 0.4) + 0.02, 'the handlebar, higher than the saddle, is on the left'); assert.ok(!painted(S, -0.367, 0.24) && !painted(S, 0.367, 0.24), 'one sees through its wheels');
  for (const [kind, yellow, wid] of [['arrowR', false, 1.6], ['arrowR', true, 0.8], ['barrowR', true, 0.34]]) {
    const R = stencil(kind, yellow, wid).flat(), L = stencil(kind.replace(/R$/, 'L'), yellow, wid).flat(), tip = (P) => P.reduce((a, b) => (b[1] > a[1] ? b : a));
    assert.ok(tip(R)[0] > 0.05 && Math.abs(tip(L)[0] + tip(R)[0]) < 1e-9, `${kind}: its tip is at ${tip(R)[0]}`);
  }
});

test('on a charging bay: a car in outline on its two wheels, the plug behind it (w20x)', () => {
  const S = stencil('charge', true, 1.69, 0.73), on = (u, v) => painted(S, (u + 0.0775) / 1.69, (v + 0.308) / 0.73);      // metres from the middle of the car
  for (const [n, u, v] of [['its roof', -0.2, 0.385], ['its bonnet', 0.725, -0.05], ['the slope of its rear', -0.4865, 0.25], ['the wheel at the back', -0.41, -0.275], ['the wheel in front', 0.42, -0.275], ['the plug', -0.74, 0]]) assert.ok(on(u, v), `${n} is not painted`);
  for (const [n, u, v] of [['inside the car', 0, 0.1], ['over its bonnet', 0.6, 0.3], ['between the wheels', 0, -0.25], ['between the prongs of the plug', -0.87, 0]]) assert.ok(!on(u, v), `${n} there is paint`);
});

test('before a school: a red rim round white, the children left out, nothing painted twice', () => {
  const S = stencil('children', false, 2.6, 6.1), red = S.filter((p) => p.paint === 'signRed'), white = S.filter((p) => !p.paint), sum = (Q) => Q.reduce((s, p) => s + Math.abs(area(p)), 0) * 2.6 * 6.1;
  assert.ok(red.length && white.length); assert.ok(sum(S) > 6.3 && sum(S) < 6.9, `${sum(S).toFixed(2)} m² of a triangle of 7.93`); assert.ok(sum(red) > 2 && sum(red) < 3.2, `${sum(red).toFixed(2)} m² red`);
  for (const [n, u, v, on] of [['white over the heads', 0, 0.7, true], ['the head of the boy', 0.02, 0.52, false], ['the head of the girl', -0.12, 0.42, false], ['between them', -0.06, 0.25, true], ['the ground under their feet', 0.1, 0.093, false], ['red at the foot', 0, 0.02, true]]) assert.equal(painted(S, u, v), on, n);
  for (let i = 1; i < 4000; i++) { const u = ((i * 0.618034) % 1) - 0.5, v = (i * 0.7548777) % 1; assert.ok(S.filter((p) => within(p, u, v) && Math.abs(area(p)) > 1e-7).length <= 1, `two pieces at ${u}, ${v}`); }
  // each stands beyond its word, but for one in the Voie du Chariot
  const T = signs.filter((g) => g.type === 'children'), E = signs.filter((g) => g.type === 'ECOLE'); assert.equal(T.length, 37);
  const alone = T.filter((t) => !E.some((e) => { const a = (t.x - e.x) * t.dx + (t.z - e.z) * t.dz, b = -(t.x - e.x) * t.dz + (t.z - e.z) * t.dx; return a > 4 && a < 5.8 && Math.abs(b) < 0.6 && t.dx * e.dx + t.dz * e.dz > 0.98; })); assert.deepEqual(alone.map((t) => Math.round(t.x)), [-649]); assert.equal(E.length, 36);
});

test('signs have the sizes measured from the air', () => {
  const size = { ZONE: [[1.22, 1.5], [1.2, 1.4]], 30: [[2, 1.15], [1.27, 0.7], [1.27, 0.86], [1.27, 1.15]], 20: [[2, 1.15], [1.27, 0.7]], BUS: [[1.08, 1.42], [1.24, 1.62], [1.22, 1.2], [1.2, 0.97], [1.22, 1.87]], TAXI: [[1.21, 1.87], [0.84, 1.62], [1.19, 1.25], [1.16, 2.67]], CITE: [[1.22, 1.18]], ECOLE: [[1.57, 2]], children: [[6.1, 2.6]], bike: [[1, 1.05]] };
  for (const g of signs) if (size[g.type]) assert.ok(size[g.type].some(([h, w]) => Math.abs(g.length - h) < 0.01 && Math.abs(g.width - w) < 0.01), `${g.type} ${g.length} × ${g.width} at ${g.x.toFixed(1)}, ${g.z.toFixed(1)}`);
  // where the survey says that a BUS or TAXI is not of the usual size it is painted so
  let own = 0; for (const [what, x, z, dx, dz, , high, wide] of survey.signs) if (high && (what === 'bus' || what === 'taxi')) { own++; assert.ok(at(what.toUpperCase(), x, z, dx, dz, 0.05).some((g) => g.length === high && g.width === wide), `${what} at ${x}, ${z}`); }
  assert.ok(own >= 40, `${own} of another size`);
  // number and word of a zone: one behind the other
  for (const [what, x, z, dx, dz, , small] of survey.zones) if (what[0] === 'Z') { const o = small ? 0.85 : 1.05; assert.equal(at(what.slice(1), x - dx * o, z - dz * o, dx, dz, 0.05).length, 1, `${what} at ${x}, ${z}: number`); assert.equal(at('ZONE', x + dx * o, z + dz * o, dx, dz, 0.05).length, 1, `${what} at ${x}, ${z}: word`); }
});

test('signs nobody had entered lie where the photo shows them; those of the wrong kind are right', () => {
  for (const [street, type, x, z, dx, dz] of [
    ['Avenue de Montchoisi', 'children', 105.53, 261.59, 0.76, 0.65], ['Rue Pierre-Viret', 'ECOLE', 19.15, -926.32, -0.42, -0.91], ['Avenue de Rosemont', 'ZONE', 128.97, -276.46, -0.62, 0.78], ['Chemin de Longeraie', '30', 334.03, -169.44, -0.82, 0.58],
    ['Chemin de Chamblandes', '30', 729.45, 641.87, -0.06, 1], ['Rue Charles-Monnard', '20', 232.41, -351.07, null], ['Avenue Mon-Repos', 'CITE', 428.9, -588.05, -0.85, -0.53], ['Rue Charles-Monnard', 'GARE', 259.45, -429.3, 0.86, 0.51], ['Rue Saint-Etienne', 'STOP', 92.39, -843.48, -0.12, 0.99],
    ['Rue Neuve', 'arrowR', -699.18, -1018.49, 0.53, -0.85], ['a branch to the left of a turn to the right', 'arrowRL', -893.96, -1444.54, -0.52, -0.85], ['straight on, no branch', 'arrowS', 1129.56, -971.84, -0.7, 0.72], ['Avenue de Jaman', '30', 1038.05, -282.43, 1, 0.1], ['a TAXI read from the other side', 'TAXI', 260.31, -229.57, 0.35, -0.94],
    ['the whole name', 'NEUCHATEL', 357.74, -380.24, -0.84, -0.55], ['the whole name', 'VALLORBE', 349.19, -385.05, -0.86, -0.51],
  ]) assert.ok(signs.some((g) => g.type === type && Math.hypot(g.x - x, g.z - z) < 0.3 && (dx === null || g.dx * dx + g.dz * dz > 0.97)), `${street}: no ${type} at ${x}, ${z}`);
  // the small arrow after a bicycle points where its survey says
  let turned = 0; for (const [what, x, z, dx, dz, , way = ''] of survey.signs) if (what === 'bike' && way) { turned++; assert.ok(at(`barrow${way}`, x + dx * 1.6, z + dz * 1.6, dx, dz, 0.1).length || !at('bike', x, z, dx, dz, 0.1).length, `the arrow ${way} at ${x}, ${z}`); }
  assert.ok(turned >= 75, `${turned} small arrows fork or turn`);
  assert.equal(marks.lines.filter(([colour, width, , , way]) => colour === 3 && width === 0.5 && way === 163690518).length, 5, 'five red bars before the school in the Chemin des Croix-Rouges');
});
