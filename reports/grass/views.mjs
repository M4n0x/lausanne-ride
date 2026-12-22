// node reports/grass/views.mjs <set> → JSON views for tools/shot.mjs (ground-relative cameras)
const cam = (name, x, z, tx, tz, eye = 1.6, look = 0.2) => ({ name, eval:
  `(()=>{const h=window.__game.ctx.heightfield;const y=h.getHeight(${x},${z})+${eye};const ty=h.getHeight(${tx},${tz})+${look};window.__game.setCamera(${x},y,${z},${tx},ty,${tz});})()` });
const first = (name, x, z, hd) => ({ name, teleport: [x, z, hd], eval: "window.__game.ctx.player.cameraRig.setMode('first')" });
const chase = (name, x, z, hd) => ({ name, teleport: [x, z, hd], eval: "window.__game.ctx.player.cameraRig.setMode('chase')" });
const sets = {
  ouchy: [
    { name: 'warm', cam: [-450, 420, 1050, -500, 375, 820], wait: 3000 },
    chase('belgique-chase', -402.9, 808, 1.9),
    first('belgique-first', -402.9, 808, 1.9),
    chase('start-chase', -402.9, 808, 4.33),
    first('start-first', -402.9, 808, 4.33),
    cam('parc-ouchy', -560, 900, -510, 935),
    cam('parc-ouchy-low', -520, 935, -500, 960, 1.2, 0.0),
    cam('quai-lawn-east', -230, 800, -180, 790),
  ],
  olympic: [
    { name: 'warm', cam: [-450, 420, 1050, -500, 375, 820], wait: 3000 },
    chase('olympic-chase', -26, 750, 0.4),
    first('olympic-first', -26, 750, 0.4),
    cam('olympic-lawn', -60, 700, -20, 660),
  ],
  montbenon: [
    { name: 'warm', cam: [-450, 420, 1050, -500, 375, 820], wait: 3000 },
    cam('montbenon-esplanade', -560, -620, -600, -680),
    cam('montbenon-lawn2', -600, -580, -560, -560),
  ],
  cathedral: [
    { name: 'warm', cam: [-450, 420, 1050, -500, 375, 820], wait: 3000 },
    cam('cathedral-north', 190, -955, 195, -1000, 1.6, 1),
  ],
  hedges: [
    { name: 'warm', cam: [-450, 420, 1050, -500, 375, 820], wait: 3000 },
    cam('hedge-montbenon-high', -470, -560, -450, -600, 12, 0),
    cam('hedge-olympic-high', -60, 640, -40, 672, 10, 0),
    cam('hedge-gardens', -430, -575, -446, -594, 1.6, 0.8),
  ],
};
console.log(JSON.stringify(sets[process.argv[2]]));
