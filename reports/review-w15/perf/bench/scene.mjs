// What is in the scene: children, calls and triangles per child, per view
import { launch, open, go, VIEWS, PAGE } from './lib.mjs';
import fs from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:4300/?skipIntro&nohud';
const b = await launch();
const p = await open(b, url);
await p.waitForTimeout(9000);
await p.evaluate(PAGE);
const out = {};
for (const [n, v] of Object.entries(VIEWS)) {
  await go(p, v); await p.waitForTimeout(n === 'lake' ? 3000 : 2500);
  out[n] = await p.evaluate(async () => {
    await window.__B.freeze();
    window.__B.shadowMode = 'all'; const all = window.__B.count();
    window.__B.shadowMode = 'none'; const main = window.__B.count();
    window.__B.noRefl = true; const noRefl = window.__B.count(); window.__B.noRefl = false;
    const rows = window.__B.toggles().map((t) => { window.__B.shadowMode = 'none'; t.off(); const m = window.__B.count(); window.__B.shadowMode = 'all'; const s = window.__B.count(); t.on();
      return { name: t.name, calls: main.calls - m.calls, tris: main.tris - m.tris, shCalls: (all.calls - s.calls) - (main.calls - m.calls), shTris: (all.tris - s.tris) - (main.tris - m.tris) }; });
    return { all, main, noRefl, rows: rows.filter((x) => x.calls || x.shCalls).sort((a, c) => (c.tris + c.shTris) - (a.tris + a.shTris)) };
  });
  await p.evaluate(() => window.__B.thaw());
}
console.log(JSON.stringify(out));
await b.close();
