// evaluated in the page by probe.mjs (?postprof): GPU time of the grass draws.
// A/B of the scene pass with only sky + grass visible (min over many frames; robust to other GPU users).
(async () => {
  const g = window.__game, post = g.post || g.ctx.post, scene = g.ctx.scene;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const spots = [['olympic', -26, 750, 0.4], ['belgique', -402.9, 808, 1.9], ['montbenon', -560, -640, 3.6], ['olympic-first', -26, 750, 0.4, 'first'], ['edge-east', 900, -400, 1.57], ['navigation', -402.9, 808, 1.9], ['elysee', -60, 417, 2.23]];
  const out = {};
  for (const [name, x, z, h, mode] of spots) {
    g.teleport(x, z, h);
    g.ctx.player.cameraRig.setMode(mode || 'chase');
    await sleep(2500);
    const keep = new Set(['layer:grass', 'layer:sky']);
    const hidden = [];
    for (const o of scene.children) if (!keep.has(o.name) && o.visible && !o.isLight) { o.visible = false; hidden.push(o); }
    const r = {};
    for (let rep = 0; rep < 3; rep++) for (const on of [true, false]) {
      g.ctx.layers.grass.enabled = on;
      await sleep(300);
      post.resetTimers();
      await sleep(1200);
      const k = on ? 'with' : 'without';
      r[k] = Math.min(r[k] ?? 1e9, post.stats.gpu.scene);
      if (on) r.stats = { near: g.ctx.grass.near, far: g.ctx.grass.far, blades: g.ctx.grass.blades, hedges: g.ctx.grass.hedges, hedgeShadow: g.ctx.grass.hedgeShadow }, r.calls = g.ctx.renderer.info.render.calls;
    }
    for (const o of hidden) o.visible = true;
    g.ctx.layers.grass.enabled = true;
    r.grassMs = +(r.with - r.without).toFixed(3);
    r.size = post.stats.size;
    out[name] = r;
  }
  return out;
})()
