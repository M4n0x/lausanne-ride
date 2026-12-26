#!/usr/bin/env node
// Riding into the traffic, in the real game: a car or a bus one meets stays in the picture and stands in the way; turning round in front of it, the camera
// (which then hangs where the car is) keeps out of it.
//   node tools/car-check.mjs --base http://127.0.0.1:4390 [--shots folder]
import { chromium } from 'playwright';
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = opt('base', 'http://127.0.0.1:4390'), shots = opt('shots', null);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
let bad = 0; const check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) bad++; };

/** In the page: ride at a vehicle of this kind (from: ahead of it, or at its side) and note every picture near it. */
const meet = async ([bus, from]) => {
  const g = window.__game, ctx = g.ctx, T = ctx.layers.traffic, P = ctx.player, M = P.state;
  const frame = () => new Promise(requestAnimationFrame), wait = async (f, s) => { const t = performance.now(); while (performance.now() - t < s * 1000) { const v = f(); if (v) return v; await frame(); } return null; };
  const len = (c) => { const h = c.heading, bl = bus ? 5.55 : c.T.L / 2, off = c.front - bl; return { x: c.x + Math.sin(h) * off, z: c.z - Math.cos(h) * off, hl: bl, hw: c.T.W / 2, h }; };
  const local = (c) => { const b = len(c), dx = M.x - b.x, dz = M.z - b.z; return { u: dx * Math.sin(b.h) - dz * Math.cos(b.h), w: dx * Math.cos(b.h) + dz * Math.sin(b.h), ...b }; };
  /** is it drawn: the part of the batched mesh that stands where the car is */
  const mat = P.object3D.matrix.clone(), mesh = T.meshes[1];
  const drawn = (c) => { for (let i = 0; i < mesh.instanceCount; i++) { let on; try { on = mesh.getVisibleAt(i); } catch { continue; } if (!on) continue; mesh.getMatrixAt(i, mat); const e = mat.elements; if (Math.hypot(e[12] - c.x, e[14] - c.z) < 0.6 && Math.abs(e[13] - c.y) < 0.6) return true; } return false; };
  P.inputOverride = { throttle: 0, steer: 0, brake: true };
  const ok = (c) => !!c.bus === bus && c.v > 2 && c.els[c.ci].type === 'lane' && c.els[c.ci].len - c.s > c.front + 30 && Math.hypot(c.x - M.x, c.z - M.z) < 300;
  const c = await wait(() => T.sim?.cars.find(ok), 30); if (!c) return { none: true };
  /** there in hops: after a long jump the sim clears the street around the bike */
  const go = async (x, z, h) => { for (let d; (d = Math.hypot(x - M.x, z - M.z)) > 0.01;) { const k = Math.min(1, 7 / d); P.teleport(M.x + (x - M.x) * k, M.z + (z - M.z) * k, h); await frame(); } };
  const ahead = (m) => [c.x + Math.sin(c.heading) * (c.front + m), c.z - Math.cos(c.heading) * (c.front + m), c.heading + Math.PI];
  const [x, z] = ahead(70); g.teleport(x, z, 0); await frame(); await frame(); await go(...ahead(16)); // it comes towards the bike and stops for it
  if (!await wait(() => !T.sim.cars.includes(c) || (Math.hypot(c.x - M.x, c.z - M.z) < c.front + 9 && c.v < 0.05), 12) || !T.sim.cars.includes(c)) return { gone: true };
  if (from === 'side') { const b = len(c), side = (u, w) => [b.x + Math.sin(b.h) * u + Math.cos(b.h) * w, b.z - Math.cos(b.h) * u + Math.sin(b.h) * w, b.h - Math.PI / 2]; await go(...side(b.hl + 2, 4)); await go(...side(0.5, b.hw + 3)); M.speed = 5; }
  const hits = M.hits, log = []; let t0 = performance.now();
  while (performance.now() - t0 < (from === 'front' ? 7500 : 3500)) {
    const b = local(c), want = Math.atan2(b.x - M.x, -(b.z - M.z)), d = Math.atan2(Math.sin(want - M.heading), Math.cos(want - M.heading));
    P.inputOverride = from === 'front' && performance.now() - t0 > 3500 ? { throttle: 0, steer: 1 } : { throttle: 1, steer: Math.max(-1, Math.min(1, d * 2)) };
    await frame();
    const l = local(c); log.push({ t: +((performance.now() - t0) / 1000).toFixed(2), in: +Math.min(l.hl - Math.abs(l.u), l.hw - Math.abs(l.w)).toFixed(2), drawn: drawn(c), v: +M.speed.toFixed(1), there: T.sim.cars.includes(c), cam: +Math.max(-9, ...ctx.collision.moving.map((b) => { const q = ctx.camera.position, X = q.x - b.x, Z = q.z - b.z; return Math.min(b.hl - Math.abs(X * b.dx + Z * b.dz), b.hw - Math.abs(X * b.dz - Z * b.dx), b.yMax - q.y); })).toFixed(2), away: +(Math.hypot(ctx.camera.position.x - M.x, ctx.camera.position.z - M.z)).toFixed(1) });
    if (window.__stop?.(log)) break;
  }
  P.inputOverride = null;
  return { id: c.id, type: c.type, hits: M.hits - hits, hit: M.lastHit && { kind: M.lastHit.kind, id: M.lastHit.id, speed: +M.lastHit.speed.toFixed(1) }, deepest: Math.max(...log.map((l) => l.in)), camera: Math.max(...log.map((l) => l.cam)), behind: Math.min(...log.map((l) => l.away)), turned: +Math.abs(Math.atan2(Math.sin(M.heading - c.heading), Math.cos(M.heading - c.heading))).toFixed(1), hidden: log.filter((l) => !l.drawn).length, of: log.length, first: log.find((l) => !l.drawn) ?? null, at: [M.x, M.z].map((v) => +v.toFixed(1)) };
};
const only = opt('only', null);
await Promise.all([['car', 'front'], ['car', 'side'], ['bus', 'front']].filter(([k, f]) => !only || only === `${k}-${f}`).map(async ([kind, from]) => {
  const p = await (await browser.newContext({ viewport: { width: 1000, height: 640 } })).newPage(), name = `${kind}, ${from}`; p.on('pageerror', (e) => check('error', false, e.message));
  await p.goto(`${base}/?skipIntro&x=${opt('x', -150)}&z=${opt('z', -250)}`, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__game?.ready && window.__game.ctx.layers.traffic?.state.ready, null, { timeout: 180000 });
  await p.evaluate(([x, z]) => window.__game.teleport(x, z, 0), [+opt('x', -150), +opt('z', -250)]);
  let r; for (let i = 0; i < 4 && !r?.of; i++) r = await p.evaluate(meet, [kind === 'bus', from]); // (one that turns off before the bike: the next)
  if (shots) await p.screenshot({ path: `${shots}/${kind}-${from}.png` });
  check(`${name}: met one`, !!r.of, JSON.stringify(r));
  if (r.of) { check(`${name}: always in the picture`, r.hidden === 0); check(`${name}: not ridden through`, r.deepest < 0); check(`${name}: a bump`, r.hits > 0); check(`${name}: the camera is in no car`, r.camera < 0); }
}).map((q) => q.catch((e) => check('page', false, e.message))));
console.log(bad ? `${bad} wrong` : 'all ok'); await browser.close(); process.exit(bad ? 1 : 0);
