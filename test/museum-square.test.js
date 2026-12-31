// The museums' square west of the station (w30): the old rails of the engine yard in its asphalt and concrete, two pale bands along the drive. Places: aerial photos of swisstopo of spring 2020 and 2023;
// the crossings before the pit of the turntable: a free photo of December 2019, looked at only. s: metres along the turntable's bridge from its pivot to the east, d: to the right of it (gare-turntable.test.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Geo } from '../src/world/roads/build.js';
import { buildMarkings } from '../src/world/roads/markings.js';
import { parseCover, pieceAt, classAt, KIND } from '../src/world/terrain/cover.js';
import { loadWorld } from '../src/robot/load-world.js';
import { pointInRing } from '../src/physics/collision.js';

const read = (p) => fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url));
const world = (s, d) => [-535.69 + 0.99087 * s + 0.13485 * d, -385.35 - 0.13485 * s + 0.99087 * d];
const marks = JSON.parse(gunzipSync(read('roads/markings.json.gz'))), paint = (name) => marks.colours.indexOf(name), RUST = paint('rust');
const pairs = (l) => Array.from({ length: (l.length - 5) / 2 }, (_, i) => [l[5 + 2 * i], l[6 + 2 * i]]);
const rails = marks.lines.filter((l) => l[0] === RUST && l[1] <= 0.2), gratings = marks.lines.filter((l) => l[0] === RUST && l[1] > 0.2), bands = marks.lines.filter((l) => l[0] === paint('pale') && l[1] > 0.25 && l[1] < 0.5), yellow = marks.lines.filter((l) => l[0] === paint('ochre'));
/** What was read in the aerial photo of 2023, which lies in the Swiss grid to the decimetre. (The first readings came from a cut with the axes of the web map, which are turned by 0.6 degrees: 1.9 m off before the museum.) */
const lineEnds = (lines) => lines.flatMap((l) => { const p = pairs(l); return [p[0], p[p.length - 1]]; });
/** How far (x, z) lies from the middle of the nearest of these lines. */
const off = (lines, [x, z]) => Math.min(...lines.flatMap((l) => pairs(l).slice(1).map(([bx, bz], i) => { const [ax, az] = pairs(l)[i], L = (bx - ax) ** 2 + (bz - az) ** 2, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L)); return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)); })));
/** Where these lines cross the segment a to b: metres from a. */
const across = (lines, a, b) => lines.flatMap((l) => pairs(l).slice(1).flatMap((q, i) => { const p = pairs(l)[i], [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], q[0] - p[0], q[1] - p[1]], D = ux * vz - uz * vx, t = ((p[0] - a[0]) * vz - (p[1] - a[1]) * vx) / D, k = ((p[0] - a[0]) * uz - (p[1] - a[1]) * ux) / D; return t >= 0 && t <= 1 && k >= 0 && k < 1 ? [t * Math.hypot(ux, uz)] : []; })).sort((x, y) => x - y);

test('five tracks run together before the turntable: ten old rails in the asphalt, as wide apart as rails are', () => {
  const D = [-14.88, -13.22, -11.22, -9.62, -7.84, -6.28, -4.52, -3.0, -0.96, 0.56], at = across(rails, world(-30, -17), world(-30, 3)).map((t) => t - 17);
  assert.equal(at.length, D.length, `rails at s -30: ${at.map((v) => v.toFixed(2))}`);
  D.forEach((d, i) => assert.ok(Math.abs(at[i] - d) < 0.14, `rail ${i}: ${at[i].toFixed(2)} for ${d}`));
  for (let i = 0; i < at.length; i += 2) assert.ok(at[i + 1] - at[i] > 1.48 && at[i + 1] - at[i] < 1.72, `gauge of track ${i / 2}: ${(at[i + 1] - at[i]).toFixed(2)} (across the bridge's axis)`);
  // where they begin before the museum, and three more that begin half way
  for (const [x, z] of [[-591.64, -404.0], [-592.18, -402.57], [-593.0, -399.43], [-593.46, -398.04], [-594.29, -395.07], [-594.68, -393.61], [-595.4, -390.57], [-595.8, -389.1], [-559.11, -396.44], [-558.83, -394.67], [-553.39, -394.81]]) {
    const near = Math.min(...lineEnds(rails).map(([a, b]) => Math.hypot(a - x, b - z))); assert.ok(near < 0.7 && off(rails, [x, z]) < 0.2, `the end of a rail at ${x}, ${z}: ${near.toFixed(2)} m, its line ${off(rails, [x, z]).toFixed(2)} m off`);
  }
});

