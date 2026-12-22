import { session } from './lib.mjs';
await session('?skipIntro&spawn=dock:chateau', async (h) => {
  await h.shot('h01-dock-spawn');
  // approach from south along Cite-Devant
  await h.tp(131, -1096, 0.3);
  await h.ride(['KeyW'], 6000, 'from-south');
  await h.shot('h02-from-south');
  await h.press('KeyC'); await h.shot('h03-from-south-fp'); await h.press('KeyC'); await h.press('KeyC');
  // from north, Rue de la Barre heading south
  await h.tp(160, -1208, 3.3);
  await h.ride(['KeyW'], 5000, 'from-north');
  await h.shot('h04-from-north');
  // west side
  await h.tp(108, -1162, 1.57);
  await h.shot('h05-west-side');
  // aerials
  await h.cam([200, 590, -1100, 138, 535, -1175]);
  await h.shot('h06-aerial-se');
  await h.cam([75, 585, -1210, 138, 535, -1175]);
  await h.shot('h07-aerial-nw');
  await h.cam([140, 640, -1150, 138, 520, -1180]);
  await h.shot('h08-aerial-top');
  // tunnel + nord docks
  await h.tp(51.5, -1269.5, -1.406);
  await h.shot('h09-dock-tunnel');
  await h.tp(251.4, -1290.6, 1.75);
  await h.shot('h10-dock-nord');
  await h.cam([20, 540, -1240, 49, 512, -1274]);
  await h.shot('h11-dock-tunnel-aerial');
  await h.cam([230, 550, -1250, 252, 519, -1294]);
  await h.shot('h12-dock-nord-aerial');
}, { tag: 'chat' });
