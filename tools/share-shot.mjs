// What a shared link shows (public/share.jpg, 1200 x 630): the rider on the Grand-Pont under the cathedral, taken from the live scene of a built page, with
// the title set as on the start screen. Also draws the PNG icons from public/favicon.svg.
//   node tools/share-shot.mjs --url http://127.0.0.1:4173/ [--out public/share.jpg] [--kb 280]
// Under 300 KB, or WhatsApp may leave the picture out. Apps keep a picture by its address: give a new one a new name (index.html, test/share.test.js).
import fs from 'node:fs';
import { chromium } from 'playwright';

const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const url = new URL(opt('url', 'http://127.0.0.1:4173/')), out = opt('out', 'public/share.jpg'), limit = 1000 * +opt('kb', 280);
url.search = '?skipIntro&nohud&fixedres';
const TEXT = `<div style="position:fixed;inset:0;z-index:99;padding:44px 54px;color:var(--ui-paper);background:radial-gradient(ellipse 780px 400px at 200px 130px,rgba(11,26,48,.66),rgba(11,26,48,.42) 50%,transparent)" class="ui-root">
  <span style="display:inline-block;background:var(--ui-red);font-size:32px;line-height:1;padding:.4em .66em .44em">Ça monte</span>
  <div style="font-size:92px;line-height:1;letter-spacing:-.04em;margin:16px 0 0 -5px">Lausanne Ride</div>
  <div style="font-size:31px;line-height:1.2;letter-spacing:-.01em;margin-top:10px">Lausanne à vélo, dans votre navigateur</div>
</div>`;
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  await page.goto(url.href);
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 120_000 });
  await page.evaluate(() => {
    const g = window.__game;
    g.ctx.scene.getObjectByName('layer:traffic').visible = false; // no car between us and the bike
    g.teleport(-187.5, -689.7, -0.58);
    g.ctx.player.cameraRig.setMode('chase'); // (in the first person the rider has no head)
  });
  await page.waitForTimeout(4000); // the last trees
  await page.keyboard.down('w'); await page.waitForTimeout(1500); // sitting on the bike, a foot on the pedal
  await page.evaluate((html) => {
    const g = window.__game, { x, y, z } = g.ctx.player.state, c = g.ctx.camera;
    g.setCamera(x - 7.75, y + 1.2, z + 6.85, x + 224.5, y + 55, z - 246);
    c.fov = 32; c.updateProjectionMatrix();
    document.body.insertAdjacentHTML('beforeend', html);
  }, TEXT);
  await page.keyboard.up('w'); await page.waitForTimeout(1500);
  const png = (await page.screenshot()).toString('base64');
  const { jpg, quality } = await page.evaluate(async ([data, most]) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob(), { resizeWidth: 1200, resizeHeight: 630, resizeQuality: 'high' });
    const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 }); canvas.getContext('2d').drawImage(image, 0, 0);
    let q = 0.92, all; do { q -= 0.02; all = canvas.toDataURL('image/jpeg', q); } while (all.length * 0.75 > most && q > 0.5);
    return { jpg: all.split(',')[1], quality: +q.toFixed(2) };
  }, [png, limit]);
  fs.writeFileSync(out, Buffer.from(jpg, 'base64'));
  console.log(`${out}: ${(fs.statSync(out).size / 1000).toFixed(0)} KB, quality ${quality}`);

  const icon = await browser.newPage();
  for (const [file, size] of [['public/favicon-96.png', 96], ['public/apple-touch-icon.png', 180]]) {
    await icon.setViewportSize({ width: size, height: size });
    await icon.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${fs.readFileSync('public/favicon.svg', 'utf8')}`);
    await icon.screenshot({ path: file });
  }
} finally { await browser.close(); }
