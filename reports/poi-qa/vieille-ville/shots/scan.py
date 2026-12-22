import json
js = r"""(() => {
 const c = window.__game.ctx, col = c.collision, hf = c.heightfield;
 const roads = c.roads.ways || c.roads;
 const out = [];
 for (const w of roads) {
  if (w.tunnel || w.bridge) continue;
  const p = w.pts; let bad = [], n = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
   const dx = p[i+2]-p[i], dz = p[i+3]-p[i+1], L = Math.hypot(dx,dz);
   for (let s = 0; s < L; s += 1) {
    const x = p[i]+dx*s/L, z = p[i+1]+dz*s/L;
    if (x < -130 || x > 90 || z < -1120 || z > -540) continue;
    n++;
    const y = col.groundAt(x, z, hf.getHeight(x,z)+1, {}).y ?? hf.getHeight(x,z);
    const solid = col.insideSolid(x, z, y);
    const h = col.collide(x, z, 0.35, y, {});
    if (solid || h.hit) bad.push([Math.round(x), Math.round(z), solid ? 'inside:' + (solid.kind) : h.kind]);
   }
  }
  if (bad.length >= 3) out.push({ id: w.id, name: w.name, kind: w.kind, steps: w.steps, n, blocked: bad.length, first: bad[0], mid: bad[bad.length>>1], last: bad[bad.length-1] });
 }
 return out.sort((a,b) => b.blocked - a.blocked).slice(0, 40);
})()"""
json.dump([{"eval": js, "label": "scan"}], open('scan.json','w'))