test('before the pit two rails of neighbouring tracks cross: a point between two wings, as the photo shows them; none runs into the pit', () => {
  // The aerial photo of 2020 gives their places: seven crossings side by side along the edge, their angle round the pivot (0: due west of it, growing to the north) 13.2 to 14.4 m from it. The photo gives
  // their shape: what was read there [s, d], and by how much the crossing has to be turned about the pivot to lie at its place (the bridge, whose axis is s, stood a little otherwise that day).
  const CROSSINGS = [[-11.03, -0.46, [[-15.65, 0.74], [-13.41, 0.584], [-15.07, 0.743]]], [-5.17, -0.67, [[-15.36, -0.98], [-15.36, -0.754], [-13.13, -0.637]]], [1.23, -0.8, [[-15.36, -2.733], [-14.81, -2.433], [-12.57, -2.1]]],
    [7.67, -0.95, [[-13.69, -4.057], [-11.56, -3.498], [-13.1, -3.85]]], [14.2, -1.12, [[-11.79, -5.163], [-12.01, -5.007]]], [20.53, -0.3, [[-11.05, -6.12], [-10.95, -5.9]]], [26.83, 0, []]];
  const round = (r, deg) => [-535.69 - r * Math.cos((deg * Math.PI) / 180), -385.35 - r * Math.sin((deg * Math.PI) / 180)], turned = ([s, d], deg) => { const c = Math.cos((deg * Math.PI) / 180), n = Math.sin((deg * Math.PI) / 180); return [s * c - d * n, d * c + s * n]; };
  for (const [angle, turn, points] of CROSSINGS) {
    const a = round(13.8, angle - 1.4), b = round(13.8, angle + 1.4), at = across(rails, a, b), mid = at.reduce((x, y) => x + y, 0) / at.length - Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
    assert.ok(at.length >= 1 && Math.abs(mid) < 0.07, `the crossing at ${angle} degrees: ${at.length} rails, ${mid.toFixed(2)} m aside`);
    for (const p of points) { const o = off(rails, world(...turned(p, turn))); assert.ok(o < 0.05, `rail at ${p}: ${o.toFixed(3)} m off`); }
  }
  let rim = 0; for (const l of rails) for (const p of pairs(l)) { const r = Math.hypot(p[0] + 535.69, p[1] + 385.35); assert.ok(r > 11.46, `a rail over the pit: r ${r.toFixed(2)}`); if (r < 11.62) rim++; }
  assert.ok(rim >= 12, `${rim} rails reach the edge`);
  for (const angle of [-14, -8.1, -2, 4.45, 10.9, 17.4, 23.7]) assert.ok(off(rails, round(13.8, angle)) > 0.3, `nothing between the tracks at ${angle}`);
});

test('two rails lie in each of the fields of concrete before the museum, those of the western one with a yellow strip along their outer side; two pale bands follow the drive', () => {
  for (const p of [[-683, -454.89], [-675, -452.16], [-666, -449.01], [-658, -446.26], [-683, -453.39], [-675, -450.59], [-666, -447.51], [-658, -444.69], [-634, -438.1], [-634, -436.48], [-618.03, -432.65], [-618, -430.93], [-605, -428.2], [-605, -426.54]]) assert.ok(off(rails, p) < 0.12, `rail at ${p}: ${off(rails, p).toFixed(2)}`);
  for (const p of [[-683, -455.1], [-670, -450.63], [-683, -453.1], [-670, -448.6]]) assert.ok(off(yellow, p) < 0.1, `yellow at ${p}: ${off(yellow, p).toFixed(2)}`);
  assert.equal(yellow.length, 2); for (const l of yellow) assert.ok(l[1] > 0.14 && l[1] < 0.24, `width ${l[1]}`);
  for (const p of [[-699.99, -468.2], [-676.98, -458.99], [-643.98, -445.75], [-616, -434.47], [-593.99, -425.69], [-565.99, -414.47], [-520.99, -396.48], [-700.95, -449.31], [-677.97, -441.44], [-637.99, -427.74], [-609.99, -418.14], [-575.99, -406.46], [-552.99, -398.57]]) assert.ok(off(bands, p) < 0.1, `band at ${p}: ${off(bands, p).toFixed(2)}`);
  assert.equal(across(bands, [-575, -422], [-575, -400]).length, 2);
});

