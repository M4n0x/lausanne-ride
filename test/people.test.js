// People layer: avatars (geometry, clips, things carried), looks, walk network data and crowd behaviour (Node, no three).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseAvatars, buildGeometry, clipLayout, bakeSkeleton, poseOf, SKELETONS, WALKS } from '../src/world/people/avatars.js';
import { things } from '../src/world/people/accessories.js';
import { mipChain } from '../src/world/people/bc.js';
import { crowdClips, strideOf } from '../src/world/people/render.js';
import { makeLook, PEOPLE, AVATAR_HEIGHT, BIT } from '../src/world/people/looks.js';
import { createCrowd, parsePeople, seatOnBenches, MODES } from '../src/world/people/crowd.js';
import { parseProps } from '../src/world/props/format.js';
import { parkSolids } from '../src/world/props/parks.js';
import { TYPES, parseParked, dressParked, segRectDistance } from '../src/world/traffic/format.js';

const DATA = new URL('../public/data/people/people.bin.gz', import.meta.url);

const AVATARS = new URL('../public/data/people/avatars.bin.gz', import.meta.url);
const model = (() => {
  const gz = fs.readFileSync(AVATARS), A = parseAvatars(zlib.gunzipSync(gz)), L = clipLayout(A);
  const table = new Float32Array(L.width * L.height * 4);
  for (const s of SKELETONS) bakeSkeleton(A, L, s, table);
  const body = buildGeometry(A), carried = things(A, body), G = buildGeometry(A, carried);
  return { bytes: gz.length, A, L, table, G, carried };
})();
const clips = crowdClips(model.L), stride = strideOf({ layout: model.L });
const KIN = { L: ['L Toe0', 'L Foot'], R: ['R Toe0', 'R Foot'] };
/** Skin bindings + rest position of one vertex of the shared geometry. */
function vertex(v) {
  const { G, A } = model;
  const w = [0, 1, 2, 3].map((c) => [c === 3 ? G.bone[v * 4 + 3] & 31 : G.bone[v * 4 + c], G.weight[v * 4 + c] / 255]).filter((x) => x[1] > 0);
  return { w, p: [0, 1, 2].map((c) => G.position[v * 4 + c] * A.unit), main: A.bones[w.slice().sort((a, b) => b[1] - a[1])[0][0]] };
}

test('avatars: small download, the people of looks.js in the same order, real heights', () => {
  const { bytes, A, G } = model;
  assert.ok(bytes <= 2.5e6, `avatars.bin.gz ${bytes} B`);
  assert.deepEqual(A.avatars.map((a) => [a.name, a.cls]), PEOPLE.map((p) => [p.id, p.cls]));
  assert.ok(A.avatars.length >= 16);
  const licence = fs.readFileSync(new URL('../public/data/people/LICENSE-rocketbox.txt', import.meta.url), 'utf8');
  assert.match(licence, /Copyright \(c\) Microsoft Corporation/); assert.match(licence, /Permission is hereby granted, free of charge/); assert.match(licence, /github\.com\/microsoft\/Microsoft-Rocketbox/);
  for (const [i, a] of A.avatars.entries()) {
    const e = G.entries[i];
    let lo = 9, hi = -9;
    for (let v = e.v0; v < e.v0 + e.verts; v++) { const y = G.position[v * 4 + 1] * A.unit; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    assert.ok(Math.abs(lo) < 0.03, `${a.name} stands at ${lo}`);
    assert.ok(Math.abs(hi - AVATAR_HEIGHT[a.cls]) < 0.12, `${a.name} is ${hi} m`);
  }
});

test('avatars: four levels of detail within budget, valid indices, unit normals, weights add up', () => {
  const { G } = model;
  const budget = [5300, 2450, 950, 800];
  for (const [i, e] of G.entries.entries()) {
    for (const [k, l] of e.lods.entries()) {
      if (i < PEOPLE.length) assert.ok(l.count / 3 <= budget[k] && l.count / 3 > 150, `${e.name} LOD ${k}: ${l.count / 3} triangles`); else assert.ok(l.count / 3 <= 500, e.name);
      for (let q = l.start; q < l.start + l.count; q++) assert.ok(G.index[q] >= e.v0 && G.index[q] < e.v0 + e.verts);
    }
  }
  for (let v = 0; v < G.vertices; v++) {
    const l = Math.hypot(G.normal[v * 4], G.normal[v * 4 + 1], G.normal[v * 4 + 2]) / 127, w = G.weight[v * 4] + G.weight[v * 4 + 1] + G.weight[v * 4 + 2] + G.weight[v * 4 + 3];
    assert.ok(Math.abs(l - 1) < 0.03, `normal ${l}`); assert.ok(Math.abs(w - 255) <= 2, `weights ${w}`);
  }
});

test('avatars: backpacks lie on the body they were made for, faces outwards', () => {
  const { carried } = model;
  const packs = carried.filter((e) => e.name.startsWith('pack:'));
  assert.equal(packs.length, PEOPLE.filter((p) => p.pack).length);
  for (const e of carried) {
    const P = (i) => e.position.slice(i * 3, i * 3 + 3);
    let against = 0;
    for (let i = 0; i < e.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => P(e.index[i + k])), u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]), n = e.normal.slice(e.index[i] * 3, e.index[i] * 3 + 3);
      if ((u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2] < -1e-9) against++;
    }
    assert.equal(against, 0, `${e.name}: faces against their normal`);
    assert.ok(e.position.every((v) => Math.abs(v) < 1.7), e.name);
  }
});

