// Tree-only draw calls / triangles (incl. shadow pass) per camera. Needs the dev server on 5211.
import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://127.0.0.1:5211/?layers=sky,terrain,trees&cam=0,700,1500,0,450,-500');
await page.waitForFunction(() => window.__game?.ready);
const cams = { cathedral: [340, 575, -820, 90, 495, -930], ouchyGround: [-440, 382, 880, -500, 378, 830], ouchy: [-620, 440, 930, -450, 378, 800],
  lake: [-300, 900, 1900, 0, 430, -400], overhead: [0, 2000, 100, 0, 400, 0], forest: [900, 470, 600, 700, 420, 400] };
for (const [name, cam] of Object.entries(cams)) {
  const r = await page.evaluate((cam) => {
    const g = window.__game; g.setCamera(...cam);
    const c = g.ctx, root = c.scene.getObjectByName('layer:trees');
    c.layers.trees.update(0, c);
    const f = () => { c.renderer.render(c.scene, c.camera); const i = c.renderer.info.render; return [i.calls, i.triangles]; };
    const a = f(); root.visible = false; const b = f(); root.visible = true;
    return { calls: a[0] - b[0], tris: a[1] - b[1], inst: root.children.reduce((s, m) => s + m.count, 0) };
  }, cam);
  console.log(name, JSON.stringify(r));
}
await browser.close();