test('the newer part of the square between the two museums: two steel strips in a field of concrete, cast gratings brown with rust, light asphalt, gravel over the railway (photos of April 2026)', () => {
  const grey = marks.lines.filter((l) => l[0] === paint('concrete') && !l[4]);
  assert.equal(gratings.length, 4); for (const l of gratings) assert.ok(l[1] < 0.35, `grating ${l[1]} m wide`);
  for (const p of [[-754, -478.8], [-740, -474.1], [-733, -471.8], [-754, -477.2], [-740, -472.5], [-733.5, -470.3]]) assert.ok(off(grey, p) < 0.2, `strip at ${p}: ${off(grey, p).toFixed(2)}`);
  // measured in the photos: along the gravel, z -461.65 at x -750 and -755; before the western museum
  for (const p of [[-744.7, -497], [-763.5, -485.3], [-767.6, -473], [-745, -462.1], [-750, -461.65], [-755, -461.65], [-761, -461.75], [-785, -461.4]]) assert.ok(off(gratings, p) < 0.45, `grating at ${p}: ${off(gratings, p).toFixed(2)}`);
  const cover = parseCover(gunzipSync(read('terrain/cover.bin.gz'))), at = (x, z) => pieceAt(cover, x, z), light = (x, z) => at(x, z).rgb.reduce((q, v) => q + v / 3, 0);
  // over the gravel beside it: 0.94 in one photo, 0.71 in the other
  for (const [x, z] of [[-750, -490], [-765, -468], [-725, -474]]) { const k = (light(x, z) / light(-755, -458)) ** 2.2; assert.ok(k > 0.7 && k < 0.95, `asphalt at ${x}, ${z}: ${k.toFixed(2)} of the gravel`); }
  for (const [x, z] of [[-755, -458], [-735, -457], [-776, -455.5]]) assert.equal(classAt(cover, x, z), KIND.loose, `gravel at ${x}, ${z}`);
});

test('beside each yellow strip lies a dark grating; before the fourteen old arches a sill of pale concrete in each opening and a steel drain along the feet of the piers', () => {
  const of = (name) => marks.lines.filter((l) => l[0] === paint(name) && paint(name) > 0), grates = of('grate'), sills = marks.lines.filter((l) => l[0] === paint('pale') && l[1] > 0.5), drain = of('steel');
  assert.equal(grates.length, 2, 'gratings'); for (const l of grates) { assert.ok(l[1] > 0.12 && l[1] < 0.16, `${l[1]} m wide`); for (const [a, b] of pairs(l).slice(1).map(([x, z], i) => [(x + pairs(l)[i][0]) / 2, (z + pairs(l)[i][1]) / 2])) { const o = off(yellow, [a, b]); assert.ok(o > 0.15 && o < 0.18, `${o.toFixed(3)} m beside the yellow`); } }
  assert.equal(sills.length, 14, 'sills'); const mid = sills.map((l) => pairs(l)).map((p) => [(p[0][0] + p.at(-1)[0]) / 2, (p[0][1] + p.at(-1)[1]) / 2]).sort((p, q) => p[0] - q[0]);
  for (let i = 1; i < 14; i++) { const w = Math.hypot(mid[i][0] - mid[i - 1][0], mid[i][1] - mid[i - 1][1]); assert.ok(Math.abs(w - 5.3) < 0.03, `${w.toFixed(2)} m from arch to arch`); }
  assert.equal(drain.length, 1, 'drain'); for (const p of mid) { const o = off(drain, p); assert.ok(o > 0.36 && o < 0.48, `the drain ${o.toFixed(2)} m before the middle of the sill`); }
});