test('clips: rest pose is identity-free of drift, loops close, seated people meet the furniture', () => {
  const { L, table, A, G } = model;
  assert.ok(table.every(Number.isFinite));
  assert.ok(L.height <= 1024 && L.width <= 512, `bone table ${L.width} × ${L.height}`);
  for (const s of SKELETONS) for (const [name, c] of Object.entries(L.clips)) {
    // largest move of the head and hands between two frames: the wrap is no bigger than the steps inside the loop
    const at = (f, b) => poseOf(L, table, s, c.row + f, [[A.bones.indexOf(b), 1]], A.skeletons[s].restp.slice(A.bones.indexOf(b) * 3, A.bones.indexOf(b) * 3 + 3));
    for (const b of ['Head', 'L Hand', 'R Hand']) {
      let inside = 0;
      for (let f = 0; f + 1 < c.frames; f++) inside = Math.max(inside, Math.hypot(...at(f, b).map((v, k) => v - at(f + 1, b)[k])));
      const wrap = Math.hypot(...at(c.frames - 1, b).map((v, k) => v - at(0, b)[k]));
      assert.ok(wrap <= inside * 1.5 + 0.004, `${s} ${name} ${b}: jumps ${wrap.toFixed(3)} m at the loop (steps ${inside.toFixed(3)})`);
    }
  }
  for (const id of ['Female_Adult_01', 'Male_Adult_14']) for (const name of ['sit', 'sitTable']) {
    const i = PEOPLE.findIndex((p) => p.id === id), e = G.entries[i], s = PEOPLE[i].cls;
    let seat = 9;
    for (let v = e.v0; v < e.v0 + e.verts; v++) {
      const { w, p, main } = vertex(v);
      if (!/Pelvis|Thigh/.test(main)) continue;
      const q = poseOf(L, table, s, L.clips[name].row, w, p);
      if (Math.abs(q[2]) < 0.15) seat = Math.min(seat, q[1]);
    }
    assert.ok(Math.abs(seat - 0.465) < 0.025, `${id} ${name}: sits at ${seat.toFixed(3)} m (bench slats 0.47)`);
  }
});

