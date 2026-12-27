import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildKit, hullPoint, REF } from '../src/world/boats/kit.js';
import { buildSteamer, steamerDims } from '../src/world/boats/steamer.js';
import { buildPontoons } from '../src/world/boats/pontoons.js';
import { decodeMoored, encodeMoored, lakePose, selectNear, BITS, MOORED_FIELDS, footprint } from '../src/world/boats/format.js';
import { PART } from '../src/world/boats/builder.js';
import { PART_TABLE, NPARTS } from '../src/world/boats/material.js';

const ROOT = new URL('../', import.meta.url).pathname;
const data = JSON.parse(readFileSync(`${ROOT}public/data/boats/boats.json`, 'utf8'));
const wm = JSON.parse(readFileSync(`${ROOT}public/data/water/meta.json`, 'utf8'));
const wd = gunzipSync(readFileSync(`${ROOT}public/data/water/${wm.file}`));
const sdAt = (x, z) => {
  const c = Math.round((x - wm.x0) / wm.res), r = Math.round((z - wm.z0) / wm.res);
  if (c < 0 || r < 0 || c >= wm.cols || r >= wm.rows) return null;
  return (wd[r * wm.cols + c] - wm.encoding.offset) / wm.encoding.scale;
};

function checkMesh(k, name) {
  assert.equal(k.position.length, k.vertexCount * 3, name);
  for (const a of [k.position, k.normal, k.morph, k.morphN, k.aux]) for (const v of a) assert.ok(Number.isFinite(v), `${name}: finite`);
  for (let i = 0; i < k.vertexCount; i++) {
    const l = Math.hypot(k.normal[i * 3], k.normal[i * 3 + 1], k.normal[i * 3 + 2]);
    assert.ok(Math.abs(l - 1) < 1e-3, `${name}: unit normal at ${i} (${l})`);
    assert.ok(PART_TABLE[k.part[i]], `${name}: part ${k.part[i]} has a material`);
  }
  for (const i of k.index) assert.ok(i < k.vertexCount, `${name}: index in range`);
}

test('kit LODs: valid geometry, triangle budget, decreasing detail', () => {
  const counts = [0, 1, 2].map((l) => { const k = buildKit(l); checkMesh(k, `lod${l}`); return k.triangleCount; });
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2], `${counts}`);
  assert.ok(counts[0] <= 2200, `LOD0 ${counts[0]}`);
  assert.ok(counts[1] <= 200, `LOD1 ${counts[1]}`);
  assert.ok(counts[2] <= 100, `LOD2 ${counts[2]}`);
});

test('hull: pointed bow, waterline at y = 0, sheer above water, outward normals', () => {
  for (const form of ['sail', 'motor']) {
    const bow = hullPoint(form, 0, 0.3, 1);
    assert.ok(Math.abs(bow[0]) < 1e-9, 'bow is on the centreline');
    const mid = hullPoint(form, 0.55, 0, 1);
    assert.ok(mid[1] > 0.7 && mid[1] < 1.4, `freeboard ${mid[1]}`);
    assert.ok(Math.abs(mid[0] - REF.B / 2) < 0.1, 'full beam amidships');
    const keel = hullPoint(form, 0.5, 1, 1);
    assert.ok(keel[1] < -0.3, 'canoe body below the waterline');
  }
  // starboard topsides normals point +x
  const k = buildKit(0);
  let out = 0, n = 0;
  for (let i = 0; i < k.vertexCount; i++) {
    if (k.part[i] !== PART.HULL) continue;
    const x = k.position[i * 3], y = k.position[i * 3 + 1], z = k.position[i * 3 + 2];
    if (y > 0.3 && Math.abs(x) > 1.2 && Math.abs(z) < 3.8) { n++; if (Math.sign(k.normal[i * 3]) === Math.sign(x)) out++; }
  }
  assert.ok(n > 10 && out / n > 0.95, `outward ${out}/${n}`);
});

