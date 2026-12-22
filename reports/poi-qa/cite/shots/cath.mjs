import { session } from './lib.mjs';
// Cathedral: centre (61,-911), ground ~525
await session('?skipIntro&spawn=125.2,-910.4,-1.421', async (h) => {
  console.log('fps', await h.fps(), 'timing');
  await h.shot('c01-dock-spawn', 'cathedrale dock spawn');
  // approach from the east along the esplanade
  await h.ride(['KeyW'], 4000, 'east-approach');
  await h.shot('c02-approach-east');
  await h.press('KeyC'); await h.shot('c03-approach-east-fp');
  await h.press('KeyC'); await h.wait(1500); await h.shot('c04-approach-east-cine');
  await h.press('KeyC');
  // approach from north (Cité-Devant) heading south
  await h.tp(80, -962, 3.14 + 0.45);
  await h.shot('c05-from-north');
  // west side / porch from the south-west
  await h.tp(52, -895, 0.4);
  await h.shot('c06-terrace-south');
  await h.tp(20, -915, 1.57);
  await h.shot('c07-west-porch');
  // aerials
  await h.cam([-40, 570, -850, 60, 540, -915]);
  await h.shot('c08-aerial-sw');
  await h.cam([60, 600, -780, 60, 535, -915]);
  await h.shot('c09-aerial-s');
  await h.cam([150, 590, -990, 60, 535, -912]);
  await h.shot('c10-aerial-ne');
  await h.cam([-30, 560, -960, 40, 540, -915]);
  await h.shot('c11-aerial-nw-porch');
  await h.cam([60, 700, -911, 60, 520, -912]);
  await h.shot('c12-topdown');
}, { tag: 'cath' });
