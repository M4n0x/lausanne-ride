// Ground cover (terrain/cover.js, pipeline/cover): the outlines of lawns, beds, gravel, earth and paving.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import earcut from 'earcut';
import { parseCover, classAt, inRing, tileMesh, KIND, TILE_M } from '../src/world/terrain/cover.js';
import { shrubsOf, parsePlants, parseHedges } from '../src/world/grass/format.js';
import { decodeRail } from '../src/world/rail/format.js';
import { Heightfield } from '../src/core/heightfield.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url)), gz = (p) => zlib.gunzipSync(read(p));
const cover = parseCover(gz('pipeline/cover/cover.bin.gz'));
const all = [...cover.tiles].flatMap(([t, ps]) => ps.map((p) => ({ t, ...p })));
const area = (r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a / 2; };
const size = (p) => p.rings.reduce((s, r, k) => s + (k ? -1 : 1) * Math.abs(area(r)), 0);
const edge = (p) => { const x0 = -1250 + (p.t % 20) * TILE_M, z0 = -1500 + Math.floor(p.t / 20) * TILE_M; const r = p.rings[0]; for (let i = 0; i < r.length; i += 2) if (Math.min(r[i] - x0, x0 + TILE_M - r[i], r[i + 1] - z0, z0 + TILE_M - r[i + 1]) < 0.06) return true; return false; };

test('the file is small and every piece has a class, a colour and closed outlines', () => {
  assert.ok(fs.statSync(new URL('../pipeline/cover/cover.bin.gz', import.meta.url)).size < 800_000);
  assert.ok(all.length > 5000);
  for (const p of all) {
    assert.ok(p.kind >= KIND.grass && p.kind <= KIND.paving);
    for (const r of p.rings) assert.ok(r.length >= 6 && r.every(Number.isFinite));
  }
});

test('no scraps: pieces under 2 m2 are next to none (pieces cut by the 125 m squares left out)', () => {
  const whole = all.filter((p) => !edge(p)), small = whole.filter((p) => size(p) < 2);
  assert.ok(small.length / whole.length < 0.02, `${small.length} of ${whole.length}`);
});

test('no steps of a grid: hardly any corner of an outline is one of a staircase', () => {
  // a staircase: three runs of 0.2-0.3 m in a row that turn left and right by about 90 degrees
  let stairs = 0, corners = 0;
  for (const p of all) for (const r of p.rings) {
    const n = r.length / 2, at = (i) => [r[2 * (((i % n) + n) % n)], r[2 * (((i % n) + n) % n) + 1]];
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [0, 1, 2, 3].map((k) => at(i + k)), u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], w = [d[0] - c[0], d[1] - c[1]];
      const L = [u, v, w].map((q) => Math.hypot(...q)), c1 = u[0] * v[1] - u[1] * v[0], c2 = v[0] * w[1] - v[1] * w[0];
      corners++;
      if (L.every((l) => l < 0.35) && c1 * c2 < 0 && Math.abs(c1) > 0.9 * L[0] * L[1] && Math.abs(c2) > 0.9 * L[1] * L[2]) stairs++;
    }
  }
  assert.ok(stairs / corners < 0.001, `${stairs} of ${corners}`);
});

test('neighbours share their edges: no gaps and no overlaps', () => {
  // random points of 40 squares: covered once (or not at all: far under a house, in the water)
  let twice = 0, n = 0, s = 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const tiles = [...cover.tiles.keys()].filter((_, i) => i % 9 === 0);
  for (const t of tiles) for (let k = 0; k < 60; k++) {
    const x = -1250 + (t % 20 + rnd()) * TILE_M, z = -1500 + (Math.floor(t / 20) + rnd()) * TILE_M;
    const hits = cover.tiles.get(t).filter((p) => inRing(p.rings[0], x, z) && !p.rings.slice(1).some((r) => inRing(r, x, z))).length;
    n++; if (hits > 1) twice++;
  }
  assert.ok(twice / n < 0.002, `${twice} of ${n} covered twice`);
});