test('beside the asphalt the rails show as brown iron, darker than it, the bands paler; the yellow is worn', async () => {
  // The photo of December 2019 (shade): rail over asphalt 0.62, single ones 0.40 to 0.74; band over asphalt 1.46 (another one, in the sun). The tone curve of the game stretches such ratios:
  // 0.75 between two colours looks like 0.63 in its evening shade. The road shader shows paint at 0.78 of its colour; asphalt of the ground: 0.704 of the aerial photo's.
  const flat = { getHeight: () => 447.2, getNormal: (x, z, o) => Object.assign(o, { x: 0, y: 1, z: 0 }), isWater: () => false, bare: true }, draw = async (lines) => { const g = new Geo(true); await buildMarkings(g, flat, { lines, glyphs: [], zebras: [], strips: [] }, () => true); return g; };
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], shown = async (lines) => { const g = await draw(lines); assert.ok(g.n > 8); return [0, 1, 2].map((k) => 0.78 * g.col[k]); };
  const cover = parseCover(gunzipSync(read('terrain/cover.bin.gz'))), ground = (x, z) => pieceAt(cover, x, z).rgb.map((v) => 0.704 * (v / 255) ** 2.2), asphalt = lum(ground(-575, -397)), field = lum(ground(-672, -454));
  const iron = await shown(rails.slice(0, 6)), pale = await shown(bands), ochre = await shown(yellow);
  assert.ok(iron[0] > 1.2 * iron[1] && iron[1] > 1.12 * iron[2], `brown: ${iron.map((v) => v.toFixed(3))}`);
  assert.ok(lum(iron) > 0.65 * asphalt && lum(iron) < 0.85 * asphalt, `rail over asphalt ${(lum(iron) / asphalt).toFixed(2)}`);
  assert.ok(lum(pale) > 1.15 * asphalt && lum(pale) < 1.5 * asphalt, `band over asphalt ${(lum(pale) / asphalt).toFixed(2)}`);
  assert.ok(lum(ochre) > 0.8 * field && lum(ochre) < 1.05 * field && ochre[2] < 0.5 * ochre[0], `yellow over concrete ${(lum(ochre) / field).toFixed(2)}`);
  for (const l of rails) assert.ok(l[1] >= 0.04 && l[1] <= 0.1 && !l[2] && !l[4], `width ${l[1]}`); assert.equal(bands.length, 2);
});

test('the ground of the square is one light asphalt from the museum to the avenue, with fields of concrete, dark tarmac round the small house and a newer part in the west, a little darker', () => {
  const cover = parseCover(gunzipSync(read('terrain/cover.bin.gz'))), at = (x, z) => pieceAt(cover, x, z), name = (x, z) => Object.keys(KIND).find((k) => KIND[k] === classAt(cover, x, z)), bright = (x, z) => { const c = at(x, z).rgb; return (c[0] + c[1] + c[2]) / 3; };
  // all of it: no gravel, lawn or soil of the building years, no hole where the temporary hall stood
  const light = [[-706, -463], [-690, -450], [-670, -462], [-652, -441], [-640, -432], [-625, -439], [-620, -424], [-600, -431], [-590, -402], [-585, -413], [-575, -397], [-570, -418], [-562, -404], [-560, -384], [-550, -404], [-545, -409], [-530, -398], [-527, -385], [-520, -395], [-521, -400.5], [-515, -388], [-508, -383], [-500, -380], [-490, -388], [-480, -380], [-598, -384]];
  for (const [x, z] of light) { assert.equal(name(x, z), 'asphalt', `${x}, ${z}`); const c = at(x, z).rgb; assert.ok(bright(x, z) > 170 && bright(x, z) < 196 && Math.max(...c) - Math.min(...c) < 10, `${x}, ${z}: ${c}`); }
  for (let a = 0; a < 360; a += 5) { const x = -535.69 + 12.3 * Math.cos((a * Math.PI) / 180), z = -385.35 + 12.3 * Math.sin((a * Math.PI) / 180); assert.ok(['asphalt', 'paving'].includes(name(x, z)), `beside the pit at ${a} degrees: ${name(x, z)}`); }
  for (const [x, z] of [[-551, -374], [-541, -371], [-548, -363.5], [-554, -371]]) assert.ok(name(x, z) === 'asphalt' && bright(x, z) < 95, `tarmac at ${x}, ${z}: ${name(x, z)} ${bright(x, z)}`);
  for (const [x, z] of [[-692, -458], [-660, -446], [-632, -439.5], [-603, -424], [-745, -474.5]]) assert.ok(name(x, z) === 'paving' && bright(x, z) > 175, `concrete at ${x}, ${z}: ${name(x, z)} ${bright(x, z)}`);
  for (const [x, z] of [[-627, -435], [-603, -426.8]]) assert.ok(name(x, z) === 'paving' && bright(x, z) > 170 && bright(x, z) < 185, `worn between the rails at ${x}, ${z}: ${name(x, z)} ${bright(x, z)}`);
  for (const [x, z] of [[-770, -480], [-745, -466], [-722, -474], [-712, -470], [-722, -462], [-744, -495]]) assert.ok(name(x, z) === 'asphalt' && bright(x, z) > 165 && bright(x, z) < 178, `newer asphalt at ${x}, ${z}: ${name(x, z)} ${bright(x, z)}`);   // (dark in the aerial photo of 2023, light grey in the photos of April 2026)
  for (const [x, z, kind] of [[-775, -456, 'loose'], [-750, -448, 'loose'], [-728, -489, 'asphalt']]) assert.ok(name(x, z) === kind && bright(x, z) > 180, `terrace at ${x}, ${z}: ${name(x, z)} ${bright(x, z)}`);
  // the gardens above the wall stay green
  for (const [x, z] of [[-585, -432], [-570, -425]]) assert.ok(!['asphalt', 'paving'].includes(name(x, z)), `garden at ${x}, ${z}: ${name(x, z)}`);
});

