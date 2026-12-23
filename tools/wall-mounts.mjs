#!/usr/bin/env node
// Do street-name plates and wall lanterns hang on a wall? For each one: the distance from its back to the first façade
// behind it, measured on the meshes the game really draws (generic buildings, landmark models, walls).
//   node tools/wall-mounts.mjs <dev server url> [--list 40] [--gap 0.35]      (vite dev server: module names are needed)
//   … --write     adds the bad spots to pipeline/props/no_wall.json; pipeline/props/build.py then takes the next corner.
//                 Rebuild the props and run it again until nothing is left (2-3 rounds).
// Lines: kind, x, z, heading, name, gap in m ("none": no wall within 3 m; negative: inside a wall).
import fs from 'node:fs';
import { chromium } from 'playwright';
const [url, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i < 0 ? d : Number(rest[i + 1]); };
const LIST = opt('list', 40), GAP = opt('gap', 0.35);
const b = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
// keep the vertex data in memory: core/release.js frees it after the upload
await p.route('**/core/release.js*', async (r) => { const q = await r.fetch(); await r.fulfill({ response: q, body: (await q.text()).replace('let left = budget, waiting = 0;', 'return 0;') }); });
await p.goto(url); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 }); await p.waitForTimeout(4000);
const rows = await p.evaluate(async () => {
  const g = window.__game, { ctx } = g, hf = ctx.heightfield, sc = ctx.scene;
  const { parseProps } = await import('/src/world/props/format.js').then((m) => ({ parseProps: m.parseProps ?? m.default ?? Object.values(m).find((f) => typeof f === 'function' && /plates/.test(f.toString())) }));
  const data = parseProps(await ctx.assets.loadJSON('props/props.json'));
  const items = []; const add = (kind, it, h, up, name = '') => {
    const nx = Math.sin(it.heading ?? it.h ?? it.rot), nz = -Math.cos(it.heading ?? it.h ?? it.rot);
    items.push({ kind, x: it.x, z: it.z, y: (it.y ?? hf.getHeight(it.x, it.z)) + h, nx, nz, up, name, t: Infinity });
  };
  for (const q of data.plates) add('plate', q, 2.75, 0, q.name);
  for (const q of data.lanterns) add('lantern', q, 3.1, 0);
  const C = 4, cell = new Map(); items.forEach((it, i) => { for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const k = (Math.floor(it.x / C) + a) * 100003 + Math.floor(it.z / C) + c; (cell.get(k) ?? cell.set(k, []).get(k)).push(i); } });
  const START = 1.0; let tris = 0, meshes = 0; const seen = [];
  sc.updateMatrixWorld(true);
  sc.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || !o.geometry?.index) return;
    let q = o, layer = ''; while (q) { if (q.name?.startsWith('layer:')) layer = q.name; q = q.parent; }
    if (!/^layer:(buildings|heroes|hero-|walls|landmarks)/.test(layer) || o.visible === false || /caster|shadow/.test(o.name)) return;
    const A = o.geometry.attributes.position, P = A.array, I = o.geometry.index.array, e = o.matrixWorld.elements; if (!P.length) { seen.push(layer + ' empty'); return; }
    const st = A.data?.stride ?? A.itemSize, of = A.offset ?? 0; meshes++;
    const { start, count } = o.geometry.drawRange, n = Math.min(I.length, start + (count === Infinity ? I.length : count));
    const w = (i, k) => { const X = P[i * st + of], Y = P[i * st + of + 1], Z = P[i * st + of + 2]; return e[k] * X + e[4 + k] * Y + e[8 + k] * Z + e[12 + k]; };
    for (let t = start; t + 2 < n; t += 3) {
      const a = I[t], c = I[t + 1], d = I[t + 2], ax = w(a, 0), az = w(a, 2), bx = w(c, 0), bz = w(c, 2), cx = w(d, 0), cz = w(d, 2);
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz); if (!(x1 - x0 < 400)) continue;
      let L = null; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const q2 = cell.get(i * 100003 + j); if (q2) (L ??= new Set()), q2.forEach((v) => L.add(v)); }
      if (!L) continue; const ay = w(a, 1), by = w(c, 1), cy = w(d, 1); tris++;
      for (const i of L) { // Möller–Trumbore, both sides
        const it = items[i], dx = -it.nx, dz = -it.nz, ox = it.x + it.nx * START, oz = it.z + it.nz * START;
        const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        const px = -dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
        const tx = ox - ax, ty = it.y - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dz * qz) / det; if (v < 0 || u + v > 1) continue;
        const T = (e2x * qx + e2y * qy + e2z * qz) / det; if (T > 0 && T < it.t) { it.t = T; it.layer = layer; }
      }
    }
  });
  return { meshes, tris, seen: [...new Set(seen)], items: items.map((it) => ({ ...it, gap: it.t - START })) };
});
await b.close();
const bad = rows.items.filter((r) => !(r.gap < GAP && r.gap > -0.25));
console.log(`${rows.items.length} mounts, ${rows.meshes} meshes, ${bad.length} off the wall`, rows.seen.join(' '));
const n = {}; for (const r of bad) { const k = `${r.kind} ${!isFinite(r.gap) || r.gap > 2 ? 'nothing behind' : r.gap > 0 ? 'gap' : 'inside'}`; n[k] = (n[k] || 0) + 1; } console.log(n);
for (const r of bad.slice(0, LIST)) console.log(r.kind, r.x.toFixed(1), r.z.toFixed(1), Math.round((Math.atan2(r.nx, -r.nz) * 180) / Math.PI), JSON.stringify(r.name), isFinite(r.gap) ? r.gap.toFixed(2) : 'none', r.layer ?? '');
if (rest.includes('--write')) {
  const f = new URL('../pipeline/props/no_wall.json', import.meta.url), old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : [];
  const all = [...old, ...bad.map((r) => [+r.x.toFixed(1), +r.z.toFixed(1)])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  fs.writeFileSync(f, `[\n${[...new Set(all.map((q) => JSON.stringify(q)))].join(',\n')}\n]\n`);
}
