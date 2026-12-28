// The vehicles' look (w19): bus sections joined in a bend, car bodies with their own proportions, lamps, plates and wheels where they belong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TYPES, CARS, PARKED_BODIES, TYPE_WEIGHTS, BUS, BUS_DBL, BUS_SECTIONS, BELLOWS, parseNetwork, parseParked, dressParked, parseLines, isBus } from '../src/world/traffic/format.js';
import { busMesh, vehicleMesh, wheelMatrices, wheelMesh, wheelKind, panelData, PANEL_VEC4 } from '../src/world/traffic/models.js';
import { createTraffic, indicator } from '../src/world/traffic/sim.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/traffic/${f}`, import.meta.url), 'utf8'));
/** vertices of a mesh with a given code (pbr.w) */
const withCode = (g, code) => { const out = []; for (let i = 0; i < g.position.length / 3; i++) if (Math.abs(g.pbr[4 * i + 3] - code) < 0.01) out.push({ x: g.position[3 * i], y: g.position[3 * i + 1], z: g.position[3 * i + 2], u: g.uv[2 * i], v: g.uv[2 * i + 1] }); return out; };

test('bus bellows: skinned between both sections, so they end on both bodies at any angle', () => {
  for (const [type, idx] of [[BUS, 1], [BUS_DBL, 1], [BUS_DBL, 2]]) for (const lod of [0, 1, 2]) {
    const V = withCode(busMesh(type, idx, lod).build(), 9), secs = BUS_SECTIONS[type], sec = secs[idx];
    assert.ok(V.length > 20, `${V.length} bellows vertices`);
    const front = -sec.axles[0];                                      // z of this section's front end
    const own = V.filter((p) => p.u < 0.01), other = V.filter((p) => p.u > 0.99);
    assert.ok(own.length && other.length, 'one end follows this section, the other the one ahead');
    assert.ok(Math.max(...own.map((p) => p.z)) > front, 'starts inside this section');
    for (const p of V) assert.ok(Math.abs(p.v - (front - BELLOWS / 2)) < 1e-6, 'turned about the hinge');
    // turned by 40° with the section ahead, its end still lies inside that section's body
    const a = 0.7, turn = (p) => { const z = p.z - p.v; return { x: Math.cos(a) * p.x - Math.sin(a) * z, z: Math.sin(a) * p.x + Math.cos(a) * z + p.v }; };
    const inAhead = other.map(turn).map((p) => { const z = p.z - (front - BELLOWS / 2); return { x: Math.cos(-a) * p.x - Math.sin(-a) * z, z: Math.sin(-a) * p.x + Math.cos(-a) * z }; });
    assert.ok(inAhead.some((p) => p.z < -BELLOWS / 2 - 0.05), 'reaches into the section ahead');
    for (const p of inAhead) assert.ok(Math.abs(p.x) < TYPES[type].W / 2, 'within its width');
    // no step: the roof of the bellows is as high as the bodies
    const top = (g) => { let y = 0; for (let i = 0; i < g.position.length; i += 3) if (Math.abs(g.position[i]) > 1) y = Math.max(y, g.position[i + 1]); return y; };
    assert.ok(Math.abs(Math.max(...V.filter((p) => Math.abs(p.x) > 1).map((p) => p.y)) - top(busMesh(type, idx - 1, 2, { wheels: false }).build())) < 0.12, 'as high as the body');
  }
});

test('bus: front and rear face, doors and windows carry the codes the material draws them from', () => {
  const cab = busMesh(BUS, 0, 0).build(), tail = busMesh(BUS, 1, 0).build(), a = BUS_SECTIONS[BUS][0], mid = (a.axles[0] + a.axles[1]) / 2;
  const face = withCode(cab, 8);
  assert.ok(face.length > 100 && face.every((p) => p.z < -mid + 0.55), 'the front face is the front');
  assert.ok(Math.min(...face.map((p) => p.z)) < -mid + 0.01 && Math.max(...face.map((p) => p.y)) > 2.9, 'bumper to roof cap');
  const bowed = face.filter((p) => Math.abs(p.x) > 1.1 && Math.abs(p.y - 0.92) < 0.05).map((p) => p.z + mid);
  assert.ok(Math.min(...bowed) > 0.08, `bowed: the corners stand back ${Math.min(...bowed).toFixed(2)} m`);
  assert.ok(withCode(tail, 8).every((p) => p.z > 0), 'the rear face is at the rear');
  for (const [g, n] of [[cab, 2], [tail, 1]]) {
    const doors = withCode(g, 5.25);
    assert.ok(doors.length && doors.every((p) => p.x > 1.1), 'doors on the kerb side only');
    const zs = [...new Set(doors.map((p) => p.z.toFixed(1)))].map(Number).sort((x, y) => x - y);
    assert.equal(1 + zs.filter((z, i) => i && z - zs[i - 1] > 1.6).length, n, 'doors');
    assert.ok(Math.min(...doors.map((p) => p.y)) < 0.42, 'glazed down to the step');
  }
});

