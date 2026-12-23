// Views reproducing the visual-QA findings of the buildings owner (reports/visual-qa/w9/by-owner.json):
// node reports/facades/qa-views.mjs [ids,...] > views.json ; then tools/shot.mjs --views
import fs from 'node:fs';
const all = JSON.parse(fs.readFileSync('reports/visual-qa/w9/by-owner.json', 'utf8')).buildings;
const want = process.argv[2] ? new Set(process.argv[2].split(',')) : null;
const views = [{ name: '_warm', teleport: [-56, -838, -0.6], wait: 5000 }];
for (const f of all) {
  if (want && !want.has(f.id)) continue;
  const m = /-(chase|right|left|first)\.png$/.exec(f.image);
  const mode = m ? m[1] : 'chase';
  if (/closeups\/(cu\d+)/.test(f.image)) {
    const zone = f.zone, cu = /closeups\/([^.]+)\.png/.exec(f.image)[1];
    const vf = [`reports/visual-qa/w9/${zone}/views-closeups.json`, `reports/visual-qa/w9/${zone}/custom-views.json`].find((p) => fs.existsSync(p));
    const cv = vf && JSON.parse(fs.readFileSync(vf, 'utf8')).find((v) => v.name === cu || cu.startsWith(v.name));
    if (cv) { views.push({ ...cv, name: f.id, wait: 3500 }); continue; }
  }
  if (mode === 'chase' || mode === 'first') {
    views.push({ name: f.id, teleport: [f.x, f.z, f.heading], eval: `window.__game.ctx.player.cameraRig.setMode('${mode}')`, wait: 4000 });
  } else {
    const h = f.heading + (mode === 'right' ? Math.PI / 2 : -Math.PI / 2);
    const dx = Math.sin(h), dz = -Math.cos(h);
    views.push({ name: f.id, teleport: [f.x, f.z, f.heading], wait: 2500,
      eval: `(()=>{const g=window.__game;const y=g.ctx.heightfield.getHeight(${f.x},${f.z})+1.6;g.setCamera(${f.x},y,${f.z},${(f.x + dx * 10).toFixed(2)},y,${(f.z + dz * 10).toFixed(2)});})()` });
  }
}
console.log(JSON.stringify(views, null, 1));
