import { session } from './lib.mjs';
await session('?skipIntro&spawn=60,-900,-2.6', async (h) => {
  // reproduce the terrace drop, then try to recover
  await h.ride(['KeyW'], 8000, 'repro-drop');
  await h.shot('c22-stuck-chase');
  await h.ride(['KeyS'], 4000, 'reverse');
  await h.ride(['KeyW','KeyA'], 3000, 'turnL');
  await h.ride(['KeyW','KeyD'], 3000, 'turnR');
  await h.shot('c23-after-recovery-tries');
  await h.press('KeyR'); await h.wait(2000);
  await h.shot('c24-after-R');
  // west porch viewed from the west
  await h.cam([44, 529, -936, 75, 533, -936]);
  await h.shot('c25-west-porch-cam');
  // terrace from the air, close, to see edge wall + railing
  await h.cam([20, 545, -860, 55, 522, -895]);
  await h.shot('c26-terrace-edge-aerial');
}, { tag: 'cath3' });
