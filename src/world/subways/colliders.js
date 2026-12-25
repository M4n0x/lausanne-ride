// Subways: floor, walls and the wall over an opening in a pit's side (w19). Node-safe. Owner: subways.
// Inside a subway only its own walls stand in the way (`own`, physics/collision.js): houses and walls over it reach down through it.
import { parseSubways, SUBWAYS_FILE, wallsOf, apronOf, mouthAt } from './layout.js';

const LAP = 0.35; // m: the floor reaches so far onto the landing at each open end

export async function registerColliders(world, { assets, heightfield }) {
  let subways;
  try { subways = parseSubways(await assets.loadJSON(SUBWAYS_FILE)); } catch { return { subways: 0 }; }
  for (const s of subways) addSubway(world, s, heightfield);
  return { subways: subways.length };
}

export function addSubway(world, s, hf) {
  const id = `subway:${s.id}`, wall = (a, b, y0, y1, own = true) => world.addWall(a[0], a[1], b[0], b[1], { yMin: y0, yMax: y1, kind: 'wall', id, own });
  for (const l of s.lines) {
    const S = [...new Set([...l.P.map((p) => p.s), ...l.y.filter((_, i) => !(i % 2)).map((v) => Math.min(v, l.L))])].sort((a, b) => a - b).filter((v, i, A) => !i || v - A[i - 1] > 0.02);
    const pt = (v) => { const p = l.at(v, 0, {}), y = l.height(v); return { x: p.x, z: p.z, y, top: y + s.h }; }, P = S.map(pt);
    const lap = (e) => { const v = e ? l.L : 0, d = e ? LAP : -LAP, p = l.at(v, 0, {}); return { ...pt(v), x: p.x + p.tx * d, z: p.z + p.tz * d }; };
    if (l.ends?.[0]) P.unshift(lap(0));
    if (l.ends?.[1]) P.push(lap(1));
    world.addTunnel(P, l.w, { id, walls: false, own: true, reach: s.h });
  }
  // (a wall ends under the ground over it: up there it stops nobody)
  for (const { a, b } of wallsOf(s)) wall(a, b, Math.min(a[2], b[2]) - 0.5, Math.max(a[2], b[2]) + s.h);
  for (const m of s.mouths) {
    const A = apronOf(m, hf), at = mouthAt(m), h = m.w / 2;
    if (A) world.addTunnel(A.map((p) => ({ ...p, top: p.y + 9 })), m.w, { id, walls: false, own: !!m.own, reach: s.h });
    if (m.top) wall(at(-h - 0.2, 0.1), at(h + 0.2, 0.1), m.y + s.h, m.top + 1, false);
    if (m.fit && m.fit[0] > h + 0.05) for (const e of [-1, 1]) wall(at(e * h, 0), at(e * m.fit[0], 0), m.y - 0.5, m.y + m.fit[1], true);
  }
}