test('no lawn in the lake, on the tracks or inside a house (2 m strip along its edge left out)', () => {
  assert.equal(classAt(cover, -450, 1100), KIND.none);
  const fp = gz('public/data/buildings/footprints.bin.gz'), dv = new DataView(fp.buffer, fp.byteOffset, fp.byteLength);
  let o = 8, bad = 0, n = 0;
  for (let k = dv.getUint32(4, true); k > 0; k--) {
    const m = dv.getUint32(o + 12, true), r = [];
    for (let i = 0; i < 2 * m; i++) r.push(dv.getFloat32(o + 16 + 4 * i, true));
    o += 16 + 8 * m;
    let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / m; z += r[i + 1] / m; }
    let d = Infinity; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], f = Math.max(0, Math.min(1, ((x - r[j]) * ex + (z - r[j + 1]) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - r[j] - f * ex, z - r[j + 1] - f * ez)); }
    if (d < 2 || !inRing(r, x, z)) continue;
    n++; if (classAt(cover, x, z) === KIND.grass) bad++;
  }
  assert.ok(n > 1000 && bad / n < 0.01, `${bad} of ${n} houses`);
  const rail = decodeRail(JSON.parse(gz('public/data/rail/rail.json.gz')));
  let on = 0, all_ = 0;
  for (const t of rail.tracks) for (let i = 0; i < t.P.length; i += 3) { all_++; if (classAt(cover, t.P[i], t.P[i + 1]) === KIND.grass) on++; }
  assert.ok(on / all_ < 0.02, `${on} of ${all_} points of track`);
});

test('the rose garden: beds in rows beside gravel paths, lawn between them', () => {
  assert.equal(classAt(cover, -371, 790), KIND.grass);     // the lawn between the second and the third path
  assert.equal(classAt(cover, -352, 793), KIND.grass);
  for (const [x, z] of [[-359.2, 792.6], [-340.5, 791.5], [-323.6, 781.5]]) assert.equal(classAt(cover, x, z), KIND.loose, `path at ${x}, ${z}`);
  for (const [x, z] of [[-363, 794], [-356, 793], [-344.5, 788], [-336, 790], [-328, 787.3], [-319, 789.5]]) assert.equal(classAt(cover, x, z), KIND.bed, `bed at ${x}, ${z}`);
});

test('triangles cover exactly the pieces of a square', () => {
  const t = [...cover.tiles.keys()].sort((a, b) => cover.tiles.get(b).length - cover.tiles.get(a).length)[0], ps = cover.tiles.get(t), m = tileMesh(ps, earcut);
  let a = 0;
  for (let i = 0; i < m.idx.length; i += 3) { const [p, q, r] = [m.idx[i] * 2, m.idx[i + 1] * 2, m.idx[i + 2] * 2]; a += Math.abs((m.pos[q] - m.pos[p]) * (m.pos[r + 1] - m.pos[p + 1]) - (m.pos[r] - m.pos[p]) * (m.pos[q + 1] - m.pos[p + 1])) / 2; }
  const want = ps.reduce((s, p) => s + size(p), 0);
  assert.ok(Math.abs(a - want) < want * 0.01, `${a} vs ${want}`);
});

test('plants stand on their beds: shrubs inside the outline, roses off the paths, no hedge in a fence', () => {
  const t = [...cover.tiles].find(([, ps]) => ps.filter((p) => p.kind === KIND.bed && size(p) > 30).length > 2);
  const s = shrubsOf(t[1], inRing);
  assert.ok(s.length > 20);
  for (const p of s) assert.equal(classAt(cover, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2), KIND.bed);
  const roses = parsePlants(gz('public/data/grass/gardens.bin.gz')).filter((p) => p.kind === 2);
  assert.ok(roses.length > 150);
  const laid = parseCover(gz('public/data/terrain/cover.bin.gz'));      // (as drawn, with the beds set by hand: theatre.json, cite.json)
  const off = roses.filter((p) => classAt(laid, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) !== KIND.bed).length;
  assert.ok(off / roses.length < 0.03, `${off} of ${roses.length} roses off their bed`);
  // (w19, Place de la Cathedrale: a hedge stood in the railing of the terrace)
  const props = JSON.parse(read('public/data/props/props.json')), F = [];
  for (const f of [...props.walls, ...props.fences]) for (let i = 1; i + 3 < f.length; i += 2) F.push(f.slice(i, i + 4).map((v) => v / 10));
  let bad = 0; const hedges = parseHedges(gz('public/data/grass/hedges.bin.gz'));
  for (const h of hedges) {
    const x = (h.x0 + h.x1) / 2, z = (h.z0 + h.z1) / 2;
    if (F.some(([a, b, c, d]) => { const ex = c - a, ez = d - b, f = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - a - f * ex, z - b - f * ez) < h.width / 2; })) bad++;
  }
  assert.ok(bad <= 2, `${bad} of ${hedges.length} hedges stand in a fence`);
});

