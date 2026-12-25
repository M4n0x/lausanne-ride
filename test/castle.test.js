// Château Saint-Maire (report 54): roof and turrets against heights read from the laser points of 2025.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Builder, makeFrame } from '../src/world/hero-palud/geom.js';
import { buildStMaire } from '../src/world/hero-palud/landmarks.js';

const d = (await assets.loadJSON('hero-palud/palud.json')).stmaire, F = makeFrame(d.frame.o, d.frame.t, d.frame.n);
const L = d.frame.len, D = d.D;
/** Highest point of the model over (u, c). */
function top(B, u, c) {
  const [x, , z] = F(u, 0, c); let best = -Infinity;
  for (const { pos } of Object.values(B.parts)) for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9), q = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(q) < 1e-9) continue;
    const s = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / q, t = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / q;
    if (s >= 0 && t >= 0 && s + t <= 1) best = Math.max(best, s * ay + t * by + (1 - s - t) * cy);
  }
  return best;
}

for (const lod of ['near', 'far']) test(`Château Saint-Maire, ${lod}: eaves at 556 m, turrets inside the corners`, () => {
  const B = new Builder(); buildStMaire(B, F, d, { lod });
  // the roof, away from dormers and chimneys: [u, c, height]
  for (const [u, c, y] of [[8.5, 0, 556.7], [8.5, -1.5, 558.4], [8.5, -5, 562.2], [8.5, -8, 565.8], [0, -10, 556.6], [2, -10, 558.6], [L - 1.5, -10, 558.5], [8.5, -D + 1.5, 557.8], [8.5, -D + 5, 561.8]]) {
    const h = top(B, u, c); assert.ok(Math.abs(h - y) < 0.7, `roof at u ${u}, c ${c}: ${h.toFixed(1)}, measured ${y}`);
  }
  // the middle of each turret [u, c]; the cone 0.7, 1.3 and 1.9 m from it, nothing of it 2.6 m from it
  for (const [u, c] of [[1.83, -1.72], [L - 1.7, -1.65], [L - 1.55, -D + 2.1], [1.94, -D + 2.1]]) {
    const tip = top(B, u + 0.03, c);       // (0.03: the point of the spike is open)
    assert.ok(tip > 566.9 && tip < 568.5, `tip ${tip.toFixed(1)}`);
    for (const [r, y] of [[0.7, 564.4], [1.3, 563.2], [1.9, 562.1]]) for (const a of [0.4, 2, 3.6, 5.2]) {
      const h = top(B, u + r * Math.cos(a), c + r * Math.sin(a)); assert.ok(Math.abs(h - y) < 0.8, `cone ${r} m from its middle: ${h.toFixed(1)}, measured ${y}`);
    }
    const su = Math.sign(u - L / 2), sc = Math.sign(c + D / 2);
    assert.ok(top(B, u + su * 2.6, c) < 557.5 && top(B, u, c + sc * 2.6) < 557.5, 'the turret stands no further out than its eaves');
  }
});
