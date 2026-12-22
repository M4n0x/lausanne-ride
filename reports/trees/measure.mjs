// Tree-only draw calls / triangles / frame cost (shadow pass included). Needs the dev server on 5211.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-angle=metal', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
await page.goto('http://127.0.0.1:5211/?layers=sky,terrain,roads,trees&cam=0,700,1500,0,450,-500');
await page.waitForFunction(() => window.__game?.ready && window.__game.ctx.layers.trees.textured, null, { timeout: 60000 });
const cams = { street: [-466, 397, 516, -455, 398, 480], quay: [-440, 382, 880, -500, 378, 830], montbenon: [-400, 495, -520, -520, 478, -640],
  cathedral: [340, 640, -700, 60, 500, -960], lake: [-500, 620, 1350, -450, 400, 650], forest: [700, 560, -1050, 850, 540, -1200] };
for (const [name, cam] of Object.entries(cams)) {
  const r = await page.evaluate((cam) => {
    const g = window.__game; g.setCamera(...cam);
    const c = g.ctx, root = c.scene.getObjectByName('layer:trees'), gl = c.renderer.getContext(), px = new Uint8Array(4);
    c.layers.trees.update(0, c);
    const frame = () => { c.renderer.shadowMap.needsUpdate = true; c.renderer.render(c.scene, c.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const info = () => { frame(); const i = c.renderer.info.render; return [i.calls, i.triangles]; };
    const time = () => { for (let k = 0; k < 5; k++) frame(); const t = performance.now(); for (let k = 0; k < 40; k++) frame(); return (performance.now() - t) / 40; };
    const a = info(), ta = time(); root.visible = false; const b = info(), tb = time(); root.visible = true;
    return { calls: a[0] - b[0], tris: a[1] - b[1], ms: +(ta - tb).toFixed(2) };
  }, cam);
  console.log(name, JSON.stringify(r));
}
console.log(errors.slice(0, 5));
await browser.close();
