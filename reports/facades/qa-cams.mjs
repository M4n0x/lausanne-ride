// Static cameras (?cam=) reproducing the buildings visual-QA findings (reports/visual-qa/w9/by-owner.json).
// node reports/facades/qa-cams.mjs [ids] -> lines "id x,y,z,tx,ty,tz" (chase ≈ 5.5 m behind / 2.3 m up; left/right = side look)
import fs from 'node:fs';
import { Heightfield } from '../../src/core/heightfield.js';
const hf = await Heightfield.load();
const all = Object.values(JSON.parse(fs.readFileSync(`reports/visual-qa/${process.env.QA_W || 'w9'}/by-owner.json`, 'utf8'))).flat();
const want = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
for (const f of all) {
  if (want && !want.has(f.id)) continue;
  if (/closeups|custom/.test(f.image)) {
    const zone = f.zone, cu = /\/([^/]+)\.png$/.exec(f.image)[1];
    const vf = [`reports/visual-qa/${process.env.QA_W || 'w9'}/${zone}/views-closeups.json`, `reports/visual-qa/${process.env.QA_W || 'w9'}/${zone}/custom-views.json`].find((p) => fs.existsSync(p));
    const cv = vf && JSON.parse(fs.readFileSync(vf, 'utf8')).find((v) => v.name === cu || cu.startsWith(v.name));
    if (cv?.cam) { console.log(f.id, cv.cam.join(',')); continue; }
  }
  if (f.x == null) continue;
  const mode = (/-(chase|right|left|first)\.png$/.exec(f.image) || [0, 'chase'])[1];
  const y = hf.getHeight(f.x, f.z);
  let h = f.heading, c;
  const d = (a) => [Math.sin(a), -Math.cos(a)];
  if (mode === 'right' || mode === 'left') {
    h += mode === 'right' ? Math.PI / 2 : -Math.PI / 2;
    const [dx, dz] = d(h);
    c = [f.x, y + 1.6, f.z, f.x + dx * 10, y + 1.6, f.z + dz * 10];
  } else {
    const [dx, dz] = d(h);
    const back = mode === 'first' ? 0 : 5.5, up = mode === 'first' ? 1.6 : 2.3;
    c = [f.x - dx * back, y + up, f.z - dz * back, f.x + dx * 8, y + 1.2, f.z + dz * 8];
  }
  console.log(f.id, c.map((v) => v.toFixed(1)).join(','));
}
