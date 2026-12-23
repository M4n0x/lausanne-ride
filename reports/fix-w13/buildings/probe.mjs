// probe.mjs x,z x,z ... : vertical ray hits (object name, y) at each point (layers sky,terrain,buildings), port 4303
import { chromium } from 'playwright';
const pts = process.argv.slice(2).map((s) => s.split(',').map(Number));
const b = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto('http://127.0.0.1:4303/?skipIntro&nohud&layers=sky,terrain,buildings');
await p.waitForFunction(() => window.__game?.ready === true, null, { timeout: 240000 });
for (const [x, z] of pts) {
  await p.evaluate(([x, z]) => window.__game.teleport(x, z, 0), [x, z]);
  await p.waitForTimeout(2500);
  const r = await p.evaluate(([x, z]) => {
    const ctx = window.__game.ctx, T = ctx.THREE;
    const rc = new T.Raycaster(new T.Vector3(x, 900, z), new T.Vector3(0, -1, 0));
    return rc.intersectObjects(ctx.scene.children, true).filter((i) => i.object.visible && i.face)
      .map((i) => `${i.object.name || i.object.type}@${i.point.y.toFixed(2)} n${i.face.normal.y.toFixed(2)}`).slice(0, 8);
  }, [x, z]);
  console.log(x, z, r.join(' | '));
}
await b.close();
