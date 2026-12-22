import { session } from './lib.mjs';
await session('?skipIntro&spawn=dock:tunnel', async (h) => {
  await h.ride(['KeyW'], 4000, 'tunnel-dock-W');
  await h.shot('h13-tunnel-W');
  await h.tp(251.4, -1290.6, 1.75);
  await h.ride(['KeyW'], 4000, 'nord-dock-W');
  await h.tp(157, -1134.9, -1.27);
  await h.ride(['KeyW'], 5000, 'chateau-dock-W');
  await h.shot('h14-chateau-W');
  await h.tp(125.2,-910.4,-1.421);
  // road patches near Place du Tunnel
  const y = await h.eval(() => window.__game.ctx.heightfield.getHeight(85, -1262));
  await h.cam([62, y + 9, -1250, 92, y, -1272]);
  await h.shot('h15-tunnel-road-patches');
  // château from street level, south face and east face
  await h.cam([128, 538.5, -1128, 140, 548, -1175]);
  await h.shot('h16-chateau-street-south');
  // ride Rue Cité-Derrière
  await h.tp(178, -1095, 3.14);
  await h.ride(['KeyW'], 7000, 'derriere-south');
  await h.shot('h17-cite-derriere');
  await h.tp(153, -986, 0.4);
  await h.ride(['KeyW'], 6000, 'derriere-north');
  await h.shot('h18-cite-derriere-north');
  // Cité-Devant going south to cathedral
  await h.tp(131, -1094, 3.55);
  await h.ride(['KeyW'], 7000, 'devant-south');
  await h.shot('h19-cite-devant-south');
}, { tag: 'chat2' });
