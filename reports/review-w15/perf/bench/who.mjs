import { launch, open, go, VIEWS } from './lib.mjs';
const b = await launch(); const p = await open(b, 'http://127.0.0.1:4300/?skipIntro&nohud', { w: 640, h: 400 });
await p.waitForTimeout(7000);
await p.evaluate(() => { const S = window.__game.ctx.player; S.inputOverride = { throttle: 0.9, steer: 0.1, brake: 0 }; });
for (const n of ['gare', 'flon', 'ouchy']) { await go(p, VIEWS[n]); await p.waitForTimeout(1500);
  console.log(n, await p.evaluate(async () => { const s = window.__game.ctx.scene; const snap = () => { const m = new Map(); s.traverse((o) => { if (o.geometry) for (const k in o.geometry.attributes) { const a = o.geometry.attributes[k]; const q = a.data || a; m.set(q, [o.name + '.' + k, q.version, q.array.length, q.array.byteLength, q.updateRanges?.length]); } if (o.instanceMatrix) m.set(o.instanceMatrix, [o.name + '.IM', o.instanceMatrix.version, o.instanceMatrix.array.length, o.instanceMatrix.array.byteLength]); }); return m; };
    const a = snap(), f0 = window.__game.frames; await new Promise((r) => setTimeout(r, 2000)); const c = snap(), f = window.__game.frames - f0; const out = [];
    for (const [q, v] of c) { const o = a.get(q); if (o && o[1] !== v[1] && v[3] > 1e5) out.push(`${v[0]} len ${v[2]} ${(v[3] / 1e6).toFixed(2)} MB  ${v[1] - o[1]} updates / ${f} frames ranges ${v[4]}`); } return out; })); }
await b.close();
