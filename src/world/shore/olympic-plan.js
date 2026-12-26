// Where the fountain of the Olympic Museum stands (w19, report 108): lines, heights, the opening in the ground, what stops the rider. Drawn by olympic.js. Node-safe.
// Measured in the laser survey of 2025 (rims and water within 0.15 m) and on the aerial photo.
export const OF = {
  osm: 339382766,
  sound: [-26, 759],
  water: [374.73, 375.41, 376.43, 377.86],      // lowest basin first
  rim: [374.95, 375.55, 376.54, 377.93],
  foot: 373.9,                                  // walls go down to here (paving in front: 374.3 to 374.5)
  // centre lines of the rims, all with the open side (the quay, or the way the water falls) on their right
  low: [[[-44.0, 753.9], [-43.95, 755.1], [-43.5, 756.1], [-42, 757.4], [-40, 759.2], [-38, 761.05], [-36.6, 762.3], [-35.75, 762.85]],
    [[-35.75, 762.85], [-34, 762.0], [-32, 761.05], [-30, 760.25], [-28, 759.75], [-26, 759.5], [-24.8, 759.6], [-23.75, 760.15], [-23.15, 761], [-23.25, 761.95], [-23.95, 762.75], [-24.45, 763.6],
      [-24.3, 764.6], [-23.5, 765.4], [-22, 766.15], [-20, 766.85], [-18, 767.15], [-16, 767.25], [-14, 767.15], [-12.3, 766.95], [-11, 766.8]]],
  one: [[[-34.75, 757.85], [-33, 759.7]],
    [[-33, 759.7], [-32, 759.35], [-30.5, 758.8], [-29, 758.3], [-27, 757.95], [-25, 757.8], [-23.5, 757.95], [-22.3, 758.5], [-21.4, 759.3], [-21, 760.3], [-21.1, 761.4], [-21.55, 762.5], [-21.5, 763.4],
      [-20.9, 764.2], [-20, 764.7], [-18.5, 765.1], [-17, 765.35], [-15.5, 765.45], [-13.7, 765.35]]],
  two: [[[-32.4, 756.7], [-31.7, 758.15]],
    [[-31.7, 758.15], [-31, 757.8], [-30, 757.4], [-28.5, 757], [-27, 756.7], [-25, 756.55], [-23, 756.6], [-21.5, 757], [-20.3, 757.7], [-19.5, 758.6], [-19.1, 759.6], [-19, 760.6], [-19.1, 761.7], [-18.9, 762.5],
      [-18.2, 763.2], [-17, 763.65], [-15.8, 763.85], [-14.4, 763.95]]],
  top: [[[-28.7, 753.6], [-30.5, 754.05], [-32, 754.5], [-34, 755.2], [-36, 756.25], [-38.3, 757.55]], [[-38.3, 757.55], [-37, 758.8]],
    [[-37, 758.8], [-36, 758.35], [-35, 757.9], [-34, 757.45], [-33, 756.95], [-31.5, 756.3], [-30, 755.9], [-28, 755.4], [-26, 755.1], [-24.5, 754.97], [-22.5, 755.1], [-21, 755.5], [-19.5, 756.3], [-18.5, 757.2],
      [-17.7, 758.3], [-17.3, 759.5], [-17.15, 760.7], [-17, 761.6], [-16.3, 762.2], [-15.5, 762.6], [-14.75, 762.8]]],
  back: [[[-14.75, 762.8], [-14.55, 761], [-14.6, 759.5], [-14.95, 757.7], [-15.75, 756.1], [-17, 754.7], [-18.5, 753.75], [-20, 753.15], [-22, 752.8], [-24, 752.75], [-26, 753], [-27.5, 753.3], [-28.7, 753.6]]],
  step: [[[-35.35, 754.6], [-35.1, 755.8]]], stepWall: [[[-35.35, 754.6], [-32.9, 753.85], [-29.6, 753.05]]],  // behind the wall: one more fall, half way up
  // walls: [line, top]
  name: [[[-46.6, 752], [-44.6, 753.1], [-42.9, 754.6], [-41.4, 755.4]]], garden: [[[-41.4, 755.4], [-38, 753.7], [-35.35, 754.6]]], nameTop: 376.6,
  east: [[[-14.75, 762.6], [-14.5, 764], [-13.9, 764.9], [-13, 765.85], [-12, 766.35], [-10.6, 766.75]]], eastTop: [378.1, 378.75],
  jets: [[-36, 760.7], [-40.3, 756], [-22.3, 764.4]], jet: 1.5,
  spouts: [[16, 375.27], [18, 376.2]],          // [how many, height] on the rims `one` and `two`
  tap: [-44.4, 757.3],                          // drinking water beside the rim (OSM)
  flags: [[-49.5, 762.4, 'ch'], [-44.5, 764.6, 'vd'], [-39.7, 766.5, 'lsne'], [-34.9, 768.7, 'ioc']], mast: 387.3,
};