test('the green of a crown is no lawn: paving and gravel run on under the trees of a square, lawn under those of a park', () => {
  const share = (x0, z0, r, kinds) => { let n = 0, k = 0; for (let x = x0 - r; x <= x0 + r; x += 0.5) for (let z = z0 - r; z <= z0 + r; z += 0.5) { const c = classAt(cover, x, z); if (!c) continue; n++; if (kinds.includes(c)) k++; } return n ? k / n : 0; };
  const hard = [KIND.loose, KIND.asphalt, KIND.paving];
  assert.ok(share(-615, -655, 8, hard) > 0.85, 'gravel under the planes of Montbenon');
  assert.ok(share(-40, -646, 6, hard) > 0.85, 'Place Saint-François under its row of trees');
  assert.ok(share(-584, -1052, 2, hard) > 0.7, 'Place Chauderon, promenade under the trees');
  assert.ok(share(-582, -1059.5, 1.5, [KIND.grass, KIND.bed]) > 0.8, 'Place Chauderon, the lawn north of it');
  assert.ok(share(-830, 612, 12, [KIND.grass, KIND.bed]) > 0.8, 'the slope over the Avenue de Rhodanie');
});

test('corner Rue du Maupas / Place Chauderon: the lawn beside the post building, the bed with its hedge', () => {
  for (const [x, z] of [[-518, -1062], [-524, -1064], [-520, -1070], [-512, -1059]]) assert.equal(classAt(cover, x, z), KIND.grass, `lawn at ${x}, ${z}`);
  for (const [x, z] of [[-548, -1046.5], [-542, -1044], [-539, -1042]]) assert.equal(classAt(cover, x, z), KIND.bed, `bed at ${x}, ${z}`);
  const hedge = parsePlants(gz('public/data/grass/gardens.bin.gz')).filter((p) => p.x0 < -536 && p.x0 > -556 && p.z0 < -1039 && p.z0 > -1051);
  assert.ok(hedge.length >= 9, `${hedge.length} pieces of hedge round the bed`);
});

test('gravel under the tracks of the railway: no asphalt looks out between the sleepers (w20)', async () => {
  const laid = parseCover(gz('public/data/terrain/cover.bin.gz')), hf = await Heightfield.load();
  const { tracks } = decodeRail(JSON.parse(gz('public/data/rail/rail.json.gz')));
  let n = 0, gravel = 0;
  for (const t of tracks) {
    if (t.bridge) continue;
    for (let i = 0; i + 5 < t.P.length; i += 3) {
      const x = (t.P[i] + t.P[i + 3]) / 2, z = (t.P[i + 1] + t.P[i + 4]) / 2, y = (t.P[i + 2] + t.P[i + 5]) / 2, dx = t.P[i + 3] - t.P[i], dz = t.P[i + 4] - t.P[i + 1], l = Math.hypot(dx, dz) || 1;
      if (l < 2 || Math.abs(hf.getHeight(x, z) - y) > 0.7) continue; // (under a terrace, over a street)
      for (const o of [-1.5, 0, 1.5]) { n++; if (classAt(laid, x - (dz / l) * o, z + (dx / l) * o) === KIND.loose) gravel++; }
    }
  }
  assert.ok(n > 6000 && gravel > 0.97 * n, `${gravel} of ${n}`);
});

