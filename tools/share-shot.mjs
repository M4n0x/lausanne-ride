// The rider on the Grand-Pont under the cathedral, taken from the live scene of a built page: what a shared link shows (public/share.jpg, 1200 x 630, with
// the title set as on the start screen) and the picture of the page for phones (public/phone.webp, without text). Also draws the PNG icons from public/favicon.svg.
//   node tools/share-shot.mjs --url http://127.0.0.1:4173/ [--only share|phone|icons]
// Under 300 KB, or WhatsApp may leave the picture out. Apps keep a picture by its address: give a new one a new name (index.html, test/share.test.js).
import fs from 'node:fs';
import { chromium } from 'playwright';

const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const url = new URL(opt('url', 'http://127.0.0.1:4173/')), only = opt('only', null), want = (what) => !only || only === what;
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
  const at = await page.evaluate(() => { const g = window.__game, { x, y, z } = g.ctx.player.state; g.setCamera(x - 7.75, y + 1.2, z + 6.85, x, y, z); return [x, y, z]; });
  await page.keyboard.up('w');

  /** { file, type, width, height, fov, look: from the bike to what the camera looks at, html on top, most: bytes } */
  async function picture({ file, type, width, height, fov, look, html = '', most }) {
    await page.setViewportSize({ width, height });
    await page.evaluate(([p, d, f, text]) => {
      const g = window.__game, c = g.ctx.camera;
      g.setCamera(p[0] - 7.75, p[1] + 1.2, p[2] + 6.85, p[0] + d[0], p[1] + d[1], p[2] + d[2]);
      c.fov = f; c.updateProjectionMatrix();
      document.getElementById('share-text')?.remove();
      document.body.insertAdjacentHTML('beforeend', `<div id="share-text">${text}</div>`);
    }, [at, look, fov, html]);
    await page.waitForTimeout(1500);
    const png = (await page.screenshot()).toString('base64');
    // scaled and packed by the browser itself: the best quality that stays under the limit
    const { data, quality } = await page.evaluate(async ([shot, w, h, mime, max]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }); canvas.getContext('2d').drawImage(image, 0, 0);
      let q = 0.92, all; do { q -= 0.02; all = canvas.toDataURL(mime, q); } while (all.length * 0.75 > max && q > 0.5);
      return { data: all.split(',')[1], quality: +q.toFixed(2) };
    }, [png, width, height, type, most]);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`${file}: ${(fs.statSync(file).size / 1000).toFixed(0)} KB, quality ${quality}`);
  }
  if (want('share')) await picture({ file: 'public/share.jpg', type: 'image/jpeg', width: 1200, height: 630, fov: 32, look: [224.5, 55, -246], html: TEXT, most: 280_000 });
  if (want('phone')) await picture({ file: 'public/phone.webp', type: 'image/webp', width: 1080, height: 1080, fov: 44, look: [240, 62, -230], most: 170_000 });

  const icon = await browser.newPage();
  if (want('icons')) for (const [file, size] of [['public/favicon-96.png', 96], ['public/apple-touch-icon.png', 180]]) {
    await icon.setViewportSize({ width: size, height: size });
    await icon.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${fs.readFileSync('public/favicon.svg', 'utf8')}`);
    await icon.screenshot({ path: file });
  }
} finally { await browser.close(); }