/** Smooth lines (Catmull-Rom) that meet in corners → [{ x, z, s, nx, nz (shading), mx, mz (1 m off both sides), g: which line }]. */
export function path(lines, step = 0.45) {
  const out = [];
  let s = 0;
  lines.forEach((P, g) => {
    const own = [];
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], n = P.length < 3 ? 1 : Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
      for (let k = 0; k < n + (i + 2 === P.length ? 1 : 0); k++) {
        const t = k / n, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
        own.push({ x: f(0), z: f(1), g });
      }
    }
    own.forEach((p, i) => {
      const a = own[Math.max(0, i - 1)], b = own[Math.min(own.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z);
      p.nx = p.mx = -(b.z - a.z) / l; p.nz = p.mz = (b.x - a.x) / l;
      if (i) s += Math.hypot(p.x - own[i - 1].x, p.z - own[i - 1].z);
      p.s = s;
    });
    const p = out.at(-1), q = own[0];
    if (p) { const x = p.nx + q.nx, z = p.nz + q.nz, l = (x * x + z * z) / 2; for (const o of [p, q]) { o.mx = x / l; o.mz = z / l; } }
    out.push(...own);
  });
  return out;
}
export const off = (p, d) => [p.x + p.mx * d, p.z + p.mz * d];
const line = (name, d = 0, step = 1.2) => path(OF[name], step).map((p) => off(p, d));

/** What the fountain covers: an opening in the ground (src/world/stairs/pits.js), and what stops the rider. */
export const footprint = (out = 0.12) => [...line('low', out), ...line('east').reverse(), ...line('back', 0.1), ...line('stepWall', -0.1).reverse(), ...line('garden', -0.1).reverse(), ...line('name', -0.1).filter((p) => p[0] > -43.8).reverse()];
export const olympicPool = () => ({ id: 'olympic', water: OF.water[0], ring: footprint(), apron: (x, z, wet) => { // the paving before it as measured: in the 2 m grid the slope runs out over it
  let d = Infinity;
  for (const p of path(OF.low, 0.5)) { const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); if (l < d && (wet || dx * p.nx + dz * p.nz > 0.7 * l)) d = l; }
  return d < 2.9 ? 374.34 + 0.38 * Math.min(1, Math.max(0, (-38 - x) / 6)) : NaN;
} });

/** The low wall with the name holds the slope back: the ground steps along it (src/world/walls/cut.js; top 1 m over, base 0.4 m under it). */
export const olympicCuts = () => [{ id: 'shore:olympic', kind: 'drop', side: 1, open: null, pts: path(OF.name, 1.5).map((p) => ({ x: p.x, z: p.z, yb: 374.75 - 0.4, yt: OF.nameTop - 0.05 + 1, nx: p.nx, nz: p.nz, back: 2.5 })) }];

export function olympicColliders(world) {
  const strip = (name, a, b, y1) => { const P = path(OF[name], 1.5); for (let i = 0; i + 1 < P.length; i++) if (P[i].g === P[i + 1].g) world.addPolygon([off(P[i], a), off(P[i + 1], a), off(P[i + 1], b), off(P[i], b)].flat(), { yMin: OF.foot - 0.5, yMax: y1, kind: 'wall', id: 'fountain:olympic' }); };
  world.addPolygon(footprint(0.2).flat(), { yMin: OF.foot - 0.5, yMax: OF.rim[0], kind: 'prop', id: 'fountain:olympic' });
  world.addPolygon([...line('top', 0.15), ...line('back', 0.15)].flat(), { yMin: OF.foot - 0.5, yMax: 379.4, kind: 'wall', id: 'fountain:olympic' });
  // (from the lawn above nobody rides down into the water)
  strip('name', -0.3, 0.05, 377.6); strip('garden', -0.3, 0.05, 378.2); strip('stepWall', -0.3, 0.05, 379); strip('east', -0.3, 0.05, 379.3);
  world.addCircle(...OF.tap, 0.12, { yMin: OF.foot - 0.5, yMax: 375.4, kind: 'prop', id: 'fountain:olympic' });
  for (const [x, z] of OF.flags) world.addCircle(x, z, 0.12, { yMin: OF.foot - 0.5, yMax: OF.mast, kind: 'pole', id: 'fountain:olympic' });
}
