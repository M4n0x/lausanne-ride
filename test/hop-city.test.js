// Hopping in the real city: over what is low, never over an edge one would fall from, never onto or into what is no place for a bike. Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';

let world; before(async () => { ({ world } = await loadWorld()); });
const ground = (x, z, y) => world.groundAt(x, z, y, {});

/** A wall that stops who rides on ground of height `near`, crossed on the way from a to b, with the ground behind it more than 2.4 m lower. */
function edge(a, b, near) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 1e-6) return null;
  for (const i of world.grid.get(((Math.floor(b[0] / world.cell) + 4096) << 13) | (Math.floor(b[1] / world.cell) + 4096))?.walls ?? []) {
    const w = world.walls[i], ex = w.x1 - w.x0, ez = w.z1 - w.z0, den = dx * ez - dz * ex; if (w.own || Math.abs(den) < 1e-9) continue;
    const t = ((w.x0 - a[0]) * ez - (w.z0 - a[1]) * ex) / den, u = ((w.x0 - a[0]) * dz - (w.z0 - a[1]) * dx) / den; if (t < 0 || t > 1 || u < 0 || u > 1) continue;
    const at = (d) => ground(a[0] + dx * t + (dx / l) * d, a[1] + dz * t + (dz / l) * d, w.yMax), far = [0.6, 1.2, 2].map(at);
    if (w.yMax > near + 0.15 && w.yMin < near + 1.8 && far.every((g) => g.kind !== 'water') && near - Math.min(...far.map((g) => g.y)) > 2.4) return w;
  }
  return null;
}

/** Rides from 7 m away squarely (turn: rad beside it) at the point (x, z), hammering Space. → { s, fell: deepest landing under the start, top } */
function charge(x, z, nx, nz, y, kmh, turn, seconds = 2.2, hop = true) {
  const c = Math.cos(turn), n = Math.sin(turn), ux = -(nx * c - nz * n), uz = -(nx * n + nz * c), far = Math.min(7, 0.5 + kmh / 3.6 * 0.5), X = x - ux * far, Z = z - uz * far, g = ground(X, Z, y);
  if (Math.abs(g.y - y) > 1 || g.kind === 'water' || world.insideSolid(X, Z, g.y) || world.collide(X, Z, 0.45, g.y).hit) return null;
  const s = createBikeState({ x: X, z: Z, y: g.y, heading: Math.atan2(ux, -uz) }, world), o = { s, start: s.y, fell: 0, wet: false, hops: 0, at: null, over: null }; s.speed = kmh / 3.6;
  let before = s.y;
  for (let i = 0; i < seconds / STEP; i++) {
    const was = s.grounded, from = [s.x, s.z], base = s.base; if (was) before = s.y;
    const e = stepBike(s, { throttle: 1, hop: hop && i % 12 === 0 }, STEP, world); if (e) { o.wet = true; break; }
    if (s.high && !o.over) { const w = edge(from, [s.x, s.z], base); if (w) o.over = `${w.kind} ${w.id} at ${s.x.toFixed(0)}, ${s.z.toFixed(0)}`; }
    if (!was && s.grounded && before - s.y > o.fell) { o.fell = before - s.y; o.at = [s.x, s.z]; }
  }
  o.hops = s.hops; return o;
}

/** (the layers of the city come in any order: what is tried where depends on the place) */
const pick = (a, b) => Math.abs(Math.round(a * 20) * 7 + Math.round(b * 20) * 3 + (a > b ? 1 : 0));
const KMH = [9, 16, 24, 34, 45, 78], TURN = [0, 0.35, -0.35, 0.8, -0.8];

test('city: no low wall or railing beside a deep drop is hopped over, at any speed', () => {
  let tried = 0, rides = 0; const bad = [];
  world.walls.forEach((w) => {
    if (w.own || w.hard) return; const l = Math.hypot(w.x1 - w.x0, w.z1 - w.z0); if (l < 0.3) return;
    const x = (w.x0 + w.x1) / 2, z = (w.z0 + w.z1) / 2, nx = -(w.z1 - w.z0) / l, nz = (w.x1 - w.x0) / l;
    for (const s of [1, -1]) {
      const here = ground(x + nx * s * 0.7, z + nz * s * 0.7, w.yMax), high = w.yMax - here.y; if (high < 0.15 || high > 1.2) continue;
      const over = ground(x - nx * s * 0.7, z - nz * s * 0.7, w.yMax), far = ground(x - nx * s * 2, z - nz * s * 2, w.yMax); if (over.kind === 'water' || far.kind === 'water' || here.y - Math.min(over.y, far.y) < 2.7) continue;
      tried++;
      const o = charge(x, z, nx * s, nz * s, here.y, KMH[pick(x, z) % 6], TURN[pick(z, x) % 5]); if (!o) continue; rides++;
      if (o.over && o.fell > 2.4 && !o.wet) bad.push(`${o.over}: ${o.fell.toFixed(1)} m down ${process.env.WHY ? JSON.stringify([x, z, nx * s, nz * s, here.y, KMH[pick(x, z) % 6], TURN[pick(z, x) % 5]]) : ''}`);
    }
  });
  assert.ok(rides > 300, `${rides} rides at ${tried} walls`); assert.deepEqual(bad, [], `${bad.length} of ${rides}`);
});

test('city: every bench and planter: over it or onto it, never stuck in it; onto nothing else', () => {
  let rides = 0, on = 0; const bad = [];
  world.polys.forEach((p) => {
    if (p.kind === 'building' && pick(p.minX, p.minZ) % 7) return; // (thousands of houses: some of each kind)
    const n = p.ring.length / 2, e = pick(p.maxX, p.minZ) % n, ax = p.ring[2 * e], az = p.ring[2 * e + 1], bx = p.ring[2 * ((e + 1) % n)], bz = p.ring[2 * ((e + 1) % n) + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.3) return;
    let nx = -(bz - az) / l, nz = (bx - ax) / l; const x = (ax + bx) / 2, z = (az + bz) / 2, g = ground(x + nx, z + nz, p.yMax), high = p.yMax - g.y; if (high < 0.15 || high > 1.2) return;
    for (const s of [1, -1]) { const o = charge(x, z, nx * s, nz * s, ground(x + nx * s, z + nz * s, p.yMax).y, [10, 18, 28][pick(x, z) % 3], 0, 3); if (!o) continue; rides++;
      const q = world.insideSolid(o.s.x, o.s.z, o.s.y); if (q) bad.push(`in ${q.kind} ${q.id}`); if (o.s.high && o.s.grounded) on++;
      if (o.s.recovered > 0 && !(charge(x, z, nx * s, nz * s, ground(x + nx * s, z + nz * s, p.yMax).y, [10, 18, 28][pick(x, z) % 3], 0, 3, false)?.s.recovered > 0)) bad.push(`${p.kind} ${p.id} at ${x.toFixed(0)}, ${z.toFixed(0)}: ${o.s.recovered} times put back`); }
  });
  assert.ok(rides > 200, `${rides} rides`); assert.deepEqual(bad, [], `${bad.length} of ${rides}`);
});
