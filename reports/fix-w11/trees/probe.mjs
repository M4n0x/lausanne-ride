// Which trees are in front of the camera in a view from /tmp/w11.json: node probe.mjs name [name...]
import fs from 'node:fs';
import { chromium } from 'playwright';
const views = JSON.parse(fs.readFileSync('/tmp/w11.json'));
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto('http://127.0.0.1:4308/?skipIntro&nohud');
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
for (const name of process.argv.slice(2)) {
  const v = views.find((x) => x.name === name);
  await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
  await page.waitForTimeout(1500);
  await page.evaluate(v.eval);
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const c = window.__game.ctx, cam = c.camera, dir = cam.getWorldDirection(cam.position.clone());
    const buf = await (await fetch('/data/trees/trees.bin.gz')).arrayBuffer();
    let data = new Uint8Array(buf);
    if (data[0] === 31) data = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const dv = new DataView(data.buffer), out = [];
    for (let i = 0; i < dv.getUint32(4, true); i++) {
      const o = 8 + i * 11, x = dv.getInt16(o, true) / 10, z = dv.getInt16(o + 2, true) / 10, dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz);
      if (d < 45 && (dx * dir.x + dz * dir.z) / d > 0.6) out.push([+d.toFixed(0), x, z, data[o + 4] / 4, data[o + 5] / 10, data[o + 6] & 15, (data[o + 6] >> 4) & 3, +(c.heightfield.getHeight(x, z) - cam.position.y).toFixed(1), +(((dx * -dir.z + dz * dir.x) / d)).toFixed(2)]);
    }
    return { cam: cam.position.toArray().map((n) => +n.toFixed(1)), trees: out.sort((a, b) => a[0] - b[0]).slice(0, 8) };
  });
  console.log(name, JSON.stringify(r));
  await page.evaluate(() => { window.__game.ctx.scene.getObjectByName('layer:trees').visible = false; });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `/tmp/notrees-${name}.png` });
  await page.evaluate(() => { window.__game.ctx.scene.getObjectByName('layer:trees').visible = true; });
}
await browser.close();
