import { session } from './lib.mjs';
await session('?skipIntro&spawn=30,-945,2.4', async (h) => {
  const gy = (x, z) => h.eval(([x, z]) => window.__game.ctx.heightfield.getHeight(x, z), [x, z]);
  for (const [x, z] of [[20,-915],[30,-945],[40,-935],[52,-940],[58,-920],[70,-895],[110,-900],[150,-920],[130,-950],[95,-962],[62,-960]]) console.log('h', x, z, (await gy(x, z)).toFixed(1));
  // west front / porch, eye height
  await h.cam([30, (await gy(30,-945)) + 3, -945, 55, 535, -915]);
  await h.shot('c13-west-front');
  // south portal side
  await h.cam([70, (await gy(70,-890)) + 2.2, -890, 85, 532, -915]);
  await h.shot('c14-south-side');
  // east end (apse)
  await h.cam([150, (await gy(150,-915)) + 3, -915, 110, 534, -925]);
  await h.shot('c15-east-apse');
  // north side from Cite-Devant
  await h.cam([88, (await gy(88,-962)) + 2.2, -962, 70, 532, -930]);
  await h.shot('c16-north-side');
  // ride: west side climb from Rue Curtat side into Place de la Cathédrale
  await h.tp(58, -962, 3.14);
  await h.ride(['KeyW'], 5000, 'north-south-along-west');
  await h.shot('c17-ride-west-porch');
  await h.hold(['KeyW', 'KeyA'], 1200);
  await h.ride(['KeyW'], 2500, 'turn-east-south-side');
  await h.shot('c18-ride-after-turn');
  // terrace: ride toward the edge/view
  await h.tp(60, -900, -2.6);
  await h.ride(['KeyW'], 5000, 'terrace-to-edge');
  await h.shot('c19-terrace-edge');
  await h.press('KeyC');
  await h.shot('c20-terrace-edge-fp');
  await h.press('KeyC'); await h.press('KeyC');
  await h.ride(['KeyW', 'ShiftLeft'], 4000, 'push-edge');
  await h.shot('c21-terrace-push');
}, { tag: 'cath2' });
