// QA helper: camera views (tools/shot.mjs format) close to each train type standing at a platform.
// node pipeline/rail/train_views.mjs > reports/rail/views-trains.json
import fs from 'node:fs'; import zlib from 'node:zlib';
import { decodeRail, makePath } from '../../src/world/rail/format.js';
import { buildTimetable } from '../../src/world/rail/schedule.js';
const T0 = 9 * 3600 + 7 * 60;
const d = decodeRail(JSON.parse(zlib.gunzipSync(fs.readFileSync('public/data/rail/rail.json.gz'))));
const routes = d.routes.map((r) => ({ ...r, path: makePath(r.P) }));
const trips = buildTimetable(routes.map((r) => ({ ref: r.ref, east: r.east, stop: r.stop, length: r.path.length })));
const seen = new Set(); const views = [];
const plat = d.platforms;
for (const tr of trips) {
  if (seen.has(tr.consist)) continue;
  seen.add(tr.consist);
  const r = routes[tr.route];
  const u = (tr.prof.tArr + tr.prof.tDep) / 2;
  const m = tr.prof.at(u);
  const sF = tr.dir > 0 ? m.d : r.path.length - m.d;
  const p = {}; r.path.at(sF, p);
  const q = {}; r.path.at(sF - tr.dir * 10, q);
  let hx = p.x - q.x, hz = p.z - q.z; const l = Math.hypot(hx, hz); hx /= l; hz /= l;
  // lateral: towards the nearest platform edge
  let best = 1, bd = 1e9;
  for (const s of [1, -1]) {
    const lx = p.x - hz * s * 4, lz = p.z + hx * s * 4;
    for (const pl of plat) for (const E of [pl.L, pl.R]) for (let i = 0; i < E.length; i += 3) { const dd = Math.hypot(E[i] - lx, E[i + 1] - lz); if (dd < bd) { bd = dd; best = s; } }
  }
  const y = p.y + 0.55 + 1.65;
  const nose = [p.x + hx * 14 - hz * best * 6, y, p.z + hz * 14 + hx * best * 6, p.x - hx * 6, p.y + 2.2, p.z - hz * 6];
  const side = [p.x - hx * 40 - hz * best * 5.5, y, p.z - hz * 40 + hx * best * 5.5, p.x - hx * 80 - hz * best * 1.0, p.y + 1.8, p.z - hz * 80 + hx * best * 1.0];
  const tset = `window.__game.ctx.params.railAt=${(tr.t0 + u).toFixed(1)}`;
  const L = (k, l, h) => [p.x + hx * k - hz * best * l, p.y + h, p.z + hz * k + hx * best * l];
  const close = [...L(8, 3.2, 2.4), ...L(-2, 0, 2.2)];
  const cab = [...L(-9, 6.5, 2.6), ...L(-9, 0, 2.4)];
  for (const [n, cam] of [['nose', nose], ['side', side], ['close', close], ['cab', cab]]) views.push({ name: `tr-${tr.consist}-${n}`, cam: cam.map((v) => +v.toFixed(2)), wait: 1200, eval: tset });
}
console.log(JSON.stringify(views, null, 1));
