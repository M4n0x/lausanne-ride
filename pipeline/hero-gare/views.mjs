// Camera views for the Gare hero → reports/hero-gare/views.json (tools/shot.mjs --views). Local frame → world.
import fs from 'node:fs';
import { Heightfield } from '../../src/core/heightfield.js';
const hf = await Heightfield.load();
const D = JSON.parse(fs.readFileSync(new URL('../../public/data/hero-gare/gare.json', import.meta.url)));
const c = Math.cos(D.frame.theta), s = Math.sin(D.frame.theta);
const W = (u, v) => [D.frame.ox + u * c - v * s, D.frame.oz + u * s + v * c];
const G = 447.4;
const view = (name, eye, tgt, fov = 50, { ground = true } = {}) => {
  const [ex, ez] = W(eye[0], eye[2]), [tx, tz] = W(tgt[0], tgt[2]);
  if (ground && eye[1] < G + 3) { const dy = hf.getHeight(ex, ez) + 1.7 - eye[1]; eye = [eye[0], eye[1] + dy, eye[2]]; }
  return { name, cam: [+ex.toFixed(2), +eye[1].toFixed(2), +ez.toFixed(2), +tx.toFixed(2), +tgt[1].toFixed(2), +tz.toFixed(2)], wait: 2500,
    eval: `(()=>{const c=window.__game.ctx.camera;c.fov=${fov};c.updateProjectionMatrix();const p=window.__game.ctx.player;if(p)p.object3D.visible=false;})()` };
};
const refs = JSON.parse(fs.readFileSync(new URL('../../reports/realism/ref-views-fov.json', import.meta.url))).filter((v) => v.name.startsWith('gare-'));
const st = D.station, uc = (st.hall.u0 + st.hall.u1) / 2;
const views = [
  ...refs,
  view('front-hall', [uc, G + 1.7, st.hall.vN - 42], [uc, G + 12, st.hall.vN], 62),
  view('oblique-east', [st.eastPav.u1 + 22, G + 1.7, st.wing.vN - 30], [st.hall.u1, G + 9, st.wing.vN], 60),
  view('oblique-west', [st.westPav.u0 - 25, G + 1.7, st.wing.vN - 22], [st.hall.u0, G + 9, st.wing.vN], 60),
  view('close-hall', [uc - 8, G + 1.7, st.hall.vN - 14], [uc, G + 7, st.hall.vN], 70),
  view('aerial', [uc - 120, G + 140, -170], [uc, G + 5, 30], 45),
  view('platform-hall', [60, 449.4, 60.4 - 3.0], [140, 452, 60.4 + 2], 65, { ground: false }),
  view('hall-west', [-55, 449.5, 28], [20, 456, 58], 55),
  view('platform-1', [150, 449.4, 27.5], [60, 451, 24.5], 60, { ground: false }),
];
fs.writeFileSync(new URL('../../reports/hero-gare/views.json', import.meta.url), JSON.stringify(views, null, 1));
console.log(views.map((v) => v.name).join(' '));