test('walks: feet neither slide nor float at the speed the crowd plays them', () => {
  const { L, table, G } = model;
  for (const s of ['f', 'm', 'cf', 'cm']) {
    const i = PEOPLE.findIndex((p) => p.cls === s), e = G.entries[i];
    const soles = { L: [], R: [] };
    for (let v = e.v0; v < e.v0 + e.verts; v++) { const x = vertex(v); for (const k of ['L', 'R']) if (KIN[k].includes(x.main) && x.p[1] < 0.03) soles[k].push(x); }
    for (const walk of WALKS) {
      const c = L.clips[walk], step = L.travel[s][walk] / c.frames;
      assert.ok(L.travel[s][walk] > 0.7 && L.travel[s][walk] < 1.7, `${s} ${walk}: ${L.travel[s][walk]} m per cycle`);
      const slide = [];
      let low = 9, high = -9;
      for (let f = 0; f < c.frames; f++) {
        let best = null;
        for (const k of ['L', 'R']) for (const x of soles[k]) { const a = poseOf(L, table, s, c.row + f, x.w, x.p); if (!best || a[1] < best.a[1]) best = { a, x }; }
        low = Math.min(low, best.a[1]); high = Math.max(high, best.a[1]);
        const b = poseOf(L, table, s, c.row + f + 1, best.x.w, best.x.p); // the lowest point of the soles stays where it is on the ground
        slide.push(Math.hypot(b[0] - best.a[0], b[2] - best.a[2] - step));
      }
      assert.ok(low > -0.03 && high < 0.035, `${s} ${walk}: soles between ${low.toFixed(3)} and ${high.toFixed(3)} m`);
      slide.sort((a, b) => a - b); // median: when the weight changes feet, the lowest point jumps to the other shoe
      const mid = slide[slide.length >> 1];
      assert.ok(mid < 0.008 && slide[Math.floor(slide.length * 0.8)] < 0.014, `${s} ${walk}: slides ${(mid * 1000).toFixed(1)} mm a frame of ${(step * 1000).toFixed(1)}`);
    }
  }
});

test('textures: the BC3 encoder keeps colours and opacity', () => {
  const px = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < 64 * 64; i++) px.set([60 + (i % 64) * 2, 90 + (i >> 6), 70, i % 64 < 32 ? 255 : 0], i * 4);
  const mips = mipChain(px, 64, true);
  assert.deepEqual(mips.map((m) => m.length), [4096, 1024, 256, 64, 16, 16, 16]);
  const b = mips[0].subarray(16 * 17, 16 * 18); // block (1, 1)
  const c = b[8] | (b[9] << 8), rgb = [(c >> 11) * 255 / 31, ((c >> 5) & 63) * 255 / 63, (c & 31) * 255 / 31];
  assert.ok(Math.abs(rgb[0] - 71) < 14 && Math.abs(rgb[1] - 95) < 14 && Math.abs(rgb[2] - 70) < 10, `block colour ${rgb}`);
  assert.equal(b[0], 255);
});

test('looks: deterministic, real heights and walking speeds, few twins', () => {
  assert.deepEqual(makeLook(42), makeLook(42));
  let kids = 0, women = 0;
  const seen = new Map(), use = new Array(PEOPLE.length).fill(0);
  for (let i = 1; i <= 2000; i++) {
    const L = makeLook(i);
    assert.ok(L.height >= 1.0 && L.height <= 1.96, `height ${L.height}`);
    if (!L.child) assert.ok(L.height >= 1.52, 'adults 1.52 – 1.96 m');
    assert.ok(L.scale > 0.78 && L.scale < 1.1, `scale ${L.scale}`);
    assert.ok(L.speed >= 0.95 && L.speed <= 1.5, `speed ${L.speed}`);
    for (const v of [...L.look0, ...L.look1]) assert.ok(Number.isInteger(v) && v >= -1 && v < 2 ** 24, 'packed floats stay exact');
    if (L.look1[2] & BIT.PACK) assert.ok(PEOPLE[L.avatar].pack);
    kids += L.child; women += L.female; use[L.avatar]++;
    const k = `${L.look0.slice(0, 3)}`; seen.set(k, (seen.get(k) || 0) + 1);
  }
  assert.ok(kids > 100 && kids < 350, `children ${kids}`);
  assert.ok(women > 850 && women < 1250, `women ${women}`);
  assert.ok(Math.max(...use) < 260 && Math.min(...use) > 30, `each avatar's share ${use}`);
  assert.ok(seen.size > 1300, `different outfits in 2000: ${seen.size}`);
});

function loadData() {
  const gz = fs.readFileSync(DATA);
  return { gz, raw: zlib.gunzipSync(gz) };
}

