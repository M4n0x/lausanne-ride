#!/usr/bin/env node
// Finds holes in the city: places where one sees through the ground, a wall or a road into nothing. Rides every street and path
// with the camera at a rider's head, forwards and backwards, with the sky painted magenta: a magenta pixel below the horizon is
// a hole. (w15: beside tunnel mouths the ground was cut wider than the road that covers it.)
//
//   node tools/hole-scan.mjs --url http://127.0.0.1:5173/ --out <dir> [--step 12] [--part 1/3] [--keep 24] [--box x0,z0,x1,z1]
//   node tools/hole-scan.mjs --url … --out <dir> --views views.json     (cameras [{ name, cam: [x,y,z,tx,ty,tz] }] instead)
//
//   node tools/hole-scan.mjs --inside …     looks for openings in walls instead, to the sides as well: pixels where the game shows
//                                           something 2.5 m or more behind the back of a wall that is drawn from its front only.
//                                           (w17: a slit in the cathedral's front, invisible to the sky test: it showed the next square.)
//
// --step: metres between two stops; --part i/n: every n-th stop (run n of them side by side); --keep: pictures of the worst places.
// Writes holes.json ([{ x, y, z, tx, ty, tz, way, pixels, at }]; at: where the hole is, [x, z]) and the pictures; prints the worst.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { Heightfield } from '../src/core/heightfield.js';

const opt = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? def : process.argv[i + 1]; };
const url = opt('url'), out = opt('out');
if (!url || !out) { console.error('need --url and --out'); process.exit(2); }
const step = Number(opt('step', 12)), keep = Number(opt('keep', 24)), [part, parts] = opt('part', '1/1').split('/').map(Number);
const inside = process.argv.includes('--inside');
const only = opt('box') ? opt('box').split(',').map(Number) : null;
fs.mkdirSync(out, { recursive: true });