// aerial of 2023, in the museum's own axes (a along its front, b across); the photographs show gravel there
test('along the front of the museum lies a strip of pale gravel, 4.1 m wide, with a thin pale edge; paved strips lead across it to the doors', () => {
  const cover = parseCover(gunzipSync(read('terrain/cover.bin.gz'))), M = (a, b) => [-744.5 + a * 0.94552 - b * 0.32557, -437.5 + a * 0.32557 + b * 0.94552], name = (a, b) => Object.keys(KIND).find((k) => KIND[k] === classAt(cover, ...M(a, b)));
  const G = [3, 9, 15, 24, 31, 45, 60, 72, 82, 98, 106, 119, 128, 141], P = [5, 26.8, 66.2, 113.5, 136]; for (const b of [-25.4, -24, -22.5]) { assert.deepEqual(G.map((a) => name(a, b)), G.map(() => 'loose'), `gravel at b ${b}`); assert.deepEqual(P.map((a) => name(a, b)), P.map(() => 'paving'), `paved at b ${b}`); }
  assert.deepEqual([31, 60, 98, 128].map((a) => name(a, -27.2)), Array(4).fill('asphalt'), 'asphalt before it'); assert.equal(name(90, -24), 'asphalt', 'under the roof of the entrance');
  const edge = marks.lines.filter((l) => l[0] === paint('pale') && l[1] < 0.25); assert.deepEqual([3, 20, 45, 70, 83, 97, 110, 130, 145].filter((a) => off(edge, M(a, -26.15)) > 0.08), [], 'the pale edge'); assert.ok(off(edge, M(90, -26.15)) > 3 && off(edge, M(136, -26.15)) > 1.5, 'none before the entrance and the portal');
});

test('no street is drawn across it: its ways are lines on the map there', () => {
  const Y = JSON.parse(read('roads/render.json')).yards, whole = (id, a, b) => (Y[id] ?? []).some(([p, q]) => p <= a && q >= b);
  assert.ok(whole(995955407, 0.1, 284), `Avenue William-Fraisse: ${JSON.stringify(Y[995955407])}`); assert.ok(whole(46532141, 10.5, 103), `the drive: ${JSON.stringify(Y[46532141])}`);
});