test('data: people.bin.gz is compact and well formed', () => {
  const { gz, raw } = loadData();
  assert.ok(gz.length <= 600 * 1024, `people.bin.gz ${gz.length} B`);
  const net = parsePeople(raw);
  assert.ok(net.nodes.n > 10000 && net.edges.n > 10000 && net.anchors.n > 1000);
  for (let i = 0; i < net.edges.n; i++) assert.ok(net.edges.a[i] < net.nodes.n && net.edges.b[i] < net.nodes.n);
  // busiest at Ouchy: walker density near Place de la Navigation beats a residential street far uphill
  const dens = (x, z, r) => {
    let p = 0;
    for (let i = 0; i < net.edges.n; i++) {
      const a = net.edges.a[i];
      if (Math.hypot(net.nodes.x[a] - x, net.nodes.z[a] - z) < r) p += net.edges.ppl[i];
    }
    return p;
  };
  assert.ok(dens(-610, 815, 60) > 4 * dens(600, -200, 60), 'Ouchy busier than residential');
  assert.ok(dens(-50, -842, 40) > 2 * dens(600, -200, 40), 'Palud busier than residential');
});

function fakeCtx(focus) {
  return {
    heightfield: { getHeight: () => 372.2 },
    focus: { x: focus[0], y: 375, z: focus[1] },
    state: 'ride',
    layers: {},
    player: null,
  };
}

test('crowd: fills the Ouchy quays within the cap, stays finite, deterministic, cheap', () => {
  const { raw } = loadData();
  const run = (seed) => {
    const ctx = fakeCtx([-560, 830]);
    const c = createCrowd(ctx, raw, { cap: 600, clips, stride, makeLook, seed });
    const t0 = performance.now();
    for (let k = 0; k < 300; k++) c.update(1 / 30, ctx, null);
    const ms = (performance.now() - t0) / 300;
    return { c, ms };
  };
  const { c, ms } = run(3);
  assert.ok(c.live <= 600 && c.live > 450, `live ${c.live}`);
  assert.ok(c.counts.walking > 200 && c.counts.sitting > 20 && c.counts.standing > 20, JSON.stringify(c.counts));
  let near = 0;
  for (let i = 0; i < c.n; i++) {
    if (!c.active[i]) continue;
    assert.ok(Number.isFinite(c.x[i]) && Number.isFinite(c.y[i]) && Number.isFinite(c.z[i]) && Number.isFinite(c.h[i]));
    if (Math.hypot(c.x[i] + 560, c.z[i] - 830) < 100) near++;
  }
  assert.ok(near > 120, `people within 100 m of the Ouchy start: ${near}`);
  assert.ok(ms < (process.env.CI ? 3 : 1.0), `crowd update ${ms.toFixed(3)} ms / frame`);
  const again = run(3).c;
  assert.deepEqual([...again.x.slice(0, 50)], [...c.x.slice(0, 50)], 'same seed, same crowd');
});

test('crowd: people step aside for an approaching bike (no colliders)', () => {
  const { raw } = loadData();
  const ctx = fakeCtx([-560, 830]);
  const c = createCrowd(ctx, raw, { cap: 600, clips, stride, makeLook, seed: 9 });
  for (let k = 0; k < 60; k++) c.update(1 / 30, ctx, null);
  // pick a walker and put the bike 5 m behind... in front of it, riding straight at it
  let i = -1;
  for (let k = 0; k < c.n; k++) if (c.active[k] && c.mode[k] === MODES.WALK && c.debug.leader[k] < 0) { i = k; break; }
  assert.ok(i >= 0);
  const h = c.h[i];
  const P = { x: c.x[i] + Math.sin(h) * 5 + Math.cos(h) * 0.2, z: c.z[i] - Math.cos(h) * 5 + Math.sin(h) * 0.2, heading: h + Math.PI, speed: 5 };
  ctx.player = { state: P };
  let minLat = Infinity;
  for (let k = 0; k < 24; k++) {
    P.x += Math.sin(P.heading) * P.speed / 30; P.z -= Math.cos(P.heading) * P.speed / 30;
    c.update(1 / 30, ctx, null);
    const rx = c.x[i] - P.x, rz = c.z[i] - P.z;
    const fx = Math.sin(P.heading), fz = -Math.cos(P.heading);
    const along = rx * fx + rz * fz, side = Math.abs(rx * -fz + rz * fx);
    if (along < 1.0 && along > -0.5) minLat = Math.min(minLat, side);
  }
  assert.ok(Math.abs(c.debug.dodX[i]) + Math.abs(c.debug.dodZ[i]) > 0.3, 'walker stepped aside');
  assert.ok(minLat === Infinity || minLat > 0.6, `clearance when the bike passes: ${minLat}`);
});