test('no lawn on a straight running track, none between the rails of the tram (w19)', () => {
  const drawn = parseCover(gz('public/data/terrain/cover.bin.gz')), read1 = (p) => JSON.parse(read(`public/data/${p}`));
  const tracks = read1('terrain/pitches.json').pitches.filter((p) => p.m === 4 && p.w < 12), bad = [];
  assert.ok(tracks.length >= 3);
  for (const { c, a, l, w } of tracks) for (let u = -l + 0.5; u < l - 0.5; u += 1) for (const v of [-0.6 * w, 0, 0.6 * w]) {
    const x = c[0] + Math.cos(a) * u - Math.sin(a) * v, z = c[1] + Math.sin(a) * u + Math.cos(a) * v;
    if (classAt(drawn, x, z) === KIND.grass) bad.push(`track ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  for (const { pts, flags } of read1('metro/metro.json').lines.find((q) => q.kind === 'tram').tracks) flags.forEach((f, i) => {
    if ((f & 9) === 9 && (flags[i - 1] & 9) === 9 && classAt(drawn, pts[3 * i], pts[3 * i + 1]) === KIND.grass) bad.push(`tram ${pts[3 * i]}, ${pts[3 * i + 1]}`);
  });
  assert.equal(bad.length, 0, `${bad.length}: ${bad.slice(0, 5)}`);
});

test('no blade grows through a street or through the treads of a stair (w19, stairs2)', async () => {
  const THREE = await import('three');
  const { GroundCover } = await import('../src/world/terrain/cover.js');
  const root = new THREE.Group(); root.name = 'layer:roads';
  for (const n of ['roads:tile:7', 'roads:structures', 'roads:rails', 'roads:drains']) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1)); m.name = n; root.add(m); }
  const scene = new THREE.Scene(); scene.add(root);
  const c = Object.assign(Object.create(GroundCover.prototype), { ctx: { THREE, scene, layers: { roads: {} } }, roads: null, wipe: new THREE.MeshBasicMaterial(), scenes: [new THREE.Scene(), new THREE.Scene()] });
  c.addRoads();
  assert.equal(c.roads.length, 2, 'the streets and the stone bodies (treads, landings), not rails or drains');
  assert.ok(c.roads.every((m) => m.userData.box), 'each with its box: only what lies in the picture is drawn');
});

test('no ground is as blue as the car that was parked on it: the photo\'s shadows, cars and roofs give no blue or violet floor (w20, a blue patch before the Hôtel Alpha-Palmiers)', () => {
  const drawn = new Set(fs.readdirSync(new URL('../pipeline/cover/', import.meta.url)).filter((f) => f.endsWith('.json')).flatMap((f) => [...String(read(`pipeline/cover/${f}`)).matchAll(/"rgb":\s*\[(\d+),\s*(\d+),\s*(\d+)\]/g)].map((m) => m.slice(1, 4).join())));      // (what is drawn by hand is meant to be blue: pools, courts)
  const blue = [], hue = ([r, g, b]) => { const M = Math.max(r, g, b), d = M - Math.min(r, g, b); return d ? ((M === r ? (g - b) / d : M === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360 : 0; };
  const laid = [...parseCover(gz('public/data/terrain/cover.bin.gz')).tiles.values()].flat();
  for (const p of laid) { const h = hue(p.rgb), M = Math.max(...p.rgb), s = (M - Math.min(...p.rgb)) / M; if (h > 170 && h < 345 && s > 0.09 && !drawn.has(p.rgb.join())) blue.push(`${p.rings[0][0].toFixed(0)}, ${p.rings[0][1].toFixed(0)}: ${p.rgb}`); }
  assert.ok(laid.length > 5000); assert.deepEqual(blue.slice(0, 5), [], `${blue.length} pieces`);
});

test("a yard keeps its own colour: the photo's shadows and parked cars do not show in it (w20)", () => {
  // the shader's own lines, worked out with numbers: greys for colours, `nat` 1 = lawn, bed or gravel, 0 = asphalt or paving
  const src = String(read('src/world/terrain/ground-shader.js')), a = src.indexOf('float own = max(gLum(covC)'), b = src.indexOf('covWarm = covK * covAsph', a);
  assert.ok(a > 0 && b > a, 'the lines are there');
  const clamp = (x, lo, hi) => Math.min(Math.max(x, lo), hi), smoothstep = (lo, hi, x) => { const t = clamp((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
  const run = new Function('covC', 'cb1', 'c', 'nat', 'gLum', 'max', 'mix', 'clamp', 'smoothstep', `${src.slice(a, b).replace(/\bfloat\b/g, 'var')}; return { patchy, photo: lit1 };`);
  const at = (own, photo6m, photo, nat) => run(own, photo6m, photo, nat, (v) => v, Math.max, (x, y, t) => x + (y - x) * t, clamp, smoothstep);
  for (const nat of [0, 1]) {
    assert.ok(Math.abs(at(0.2, 0.2, 0.2, nat).patchy - 1) < 1e-9, 'in the sun it is its own colour');
    const dark = at(0.2, 0.06, 0.05, nat);                                    // a house's shadow in the photo: a third of the light and less
    assert.ok(Math.abs(dark.patchy - 1) < 1e-9 && dark.photo === 0, `a shadow in the photo leaves no trace (${dark.patchy})`);
    for (let k = 0.05; k < 2; k += 0.01) assert.ok(at(0.2, 0.2 * k, 0.2 * k, nat).patchy >= (nat ? 0.82 : 0.88) - 1e-6, `no darker than a real patch at ${k.toFixed(2)}`);
  }
  assert.ok(at(0.2, 0.17, 0.17, 0).patchy < 0.93, 'a darker patch of asphalt stays darker');
  for (const car of [0.02, 0.12, 0.5]) { const p = at(0.2, 0.2, car, 0); assert.ok(p.patchy === 1 && p.photo === 0, `a car of ${car} in the photo does not show on asphalt`); }
  assert.ok(at(0.2, 0.2, 0.17, 1).patchy < 0.95, 'a lawn keeps its small worn spots');
  assert.match(src, /blob \* 0\.75 \* \(1\.0 - covK\)/, 'and nothing pulls it back to the photo afterwards');
});

test('the picture of the colours is nowhere black: its soft edges drew a dark line round every yard (w20)', async () => {
  const THREE = await import('three'), { GroundCover } = await import('../src/world/terrain/cover.js');
  const g = new GroundCover({ THREE, heightfield: { data: new Float32Array(4), cols: 2, rows: 2, x0: 0, z0: 0, res: 1 }, layers: {} }, {}, cover, earcut), { bare } = g;
  assert.ok(g.scenes[1].children.includes(bare) && !g.scenes[0].children.includes(bare), 'under the colours, not under the classes');
  assert.ok(bare.renderOrder < 0 && !bare.frustumCulled, 'before all pieces, always');
  assert.ok(bare.geometry.index.count === 3, 'three.js draws nothing without an index where no attribute is called position');
  const [r, gr, b, a] = bare.material.fragmentShader.match(/vec4\(([^)]*)\)/)[1].split(',').map(Number);
  assert.ok(Math.min(r, gr, b) > 0.3 && Math.max(r, gr, b) < 0.55 && a === 0, 'a middling tone, no blades of grass');
  assert.ok(r > gr && gr > b, 'warmer than grey: coverPaint takes nothing of it for paint');
  g.dispose();
});

test('every plant and hedge set by hand fits the packed file: up to 5.1 m high and 2.55 m wide (a wider bush: two of them)', () => {
  const dir = new URL('../pipeline/cover/', import.meta.url), off = [];
  let n = 0;
  for (const f of fs.readdirSync(dir).filter((q) => q.endsWith('.json'))) {
    const { shrubs, hedges } = JSON.parse(fs.readFileSync(new URL(f, dir)));
    for (const [x, z, h, w] of Array.isArray(shrubs) ? shrubs : []) { n++; if (!(h > 0 && h * 50 <= 255 && w > 0 && w * 100 <= 255)) off.push(`${f}: ${x}, ${z}: ${h} m high, ${w} m wide`); }
    for (const q of Array.isArray(hedges) ? hedges : []) if (q.line) { n++; if (!(q.h * 50 <= 255 && q.w * 100 <= 255)) off.push(`${f}: hedge at ${q.line[0]}: ${q.h} m high, ${q.w} m wide`); }
  }
  assert.ok(n > 100, `${n} plants`);
  assert.deepEqual(off, []);
});

test('a mown bank stays a lawn up to 40 degrees, and its blades end where the ivy of the ground begins (w20: dark and pale squares of one 2 m cell in the bank at the Tribunal fédéral)', () => {
  const src = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  const [, a, b, c, d] = src('../src/world/terrain/ground-shader.js').match(/rockW = smoothstep\(mix\(([\d.]+), ([\d.]+), covLawn\), mix\(([\d.]+), ([\d.]+), covLawn\), N\.y\)/).map(Number);
  assert.ok(b < Math.cos(40 * Math.PI / 180) && a > b && c > d, `ivy on a lawn from ${b} on, elsewhere from ${a}`);
  const [, lo, hi] = src('../src/world/grass/material.js').match(/dens \* smoothstep\(([\d.]+), ([\d.]+), ny\)/).map(Number);
  assert.ok(lo > d && hi <= b, `blades fade between ${lo} and ${hi}, the ivy comes between ${b} and ${d}`);
});
