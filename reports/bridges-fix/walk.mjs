// Deterministic bridge check (no bike physics): walk every bridge way from 10 m along each joining
// street, across the deck, onto 10 m of each street at the other end, both directions, following the
// collision world's ground exactly like a rider (highest surface ≤ feet + STEP_UP). Reports
//   step   the surface ahead is > 0.6 m above the feet (rider blocked) — measured vs the way's deck height
//   drop   the rider drops > 0.6 m (fell off a deck end / through a gap)
//   off    on the bridge way but > 0.6 m away from its deck height (ended up under / above the deck)
//   wall   a railing / pier / abutment wall of a bridge structure across the path
//   node reports/bridges-fix/walk.mjs [--json out.json] [--way id]
import fs from 'node:fs';
import { loadWorld } from '../../src/robot/load-world.js';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1]; };
const ONLY = opt('way') ? Number(opt('way')) : null;
const { world, heightfield: hf, roads } = await loadWorld();
const ways = roads.ways;
const STEP = 0.6;

const atNode = new Map();
for (const w of ways) w.nodes.forEach((n, k) => { if (!atNode.has(n)) atNode.set(n, []); atNode.get(n).push([w, k]); });
const P = (w, k) => [w.pts[2 * k], w.pts[2 * k + 1]];

function along(w, k, dir, maxLen) {
  // points from node k of street w going in direction dir, up to maxLen metres
  const out = [];
  let len = 0, [px, pz] = P(w, k);
  for (let j = k + dir; j >= 0 && j < w.nodes.length; j += dir) {
    const [x, z] = P(w, j), d = Math.hypot(x - px, z - pz);
    if (len + d >= maxLen) { const f = (maxLen - len) / d; out.push([px + (x - px) * f, pz + (z - pz) * f, null]); return out; }
    out.push([x, z, null]); len += d; px = x; pz = z;
  }
  return out;
}

function joins(w, end) {
  const k = end ? w.nodes.length - 1 : 0, n = w.nodes[k];
  const out = [];
  for (const [o, j] of atNode.get(n) || []) {
    if (o === w || o.bridge || o.tunnel || o.indoor || o.area) continue;
    for (const dir of [-1, 1]) { const a = along(o, j, dir, 10); if (a.length) out.push({ id: o.id, pts: a }); }
  }
  return out;
}

function densify(pts, step = 0.25) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az, ay] = pts[i], [bx, bz, by] = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let s = 0; s < n; s++) {
      const f = s / n;
      out.push([ax + (bx - ax) * f, az + (bz - az) * f, ay === null || by === null ? null : ay + (by - ay) * f]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const issues = [];
const g = {};
function walk(w, path, label) {
  const pts = densify(path);
  let [x0, z0, e0] = pts[0];
  let y = e0 !== null ? e0 + 0.1 : hf.getHeight(x0, z0) + 0.1;
  y = world.groundAt(x0, z0, y, g).y;
  for (let i = 1; i < pts.length; i++) {
    const [x, z, e] = pts[i];
    const [px, pz] = pts[i - 1];
    const hit = world.raycast(px, pz, x - px, z - pz, Math.hypot(x - px, z - pz), y);
    if (hit && /^(outline|chain)\//.test(String(hit.id))) {
      issues.push({ type: 'wall', way: w.id, name: w.name, label, x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(2), id: hit.id, kind: hit.kind });
      return;
    }
    const r = world.groundAt(x, z, y, g);
    const top = world.groundAt(x, z, y + 3, {});
    if (r.y < y - STEP) {
      issues.push({ type: 'drop', way: w.id, name: w.name, label, x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(2), h: +(y - r.y).toFixed(2) });
      return;
    }
    if (e !== null && Math.abs(r.y - e) > STEP) {
      const t = top.y > y + STEP && Math.abs(top.y - e) < STEP;
      issues.push({ type: t ? 'step' : 'off', way: w.id, name: w.name, label, x: +x.toFixed(1), z: +z.toFixed(1), y: +r.y.toFixed(2), deck: +e.toFixed(2), h: +(t ? top.y - y : r.y - e).toFixed(2) });
      return;
    }
    y = r.y;
  }
}

let walks = 0;
for (const w of ways) {
  if (!w.bridge || w.tunnel || !w.ys || (ONLY && w.id !== ONLY)) continue;
  const deck = w.nodes.map((_, k) => [w.pts[2 * k], w.pts[2 * k + 1], w.ys[k]]);
  const A = joins(w, false), B = joins(w, true);
  const As = A.length ? A : [{ id: 'end', pts: [] }], Bs = B.length ? B : [{ id: 'end', pts: [] }];
  for (const a of As) for (const b of Bs) {
    const path = [...a.pts.slice().reverse(), ...deck, ...b.pts];
    if (path.length < 2) continue;
    walk(w, path, `${a.id}→${b.id}`); walks++;
    walk(w, path.slice().reverse(), `${b.id}→${a.id}`); walks++;
  }
}
const by = {};
for (const i of issues) by[i.type] = (by[i.type] || 0) + 1;
console.log(`walks ${walks}, issues ${issues.length}`, JSON.stringify(by));
const seen = new Set();
for (const i of issues) {
  const k = `${i.type}:${Math.round(i.x / 4)}:${Math.round(i.z / 4)}`;
  if (seen.has(k)) continue; seen.add(k);
  if (!opt('json')) console.log(JSON.stringify(i));
}
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify({ walks, by, issues }, null, 1));
