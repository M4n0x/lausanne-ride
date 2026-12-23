// Metro colliders (Node-safe: no three.js, no DOM). Owner: metro agent.
// Walls along the open m2 cutting and m1 track, parapets on the decks, a wall across the top of each tunnel
// mouth (so the bike can't drop into a cutting from above), viaduct piers, lift kiosks and sign totems.
// Computed from the same plan as the meshes (structures.js planStructures over metro.json + heightfield).
// Browser: metro.json is not part of the boot download — the colliders are added once `__game.ready`
// (the rider starts at Ouchy, far from any open track). Node (robot): awaited.
import { planStructures, hallTotem, stairwellFrame } from './structures.js';

const IS_NODE = typeof window === 'undefined';

export function addMetroColliders(world, data, heightfield) {
  const plan = planStructures(data, heightfield);
  const out = { walls: 0, piers: 0, portals: 0, entrances: 0 };
  // merge consecutive wall segments into longer straight-ish pieces (fewer colliders)
  for (const w of plan.walls) {
    world.addWall(w.a[0], w.a[1], w.b[0], w.b[1], { yMin: w.y0, yMax: w.y1, kind: w.kind === 'railing' ? 'railing' : 'wall', id: `metro:${w.line}` });
    out.walls++;
  }
  for (const p of plan.piers) {
    const fx = Math.sin(p.heading), fz = -Math.cos(p.heading), rx = -fz, rz = fx;
    const a = p.d / 2, b = p.w / 2;
    const ring = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [p.x + rx * u + fx * v, p.z + rz * u + fz * v]);
    world.addPolygon(ring, { yMin: p.y0, yMax: p.y1, kind: 'wall', id: 'metro:pier' });
    out.piers++;
  }
  for (const p of plan.portals) {
    const hw = p.double ? 5.0 : 2.9;
    const fx = Math.sin(p.heading), fz = -Math.cos(p.heading), rx = -fz, rz = fx;
    world.addWall(p.x - rx * hw, p.z - rz * hw, p.x + rx * hw, p.z + rz * hw, { yMin: p.y + 2.5, yMax: p.top + 1.2, kind: 'wall', id: 'metro:portal' });
    out.portals++;
  }
  for (const e of data.entrances || []) {
    const y = heightfield.getHeight(e.x, e.z);
    const h = e.heading ?? 0;
    if (e.kind === 'lift') {
      const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
      const ring = [[-1.15, -1.0], [1.15, -1.0], [1.15, 1.0], [-1.15, 1.0]].map(([u, v]) => [e.x + rx * u + fx * v, e.z + rz * u + fz * v]);
      world.addPolygon(ring, { yMin: y - 0.2, yMax: y + 2.8, kind: 'building', id: 'metro:lift' });
      world.addCircle(e.x + Math.cos(h) * 1.8, e.z + Math.sin(h) * 1.8, 0.12, { yMin: y - 0.2, yMax: y + 3.3, kind: 'prop', id: 'metro:totem' });
    } else if (e.kind === 'hall') {
      // portal jambs stand 0.3 m proud of the façade; the totem is out on the pavement
      const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx, W = e.width ?? 4.6;
      for (const sd of [-1, 1]) {
        const a = sd * (W / 2 + 0.16);
        world.addCircle(e.x + rx * a + fx * 0.15, e.z + rz * a + fz * 0.15, 0.2, { yMin: y - 0.2, yMax: y + 3.9, kind: 'prop', id: 'metro:portal' });
      }
      const T = hallTotem(e);
      world.addCircle(T.x, T.z, 0.12, { yMin: heightfield.getHeight(T.x, T.z) - 0.2, yMax: heightfield.getHeight(T.x, T.z) + 3.3, kind: 'prop', id: 'metro:totem' });
    } else {
      world.addCircle(e.x, e.z, 0.12, { yMin: y - 0.2, yMax: y + 3.3, kind: 'prop', id: 'metro:totem' });
    }
    out.entrances++;
  }
  // open stairwells: closed on all four sides (balustrade on three, the open mouth too: no riding down the stairs)
  for (const sw of data.stairwells || []) {
    const F = stairwellFrame(sw);
    const c = [F.at(-0.05, -F.hw), F.at(F.L, -F.hw), F.at(F.L, F.hw), F.at(-0.05, F.hw)];
    for (let k = 0; k < 4; k++) {
      const p = c[k], q = c[(k + 1) % 4];
      world.addWall(p[0], p[1], q[0], q[1], { yMin: sw.y - sw.drop - 0.5, yMax: sw.y + 1.15, kind: k === 3 ? 'railing' : 'wall', id: 'metro:stairwell' });
    }
    out.stairwells = (out.stairwells || 0) + 1;
  }
  return out;
}

export async function registerColliders(world, { assets, heightfield }) {
  const load = async () => {
    try {
      return addMetroColliders(world, await assets.loadJSON('metro/metro.json'), heightfield);
    } catch (err) {
      return { error: String(err?.message || err).slice(0, 120) };
    }
  };
  // METRO_NO_COLLIDERS=1: robot baseline without this layer (before/after comparison)
  if (IS_NODE && globalThis.process?.env?.METRO_NO_COLLIDERS) return { metro: 'disabled' };
  if (IS_NODE) return await load();
  (async () => {
    while (!window.__game?.ready) await new Promise((r) => setTimeout(r, 400));
    await load();
  })();
  return { metro: 'deferred' };
}
