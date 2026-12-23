// What stands on the ground the cuts move? Metro and rail tracks, stairs, ways, bridge ends, portals.
import { Heightfield } from '../../../src/core/heightfield.js';
import { loadJSON } from '../../../src/core/assets.js';
import { loadScene } from '../../../tools/wall-teeth.mjs';
const raw = await Heightfield.load('terrain/', { cuts: false }), hf = await Heightfield.load(), { walls, ways } = await loadScene();
let up = 0, down = 0; const hist = {};
for (let k = 0; k < raw.data.length; k++) { const d = hf.data[k] - raw.data[k]; if (Math.abs(d) > 0.05) { d > 0 ? up++ : down++; const b = Math.min(6, Math.floor(Math.abs(d))); hist[b] = (hist[b] ?? 0) + 1; } }
console.log('vertices raised', up, 'lowered', down, 'by whole metres', hist);
const line = (pts, dim, step, fn) => { for (let q = 0; q + 2 * dim <= pts.length; q += dim) { const L = Math.hypot(pts[q + dim] - pts[q], pts[q + dim + 1] - pts[q + 1]), n = Math.max(1, Math.ceil(L / step)); for (let s = 0; s < n; s++) { const t = s / n; fn(...Array.from({ length: dim }, (_, e) => pts[q + e] + (pts[q + dim + e] - pts[q + e]) * t), (pts[q + dim] - pts[q]) / L, (pts[q + dim + 1] - pts[q + 1]) / L); } } };
const report = (name, bad) => { bad.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])); const top = []; for (const b of bad) if (top.every((t) => Math.hypot(t[0] - b[0], t[1] - b[1]) > 15)) top.push(b); console.log(`${name}: ${bad.length} samples, ${top.length} places`, top.slice(0, 12).map((b) => b.map((v) => (typeof v === 'number' ? +v.toFixed(1) : v)).join(' ')).join(' | ')); };
const metro = await loadJSON('metro/metro.json');
let bad = [];
for (const l of metro.lines) for (const t of l.tracks) line(t.pts, 3, 1, (x, z, y, tx, tz) => { for (const o of [-1.4, 0, 1.4]) { const X = x - tz * o, Z = z + tx * o, a = raw.getHeight(X, Z), b = hf.getHeight(X, Z); if (b > y + 0.2 && b < y + 4 && a <= y + 0.2) bad.push([X, Z, b - y, l.id]); } });
report('metro track newly under ground', bad);
bad = []; const st = [];
for (const w of ways) if (!w.bridge && !w.tunnel && !w.ys) line(w.pts, 2, 1, (x, z, tx, tz) => { for (const o of [-0.4, 0, 0.4]) { const X = x - tz * o * w.width, Z = z + tx * o * w.width, d = hf.getHeight(X, Z) - raw.getHeight(X, Z); if (Math.abs(d) > 0.3) (w.steps ? st : bad).push([X, Z, d, w.kind, w.id]); } });
report('ways: ground changed > 0.3 m', bad); report('stairs: ground changed > 0.3 m', st);
bad = [];
for (const w of ways) if (w.bridge) for (const [q, r] of [[0, 2], [w.pts.length - 2, w.pts.length - 4]]) { const dx = w.pts[q] - w.pts[r], dz = w.pts[q + 1] - w.pts[r + 1], L = Math.hypot(dx, dz) || 1; for (const e of [0, 1, 2]) for (const o of [-0.45, 0, 0.45]) { const X = w.pts[q] + dx / L * e - dz / L * o * w.width, Z = w.pts[q + 1] + dz / L * e + dx / L * o * w.width, d = hf.getHeight(X, Z) - raw.getHeight(X, Z); if (Math.abs(d) > 0.3) bad.push([X, Z, d, w.name ?? w.kind, w.id]); } }
report('bridge ends: ground changed > 0.3 m', bad);
bad = [];
walls.forEach((w, n) => { if (w.kind !== 'portal' || !w.open) return; const a = w.pts[0], b = w.pts.at(-1), cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2; for (let o = -w.depth; o <= 4; o += 0.5) for (let l = -w.open[0] / 2; l <= w.open[0] / 2; l += 0.5) { const L = Math.hypot(b.x - a.x, b.z - a.z), X = cx + a.nx * o + (b.x - a.x) / L * l, Z = cz + a.nz * o + (b.z - a.z) / L * l, d = hf.getHeight(X, Z) - raw.getHeight(X, Z); if (Math.abs(d) > 0.2) bad.push([X, Z, d, `portal ${n}`]); } });
report('portal mouths and boxes: ground changed > 0.2 m', bad);