test('crowd: walkers go round a rider who stands in their way', () => {
  const { raw } = loadData();
  let met = 0;
  const hits = [];
  for (const [across, off] of [[0, 0], [0, 0.3], [Math.PI / 2, -0.2], [Math.PI / 2, 0.5]]) {
    const ctx = fakeCtx([-560, 830]);
    const c = createCrowd(ctx, raw, { cap: 600, clips, stride, makeLook, seed: 9 });
    for (let k = 0; k < 60; k++) c.update(1 / 30, ctx, null);
    const walkers = [];
    for (let k = 0; k < c.n && walkers.length < 6; k++) if (c.active[k] && c.mode[k] === MODES.WALK && c.debug.leader[k] < 0) walkers.push(k);
    for (const i of walkers) {
      const h = c.h[i], sh = Math.sin(h), ch = Math.cos(h);
      // 4.5 m ahead on the walker's own path, along it or across it
      ctx.player = { state: { x: c.x[i] + sh * 4.5 + ch * off, z: c.z[i] - ch * 4.5 + sh * off, heading: h + across, speed: 0 } };
      let near = Infinity;
      for (let k = 0; k < 240; k++) { c.update(1 / 30, ctx, null); if (c.active[i]) near = Math.min(near, Math.hypot(c.x[i] - ctx.player.state.x, c.z[i] - ctx.player.state.z)); }
      if (near < 2) met++;
      if (near < 0.55) hits.push(`walker ${i} ${near.toFixed(2)} m (across ${across.toFixed(1)}, offset ${off})`);
    }
  }
  // one may still cut a corner where two paths meet right beside the bike
  assert.ok(hits.length <= 1, `walked through the rider: ${hits.join('; ')}`);
  assert.ok(met >= 8, `walkers that really passed the bike: ${met}`);
});

test('crowd: people at a stop board a stopped bus, passengers alight', () => {
  const { raw } = loadData();
  const ctx = fakeCtx([-630, 765]);
  const c = createCrowd(ctx, raw, { cap: 600, clips, stride, makeLook, seed: 5 });
  for (let k = 0; k < 30; k++) c.update(1 / 30, ctx, null);
  let w = -1;
  for (let i = 0; i < c.n; i++) {
    const a = c.debug.anchor[i];
    if (c.active[i] && c.mode[i] === MODES.STAND && a >= 0 && c.net.anchors.type[a] === 2) { w = i; break; }
  }
  assert.ok(w >= 0, 'someone waits at the stop');
  const door = { x: c.x[w] + 2.5, z: c.z[w] };
  ctx.layers.traffic = { busesNear: () => [{ x: door.x + 1.5, z: door.z, heading: 0, line: '2', stopped: true, doorsOpen: true, doors: [door] }] };
  const before = c.counts.boarded, nStatic = c.net.anchors.n;
  let left = false;
  for (let k = 0; k < 150; k++) { c.update(1 / 30, ctx, null); if (!c.active[w] || c.mode[w] === MODES.BOARD) left = true; }
  assert.ok(c.counts.boarded > before, `boarded ${c.counts.boarded}`);
  assert.ok(left, 'the waiting person left the stop for the door');
  assert.ok(c.net.anchors.n > nStatic, `waiting spots learned where the bus halted (${c.net.anchors.n - nStatic})`);
});

