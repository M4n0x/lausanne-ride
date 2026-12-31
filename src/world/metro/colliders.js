// Metro colliders (Node-safe: no three.js, no DOM). Owner: metro agent.
// Walls along the open m2 cutting and m1 track, parapets on the decks, a wall across the top of each tunnel
// mouth (so the bike can't drop into a cutting from above), viaduct piers, the station entrances (closed glass doors, lift kiosks, sign
// columns) and the open stairs and ramps, which have a rideable floor under the terrain (CollisionWorld.addTunnel).
// Computed from the same plan as the meshes (structures.js planStructures over metro.json + heightfield).
// Browser: metro.json is not part of the boot download — the colliders are added once `__game.ready`
// (the rider starts at Ouchy, far from any open track). Node (robot): awaited.
import { planStructures } from './structures.js';
import { frameOf, totemOf, wellFrame, wellStations, wellPosts, wellRails, inGap, shelterLifts, shelterPosts, awningPosts, roofTop, GUARD } from './entrances.js';
import { collideBelow } from './bessieres.js';
import { addStopColliders } from './stops-plan.js';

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
    if (p.pier) continue;                         // (the pier itself stands there: roads/colliders.js)
    const hw = p.double ? 5.0 : 2.9;
    const fx = Math.sin(p.heading), fz = -Math.cos(p.heading), rx = -fz, rz = fx;
    world.addWall(p.x - rx * hw, p.z - rz * hw, p.x + rx * hw, p.z + rz * hw, { yMin: p.y + 2.5, yMax: p.top + 1.2, kind: 'wall', id: 'metro:portal' });
    out.portals++;
  }
  out.platforms = addStopColliders(world, data, heightfield);
  // the generic colliders of the halls one can enter (Ours, the Riponne portico) go; ours replace them
  for (const e of [...(data.entrances || []), ...(data.stairwells || [])]) for (const id of e.open ?? []) world.removeById(`building:${id}`);
  const H = (x, z) => heightfield.getHeight(x, z);
  const totem = (T) => {
    if (!T) return;
    const y = H(T.x, T.z), rx = Math.cos(T.heading) * 0.2, rz = Math.sin(T.heading) * 0.2;
    for (const s of [-1, 1]) world.addCircle(T.x + rx * s, T.z + rz * s, 0.18, { yMin: y - 0.2, yMax: y + 4, kind: 'prop', id: 'metro:totem' });
  };
  const box = (e, w0, w1, d0, d1, y0, y1, id) => {
    const F = frameOf(e);
    world.addPolygon([F.at(w0, d0), F.at(w1, d0), F.at(w1, d1), F.at(w0, d1)], { yMin: y0, yMax: y1, kind: 'building', id });
  };
  for (const e of data.entrances || []) {
    const y = e.y;
    totem(totemOf(e));
    if (e.kind === 'door') { // closed glass doors in the wall
      const F = frameOf(e), w = (e.plate?.[0] ?? e.W + 0.4) / 2, p = F.at(-w, 0.2), q = F.at(w, 0.2);
      world.addWall(p[0], p[1], q[0], q[1], { yMin: y - 1.5, yMax: y + Math.max(3.2, e.plate?.[1] ?? 0), kind: 'building', id: 'metro:door' });
    } else if (e.kind === 'edicule') box(e, -e.W / 2 - 0.28, e.W / 2 + 0.28, -e.depth - 0.1, 0.12, y - 2, y + 3.2, 'metro:door');
    else if (e.kind === 'below') collideBelow(world, e);
    else if (e.kind === 'lift') {
      box(e, -e.size[0] / 2, e.size[0] / 2, -e.size[1] / 2, e.size[1] / 2, (e.foot ?? y - 5) - 2, y + 4.4, 'metro:lift');
      if (e.edge) for (const [p, q] of [e.edge.rail, e.edge.glass]) world.addWall(p[0], p[1], q[0], q[1], { yMin: y - 1, yMax: y + 1.2, kind: 'railing', id: 'metro:edge' });
    } else if (e.solid) world.addPolygon(e.ring, { yMin: Math.min(...e.ring.map((p) => H(p[0], p[1]))) - 1, yMax: roofTop(e, e.x, e.z), kind: 'building', id: 'metro:station' });
    else if (e.kind === 'shelter') {
      for (const l of shelterLifts(e)) box(l, -l.size[0] / 2, l.size[0] / 2, -l.size[1] / 2, l.size[1] / 2, y - 1, y + 3.4, 'metro:lift');
      for (const [x, z] of [...shelterPosts(e), ...awningPosts(e)]) world.addCircle(x, z, 0.08, { yMin: y - 1, yMax: y + 3.4, kind: 'prop', id: 'metro:post' });
    }
    out.entrances++;
  }
  // stairs and ramps: a floor under the terrain, walls up to the guard on the long sides, closed ends, open mouths
  out.stairwells = 0;
  for (const sw of [...(data.stairwells || []), ...(data.platformStairs || [])]) {
    const F = wellFrame(sw), S = wellStations(sw, F, 4), [endA, endB] = sw.ends ?? ['open', 'door'];
    const over = 0.6; // the floor starts a little outside an open mouth, so the terrain edge never lips up
    const pt = (u, uf) => { const [x, z] = F.at(u, 0), y = F.floor(uf); return { x, z, y, top: uf > F.cover + 0.01 ? y + F.head - 0.05 : y + 9 }; };
    const pts = S.map((u) => pt(u, u));
    const mouth = (e) => e === 'open' || e === 'join' || e === 'tube';
    if (mouth(endA)) pts.unshift(pt(-over, 0));
    if (mouth(endB)) pts.push(pt(F.L + over, F.L));
    world.addTunnel(pts, 2 * F.inner, { id: 'metro:stair', walls: false });
    const wall = (p, q, y0, y1) => world.addWall(p[0], p[1], q[0], q[1], { yMin: y0, yMax: y1, kind: 'wall', id: 'metro:stairwell' });
    for (const sd of [-1, 1]) for (let i = 0; i + 1 < S.length; i++) {
      const u0 = S[i], u1 = S[i + 1], cov = u0 >= F.cover - 1e-6;
      if (inGap(sw, sd, u0, u1)) continue;
      const lo = Math.min(F.floor(u0), F.floor(u1)) - 0.5;
      const hi = cov ? Math.max(F.floor(u0), F.floor(u1)) + F.head - 0.05 : Math.max(F.rim(u0, sd), F.rim(u1, sd), F.floor(u0), F.floor(u1)) + GUARD;
      wall(F.at(u0, sd * F.inner), F.at(u1, sd * F.inner), lo, hi);
      if (!cov) wall(F.at(u0, sd * F.hw), F.at(u1, sd * F.hw), Math.max(lo, Math.min(F.rim(u0, sd), F.rim(u1, sd)) - 0.6), hi);
    }
    const across = (u, y0, y1) => wall(F.at(u, -F.hw), F.at(u, F.hw), y0, y1);
    if (F.cover < F.L - 0.05) across(F.cover + (sw.bar ? F.wall : 0.1), F.floor(F.cover) + 2.5, Math.max(F.rim(F.cover, -1), F.rim(F.cover, 1)) + GUARD);
    for (const [end, u] of [[endA, 0], [endB, F.L]]) {
      if (mouth(end)) continue;
      across(u, F.floor(u) - 0.5, u > F.cover ? F.floor(u) + F.head - 0.05 : Math.max(F.rim(u, -1), F.rim(u, 1)) + GUARD);
    }
    for (const r of wellRails(sw)) for (const v of sw.rails) for (let i = 0; i + 1 < r.length; i++) wall(F.at(r[i], v), F.at(r[i + 1], v), Math.min(F.floor(r[i]), F.floor(r[i + 1])) - 0.5, Math.max(F.floor(r[i]), F.floor(r[i + 1])) + 0.95);
    if (sw.skylight) {
      const [x, z, w, d] = sw.skylight, y = H(x, z);
      box({ x, z, heading: F.heading }, -w / 2, w / 2, -d / 2, d / 2, y - 1, y + 1.6, 'metro:skylight');
    }
    for (const [u, v] of wellPosts(sw)) { const [x, z] = F.at(u, v); world.addCircle(x, z, 0.16, { yMin: sw.y - 3, yMax: sw.y + 3, kind: 'prop', id: 'metro:post' }); }
    if (sw.totem) { const [x, z] = F.at(sw.totem[0], sw.totem[1]); totem({ x, z, heading: F.heading }); }
    out.stairwells++;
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