test('its floor is as even as real paving: the slight falls the laser survey of 2025 found, without the bumps of the building years', async () => {
  // corners of the grid, height over 447 m in cm: the median of the survey's ground points within 0.6 m
  const AT = [[-793, -471, 6], [-791, -457, 6], [-779, -463, 5], [-769, -477, 12], [-765, -489, 10], [-765, -447, 4], [-763, -465, 8], [-749, -483, 15], [-747, -469, 11], [-745, -449, 4], [-745, -499, 9], [-733, -495, 10], [-729, -469, 21], [-727, -455, 5],
    [-717, -485, 11], [-715, -463, 32], [-709, -475, 15], [-701, -451, 7], [-699, -465, 20], [-689, -441, 9], [-683, -453, 17], [-675, -443, 10], [-655, -437, 12], [-651, -451, 9], [-641, -443, 19], [-633, -431, 12], [-623, -439, 11], [-623, -421, 3], [-611, -431, 16],
    [-609, -417, 6], [-601, -383, 12], [-599, -399, 11], [-597, -431, 6], [-595, -411, 10], [-585, -397, 13], [-581, -423, 8], [-579, -385, 8], [-577, -407, 5], [-565, -415, 6], [-561, -393, 13], [-553, -383, 10], [-551, -411, 5], [-549, -397, 7], [-535, -405, 13], [-519, -377, 16], [-519, -395, 7]];
  const { heightfield: hf } = await loadWorld(), over = (x, z) => 100 * (hf.getHeight(x, z) - 447), wrong = AT.filter(([x, z, y]) => Math.abs(over(x, z) - y) > 5);
  assert.equal(wrong.length, 0, `${wrong.length} of ${AT.length} places more than 5 cm off: ${wrong.slice(0, 6).map(([x, z, y]) => `${x}, ${z}: ${(over(x, z) - y).toFixed(0)} cm`).join('; ')}`);
  // no bump: from corner to corner the slope changes by less than 5 in a hundred (beside the turntable the asphalt rises to its rim, before the signal building is a real step)
  const rings = JSON.parse(fs.readFileSync(new URL('../pipeline/cover/museum-square.json', import.meta.url))).pieces.slice(0, 6).map((q) => q.p.flat()), inside = (x, z) => rings.some((r) => pointInRing(x, z, r)), bumps = []; let n = 0;
  for (let x = -797; x < -499; x += 2) for (let z = -509; z < -355; z += 2) {
    if (Math.hypot(x + 535.69, z + 385.35) < 17 || (x > -606 && x < -557 && z > -384) || ![[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([a, b]) => inside(x + a, z + b))) continue;
    n++; for (const [a, b] of [[2, 0], [0, 2]]) { const k = over(x + a, z + b) - 2 * over(x, z) + over(x - a, z - b); if (Math.abs(k) > 10) bumps.push([x, z, Math.round(k)]); }
  }
  assert.ok(n > 1500, `${n} corners`); assert.equal(bumps.length, 0, `${bumps.length} bumps: ${bumps.slice(0, 8).join(' / ')}`);
});
// laser survey of 2025: 447.12, level to 1 cm. (The rule for it lay further from the origin of its frame than the step that lays such rules ever looked, so the build had the bumps of the
// building years here while the shipped ground had been set by hand)
test('the yard behind the museum, between its brick wall and the low wall along the tracks, is level', async () => {
  const { heightfield: hf } = await loadWorld(), M = (a, b) => [-744.5 + a * 0.94552 - b * 0.32557, -437.5 + a * 0.32557 + b * 0.94552], off = [];
  for (let a = 103; a <= 146; a += 3) for (const b of [0.8, 3, 5, 7, 8.7]) { const [x, z] = M(a, b), d = 100 * (hf.getHeight(x, z) - 447.12); if (Math.abs(d) > 2.5) off.push(`a ${a}, b ${b}: ${d.toFixed(0)} cm`); }
  assert.deepEqual(off, []);
});
test('the signal building stands on a slab of its own, a kerb of 0.3 to 0.5 m over the square along its north side, not a slope', async () => {
  const { heightfield: hf } = await loadWorld();
  for (const x of [-593, -587, -581, -575, -569, -564.5]) {
    const low = hf.getHeight(x, -380.6), high = hf.getHeight(x, -377.2);
    assert.ok(high - low > 0.27 && high - low < 0.55, `at x ${x} the slab lies ${(high - low).toFixed(2)} m over the asphalt`);
  }
});
