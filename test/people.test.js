// People layer: rig, body mesh, looks, walk network data and crowd behaviour (Node, no three).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { bake, fk, poseWalk, poseSit, B, NB, walkCycleLength, skinPoint } from '../src/world/people/rig.js';
import { buildBody, LODS, GROUP, HAIR_GROUPS, faceDepth } from '../src/world/people/body.js';
import { makeLook, packParams, unpackParams, HEAD_ROW } from '../src/world/people/looks.js';
import { createCrowd, parsePeople, MODES } from '../src/world/people/crowd.js';

const DATA = new URL('../public/data/people/people.bin.gz', import.meta.url);

test('rig: bind pose is identity, walk keeps the stance foot on the ground, stride is human', () => {
  const rest = fk({ root: [0, 0, 0], rot: [] });
  for (let b = 0; b < NB; b++) {
    const m = rest.skin.subarray(b * 12, b * 12 + 12);
    assert.deepEqual([...m].map((v) => +v.toFixed(6)), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
  }
  const L = walkCycleLength();
  assert.ok(L > 1.1 && L < 1.6, `walk cycle ${L}`);
  for (let t = 0.1; t <= 0.35; t += 0.05) { // flat foot on the ground mid-stance
    const f = fk(poseWalk(t));
    const heel = skinPoint(f.skin, B.footL, [-0.1, 0, 0.05]);
    assert.ok(Math.abs(heel[1]) < 0.03, `heel ${heel[1]} at ${t}`);
  }
  const s = fk(poseSit(0));
  assert.ok(Math.abs(s.P[B.thighL][1] - 0.525) < 0.03, 'seated hip height ~ bench seat + thigh');
  assert.ok(s.P[B.footL][1] > 0.03 && s.P[B.footL][1] < 0.12, 'seated feet on the ground');
  const bk = bake();
  assert.equal(bk.width, NB * 3);
  assert.equal(bk.data.length, bk.width * bk.height * 4);
  assert.ok(bk.data.every(Number.isFinite));
  assert.ok(bk.height <= 256, 'bone texture stays small');
});

test('body: LODs within triangle budgets, valid indices, unit normals, variant groups present', () => {
  const tris = [];
  for (let lod = 0; lod < LODS.length; lod++) {
    const b = buildBody({ lod });
    const nv = b.position.length / 3;
    tris.push(b.stats.triangles);
    for (const i of b.index) assert.ok(i < nv);
    for (let i = 0; i < nv; i++) {
      const l = Math.hypot(b.normal[i * 3], b.normal[i * 3 + 1], b.normal[i * 3 + 2]);
      assert.ok(Math.abs(l - 1) < 1e-3, 'unit normal');
    }
    assert.ok(b.position.every(Number.isFinite) && b.morphF.every(Number.isFinite) && b.morphW.every(Number.isFinite));
    const groups = new Set(b.mask);
    for (const g of [GROUP.HAIR_SHORT, GROUP.HAIR_LONG, GROUP.SKIRT, GROUP.BACKPACK, GROUP.SHOPBAG]) assert.ok(groups.has(g), `group ${g}`);
    // standing height ~1.75 m, feet on the ground
    let ymin = 1e9, ymax = -1e9;
    for (let i = 0; i < nv; i++) { const y = b.position[i * 3 + 1]; if (b.mask[i] === 0) { ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); } }
    assert.ok(Math.abs(ymin) < 0.01 && ymax > 1.72 && ymax < 1.78, `height ${ymin}..${ymax}`);
  }
  // all variants live in one mesh (hidden ones collapse in the vertex shader): totals, then one visible person
  assert.ok(tris[0] <= 15000 && tris[1] <= 3600 && tris[2] <= 1600, `triangles ${tris}`);
  assert.ok(tris[0] > tris[1] && tris[1] > tris[2]);
  const b0 = buildBody({ lod: 0 });
  const per = new Map();
  for (let i = 0; i < b0.index.length; i += 3) { const g = b0.mask[b0.index[i]]; per.set(g, (per.get(g) || 0) + 1); }
  const visible = per.get(0) + Math.max(...HAIR_GROUPS.filter(Boolean).map((g) => per.get(g) || 0)) + (per.get(GROUP.BACKPACK) || 0);
  assert.ok(visible <= 8000, `visible triangles of one near person ${visible}`);
});

