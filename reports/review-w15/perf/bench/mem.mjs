// JS memory by owner: typed arrays reachable from the scene (geometry, textures), rest of the heap; GPU estimate
import { launch, open, go, VIEWS } from './lib.mjs';
import fs from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:4300/?skipIntro&nohud';
const b = await launch(['--js-flags=--expose-gc']); const p = await open(b, url, { w: 1728, h: 1117, dpr: 2 });
const cdp = await p.context().newCDPSession(p);
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return cdp.send('Runtime.getHeapUsage'); };
const h0 = await heap(); await p.waitForTimeout(12000); await go(p, VIEWS.flon); await p.waitForTimeout(6000); const h1 = await heap();
const r = await p.evaluate(() => {
  const G = window.__game, scene = G.ctx.scene, seen = new Set(), geo = {}, tex = {}, arrs = [];
  const owner = (o) => { let q = o; while (q.parent && q.parent !== scene) q = q.parent; return q.name || q.type; };
  const buf = (a, own, kind, name) => { if (!a || !a.buffer || seen.has(a.buffer)) return; seen.add(a.buffer); (geo[own] ||= { attr: 0, index: 0, inst: 0 })[kind] += a.byteLength; arrs.push([own, name, kind, a.byteLength]); };
  const bpp = (t) => { const big = t.type === 1016 ? 8 : t.type === 1015 ? 16 : 4; const ch = t.format === 1028 ? 0.25 : t.format === 1030 ? 0.5 : 1; return big * ch; };
  const T = (t, own) => { if (!t?.isTexture || seen.has(t.source)) return; seen.add(t.source); const im = t.image; if (!im) return;
    const list = Array.isArray(im) ? im : [im]; let w = 0, bytes = 0, js = 0; for (const i of list) { w = i.width || 0; bytes += (i.width || 0) * (i.height || 0) * (i.depth || 1) * bpp(t) * (t.generateMipmaps || t.mipmaps?.length ? 1.333 : 1); if (i.data) js += i.data.byteLength; }
    const e = (tex[own] ||= { n: 0, gpu: 0, js: 0, images: 0, big: [] }); e.n++; e.gpu += bytes; e.js += js; e.images += list.filter((i) => !i.data).length; e.big.push([t.name || '', w, list[0]?.height, Math.round(bytes / 1e5) / 10]); };
  scene.traverse((o) => { const own = owner(o); const g = o.geometry;
    if (g) { for (const k in g.attributes) { const a = g.attributes[k]; buf(a.isInterleavedBufferAttribute ? a.data.array : a.array, own, 'attr', `${o.name}.${k}`); } if (g.index) buf(g.index.array, own, 'index', `${o.name}.index`); }
    for (const k of ['instanceMatrix', 'instanceColor']) if (o[k]?.array) buf(o[k].array, own, 'inst', `${o.name}.${k}`);
    for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k]?.isTexture) T(m[k], own); for (const u of Object.values({ ...m.uniforms, ...(m.userData?.uniforms || {}) })) if (u?.value?.isTexture) T(u.value, own); }
    if (o._matricesTexture) T(o._matricesTexture, own); });
  for (const e of Object.values(tex)) e.big = e.big.sort((a, b2) => b2[3] - a[3]).slice(0, 4);
  return { geo, tex, arrs: arrs.sort((a, b2) => b2[3] - a[3]).slice(0, 40), info: G.ctx.renderer.info.memory, mem: performance.memory?.usedJSHeapSize };
});
const mb = (x) => +(x / 1048576).toFixed(1);
console.log('heap at ready', mb(h0.usedSize), 'backing', mb(h0.backingStorageSize || 0), '| after ride', mb(h1.usedSize), 'backing', mb(h1.backingStorageSize || 0), 'embedder', mb(h1.embedderHeapUsedSize || 0), 'usedJSHeapSize', mb(r.mem), r.info);
let gt = 0, tt = 0, tj = 0;
for (const [k, v] of Object.entries(r.geo).sort((a, c) => (c[1].attr + c[1].index + c[1].inst) - (a[1].attr + a[1].index + a[1].inst))) { const s = v.attr + v.index + v.inst; gt += s; if (s > 1e6) console.log('geo', k.padEnd(24), mb(s), 'attr', mb(v.attr), 'idx', mb(v.index), 'inst', mb(v.inst)); }
for (const [k, v] of Object.entries(r.tex).sort((a, c) => c[1].gpu - a[1].gpu)) { tt += v.gpu; tj += v.js; if (v.gpu > 1e6) console.log('tex', k.padEnd(24), v.n, 'gpu', mb(v.gpu), 'js', mb(v.js), JSON.stringify(v.big)); }
console.log('totals: geometry', mb(gt), 'textures gpu', mb(tt), 'texture js', mb(tj));
for (const a of r.arrs.slice(0, 25)) console.log('  ', a[0], a[1], a[2], mb(a[3]));
fs.writeFileSync(process.argv[3] || 'mem.json', JSON.stringify({ h0, h1, ...r }));
if (process.argv[4]) { // heap snapshot
  const f = fs.createWriteStream(process.argv[4]); cdp.on('HeapProfiler.addHeapSnapshotChunk', (e) => f.write(e.chunk)); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); await new Promise((r2) => f.end(r2));
}
await b.close();