test('kit masks: moored sailboat shows no hoisted sails; sailing boat no cover; motorboat no mast', () => {
  const k = buildKit(0);
  const shown = (bits) => { const parts = new Set(); for (let i = 0; i < k.vertexCount; i++) if ((k.mask[i] & bits) === k.mask[i]) parts.add(k.part[i]); return parts; };
  const moored = shown(BITS.HULL | BITS.SAIL | BITS.MAIN_COVER | BITS.COCKPIT | BITS.FENDERS | BITS.LINES);
  assert.ok(!moored.has(PART.SAIL) && moored.has(PART.COVER) && moored.has(PART.ALU) && moored.has(PART.FENDER));
  const sailing = shown(BITS.HULL | BITS.SAIL | BITS.SAILS_UP | BITS.COCKPIT);
  assert.ok(sailing.has(PART.SAIL) && !sailing.has(PART.FENDER));
  const motor = shown(BITS.HULL | BITS.MOTOR | BITS.FENDERS);
  assert.ok(!motor.has(PART.ALU) && motor.has(PART.GLASS) && motor.has(PART.FENDER));
  // the motorboat hull is a morph of the sailboat hull: only hull/deck vertices move
  for (let i = 0; i < k.vertexCount; i++) if (k.mask[i] !== BITS.HULL) assert.equal(k.morph[i * 3] + k.morph[i * 3 + 1] + k.morph[i * 3 + 2], 0);
});

test('steamer: Belle Époque proportions and valid geometry', () => {
  const s = buildSteamer(data.steamer, 0);
  checkMesh(s, 'steamer');
  assert.ok(s.triangleCount < 8000, `${s.triangleCount}`);
  const d = steamerDims(data.steamer);
  assert.ok(d.L >= 60 && d.L <= 80, 'length of the CGN saloon steamers');
  assert.ok(d.P2 * 2 > d.B2 * 2 * 1.6, 'paddle boxes much wider than the hull');
  let maxY = -1e9;
  for (let i = 1; i < s.position.length; i += 3) maxY = Math.max(maxY, s.position[i]);
  assert.ok(maxY > 13 && maxY < 20, `funnel / mast top ${maxY}`);
  const parts = new Set(s.part);
  for (const p of [PART.PADDLE, PART.FUNNEL, PART.WINDOWS, PART.FLAG_CH, PART.RAIL]) assert.ok(parts.has(p), `part ${p}`);
});

test('steamer: as wide as on the photo from above, name on both sides, two masts, funnel behind the wheelhouse', () => {
  const s = buildSteamer(data.steamer, 0), d = steamerDims(data.steamer), P = (i) => s.position.subarray(i * 3, i * 3 + 3);
  const at = (test) => Array.from({ length: s.vertexCount }, (_, i) => i).filter((i) => test(P(i), s.part[i]));
  const w = Math.max(...at(() => true).map((i) => P(i)[0]));
  assert.ok(w * 2 > 13.3 && w * 2 < 14.3, `${(w * 2).toFixed(1)} m wide (13.5 to 14 m at Ouchy)`);
  for (const side of [1, -1]) {
    const name = at((p, k) => k === PART.RED && p[0] * side > d.P2 + 0.01 && p[1] > 1.2 && p[1] < 2.1).map((i) => P(i)[2]);
    assert.ok(name.length > 60 && Math.max(...name) - Math.min(...name) > 2.5, 'the name under the paddle fan');
  }
  const high = at((p) => p[1] > 14).map((i) => d.tOf(P(i)[2]));
  assert.ok(high.some((t) => t < 0.35) && high.some((t) => t > 0.7), 'a mast fore and one aft');
  assert.ok(d.tF > d.tW + 0.05);
  assert.ok(at((p, k) => k === PART.PADDLE).every((i) => Math.abs(d.tOf(P(i)[2]) - d.tP) < 0.04));
});

test('boats.json: compact, decodes, boats lie on the water, sizes 5–12.5 m', () => {
  const size = statSync(`${ROOT}public/data/boats/boats.json`).size;
  assert.ok(size < 500 * 1024, `${size} bytes`);
  assert.deepEqual(data.moored.fields, MOORED_FIELDS);
  const boats = decodeMoored(data.moored);
  assert.equal(boats.length, data.moored.count);
  assert.ok(boats.length > 500, `${boats.length} moored boats`);
  let onLand = 0, inCore = 0;
  for (const b of boats) {
    assert.ok(b.len >= 5 && b.len <= 12.5, `len ${b.len}`);
    assert.ok(b.beam > b.len * 0.25 && b.beam < b.len * 0.45, `beam ${b.beam}`);
    assert.ok(b.hull < data.hulls.length && b.cover < data.covers.length);
    assert.ok(b.bits & BITS.HULL);
    const sd = sdAt(b.x, b.z);
    if (sd === null) continue;
    inCore++;
    if (sd < -2.5) onLand++;
  }
  assert.ok(inCore > 300);
  assert.ok(onLand / inCore < 0.02, `${onLand}/${inCore} boats on land`);
  // round trip
  assert.deepEqual(decodeMoored({ fields: MOORED_FIELDS, data: encodeMoored(boats.slice(0, 3)) }), boats.slice(0, 3));
});