test('crowd: feet on the collision surface (decks), off walls, apart from each other (read-only collision)', () => {
  const { raw } = loadData();
  const ctx = fakeCtx([-560, 830]);
  let added = 0;
  // a deck 0.4 m above the terrain over x > -560 (reachable step), a wall along z = 830 for x < -560
  ctx.collision = {
    groundAt: (x, z, yRef, out) => { const deck = x > -560 && yRef + 0.6 >= 372.6; out.y = deck ? 372.6 : 372.2; out.onDeck = deck; return out; },
    collide: (x, z, r, y, out) => {
      out.hit = false; out.dx = out.dz = 0; out.x = x; out.z = z;
      if (x < -560 && Math.abs(z - 830) < r) { const s = z >= 830 ? 1 : -1; out.hit = true; out.dz = s * r - (z - 830); out.z = z + out.dz; }
      return out;
    },
    addWall: () => added++, addCircle: () => added++, addDeck: () => added++,
  };
  const c = createCrowd(ctx, raw, { cap: 600, clips, stride, makeLook, seed: 3 });
  const close = () => {
    let pairs = 0, walkers = 0;
    for (let i = 0; i < c.n; i++) {
      if (!c.active[i] || c.mode[i] !== MODES.WALK) continue;
      walkers++;
      for (let j = 0; j < c.n; j++) if (j !== i && c.active[j] && Math.hypot(c.x[i] - c.x[j], c.z[i] - c.z[j]) < 0.35) { pairs++; break; }
    }
    return pairs / Math.max(1, walkers);
  };
  for (let k = 0; k < 90; k++) c.update(1 / 30, ctx, null);
  // paths know nothing of this wall, so some walkers pass through its line; nobody may stay in it
  const inside = new Map(), touching = [];
  let inWall = 0, longest = 0;
  for (let k = 0; k < 600; k++) {
    c.update(1 / 30, ctx, null);
    if (k % 60 === 59) touching.push(close());
    for (let i = 0; i < c.n; i++) {
      const at = c.active[i] && c.mode[i] === MODES.WALK && c.x[i] < -560.5 && Math.abs(c.z[i] - 830) < 0.15;
      inside.set(i, at ? (inside.get(i) || 0) + 1 : 0);
      if (at) { inWall++; longest = Math.max(longest, inside.get(i)); }
    }
  }
  let onDeck = 0;
  for (let i = 0; i < c.n; i++) {
    if (!c.active[i] || c.mode[i] !== MODES.WALK) continue;
    const want = c.x[i] > -560 && c.y[i] > 372.4 ? 372.62 : 372.26;
    assert.ok(Math.abs(c.y[i] - want) < 0.03 || Math.abs(c.y[i] - 372.26) < 0.03, `feet on a surface: ${c.y[i]}`);
    if (c.y[i] > 372.5) onDeck++;
  }
  assert.equal(added, 0, 'never registers colliders');
  assert.ok(longest <= 15 && inWall / 600 < 0.3, `in the wall for ${longest} frames, ${(inWall / 600).toFixed(2)} walkers on average`);
  // over 20 s, not at one moment: two of 350 brushing past each other are 0.6 % at that moment
  const mean = touching.reduce((a, b) => a + b, 0) / touching.length;
  assert.ok(mean < 0.004 && Math.max(...touching) < 0.02, `walkers overlapping someone: ${touching.map((f) => (f * 100).toFixed(1)).join(' ')}%`);
});

