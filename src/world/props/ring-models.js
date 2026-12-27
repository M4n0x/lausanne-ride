// What stands in the middle of the roundabouts (kinds and sizes: parks.js; places: pipeline/props/places.json, islands: pipeline/roads/roundabouts.json).
import * as THREE from 'three';
export const RING_MATERIALS = {
  ringStone: ['#b5b1ab', 0.85, 0, 2], ringSett: ['#9d9994', 0.92, 0, 2], ringSettD: ['#86827d', 0.94, 0, 2], pebbleA: ['#8d877d', 0.95, 0], pebbleB: ['#a49e94', 0.95, 0], pebbleC: ['#756f67', 0.95, 0], blueSteel: ['#4d5a62', 0.42, 0.75],
};

/**
 * The island of the roundabout at the Croix-d'Ouchy (w20; laser of 2025, aerial photos of 2017, 2020 and 2023): an apron of setts that rises to a stone ring,
 * 5.9 m across and as high as a seat above it, filled with pebbles, three floor lamps, and in the middle a bent bar of steel. No photo from the street was to be
 * had: the bar's course is worked out from its three shadows, its thickness and colour are a guess.
 */
function croixRing(k) {
  const R0 = 3.88, R1 = 2.95, yAt = (r) => 0.05 + ((R0 - r) / (R0 - R1)) * 0.22;
  k.lathe('ringSettD', [[R0, -0.4], [R0, yAt(R0)], [R1 - 0.05, yAt(R1) + 0.01]], 44);
  if (k.hi) for (let j = 0; j < 4; j++) { // rows of setts, a finger's breadth apart
    const a = R0 - 0.02 - j * 0.23, b = a - 0.205, n = Math.round((Math.PI * 2 * a) / 0.3), g = new THREE.BufferGeometry(), p = [], uv = [];
    for (let i = 0; i < n; i++) {
      const t0 = ((i + (j % 2) / 2 + 0.05) / n) * Math.PI * 2, t1 = t0 + (0.9 / n) * Math.PI * 2, y = 0.008 + 0.004 * ((i * 7 + j * 3) % 3);
      const c = (r, t) => [Math.cos(t) * r, yAt(r) + y, Math.sin(t) * r], q = [c(a, t0), c(b, t0), c(b, t1), c(a, t1)];
      for (const v of [0, 1, 2, 0, 2, 3]) { p.push(...q[v]); uv.push(q[v][0], q[v][2]); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    k.add(g, 'ringSett');
  }
  k.lathe('ringStone', [[R1, 0.15], [R1, 0.8], [R1 - 0.03, 0.84], [R1 - 0.44, 0.84], [R1 - 0.45, 0.7]], 44);
  k.disc('pebbleA', R1 - 0.44, 0.76, 44);
  let q = 11; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (k.hi ? 70 : 0); i++) { // the pebbles on top
    const r = Math.sqrt(rnd()) * (R1 - 0.55), a = rnd() * Math.PI * 2, w = 0.05 + rnd() * 0.07;
    k.add(new THREE.ConeGeometry(1, 1, 6, 1, true).scale(w * (1 + rnd() * 0.6), w * 0.6, w).rotateY(a * 7).translate(Math.cos(a) * r, 0.755 + w * 0.3, Math.sin(a) * r), ['pebbleB', 'pebbleC', 'pebbleB', 'pebbleA'][i % 4]);
  }
  for (const [x, z] of [[-1.1, -1.4], [1.2, 0.25], [-1.5, 0.7]]) { k.cyl('anthracite', 0.11, 0.12, 0.12, x, 0.8, z, 9); }
  const bar = (P, r) => P.forEach((p, i) => { if (i) k.bar('blueSteel', P[i - 1], p, r, 8); if (k.hi) k.ball('blueSteel', r, ...p, 5); });
  bar([[-0.2, 0.74, -0.25], [0, 3.16, -0.6], [-0.28, 2.42, 0.02], [-0.43, 2.13, 0.26], [-0.6, 2.2, 0.36], [-0.95, 2.66, 0.42]], 0.075);
  bar([[-0.17, 0.86, -0.32], [-0.06, 0.95, 0.02], [-0.05, 0.98, 0.36], [-0.16, 0.95, 0.7], [-0.45, 0.88, 0.98]], 0.06);
}

/** A tall mast with a star of flat lamps round its top (w20: Avenue Marc-Dufour six, Avenue du Rond-Point four; seen from above only, its height after the shadows). */
const starMast = (n) => (k) => {
  k.cyl('galv', 0.16, 0.18, 0.5, 0, 0.1, 0, 10); k.cyl('galv', 0.07, 0.13, 9.8, 0, 5.1, 0, 10, true); k.cyl('galv', 0.16, 0.12, 0.2, 0, 9.98, 0, 10);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), at = (r, y) => [c * r, y, s * r];
    k.bar('galv', at(0.1, 9.98), at(0.5, 10.03), 0.03, 4);
    k.box('white', 0.82, 0.07, 0.31, ...at(n > 4 ? 0.95 : 0.85, 10.05), { ry: -a }); k.box('lens', 0.62, 0.012, 0.23, ...at(n > 4 ? 0.95 : 0.85, 10.008), { ry: -a });
  }
};
const starMast6 = starMast(6), starMast4 = starMast(4);

export const RING_MODELS = { croixRing, starMast6, starMast4 };
