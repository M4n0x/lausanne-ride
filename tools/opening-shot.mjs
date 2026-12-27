// The still picture under the loading screen (public/data/opening.webp): the first frame of the opening flight, taken from the live scene behind the start screen of a built page.
// Take it again when Ouchy or the lakefront has changed, else the town jumps when the live scene comes through.
//   node tools/opening-shot.mjs --url http://127.0.0.1:4173/ [--out public/data/opening.webp] [--kb 160]
import fs from 'node:fs';
import { chromium } from 'playwright';

const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const url = new URL(opt('url', 'http://127.0.0.1:4173/')), out = opt('out', 'public/data/opening.webp'), limit = 1000 * +opt('kb', 160);
url.search = '?start'; // (under automation the start screen is off unless asked for)
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 926 }, deviceScaleFactor: 1 });
  await page.goto(url.href);
  await page.waitForFunction(() => window.__game?.ctx?.state === 'warmup' && document.querySelector('.ld.is-ready'), null, { timeout: 120_000 });
  await page.waitForTimeout(6000); // the last trees and boats
  await page.addStyleTag({ content: '.ui-root { display: none !important }' });
  await page.waitForTimeout(1000);
  const png = (await page.screenshot()).toString('base64');
  // scaled and packed by the browser itself: the best quality that stays under the limit
  const { webp, quality, camera } = await page.evaluate(async ([data, most]) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob(), { resizeWidth: 1600, resizeHeight: 772, resizeQuality: 'high' });
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 772 }); canvas.getContext('2d').drawImage(image, 0, 0);
    let blob, q = 0.84; do { q -= 0.02; blob = await new Promise((done) => canvas.toBlob(done, 'image/webp', q)); } while (blob.size > most && q > 0.5);
    const bytes = new Uint8Array(await blob.arrayBuffer()); let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { webp: btoa(text), quality: +q.toFixed(2), camera: window.__game.ctx.camera.position.toArray().map(Math.round) };
  }, [png, limit]);
  fs.writeFileSync(out, Buffer.from(webp, 'base64'));
  console.log(`${out}: ${(fs.statSync(out).size / 1000).toFixed(0)} KB, quality ${quality}, camera ${camera}`);
} finally { await browser.close(); }
