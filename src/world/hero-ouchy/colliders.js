// hero-ouchy colliders (Node-safe: no three.js, no DOM). Owner: hero-ouchy agent.
// The generic footprint colliders of the replaced buildings stay (ARCHITECTURE §5.6). This layer adds only what
// stands outside a footprint at rider height: glass verandas (`pavilions`) and the rings in `colliders`, such as the entrance of the
// Château d'Ouchy (chateau.js). Turrets, cornices, balconies and hood moulds are ≥ 3 m up.
// Buildings without a footprint collider (Beau-Rivage, id 2610: the buildings pipeline dropped it) get their
// outline from the data too (`colliders`), so the bike cannot ride into the hotel.
export const DATA_FILE = 'hero-ouchy/ouchy.json';

/** Veranda collider ring [x0, z0, x1, z1, …]: the pavilion corners pushed 0.9 m out (terrace wall + hedge). */
export function pavilionRing(pv) {
  const n = pv.poly.length;
  const cx = pv.poly.reduce((a, p) => a + p[0], 0) / n, cz = pv.poly.reduce((a, p) => a + p[1], 0) / n;
  const ring = [];
  for (const [x, z] of pv.poly) {
    const dx = x - cx, dz = z - cz, L = Math.hypot(dx, dz) || 1;
    ring.push(x + (dx / L) * 0.9, z + (dz / L) * 0.9);
  }
  return ring;
}

export async function registerColliders(world, { assets, heightfield }) {
  let data;
  try { data = await assets.loadJSON(DATA_FILE); } catch { return { buildings: 0, colliders: 0 }; }
  let colliders = 0;
  for (const b of data.buildings) {
    for (const [k, pv] of (b.pavilions ?? []).entries()) {
      const ring = pavilionRing(pv);
      let g = Infinity;
      for (let i = 0; i < ring.length; i += 2) g = Math.min(g, heightfield?.getHeight?.(ring[i], ring[i + 1]) ?? pv.y0 - 2);
      world.addPolygon(ring, { yMin: g - 1, yMax: pv.roof, kind: 'building', id: `hero-ouchy:${b.key}:veranda${k}` });
      colliders++;
    }
    for (const [k, c] of (b.colliders ?? []).entries()) {
      let g = Infinity;
      for (let i = 0; i < c.ring.length; i += 2) g = Math.min(g, heightfield?.getHeight?.(c.ring[i], c.ring[i + 1]) ?? 370);
      world.addPolygon(c.ring, { yMin: g - 2, yMax: c.yMax, kind: 'building', id: `hero-ouchy:${b.key}:outline${k}` });
      colliders++;
    }
  }
  return { buildings: data.buildings.length, colliders };
}
