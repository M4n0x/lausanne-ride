// Test helper for the station: which pictures of its two canvases (signs, lit pictures) a model shows, and whether they are the right way round.
import { SIGN_REGIONS, SIGN_SIZE } from '../src/world/hero-gare/facade.js';
import { LIT, LIT_SIZE } from '../src/world/hero-gare/hall-pictures.js';

/** Triangles with a picture: { part, key, at (first corner), corners, n, ok (reads from left to right and upright for whoever stands before it) }. */
export function pictures(B) {
  const out = [];
  for (const [part, R, [W, H]] of [['sign', SIGN_REGIONS, SIGN_SIZE], ['lit', LIT, LIT_SIZE]]) {
    const p = B.parts[part]; if (!p) continue;
    for (let i = 0; i < p.ni; i += 3) {
      const I = [0, 1, 2].map((k) => p.idx[i + k]), P = I.map((q) => [...p.pos.slice(3 * q, 3 * q + 3)]), T = I.map((q) => [p.uv[2 * q], p.uv[2 * q + 1]]), n = [...p.nrm.slice(3 * I[0], 3 * I[0] + 3)]; if (Math.abs(n[1]) > 0.5) continue;
      const right = [n[2], 0, -n[0]], a = P.map((q) => q[0] * right[0] + q[2] * right[2]), y = P.map((q) => q[1]), det = (a[1] - a[0]) * (y[2] - y[0]) - (a[2] - a[0]) * (y[1] - y[0]); if (Math.abs(det) < 1e-7) continue;
      const ds = ((T[1][0] - T[0][0]) * (y[2] - y[0]) - (T[2][0] - T[0][0]) * (y[1] - y[0])) / det, dt = ((a[1] - a[0]) * (T[2][1] - T[0][1]) - (a[2] - a[0]) * (T[1][1] - T[0][1])) / det;
      const c = [(T[0][0] + T[1][0] + T[2][0]) / 3 * W, (1 - (T[0][1] + T[1][1] + T[2][1]) / 3) * H], key = Object.keys(R).find((k) => c[0] >= R[k][0] && c[0] <= R[k][2] && c[1] >= R[k][1] && c[1] <= R[k][3]);
      out.push({ part, key, at: P[0].map((q) => +q.toFixed(1)), corners: P, n: n.map((q) => Math.round(q)), ok: ds > 0 && dt > 0 });
    }
  }
  return out;
}