test('crowd: walkers on a stair flight stand on its level treads, not the terrain under the path line', () => {
  // QA flon-w12-24: waist-deep in the stairs below Bel-Air. roads/build.js stairs() levels every tread at the
  // highest ground across the flight; on a cross-slope that is well above the terrain on the path line.
  const { raw } = loadData();
  const ctx = fakeCtx([-360, -860]);
  ctx.heightfield = { getHeight: (x, z) => 480 + 0.4 * x - 0.2 * z };
  const c = createCrowd(ctx, raw, { cap: 600, clips, stride, makeLook, seed: 4 });
  const { nodes: N, edges: E } = c.net;
  let onSteps = 0, sunk = 0, worst = 0;
  for (let k = 0; k < 240; k++) {
    c.update(1 / 30, ctx, null);
    for (let i = 0; i < c.n; i++) {
      const e = c.debug.edge[i];
      if (!c.active[i] || c.mode[i] !== MODES.WALK || e < 0 || E.kind[e] !== 2 || N.y[E.a[e]] || N.y[E.b[e]]) continue;
      const ax = N.x[E.a[e]], az = N.z[E.a[e]], L = E.len[e], tx = (N.x[E.b[e]] - ax) / L, tz = (N.z[E.b[e]] - az) / L;
      const s = Math.max(0, Math.min(L, (c.x[i] - ax) * tx + (c.z[i] - az) * tz)), W = Math.max(1.1, E.hw[e] + 0.3);
      let tread = -Infinity;
      for (const f of [-1, -0.5, 0, 0.5, 1]) tread = Math.max(tread, ctx.heightfield.getHeight(ax + tx * s - tz * W * f, az + tz * s + tx * W * f));
      onSteps++;
      const d = tread - c.y[i];
      worst = Math.max(worst, d);
      if (d > 0.03) sunk++;
    }
  }
  assert.ok(onSteps > 50, `walker samples on stairs near Bel-Air: ${onSteps}`);
  assert.equal(sunk, 0, `${sunk} of ${onSteps} stair samples below the tread (worst ${worst.toFixed(2)} m)`);
});

test('crowd: bench sitters follow the benches when the street furniture moved', () => {
  const net = parsePeople(loadData().raw), A = net.anchors, seats = [];
  for (let a = 0; a < A.n; a++) if (A.type[a] === 0) seats.push(a);
  const benches = [];
  for (let i = 0; i + 1 < seats.length; i += 2) { const [a, b] = [seats[i], seats[i + 1]]; benches.push({ x: (A.x[a] + A.x[b]) / 2, z: (A.z[a] + A.z[b]) / 2, heading: A.h[a] }); }
  assert.deepEqual(seatOnBenches(net, benches, () => 372), { moved: 0, dropped: 0 }, 'nothing to do while the data agree');
  benches[0].x += 3; benches[0].heading += 0.4;
  const r = seatOnBenches(net, benches, () => 372), b = benches[0];
  assert.deepEqual(r, { moved: 2, dropped: 0 });
  for (const a of seats.slice(0, 2)) {
    assert.ok(Math.abs(Math.hypot(A.x[a] - b.x, A.z[a] - b.z) - 0.5) < 0.01 && A.y[a] === 372);
    assert.ok(net.cells.get(net.key(A.x[a], A.z[a])).anchors.includes(a), 'found again in its new cell');
  }
  assert.equal(seatOnBenches(net, [], () => 372).moved, 0);
  assert.ok(seats.every((a) => A.occ[a] < 0), 'nobody sits on a bench that is gone');
});