test('body: every hair style exists at every LOD; face has a nose, eye sockets and lips', () => {
  for (let lod = 0; lod < LODS.length; lod++) {
    const groups = new Set(buildBody({ lod }).mask);
    for (const g of HAIR_GROUPS.filter(Boolean)) assert.ok(groups.has(g), `lod ${lod} hair group ${g}`);
  }
  assert.ok(HAIR_GROUPS.length >= 11, 'bald + 10 styles');
  assert.ok(faceDepth(0, 1.6025, 0) > 0.015, 'nose tip');
  assert.ok(faceDepth(0.032, 1.6355, 0) < faceDepth(0.032, 1.62, 0), 'eye socket deeper than the cheek');
  assert.ok(faceDepth(0, 1.5872, 0) > faceDepth(0, 1.583, 0), 'upper lip over the mouth line');
  // close-up row covers every style once
  const styles = new Set(HEAD_ROW.map((r) => r[2]));
  assert.equal(styles.size, 11 + 0);
});

test('looks: deterministic, real heights and walking speeds, params round-trip', () => {
  assert.deepEqual(makeLook(42), makeLook(42));
  let kids = 0, women = 0;
  for (let i = 1; i <= 2000; i++) {
    const L = makeLook(i);
    assert.ok(L.height >= 1.0 && L.height <= 1.96, `height ${L.height}`);
    if (!L.child) assert.ok(L.height >= 1.52, 'adults 1.52 – 1.96 m');
    assert.ok(L.speed >= 0.95 && L.speed <= 1.5, `speed ${L.speed}`);
    for (const v of [...L.look0, ...L.look1]) assert.ok(Number.isInteger(v) && v >= 0 && v < 2 ** 24, 'packed floats stay exact');
    kids += L.child; women += L.female;
  }
  assert.ok(kids > 100 && kids < 350, `children ${kids}`);
  assert.ok(women > 850 && women < 1250, `women ${women}`);
  const p = { fem: 1, wide: 0.6, child: 0, sleeve: 3, leg: 5, hem: 2, skirt: 1 };
  const u = unpackParams(packParams(p));
  assert.equal(u.sleeve, 3); assert.equal(u.leg, 5); assert.equal(u.hem, 2); assert.equal(u.skirt, 1);
  assert.ok(Math.abs(u.wide - 0.6) < 0.06 && u.fem === 1);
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
  const { clips, cycle } = bake();
  const run = (seed) => {
    const ctx = fakeCtx([-560, 830]);
    const c = createCrowd(ctx, raw, { cap: 600, clips, cycle, makeLook, seed });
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
  const { clips, cycle } = bake();
  const ctx = fakeCtx([-560, 830]);
  const c = createCrowd(ctx, raw, { cap: 600, clips, cycle, makeLook, seed: 9 });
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

test('crowd: people at a stop board a stopped bus, passengers alight', () => {
  const { raw } = loadData();
  const { clips, cycle } = bake();
  const ctx = fakeCtx([-630, 765]);
  const c = createCrowd(ctx, raw, { cap: 600, clips, cycle, makeLook, seed: 5 });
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
  const { clips, cycle } = bake();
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
  const c = createCrowd(ctx, raw, { cap: 600, clips, cycle, makeLook, seed: 3 });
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
  for (let k = 0; k < 600; k++) c.update(1 / 30, ctx, null);
  let onDeck = 0, inWall = 0;
  for (let i = 0; i < c.n; i++) {
    if (!c.active[i] || c.mode[i] !== MODES.WALK) continue;
    const want = c.x[i] > -560 && c.y[i] > 372.4 ? 372.62 : 372.26;
    assert.ok(Math.abs(c.y[i] - want) < 0.03 || Math.abs(c.y[i] - 372.26) < 0.03, `feet on a surface: ${c.y[i]}`);
    if (c.y[i] > 372.5) onDeck++;
    if (c.x[i] < -560.5 && Math.abs(c.z[i] - 830) < 0.15) inWall++;
  }
  assert.equal(added, 0, 'never registers colliders');
  assert.ok(inWall === 0, `walkers inside the wall: ${inWall}`);
  const f = close();
  assert.ok(f < 0.004, `walkers overlapping someone: ${(f * 100).toFixed(1)}%`);
});

test('crowd: walkers on a stair flight stand on its level treads, not the terrain under the path line', () => {
  // QA flon-w12-24: waist-deep in the stairs below Bel-Air. roads/build.js stairs() levels every tread at the
  // highest ground across the flight; on a cross-slope that is well above the terrain on the path line.
  const { raw } = loadData();
  const { clips, cycle } = bake();
  const ctx = fakeCtx([-360, -860]);
  ctx.heightfield = { getHeight: (x, z) => 480 + 0.4 * x - 0.2 * z };
  const c = createCrowd(ctx, raw, { cap: 600, clips, cycle, makeLook, seed: 4 });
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