test('bus on a hilly street: both sections meet at the same height in the joint', () => {
  const hill = (x, z) => 4 * Math.sin(x / 35) + 3 * Math.cos(z / 28);
  const sim = createTraffic(parseNetwork(read('network.json')), { seed: 11, maxCars: 20, maxBuses: 12, lines: parseLines(read('lines.json')).lines, heightAt: hill });
  let worst = 0, n = 0;
  for (let i = 0; i < 1500; i++) {
    sim.step(1 / 30, { x: 63, z: -640 });
    if (i % 10) continue;
    for (const c of sim.cars) {
      if (!isBus(c.type) || !c.secs.length) continue;
      // (bridges and tunnels carry their own heights, far from this made-up hill)
      const on = Math.abs(c.y - hill(c.x, c.z)) < 3 && c.secs.every((o) => Math.abs(o.y - hill(o.x, o.z)) < 0.05 && Math.abs(o.p) < 0.4) && Math.abs(c.pitch) < 0.4;
      if (!on) continue;
      const S = BUS_SECTIONS[c.type], T = c.T;
      let y = c.y - Math.sin(c.pitch) * (T.WB / 2 + S[0].L - S[0].axles.at(-1) + BELLOWS / 2);
      c.secs.forEach((o, k) => {
        worst = Math.max(worst, Math.abs(y - (o.y + Math.sin(o.p) * (S[k + 1].axles[0] + BELLOWS / 2)))); n++;
        y = o.y - Math.sin(o.p) * (S[k + 1].L - S[k + 1].axles[0] + BELLOWS / 2);
      });
    }
  }
  assert.ok(n > 200, `${n} joints`);
  assert.ok(worst < 0.03, `a step of ${(worst * 100).toFixed(0)} cm in the joint`);
});

test('cars: at least eight bodies with their own proportions, each on its wheels', () => {
  assert.ok(CARS.length >= 8, `${CARS.length} bodies`);
  assert.equal(new Set(CARS.map((t) => `${TYPES[t].L},${TYPES[t].W},${TYPES[t].H},${TYPES[t].WB}`)).size, CARS.length, 'no two alike');
  const profile = (t) => {                                   // height of the body along its length, 20 steps
    const p = vehicleMesh(t, 0, { wheels: false }).build().position, T = TYPES[t], h = Array(20).fill(0);
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]) < 0.4) { const k = Math.floor(((p[i + 2] + T.WB / 2 + T.FO) / T.L) * 20); if (k >= 0 && k < 20) h[k] = Math.max(h[k], p[i + 1]); }
    return h;
  };
  const shapes = new Map(CARS.map((t) => [t, profile(t)]));
  for (const a of CARS) for (const b of CARS) if (a < b) {
    const d = shapes.get(a).reduce((m, y, k) => Math.max(m, Math.abs(y / TYPES[a].H - shapes.get(b)[k] / TYPES[b].H)), 0);
    assert.ok(d > 0.03, `${TYPES[a].name} and ${TYPES[b].name} have the same side view`);
  }
  for (const t of CARS) {
    const T = TYPES[t], h = shapes.get(t);
    assert.ok(T.WB / T.L > 0.55 && T.WB / T.L < 0.66 && T.FO > 0.65 && T.L - T.FO - T.WB > 0.5, `${T.name} overhangs`);
    assert.ok(h[1] < T.H * 0.72, `${T.name} has a bonnet (${h[1].toFixed(2)} m)`);
    // an open arch round each wheel: no body paint between the hub and the tyre's upper edge at the axle
    const g = vehicleMesh(t, 0, { wheels: false }).build();
    for (const M of wheelMatrices(t)) {
      assert.ok(Math.abs(M[7] - T.R) < 1e-9 && Math.abs(Math.abs(M[11]) - T.WB / 2) < 1e-9 && Math.abs(M[3]) + 0.1 < T.W / 2 + 0.02, `${T.name} wheel under the arch, on the road`);
      for (let i = 0; i < g.position.length / 3; i++) if (g.pbr[4 * i + 2] === 1 && g.position[3 * i] * M[3] > 0) assert.ok(Math.hypot(g.position[3 * i + 2] - M[11], g.position[3 * i + 1] - T.R) > T.R || Math.abs(g.position[3 * i]) < 0.4, `${T.name}: paint over a wheel`);
    }
  }
  assert.ok(new Set(CARS.map(wheelKind)).size >= 3, 'several kinds of wheels');
  assert.ok(wheelMesh(0, { kind: 1 }).build().index.length / 3 < 1100);
});