test('moored boats do not overlap each other (berth spacing)', () => {
  const boats = decodeMoored(data.moored);
  let bad = 0;
  for (let i = 0; i < boats.length; i++) for (let j = i + 1; j < boats.length; j++) {
    const a = boats[i], b = boats[j];
    if (Math.hypot(a.x - b.x, a.z - b.z) < Math.min(a.beam, b.beam) * 0.6) bad++;
  }
  assert.ok(bad <= boats.length * 0.01, `${bad} overlapping pairs`);
});

test('steamer sits on open water at the Ouchy landing stage', () => {
  const s = data.steamer, d = steamerDims(s);
  const hx = Math.sin(s.heading), hz = -Math.cos(s.heading);
  for (const k of [-0.45, 0, 0.45]) {
    const sd = sdAt(s.x + hx * d.L * k, s.z + hz * d.L * k);
    assert.ok(sd > 1, `hull point ${k}: sd ${sd}`);
  }
  assert.ok(Math.hypot(s.x + 536, s.z - 1027) < 30, 'next to landing stage 3');
});

test('lake boats: smooth closed loops on open water', () => {
  for (const L of data.lake) {
    let prev = null;
    for (let t = 0; t < 2000; t += 5) {
      const p = lakePose(L, t);
      const sd = sdAt(p.x, p.z);
      assert.ok(sd === null || sd > 25, `boat ${L.type} at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) sd ${sd}`);
      if (prev) {
        const v = Math.hypot(p.x - prev.x, p.z - prev.z) / 5;
        assert.ok(v < L.speed * 1.05 && v > L.speed * 0.9, `speed ${v}`);
        const dh = Math.atan2(Math.sin(p.heading - prev.heading), Math.cos(p.heading - prev.heading));
        assert.ok(Math.abs(dh) / 5 < 0.2, `turn rate ${dh / 5}`);
      }
      prev = { ...p };
    }
    // heading follows the motion
    const a = lakePose(L, 100), b = lakePose(L, 101);
    const mh = Math.atan2(b.x - a.x, -(b.z - a.z));
    assert.ok(Math.abs(Math.atan2(Math.sin(mh - a.heading), Math.cos(mh - a.heading))) < 0.1);
  }
});

test('selectNear: nearest first, capped, radius and visibility respected', () => {
  const boats = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 50, z: 0 }, { x: 5, z: 0 }];
  assert.deepEqual(selectNear(boats, 0, 0, 2, 100), [0, 3]);
  assert.deepEqual(selectNear(boats, 0, 0, 10, 20), [0, 1, 3]);
  assert.deepEqual(selectNear(boats, 0, 0, 10, 100, (i) => i !== 0), [1, 2, 3]);
});

test('pontoons: geometry from the data, all materials defined', () => {
  const k = buildPontoons(data.pontoons);
  checkMesh(k, 'pontoons');
  assert.ok(data.pontoons.length >= 10);
  assert.ok(k.triangleCount < 8000);
  assert.ok(NPARTS > PART.PONTOON_SIDE);
});

test('no two moored hulls touch (oriented rectangles, 0.15 m margin each)', () => {
  const boats = decodeMoored(data.moored);
  const corners = (b) => {
    // rendered footprint: raked bow, swim platform, fenders (format.js footprint), 0.1 m margin each
    const hx = Math.sin(b.h), hz = -Math.cos(b.h), f = footprint(b), B = f.half + 0.1;
    return [[f.fore + 0.1, 1], [f.fore + 0.1, -1], [-f.aft - 0.1, -1], [-f.aft - 0.1, 1]].map(([L, t]) => [b.x + hx * L - hz * B * t, b.z + hz * L + hx * B * t]);
  };
  const sep = (A, B) => {
    for (const P of [A, B]) for (let i = 0; i < 4; i++) {
      const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % 4], nx = z0 - z1, nz = x1 - x0;
      const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz);
      if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return true;
    }
    return false;
  };
  let hits = 0;
  for (let i = 0; i < boats.length; i++) for (let j = i + 1; j < boats.length; j++) {
    const a = boats[i], b = boats[j];
    if (Math.hypot(a.x - b.x, a.z - b.z) > (a.len + b.len) * 0.6 + 1.5) continue;
    if (!sep(corners(a), corners(b))) hits++;
  }
  assert.equal(hits, 0);
  // variety: several hull colours, rig heights and finishes in use
  assert.ok(new Set(boats.map((b) => b.hull)).size >= 8);
  assert.ok(Math.max(...boats.map((b) => b.mast)) - Math.min(...boats.map((b) => b.mast)) > 0.2);
  assert.ok(boats.some((b) => b.finish & 1) && boats.some((b) => b.finish & 2));
});

