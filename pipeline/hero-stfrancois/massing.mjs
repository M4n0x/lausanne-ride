// LOD2 massing of the Place Saint-François hero buildings (pipeline helper, Node).
// Selects the swissBUILDINGS3D triangles of given footprint ids (public/data/buildings/footprints.bin.gz) and
// splits them into planar wall facets (pipeline/heroes/facets.mjs) and roof triangles.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { lod2Triangles } from '../heroes/lod2.mjs';
import { wallFacets } from '../heroes/facets.mjs';

export function loadFootprints() {
  let b = fs.readFileSync(new URL('../../public/data/buildings/footprints.bin.gz', import.meta.url));
  if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b);
  return parseFootprints(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

export function pointInRing(x, z, r) {
  let inside = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = r[2 * i], zi = r[2 * i + 1], xj = r[2 * j], zj = r[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function distToRing(x, z, r) {
  let best = Infinity;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = r[2 * j], az = r[2 * j + 1], bx = r[2 * i], bz = r[2 * i + 1];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

/** → { rings, walls, roofs, facets, bbox } for the footprint ids (optionally clipped to a bbox).
 *  own: the triangles the mesh gives to these buildings, however far from their footprint. By the nearest ring the wall over a wide
 *  passage falls out, because the footprint is cut open under it (w19: a slit of sky over the arch of the Rue de la Grotte). */
export async function massing(ids, fps, { tol = 2.0, clip = null, own = false } = {}) {
  const rings = fps.filter((f) => ids.includes(f.id));
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const f of rings) for (let i = 0; i < f.ring.length; i += 2) {
    x0 = Math.min(x0, f.ring[i]); x1 = Math.max(x1, f.ring[i]); z0 = Math.min(z0, f.ring[i + 1]); z1 = Math.max(z1, f.ring[i + 1]);
  }
  const all = await lod2Triangles(x0 - 3, z0 - 3, x1 + 3, z1 + 3);
  // every footprint ring near the bbox: a triangle belongs to the nearest one (0 when inside)
  const near = fps.filter((f) => {
    for (let i = 0; i < f.ring.length; i += 2) if (f.ring[i] > x0 - 8 && f.ring[i] < x1 + 8 && f.ring[i + 1] > z0 - 8 && f.ring[i + 1] < z1 + 8) return true;
    return false;
  });
  const mine = all.filter((t) => {
    const cx = (t.v[0][0] + t.v[1][0] + t.v[2][0]) / 3, cz = (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3;
    if (clip && (cx < clip[0] || cx > clip[2] || cz < clip[1] || cz > clip[3])) return false;
    if (own) return ids.includes(t.id);
    let best = Infinity, bestId = -1;
    for (const f of near) {
      const dd = pointInRing(cx, cz, f.ring) ? 0 : distToRing(cx, cz, f.ring);
      if (dd < best - 1e-6 || (Math.abs(dd - best) < 1e-6 && ids.includes(f.id))) { best = dd; bestId = f.id; }
    }
    return ids.includes(bestId) && best < tol;
  });
  const walls = [], roofs = [];
  for (const t of mine) {
    const [a, b, c] = t.v;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz);
    if (L < 1e-6) continue;
    (Math.abs(ny / L) < 0.08 ? walls : roofs).push(t);
  }
  const facets = wallFacets(walls, { angTol: 3, offTol: 0.3 });
  return { rings, walls, roofs, facets, bbox: [x0, z0, x1, z1] };
}
