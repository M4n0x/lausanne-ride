// Feet-vs-rendered-surface probe: for every person near a spot, raycast the rendered scene straight down (people
// meshes excluded) and compare with the crowd's feet height. Reports floaters (> +0.25 m) and sinkers (< -0.2 m).
//   node reports/people/groundprobe.mjs x,z[,name] ...
import { chromium } from 'playwright';
const spots = process.argv.slice(2).map((s) => s.split(','));
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
await page.goto('http://127.0.0.1:5284/?skipIntro');
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
for (const [x, z, name] of spots) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 30, h + 25, z + 30, x, h, z); }, [+x, +z]);
      await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 }); await page.waitForTimeout(9000);
      const r = await page.evaluate(async ([x, z]) => {
        const THREE = await import('/node_modules/three/build/three.module.js');
        const g = window.__game.ctx, c = g.layers.people.crowd;
        const targets = [];
        g.scene.traverse((o) => { if ((o.isMesh || o.isInstancedMesh) && o.visible && !/people/i.test(o.name + (o.parent?.name || '')) && !o.material?.userData?.people) targets.push(o); });
        const rc = new THREE.Raycaster(); rc.far = 12;
        const out = { n: 0, float: [], sink: [], worst: 0 };
        for (let i = 0; i < c.n; i++) {
          if (!c.active[i] || Math.hypot(c.x[i] - x, c.z[i] - z) > 50 || c.mode[i] === 3) continue;
          rc.set(new THREE.Vector3(c.x[i], c.y[i] + 1.0, c.z[i]), new THREE.Vector3(0, -1, 0));
          const hit = rc.intersectObjects(targets, false).find((h) => /terrain|roads|bridge|deck|struct|stair|hero|quay/i.test(h.object.name + ' ' + (h.object.parent?.name || '')));
          out.cand = (out.cand || 0) + 1; if (!hit) continue;
          out.n++;
          const d = c.y[i] - hit.point.y;
          if (d > 0.25) out.float.push([Math.round(c.x[i]), Math.round(c.z[i]), +d.toFixed(2), hit.object.name || hit.object.parent?.name]);
          if (d < -0.2) out.sink.push([Math.round(c.x[i]), Math.round(c.z[i]), +d.toFixed(2), hit.object.name || hit.object.parent?.name]);
        }
        out.float = out.float.slice(0, 6); out.sink = out.sink.slice(0, 6);
        return out;
      }, [+x, +z]);
      console.log(name || `${x},${z}`, JSON.stringify(r));
      break;
    } catch (e) { console.log(name, 'retry', e.message.slice(0, 100)); await page.waitForTimeout(8000); }
  }
}
await browser.close();