test('CGN landing gear: stage deck, piles, bollards, ropes, gangways, hut, signs', async () => {
  const { buildLanding, toSteamerFrame, mergeMeshes, STAGE } = await import('../src/world/boats/landing.js');
  const k = buildLanding(data.steamer);
  checkMesh(k, 'landing');
  const parts = new Set(k.part);
  for (const p of [PART.SDECK, PART.PILE, PART.BLACK, PART.ROPE, PART.RAIL, PART.WINDOWS, PART.SIGN, PART.SWHITE]) assert.ok(parts.has(p), `part ${p}`);
  // the hut and signs stand on the stage deck (inside its ring), not over the water
  const R = STAGE.ring;
  const inside = (x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [xi, zi] = R[i], [xj, zj] = R[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
  for (let i = 0; i < k.vertexCount; i++) if (k.part[i] === PART.WINDOWS || k.part[i] === PART.SIGN) assert.ok(inside(k.position[i * 3], k.position[i * 3 + 2]) || k.position[i * 3 + 1] > 3.5, 'on the deck');
  const m = mergeMeshes(buildSteamer(data.steamer), toSteamerFrame(k, data.steamer));
  checkMesh(m, 'steamer+landing');
  assert.ok(m.triangleCount < 9000);
});

test('breakwater: riprap boulders on the island off the Jetée d\'Osches, harbour light at the entrance end', async () => {
  const { buildBreakwater } = await import('../src/world/boats/breakwater.js');
  const bw = data.breakwater;
  assert.ok(bw && bw.rocks.length > 300 && bw.rocks.length < 1500, `rocks ${bw?.rocks.length}`);
  for (const [x, z, y, r] of bw.rocks) {
    assert.ok(x > -800 && x < -660 && z > 940 && z < 1070, `rock at ${x}, ${z}`);
    assert.ok(r >= 0.5 && r <= 1.2 && y > -2 && y < 3);
  }
  const [lx, lz, crest] = bw.light;
  assert.ok(Math.hypot(lx + 646, lz - 990) < 70 && crest > 0.5, 'light near the harbour entrance, on the crest');
  const k = buildBreakwater(bw);
  checkMesh(k, 'breakwater');
  assert.ok(k.triangleCount < 20000, `${k.triangleCount} triangles`);
});

test('decks, cabin roofs, cockpit floors and covers of every boat look up: a face that looks down keeps itself in the shade', async () => {
  const { buildLanding } = await import('../src/world/boats/landing.js');
  // seen from above a two-sided face is lit as if it looked up, but its shadow is looked up behind it: all decks of the harbour lay in the dark (w23)
  const share = (g, part, from = -9) => {      // of the level faces of `part` above `from`: how much looks up
    let up = 0, all = 0; const { position: V, normal: N, index: I, part: P } = g;
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3]; if (P[I[t]] !== part || V[a + 1] < from) continue;
      const y = (N[a + 1] + N[b + 1] + N[c + 1]) / 3; if (Math.abs(y) < 0.6) continue;
      const u = [0, 1, 2].map((k) => V[b + k] - V[a + k]), v = [0, 1, 2].map((k) => V[c + k] - V[a + k]);
      const A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); all += A; if (y > 0) up += A;
    }
    assert.ok(all > 0, 'has such faces'); return up / all;
  };
  for (const lod of [0, 1, 2]) {
    const g = buildKit(lod);
    for (const part of ['DECK', 'SUPER', ...(lod < 2 ? ['TEAK'] : [])]) assert.ok(share(g, PART[part]) > 0.85, `boat, detail ${lod}: ${(share(g, PART[part]) * 100).toFixed(0)} % of ${part} looks up`);
  }
  for (const lod of [0, 1]) {
    const g = buildSteamer(data.steamer, lod);
    assert.ok(share(g, PART.SDECK) > 0.97, `steamer, detail ${lod}: decks`);
    assert.ok(share(g, PART.SWHITE, 6.72) > 0.9, `steamer, detail ${lod}: the sun roof`);
  }
  assert.ok(share(buildLanding(data.steamer), PART.SDECK) > 0.97, 'the landing stage and its gangways');
});