const hf = await Heightfield.load(), views = [];
/** Where a line of sight reaches the level of the ground: [x, z]. */
const meets = ([x, y, z], dx, dy, dz) => {
  const under = (t) => y + dy * t <= hf.getHeight(x + dx * t, z + dz * t);
  let t = 0;
  while (t < 60 && under(t)) t += 0.1; // the camera is in a tunnel: out of it first
  while (t < 200 && !under(t)) t += 0.1;
  return [+(x + dx * t).toFixed(1), +(z + dz * t).toFixed(1)];
};
if (opt('views')) {
  for (const v of JSON.parse(fs.readFileSync(opt('views'), 'utf8'))) if (v.cam) views.push({ way: v.name, cam: v.cam });
} else {
  const { ways } = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url)));
  const seen = new Set();
  for (const w of ways) {
    if (w.indoor || w.area || (w.tunnel && !w.ys) || ['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind)) continue;
    let next = step / 3, s = 0;
    for (let k = 0; k + 3 < w.pts.length; k += 2) {
      const [ax, az, bx, bz] = w.pts.slice(k, k + 4), L = Math.hypot(bx - ax, bz - az);
      for (; next < s + L; next += step) {
        const t = (next - s) / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t, cell = `${Math.round(x / 5)},${Math.round(z / 5)},${w.ys ? w.id : ''}`;
        if (seen.has(cell) || Math.abs(x) > 1230 || Math.abs(z) > 1480 || (only && (x < only[0] || x > only[2] || z < only[1] || z > only[3]))) continue;
        seen.add(cell);
        const y = (w.ys ? w.ys[k / 2] + (w.ys[k / 2 + 1] - w.ys[k / 2]) * t : hf.getHeight(x, z)) + 1.8, ux = (bx - ax) / L, uz = (bz - az) / L;
        for (const d of [1, -1]) views.push({ way: w.id, cam: [x, y, z, x + ux * d * 8, y - 2, z + uz * d * 8] });
        if (inside) for (const d of [1, -1]) views.push({ way: w.id, cam: [x, y, z, x - uz * d * 8, y + 2, z + ux * d * 8] });
      }
      s += L;
    }
  }
}
const mine = views.filter((_, i) => (i >> (inside ? 2 : 1)) % parts === part - 1);
console.log(`${mine.length} of ${views.length} views`);

const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 320, height: 180 }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'log' && / meshes: /.test(m.text())) console.log(m.text()); });
await page.goto(`${url}?skipIntro&nohud`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000 });
await page.waitForTimeout(6500); // the lawn mask and the ground's textures
await page.evaluate((inside) => {
  const { ctx } = window.__game, { THREE, scene, renderer, camera } = ctx, magenta = new THREE.Color(1, 0, 1), BACKS = 29;
  if (inside) {
    // the backs of those walls, on a layer of their own (the camera does not see it)
    const back = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }), todo = [];
    for (const l of scene.children) if (/^layer:(buildings|heroes|hero-|landmarks|walls)/.test(l.name)) l.traverse((o) => {
      if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && !Array.isArray(o.material) && o.material.side === THREE.FrontSide && !o.material.transparent) todo.push(o);
    });
    for (const o of todo) { const m = new THREE.Mesh(o.geometry, back); m.frustumCulled = o.frustumCulled; m.layers.set(BACKS); o.add(m); }
    console.log(`${todo.length} meshes: ${[...new Set(todo.map((o) => o.name.replace(/[-\d,.]+/g, '#')))].join(' ')}`);
  } else {
    for (const l of scene.children) if (/^layer:(sky|clouds)/.test(l.name)) l.traverse((o) => { if (o.isMesh || o.isPoints) { o.visible = false; Object.defineProperty(o, 'visible', { get: () => false, set() {} }); } });
    scene.background = magenta;
  }
  const W = 320, H = 180, target = () => new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) });
  const rt = target(), backs = target(), out = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), v = new THREE.Vector3();
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), reversed = renderer.state.buffers.depth.getReversed(), far = reversed ? '0.' : '1.';
  const diff = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, uniforms: { a: { value: rt.depthTexture }, b: { value: backs.depthTexture }, inv: { value: new THREE.Matrix4() } },
    vertexShader: 'varying vec2 c; void main() { c = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D a, b; uniform mat4 inv; varying vec2 c;
      float dist(float d) { if (d == ${far}) return 1e6; vec4 p = inv * vec4(c * 2. - 1., ${reversed ? 'd' : 'd * 2. - 1.'}, 1.); return length(p.xyz / p.w); }
      void main() { float s = dist(texture2D(a, c).r), w = dist(texture2D(b, c).r); gl_FragColor = w < 1e5 && s - w > 2.5 ? vec4(1., 0., 1., 1.) : vec4(0., 0., 0., 1.); }`,
  }));
  diff.frustumCulled = false;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  window.__holes = async (cam) => {
    window.__game.setCamera(...cam);
    await frame(); await frame();
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera);
    if (inside) {
      const mask = camera.layers.mask, bg = scene.background, auto = renderer.shadowMap.autoUpdate;
      camera.layers.set(BACKS); scene.background = null; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(backs); renderer.clear(); renderer.render(scene, camera);
      camera.layers.mask = mask; scene.background = bg; renderer.shadowMap.autoUpdate = auto;
      diff.material.uniforms.inv.value.copy(camera.projectionMatrixInverse);
      renderer.setRenderTarget(out); renderer.render(diff, flat);
    }
    await renderer.readRenderTargetPixelsAsync(inside ? out : rt, 0, 0, W, H, px);
    renderer.setRenderTarget(was);
    const marks = inside ? document.querySelector('#marks')?.getContext('2d') : null; // over the pictures
    marks?.clearRect(0, 0, W, H);
    let n = 0, si = 0, sj = 0;
    for (let j = 0; j < H; j++) {
      if (!inside && v.set(0, (2 * (j + 0.5)) / H - 1, 0.5).unproject(camera).sub(camera.position).normalize().y > -0.03) break; // the horizon (no roll)
      for (let i = j * W * 4, e = i + W * 4; i < e; i += 4) if (px[i] > 250 && px[i + 1] < 5 && px[i + 2] > 250) { n++; si += (i / 4) % W; sj += j; marks?.fillRect((i / 4) % W, H - 1 - j, 1, 1); }
    }
    if (!n) return [0];
    v.set((2 * (si / n + 0.5)) / W - 1, (2 * (sj / n + 0.5)) / H - 1, 0.5).unproject(camera).sub(camera.position).normalize();
    return [n, v.x, v.y, v.z]; // the line of sight through the middle of it
  };
}, inside);
const holes = [];
const t0 = Date.now();
for (let i = 0; i < mine.length; i += 50) {
  const batch = mine.slice(i, i + 50);
  const n = await page.evaluate(async (cams) => { const r = []; for (const c of cams) r.push(await window.__holes(c)); return r; }, batch.map((v) => v.cam));
  n.forEach(([pixels, dx, dy, dz], k) => { if (pixels > 2) { const [x, y, z, tx, ty, tz] = batch[k].cam.map((q) => +q.toFixed(2)); holes.push({ x, y, z, tx, ty, tz, way: batch[k].way, pixels, at: meets(batch[k].cam, dx, dy, dz) }); } });
}
holes.sort((a, b) => b.pixels - a.pixels);
fs.writeFileSync(path.join(out, `holes${parts > 1 ? `-${part}` : ''}.json`), JSON.stringify(holes, null, 0));
console.log(`${holes.length} views with holes in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await page.setViewportSize({ width: 960, height: 540 });
if (inside) await page.evaluate(() => {
  const c = Object.assign(document.createElement('canvas'), { id: 'marks', width: 320, height: 180, style: 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99;image-rendering:pixelated;pointer-events:none' });
  document.body.append(c); c.getContext('2d').fillStyle = '#f0f';
});
const shown = [];
for (const h of holes) {
  if (shown.length >= keep) break;
  if (shown.some((s) => Math.hypot(s.x - h.x, s.z - h.z) < 10)) continue;
  shown.push(h);
  await page.evaluate((c) => window.__holes(c), [h.x, h.y, h.z, h.tx, h.ty, h.tz]);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, `${part}-${String(shown.length).padStart(2, '0')}_${h.way}.png`) });
  console.log(`  ${h.pixels} px  way ${h.way}  at (${h.at.join(', ')})  from (${h.x}, ${h.y}, ${h.z}) looking at (${h.tx}, ${h.ty}, ${h.tz})`);
}
await browser.close();
