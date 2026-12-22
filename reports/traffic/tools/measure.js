// evaluated in the page: cost of the traffic layer at the current view
(() => {
  const g = window.__game, r = g.ctx.renderer, root = g.ctx.scene.getObjectByName('layer:traffic');
  const L = g.ctx.layers.traffic;
  const info = () => ({ calls: r.info.render.calls, triangles: r.info.render.triangles });
  r.info.autoReset = false;
  const run = () => { r.info.reset(); g.renderOnce(); return info(); };
  root.visible = true; run(); const on = run();
  root.visible = false; run(); const off = run();
  root.visible = true; run();
  r.info.autoReset = true;
  // CPU: time 300 update() calls of the layer at 60 Hz
  const t0 = performance.now();
  for (let i = 0; i < 300; i++) L.update(1 / 60, g.ctx);
  const cpu = (performance.now() - t0) / 300;
  window.__trafficMeasure = { drawCalls: on.calls - off.calls, triangles: on.triangles - off.triangles, cpuMsPerUpdate: +cpu.toFixed(3), ...L.stats() };
  console.warn('TRAFFIC ' + JSON.stringify(window.__trafficMeasure));
})();