test('cars: lamps, plates and gaps lie on the body they are drawn on', () => {
  const D = panelData();
  CARS.forEach((t, k) => {
    const T = TYPES[t], v = (n, c) => D[(k * PANEL_VEC4 + n) * 4 + c], g = vehicleMesh(t, 0, { wheels: false }).build();
    const z0 = -T.WB / 2 - T.FO, z1 = z0 + T.L, near = (y, z, x) => { let best = 9; for (let i = 0; i < g.position.length; i += 3) if (g.pbr[(i / 3) * 4 + 2] === 1) best = Math.min(best, Math.hypot(g.position[i + 1] - y, g.position[i + 2] - z, (Math.abs(g.position[i]) - x) * 0.5)); return best; };
    assert.ok(Math.abs(v(3, 0) - z0) < 1e-5 && Math.abs(v(2, 2) - z1) < 1e-5, `${T.name} ends`);
    assert.ok(v(4, 0) > 0.55 && v(4, 1) < 1.05 && v(4, 1) - v(4, 0) >= 0.08, `${T.name} head lamps ${v(4, 0)} – ${v(4, 1)} m`);
    assert.ok(v(4, 2) > 0.65 && v(4, 3) < 1.25, `${T.name} tail lamps`);
    assert.ok(near((v(4, 0) + v(4, 1)) / 2, z0 + 0.12, 0.6) < 0.2, `${T.name}: a head lamp on the nose`);
    assert.ok(near((v(4, 2) + v(4, 3)) / 2, z1 - 0.1, 0.6) < 0.2, `${T.name}: a tail lamp on the tail`);
    assert.ok(v(0, 0) < v(0, 1) && v(0, 1) <= v(0, 2) && v(0, 2) < v(2, 2), `${T.name} doors in order`);
    const plates = [[], []];
    for (let i = 0; i < g.position.length / 3; i++) if (g.uv[2 * i + 1] < 0.11 && g.uv[2 * i] < 0.97 && Math.abs(g.pbr[4 * i] - 0.45) < 1e-6 && Math.abs(g.normal[3 * i + 2]) > 0.99) plates[g.position[3 * i + 2] < 0 ? 0 : 1].push(g.position[3 * i + 2]);
    assert.ok(plates.every((p) => p.length === 4), `${T.name} plates front and rear`);
    assert.ok(Math.abs(plates[0][0] - z0) < 0.12 && Math.abs(plates[1][0] - z1) < 0.12, `${T.name} plates at the bumpers`);
  });
});

test('parked cars wear the new bodies, none larger than the place that was checked for it', () => {
  PARKED_BODIES.forEach((list, slot) => { for (const [t] of list) assert.ok(TYPES[t].L <= TYPES[slot].L && TYPES[t].W <= TYPES[slot].W, `${TYPES[t].name} in a place for a ${TYPES[slot].name}`); });
  const a = dressParked(parseParked(read('parked.json'))), b = dressParked(parseParked(read('parked.json')));
  assert.ok(new Set(a.map((c) => c.type)).size >= 8, 'eight bodies along the kerbs');
  assert.ok(a.every((c, i) => c.type === b[i].type && !isBus(c.type)), 'the same car every time');
  assert.equal(CARS.filter((t) => TYPE_WEIGHTS[t] > 0).length, CARS.length, 'all of them drive');
});

test('movement: indicators before and in a turn, on the side it goes; bus wheels steer and roll about their hubs', () => {
  const sim = createTraffic(parseNetwork(read('network.json')), { seed: 3, maxCars: 60, heightAt: () => 0 }), was = new Map();
  let right = 0, wrong = 0, before = 0, straight = 0, lit = 0;
  for (let i = 0; i < 3600; i++) {      // (two minutes: enough turns whatever way the cars take)
    sim.step(1 / 30, { x: 63, z: -640 });
    for (const c of sim.cars) {
      const el = c.els[c.ci], w = was.get(c.id), side = indicator(c);
      if (el.type === 'conn' && w?.el !== el) was.set(c.id, { el, h: c.heading, side: w?.last ?? 0, last: side });
      else if (el.type !== 'conn' && w?.el) {
        let turned = Math.atan2(Math.sin(c.heading - w.h), Math.cos(c.heading - w.h));
        if (Math.abs(turned) > 0.9 && w.el.len > 6) { if (Math.sign(turned) === indicator({ ...c, els: [w.el], ci: 0, dwell: 0 })) right++; else wrong++; if (w.side === Math.sign(turned)) before++; }
        was.set(c.id, { el: null, last: side });
      } else if (w) w.last = side; else was.set(c.id, { el: null, last: side });
      if (el.type === 'lane' && el.len - c.s > 40) { straight++; if (side && !(c.lat < -0.4)) lit++; }
    }
  }
  assert.ok(right > 20 && wrong <= right * 0.05, `${right} turns signalled on the right side, ${wrong} not`);
  assert.ok(before > right * 0.8, `${before} of ${right} signalled before the junction`);
  assert.equal(lit, 0, `lit on a straight road ${lit}/${straight}`);
  const g = busMesh(BUS, 0, 0).build(), S = BUS_SECTIONS[BUS][0], hubs = S.axles.map((a) => a - (S.axles[0] + S.axles[1]) / 2);
  const W = withCode(g, 10);
  assert.ok(W.length > 1000);
  for (const p of W) {
    const h = hubs.find((z) => Math.abs(z - p.u) < 1e-4);
    assert.ok(h !== undefined && Math.hypot(p.y - TYPES[BUS].R, p.z - h) < TYPES[BUS].R + 1e-4, 'round its own axle');
    assert.ok(h < 0 ? Math.sign(p.v) === Math.sign(p.x) && Math.abs(p.x - p.v) < 0.2 : p.v === 0, 'only the front wheels steer');
  }
});
