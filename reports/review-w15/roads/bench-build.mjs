// node bench-build.mjs <root A> <root B> [rounds]: buildRoads time of two checkouts, alternating in one process
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const [ra, rb, rounds = 10] = process.argv.slice(2), load = async (root) => {
  root = path.resolve(root);
  const imp = (p) => import(pathToFileURL(path.join(root, p)));
  const fs = await import('node:fs'), zlib = await import('node:zlib');
  const J = (f) => JSON.parse(fs.readFileSync(path.join(root, 'public/data/roads', f)));
  const gz = (f) => { const b = zlib.gunzipSync(fs.readFileSync(path.join(root, 'public/data/roads', f))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const { Heightfield } = await imp('src/core/heightfield.js'), B = await imp('src/world/roads/build.js');
  const a = { roads: J('roads.json'), render: J('render.json'), bridges: J('bridges.json'), busStops: J('busstops.json'), markings: JSON.parse(new TextDecoder().decode(gz('markings.json.gz'))) };
  const ab = gz('areas.bin.gz'), hf = await Heightfield.load();
  return async () => { const t = performance.now(); await B.buildRoads({ ...a, areaData: B.decodeAreas(ab), hf }); return performance.now() - t; };
};
const A = await load(ra), B = await load(rb), T = [[], []];
for (let i = 0; i < +rounds; i++) { if (i & 1) { T[1].push(await B()); T[0].push(await A()); } else { T[0].push(await A()); T[1].push(await B()); } }
const st = (t) => { const f = t[0], s = t.slice(2).sort((p, q) => p - q); return `first ${f.toFixed(0)}  min ${s[0].toFixed(0)}  median ${s[s.length >> 1].toFixed(0)} ms`; };
console.log('A', st(T[0])); console.log('B', st(T[1]));
