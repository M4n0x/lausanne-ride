// First-person head-motion probe: record the real eye target each frame, replay the old (r1: whole vector
// damped at 25/s) and the new (horizontal immediate, height damped at 25/s) filters over the same path.
window.fpRec = (label) => {
  const p = __game.ctx.player, out = [];
  let last = performance.now();
  const T = new p.model.object3D.position.constructor();
  const tick = () => {
    const now = performance.now(), dt = (now - last) / 1000; last = now;
    p.model.getEye(T); const h = p.renderState.heading;
    out.push([dt, T.x + Math.sin(h) * 0.03, T.y, T.z - Math.cos(h) * 0.03, p.renderState.speed, p.renderState.x, p.renderState.z]);
    if (out.length < 400) requestAnimationFrame(tick); else window['rec_' + label] = out;
  };
  requestAnimationFrame(tick);
};
window.fpStats = (label) => {
  const r = window['rec_' + label]; if (!r) return console.warn('FPSTAT ' + label + ' none');
  const run = (mode) => { // 0 = r1 world damping, 1 = review-2 patch (horizontal immediate), 2 = bike-relative offset damping
    let x = r[0][1], y = r[0][2], z = r[0][3], ox = x - r[0][5], oz = z - r[0][6]; const pos = [];
    for (const [dt, ex, ey, ez, , sx, sz] of r) {
      const k = 1 - Math.exp(-25 * dt);
      if (mode === 1) { x = ex; z = ez; } else if (mode === 2) { ox += (ex - sx - ox) * k; oz += (ez - sz - oz) * k; x = sx + ox; z = sz + oz; }
      else { x += (ex - x) * k; z += (ez - z) * k; }
      y += (ey - y) * k; pos.push([x, y, z, ex, ey, ez, x - sx, z - sz]);
    }
    let v2 = 0, h2 = 0, r2 = 0, lag = 0, n = 0;
    for (let i = 2; i < pos.length; i++) {
      const a = pos[i], b = pos[i - 1], c = pos[i - 2];
      v2 += (a[1] - 2 * b[1] + c[1]) ** 2; h2 += (a[0] - 2 * b[0] + c[0]) ** 2 + (a[2] - 2 * b[2] + c[2]) ** 2;
      r2 += (a[6] - 2 * b[6] + c[6]) ** 2 + (a[7] - 2 * b[7] + c[7]) ** 2;
      lag += Math.hypot(a[0] - a[3], a[2] - a[5]); n++;
    }
    return { vertJerkMm: +(1000 * Math.sqrt(v2 / n)).toFixed(2), horizJerkMm: +(1000 * Math.sqrt(h2 / n)).toFixed(2), relJerkMm: +(1000 * Math.sqrt(r2 / n)).toFixed(2), meanHorizLagCm: +(100 * lag / n).toFixed(1) };
  };
  const sp = r.reduce((a, q) => Math.max(a, q[4]), 0);
  console.warn('FPSTAT ' + JSON.stringify({ label, frames: r.length, maxSpeed: +sp.toFixed(1), r1: run(0), patch: run(1), now: run(2) }));
};