test('crowd: nobody walks through a sculpture, a climbing frame or a long bench (w19: 140 pieces of path did)', async () => {
  const net = parsePeople(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/people/people.bin.gz', import.meta.url)))), { x: X, z: Z } = net.nodes, { a: A, b: B, n } = net.edges;
  const park = parseProps(JSON.parse(fs.readFileSync(new URL('../public/data/props/props.json', import.meta.url)))).park, bad = [], cells = new Map(), key = (x, z) => Math.floor(x / 20) * 4096 + Math.floor(z / 20);
  for (let e = 0; e < n; e++) for (let k = 0, m = Math.max(1, Math.ceil(Math.hypot(X[B[e]] - X[A[e]], Z[B[e]] - Z[A[e]]) / 0.2)); k <= m; k++) {
    const x = X[A[e]] + ((X[B[e]] - X[A[e]]) * k) / m, z = Z[A[e]] + ((Z[B[e]] - Z[A[e]]) * k) / m, c = key(x, z);
    if (!cells.has(c)) cells.set(c, []); cells.get(c).push(x, z);
  }
  const inside = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const p = R[i], q = R[j]; if ((p[1] > z) !== (q[1] > z) && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
  for (const it of park) for (const s of parkSolids(it)) {
    const P = s.ring ?? [[s.circle[0] - s.circle[2], s.circle[1] - s.circle[2]], [s.circle[0] + s.circle[2], s.circle[1] + s.circle[2]]], seen = new Set(P.map((p) => key(...p)));
    for (const c of seen) { const L = cells.get(c) ?? []; for (let i = 0; i < L.length; i += 2) if (s.circle ? Math.hypot(L[i] - s.circle[0], L[i + 1] - s.circle[1]) < s.circle[2] : inside(s.ring, L[i], L[i + 1])) { bad.push(`${it.kind} (${it.x}, ${it.z})`); break; } }
  }
  assert.ok(new Set(bad).size <= 4, `${new Set(bad).size}: ${[...new Set(bad)].slice(0, 8).join(', ')}`);
});

// (w20: twice as many parked cars, in their measured bays; before, 27 pieces of path led through a car)
test('nobody walks through a parked car or brushes along one (after a full rebuild)', () => {
  const net = parsePeople(zlib.gunzipSync(fs.readFileSync(DATA))), { x: X, z: Z, y: Y } = net.nodes, { a: A, b: B, n, hw } = net.edges, cells = new Map(), through = [], brush = [];
  for (const c of dressParked(parseParked(JSON.parse(fs.readFileSync(new URL('../public/data/traffic/parked.json', import.meta.url)))))) { const k = `${Math.floor(c.x / 16)},${Math.floor(c.z / 16)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(c); }
  for (let e = 0; e < n; e++) {
    const p = [X[A[e]], Z[A[e]], X[B[e]], Z[B[e]]]; if (Y[A[e]] || Y[B[e]]) continue;       // (a stair, a bridge)
    let d = 9, at = null;
    for (let i = Math.floor((Math.min(p[0], p[2]) - 4) / 16); i <= Math.floor((Math.max(p[0], p[2]) + 4) / 16); i++) for (let j = Math.floor((Math.min(p[1], p[3]) - 4) / 16); j <= Math.floor((Math.max(p[1], p[3]) + 4) / 16); j++)
      for (const c of cells.get(`${i},${j}`) ?? []) { const v = segRectDistance(...p, c.x, c.z, c.heading, TYPES[c.type].L / 2, TYPES[c.type].W / 2); if (v < d) { d = v; at = `${c.x}, ${c.z}`; } }
    if (d < 0.02) through.push(at); else if (d < hw[e] + 0.2) brush.push(at);
  }
  assert.ok(through.length <= 2, `${through.length} through one: ${through.slice(0, 5).join(' | ')}`);
  assert.ok(brush.length < 30, `${brush.length} along one: ${brush.slice(0, 5).join(' | ')}`);
});

test('nobody waits inside a retaining wall (w19: 44 spots, the stop Boston over the Chemin de Boston)', () => {
  const N = parsePeople(zlib.gunzipSync(fs.readFileSync(DATA))), A = N.anchors, S = [];
  const walls = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url)))).walls;
  for (const w of walls) if (['drop', 'bank', 'osm'].includes(w.k)) for (let i = 0; i + 7 < w.p.length; i += 4) S.push([w.p[i], w.p[i + 1], w.p[i + 4], w.p[i + 5]]);
  const bad = [];
  for (let k = 0; k < A.n; k++) {
    if (A.type[k] !== 2 && A.type[k] !== 3) continue;
    const x = A.x[k], z = A.z[k];
    for (const [a, b, c, d] of S) {
      if (Math.min(a, c) > x + 1 || Math.max(a, c) < x - 1 || Math.min(b, d) > z + 1 || Math.max(b, d) < z - 1) continue;
      const u = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
      if (Math.hypot(x - a - u * (c - a), z - b - u * (d - b)) < 0.6) { bad.push(`${x.toFixed(1)}, ${z.toFixed(1)}`); break; }
    }
  }
  assert.equal(bad.length, 0, `${bad.length}: ${bad.slice(0, 5)}`);
});

test('obstacles.mjs --solids: all of the list arrives through a pipe (w19: cut off after 64 kB, the walkers of the rebuild failed)', () => {
  const out = execFileSync(process.execPath, ['pipeline/people/obstacles.mjs', '--solids'], { cwd: fileURLToPath(new URL('../', import.meta.url)), maxBuffer: 1 << 26 });
  assert.ok(out.length > 1 << 16, `only ${out.length} bytes: no longer more than a pipe holds`);
  assert.ok(JSON.parse(out).every((r) => r.length > 2), 'an outline without corners');
});
