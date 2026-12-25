// What of a mesh goes into which shadow map (w19, perf). While riding each map covers a box round a line towards the sun through a place just ahead of
// the camera (shadows.js), so what cannot reach a map's box, or stands wholly where a finer map is used, need not be drawn into it: same picture.
import { RIDE_CASCADES } from './math.js';

const riding = (ctx) => ctx.state === 'ride' || ctx.state === 'paused';

/** While riding `mesh` is drawn into the maps 0..last only (the finer ones; what it shades lies inside them). */
export function castUpTo(ctx, mesh, last) {
  let start = 0, count = Infinity, off = false;
  const before = mesh.onBeforeShadow, after = mesh.onAfterShadow;
  mesh.onBeforeShadow = function (r, o, cam, sc, geometry, ...rest) {
    off = sc.userData.map > last && riding(ctx);
    if (!off) { before.call(this, r, o, cam, sc, geometry, ...rest); return; }
    if (mesh.isBatchedMesh) { mesh._multiDrawCount = 0; return; }
    ({ start, count } = geometry.drawRange);
    geometry.setDrawRange(0, 0);
  };
  mesh.onAfterShadow = function (r, o, cam, sc, geometry, ...rest) {
    if (off && !mesh.isBatchedMesh) geometry.setDrawRange(start, count);
    if (!off) after.call(this, r, o, cam, sc, geometry, ...rest);
    off = false;
  };
}

/** An InstancedMesh whose first `mesh.userData.first` instances are all that reaches map 0 while riding, of `mesh.userData.all`; `count` is for the picture. */
export function castFirst(ctx, mesh) {
  let count = 0;
  mesh.onBeforeShadow = (r, o, cam, sc) => { count = mesh.count; mesh.count = sc.userData.map === 0 && riding(ctx) ? mesh.userData.first : mesh.userData.all; };
  mesh.onAfterShadow = () => { mesh.count = count; };
}

/**
 * → (x, y, z) => can something there, `size` m round, reach map 0 of a rider's camera now at `cam` (Vector3) before it has moved `ahead` m?
 * The box is a square of 2 x RIDE_CASCADES[0] across the sun's direction, its middle 0.7 of that ahead of the camera, whichever way it looks.
 */
export function nearSunLine(dir, cam, ahead, size = 3) {
  const R = RIDE_CASCADES[0] * (Math.SQRT2 + 0.7) + ahead + size + 4, R2 = R * R, l = Math.hypot(dir.x, dir.y, dir.z) || 1, a = dir.x / l, b = dir.y / l, c = dir.z / l;   // + 4: it stands at the rider's feet
  return (x, y, z) => { const u = x - cam.x, v = y - cam.y, w = z - cam.z, t = u * a + v * b + w * c; return u * u + v * v + w * w - t * t < R2; };
}

/**
 * Order in which cells of small things are drawn by two InstancedMeshes: one for those near enough to cast (castFirst), one for the rest in sight.
 * cells: [{ x, y, z, r, n }] = middle, radius, how many. `at`: Vector3 of the camera, `dir`: where it looks, `half`: angle to the corner of the picture,
 * `near`: nearSunLine(), `reach`: m they are drawn, `cast`: m they cast. All with room for `move` m and `turn` rad until it is asked again.
 * → { cast: [cell], first, count, all, far: [cell] }: of `cast` so many things reach map 0, stand in the picture, are there at all. The nearest come
 * first: they hide the others.
 */
export function orderCells(cells, at, dir, { half, near, reach, cast, move, turn }) {
  const A = [], B = [], C = [], far = [];
  for (const c of cells) {
    const u = c.x - at.x, v = c.y - at.y, w = c.z - at.z, d = Math.hypot(u, v, w), s = c.r + move;
    if (d - s > reach) continue;
    const seen = d < s + 5 || Math.acos(Math.max(-1, Math.min(1, (u * dir.x + v * dir.y + w * dir.z) / d))) < half + turn + Math.asin(Math.min(1, s / d));
    if (d - s >= cast) { if (seen) far.push([d, c]); } else (near(c.x, c.y, c.z) ? A : seen ? B : C).push([d, c]);
  }
  const n = (l) => l.sort((p, q) => p[0] - q[0]).reduce((k, [, c]) => k + c.n, 0), first = n(A), count = first + n(B), all = count + n(C);
  n(far);
  return { cast: [...A, ...B, ...C].map(([, c]) => c), first, count, all, far: far.map(([, c]) => c) };
}
