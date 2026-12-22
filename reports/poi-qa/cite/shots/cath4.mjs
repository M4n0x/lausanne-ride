import { session } from './lib.mjs';
// after R: can the rider get off the ledge?
await session('?skipIntro&spawn=60,-900,-2.6', async (h) => {
  await h.ride(['KeyW'], 8000, 'drop');
  await h.press('KeyR');
  await h.ride(['KeyW'], 3000, 'afterR-W');
  await h.press('KeyR');
  await h.ride(['KeyS'], 3000, 'afterR-S');
  await h.press('KeyR');
  await h.ride(['KeyW','KeyD'], 4000, 'afterR-WD');
  await h.press('KeyR');
  await h.ride(['KeyW','KeyA'], 4000, 'afterR-WA');
  console.log(await h.state());
}, { tag: 'cath4' });
