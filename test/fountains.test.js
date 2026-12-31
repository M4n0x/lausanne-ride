// The fountains of the city as they stand (report 157, "fountain is weird", carried on all over the city): each where the laser survey of April 2025 has it, as high and as wide, from near
// and from afar; none where nobody finds one; a drinking tap is a slim post, no trough of stone; the water lies between its walls, under the rim.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { parseProps } from '../src/world/props/format.js';
import { parkPoint, parkSolids, PARK } from '../src/world/props/parks.js';
import { placements } from '../src/world/props/index.js';
import { buildModel, POOLS } from '../src/world/props/geometry.js';

const raw = JSON.parse(fs.readFileSync(new URL('../public/data/props/props.json', import.meta.url))), data = parseProps(raw), { world, heightfield: hf } = await loadWorld();
const ground = (x, z) => hf.getHeight(x, z), items = placements(data, ground);
const LAY = await import('../src/world/props/fountains.js').catch(() => ({})), OWN = LAY.FOUNTAINS ?? {};      // the kinds that have a model of their own
const OLD = ['trough', 'fountain', 'bigBasin', 'lowPool'], isWater = (m) => OLD.includes(m) || !!OWN[m];

const shapes = new Map();
/** The triangles of a model where it stands: [[x, y, z] × 3 …] flat, nine numbers each. */
function standing([m, x, y, z, h, scale], hi, name = m) {
  const key = `${name} ${hi}`; if (!shapes.has(key)) shapes.set(key, buildModel(name, hi).attributes.position.array);
  const p = shapes.get(key), [sx, sy, sz] = Array.isArray(scale) ? scale : [scale, 1, scale], c = Math.cos(h), s = Math.sin(h), out = [];
  for (let i = 0; i < p.length; i += 3) { const u = p[i] * sx, v = p[i + 2] * sz; out.push(x + u * c - v * s, y + p[i + 1] * sy, z + u * s + v * c); }
  return out;
}
/** The highest place of these triangles over (x, z), or -Infinity. */
function top(T, x, z) {
  let best = -Infinity;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], az = T[i + 2], bx = T[i + 3], bz = T[i + 5], cx = T[i + 6], cz = T[i + 8], d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(d) < 1e-9) continue;
    const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
    best = Math.max(best, T[i + 1] + u * (T[i + 4] - T[i + 1]) + v * (T[i + 7] - T[i + 1]));
  }
  return best;
}
const around = (x, z, R) => items.filter(([m, a, , b, , , slope]) => !slope && (PARK[m] || isWater(m)) && Math.hypot(a - x, b - z) < R + Math.hypot(PARK[m]?.s[0] ?? 2, PARK[m]?.s[2] ?? 2));

// [where, x, z, ground beside it, points of the laser: [m/100 east of x, south of z, over the ground]], each confirmed by a second one beside it
// (left out: guests and a parasol at the Grand-Saint-Jean and hits on the side of its column, guests on the rim at Milan, a branch at the cathedral, branches and the flank of the block at Montbenon, a bin at the kiosk, the podium of the porch behind the basin of the Rue Neuve,
// the garden wall and the garden behind the one of the Rue Saint-Roch, bushes that had grown over a bench at the Académie and over the wall at Béthusy, half echoes beside the pillars of the monkeys and the rim of the shell)
const SEEN = [
// <points>
  ['Place du Grand-Saint-Jean', -222.03, -842.1, 495.7, [[-7, 46, 601], [25, -17, 238], [220, 62, 92], [44, 197, 86], [229, -64, 86], [-61, 233, 85], [-223, -40, 84], [53, -227, 83], [-171, 209, 80], [-101, -142, 70], [-5, -91, 66], [190, -142, 16], [345, 167, 13], [-351, -261, -5], [-259, 353, -7]]],
  ['Placette André-Bonnard', 110.7, -1068, 532.48, [[18, 14, 359], [10, -41, 115], [82, -128, 91], [-34, -154, 89], [-132, -26, 87], [-27, 197, 87], [77, 168, 85], [-40, 83, 85], [148, -18, 80], [-126, 177, 26], [127, -213, 17], [-174, -114, 17], [20, -226, 17], [-102, -233, 16], [105, -248, 14], [109, 270, -5], [-350, 132, -9]]],
  ['Place de la Louve', -133.75, -830.05, 485.25, [[-8, 0, 169], [31, -5, 168], [-22, 10, 168], [50, -19, 167], [182, 11, 12], [-100, 136, -4]]],
  ['Place de la Louve, east', -121.75, -825.7, 485.77, [[0, 13, 142], [50, 27, 140], [23, -35, 134], [1, -48, 15], [90, 14, 14], [-195, 17, -13]]],
  ['Place de la Louve, west', -145.25, -834.3, 485.45, [[-46, 7, 158], [-26, 43, 155], [-32, -14, 155], [5, 10, 154], [75, -186, 7], [136, -19, -4]]],
  ['Promenade Derrière-Bourg', 149.3, -525.6, 495.95, [[66, -263, 169], [329, -265, 23], [-135, -380, 18], [413, -116, 18], [112, -350, 17], [-286, -311, 14], [-74, 292, -16], [310, 23, -50], [-305, -157, -57], [-92, 136, -58], [-239, 68, -59], [-53, -209, -59], [136, 186, -61], [140, 29, -64], [157, -161, -65], [-18, -16, -70], [-472, -141, 13], [275, -423, 12], [499, 269, -5]]],
  ['Saint-François church', -46.9, -628.6, 494.89, [[-23, 23, 137], [26, 5, 126], [24, -3, 53], [-138, -8, 52], [83, -59, 52], [-52, -9, 50], [132, 63, 42], [159, -11, 27], [18, -46, 27], [77, -23, 23], [134, 165, 11], [-227, 112, 1], [-147, -273, -8]]],
  ['Rue Neuve', -314.3, -1016.95, 500.91, [[-104, 59, 89], [20, -79, 83], [46, 95, 83], [105, -87, 82], [-25, 111, 82], [111, 49, 81], [46, 12, 79], [-129, 91, 17], [94, 86, 15], [260, 118, 9], [121, 236, -13]]],
  ['Rue Saint-Roch', -367.6, -1122.8, 509.84, [[-16, 51, 190], [-27, -1, 66], [-99, -76, 61], [40, -15, 58], [-16, -69, 58], [103, -134, -1], [210, -57, -3], [234, 93, -6]]],
  ['Denantou, monkeys', 261.45, 849.5, 380.31, [[-24, -22, 251], [19, 2, 243], [64, -22, 221], [115, 57, 200], [62, 26, 200], [-76, 49, 194], [6, 82, 115], [-200, 25, 52], [-161, 61, 51], [126, 7, 50], [109, 86, 49], [-111, 88, 49], [180, 34, 48], [-143, 0, 47], [-113, -199, 19], [24, -231, 18], [-152, -168, 17], [-152, -94, 16], [-350, -38, 14], [-27, 365, -6], [372, 48, -10]]],
  ['Kiosque Saint-François', 0.9, -598.6, 494.51, [[-86, 28, 158], [61, 103, 155], [-42, 103, 155], [23, 49, 73], [-2, -40, 72], [-98, -82, 69], [63, 39, 14], [-179, -132, 11], [157, 171, 7], [188, -158, -4]]],
  ["Académie d'Ouchy", -463.1, 1014.8, 374.06, [[-67, -16, 189], [-104, -66, 178], [100, 137, 174], [-47, 58, 147], [62, 107, 101], [-19, -20, 96], [64, 7, 87], [33, 63, 85], [77, 58, 85], [-145, -88, 57], [22, -270, 13], [-285, -7, -8], [-33, 314, -10]]],
  ['Mon-Repos, belvedere', 752.85, -502.8, 518.31, [[4, -3, 320], [-142, 195, 68], [-175, 107, 68], [26, -191, 67], [-55, -184, 67], [111, 157, 64], [-13, 217, 63], [-182, -8, 60], [158, 52, 60], [64, -24, 55], [-129, -182, 21], [159, -157, 19], [236, 124, 18], [202, -37, 16], [321, -71, 10], [55, 427, -2], [-422, 91, -3]]],
  ['Villa Mon-Repos', 656.6, -495.8, 511.84, [[32, -19, 227], [-91, 10, 157], [-65, -93, 151], [-2, 80, 149], [69, -102, 148], [93, 14, 144], [131, -175, 26], [192, 122, 24], [-228, -121, 23], [-150, -221, 23], [-70, -329, 22], [-168, 137, 20], [63, -275, 20], [63, 318, 19], [330, -48, 19], [232, -114, 15], [421, -181, 6], [100, 432, 5], [-308, -180, 1]]],
  ['Avenue du Théâtre, white sculpture', -203, -506, 475.81, [[50, 4, 276], [179, 42, 263], [69, -119, 214], [122, -129, 93], [-36, -42, 89], [142, 3, 89], [227, -242, 53], [254, -40, 50], [357, 135, 39], [18, -132, 31], [8, -260, 20], [229, 188, 20], [99, 104, 18], [75, 335, -16], [-172, -151, -20], [-50, 152, -20], [-156, -16, -21], [-221, 103, -32], [-65, 318, -36], [-162, 238, -36], [-29, -367, 14], [263, 417, -1], [-239, -232, -11]]],
  ['Boisy, shell', -1167.2, -690, 475.77, [[-107, 242, 118], [67, 326, 101], [-108, -338, 63], [-278, -29, 60], [-222, -263, 58], [-182, 117, 57], [-257, -158, 51], [-185, -1, 48], [96, -209, 44], [257, -32, 35], [232, 129, 35], [47, 235, 24], [169, -112, 24], [-39, -228, 22], [-34, 36, 17], [140, 183, 17], [-165, -164, 14], [-336, 223, 11], [315, 352, 1], [406, -285, -3], [-242, -399, -8]]],
  ['Montbenon, monument', -457.2, -679.2, 492.27, [[74, 11, 595], [40, -34, 475], [137, 129, 457], [-12, 92, 447], [171, -141, 175], [-23, 268, 156], [-22, 5, 100], [256, 44, 88], [144, 196, 81], [-264, 12, 58], [27, -221, 40], [-170, -153, 34], [-128, 173, 33], [33, -278, 2], [-167, 344, 0], [-385, -49, -9]]],
  ['Fontaine de Milan', -872, -130.2, 416.64, [[12, 1436, 72], [-1321, 571, 71], [321, 742, 69], [-310, 745, 66], [-1032, 990, 62], [-1413, 85, 45], [1403, -202, 44], [331, -1378, 43], [-1382, -387, 42], [-738, -1209, 39], [1351, 341, 35], [-214, -1396, 31], [-1173, -866, 30], [860, -1147, 19], [56, 0, -15], [-487, -209, -15], [-655, 309, -17], [1400, 652, 7], [-1460, -609, -2], [628, -1458, -2]]],
  ['Avenue Louis-Ruchonnet yard', -211.8, -23.6, 427.71, [[-1, 17, 184], [131, 84, 39], [-169, 70, 34], [69, -142, 30], [-87, -159, 29], [41, 154, 27], [-31, -1, 23], [162, -37, 21], [-131, -59, 21], [-284, -110, 7], [326, 51, -2]]],
  ['Bellefontaine court', 348.5, -308, 485.69, [[64, -146, 22], [-171, -146, 18], [-180, 68, 17], [73, 85, 17], [60, 322, 4], [368, -55, 0], [-90, -362, -3]]],
  ['Denantou, east garden', 831.4, 924.2, 377.48, [[32, -27, 123], [-158, -83, -36], [-66, 174, -42], [112, 120, -46], [-166, 21, -52], [-18, -162, -57], [129, -40, -68], [17, 114, -71], [29, -60, -76], [-52, 19, -79], [51, -262, 12], [343, 228, -10], [-196, 345, -14]]],
  ['Bellerive', -741.95, 759.3, 373.57, [[56, -73, 165], [80, 111, 40], [-4, -45, 31], [32, 127, 27], [95, 96, 25], [-18, 43, 24], [102, 44, 17], [61, -100, 15], [106, -207, 9], [-202, 172, -9]]],
  ['Avenue de Cour garden', -313, 444.1, 411.94, [[-63, 58, 59], [24, 34, 43], [60, -42, 42], [-28, -47, 38], [-36, 1, 35], [-85, 7, 22], [148, 18, 7], [-203, -79, -6]]],
  ['Avenue du Denantou stone', 408.6, 895.2, 379.53, [[-59, -1, 78], [80, -38, 65], [12, -14, 60], [-32, -8, 57], [-22, -44, 45], [-173, -86, 12], [91, 178, -9]]],
  ['Avenue de Morges', -853.4, -798.35, 485.73, [[-25, 37, 65], [-3, 25, 43], [-32, -19, 42], [3, 0, 42], [29, 10, 41], [-17, 2, 41], [204, 79, 10], [-183, 43, -10]]],
  ['Cathedral esplanade', 53.15, -902, 525.76, [[48, 65, 177], [21, 96, 162], [-47, -54, 78], [40, -66, 77], [72, 9, 77], [46, 1, 71], [-40, 63, 16], [71, 122, 5], [-124, -200, -13]]],
  ['Rue du Nord', 55.4, -1316.45, 514.32, [[-97, 32, 121], [60, 49, 68], [6, 112, 64], [46, -33, 59], [-14, -94, 36], [-17, 12, 31], [2, -38, 27], [17, 45, 27], [173, -92, 7], [-254, -38, 1]]],
  ['Avenue de Béthusy court', 531.3, -966.1, 546.87, [[33, -30, 190], [30, -19, 85], [75, 97, 69], [4, 55, 69], [107, -7, 68], [74, -95, 17], [-145, -86, 14], [219, 139, -14]]],
  ['Rue Neuve garden', -295.1, -1043.3, 505.56, [[-35, 21, 182], [-23, 44, 179], [-15, 70, 152], [8, 33, 150], [44, 46, 145], [-40, -41, 125], [-15, -44, 123], [-56, -8, 77], [-221, 22, 4], [189, -28, 4]]],
  ['Rue du Valentin quay', 36.5, -1217.1, 508.09, [[-42, -151, 99], [107, 77, 84], [67, 99, 81], [-76, -61, 81], [-48, -9, 62], [-25, -82, 59], [-2, 49, 51], [13, -5, 39], [-167, -196, 5], [213, 160, 1]]],
  ['Rue Sera-Biasini garden', 371.5, -1360.5, 527.96, [[-28, -1, 145], [-9, 10, 54], [14, 53, 49], [19, -45, 47], [-87, -71, 46], [2, -87, 46], [74, 56, 44], [-4, -111, 44], [-168, -31, 14], [224, -32, -11]]],
  ['Rue Cheneau-de-Bourg', 195.66, -713.74, 496.3, [[49, 7, 163], [59, 28, 158], [-5, -103, 50], [56, -73, 44], [-57, 78, 50], [-28, -51, 29], [-13, 8, 27], [-21, 87, 31], [147, -146, 92], [122, -46, 93], [101, 60, 89], [52, 145, 91], [-23, 259, 89], [-103, 349, 91], [-140, -149, -12], [-295, -83, -1], [203, -41, 44]]],
  ["Place de l'Ours", 519.69, -848.18, 537.55, [[8, -93, 121], [32, -56, 120], [43, 3, 118], [42, 61, 121], [-31, 103, 120], [-60, 48, 120], [19, -51, 108], [6, -16, 105], [12, -2, 104], [-77, -4, 171], [-84, 11, 167], [-102, -221, 134], [-119, -112, 137], [-106, 34, 135], [-116, 95, 135], [176, 10, 33], [215, 210, -2], [-264, -55, -26]]],
  ['Chemin du Levant', 1015.26, -839.9, 565.76, [[-53, -77, 76], [-66, -45, 72], [-39, -12, 71], [-34, 19, 72], [-16, 70, 75], [2, 79, 75], [24, 55, 74], [41, 62, 73], [-145, 38, -2], [27, 142, 6], [-124, -128, -2]]],
  ['Avenue Alexandre-Vinet', -227.02, -1193.78, 518.64, [[15, -17, 34], [10, 4, 38], [11, 30, 35], [-16, 31, 29], [-102, -18, 0], [87, 46, -1], [0, 111, -3]]],
  ['Montbenon, rill in the north', -651.26, -637.82, 485.2, [[273, -929, 87], [266, -721, 69], [212, -739, 68], [204, -531, 49], [150, -549, 49], [142, -341, 28], [88, -359, 28], [80, -151, 10], [18, 39, -8], [-36, 22, -11], [-44, 230, -20], [-98, 212, -25], [-105, 420, -43], [-160, 402, -49], [-167, 610, -62], [-222, 592, -64], [-229, 800, -79], [-283, 782, -82]]],
  ['Montbenon, rill in the south', -651.11, -691.48, 487.9, [[297, -908, 51], [265, -918, 65], [239, -717, 41], [182, -525, 29], [124, -334, 22], [66, -142, 12], [33, -152, 21], [8, 49, 3], [-24, 39, 4], [-50, 241, -5], [-82, 231, -5], [-107, 432, -14], [-140, 422, -9], [-165, 624, -21], [-198, 614, -21], [-223, 815, -34], [-256, 805, -36]]],
// </points>
];

for (const hi of [true, false]) test(`each fountain is as high and as wide as the laser has it, ${hi ? 'near' : 'from afar'}`, () => {
  const bad = [];
  for (const [name, x0, z0, g, P] of SEEN) {
    const R = Math.max(...P.map(([a, b]) => Math.hypot(a, b))) / 100, its = around(x0, z0, R), T = its.flatMap((it) => standing(it, hi)), W = its.filter(([m]) => POOLS[m]).flatMap((it) => standing(it, hi, POOLS[it[0]][0])), off = [];
    for (const [a, b, h] of P) {
      const x = x0 + a / 100, z = z0 + b / 100, y = g + h / 100; let best = Infinity;
      for (const [u, v] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12], [0.09, 0.09], [-0.09, 0.09], [0.09, -0.09], [-0.09, -0.09]]) {
        const w = top(W, x + u, z + v), t = Math.max(top(T, x + u, z + v), ground(x + u, z + v));
        best = Math.min(best, w > t ? Math.max(0, y - w) : Math.abs(t - y));      // (in April most basins were empty: where there is water now, the laser saw the floor under it)
      }
      off.push(best);
    }
    const s = off.slice().sort((p, q) => p - q), m = s[s.length >> 1], w = s[s.length - 1];
    if (!(m < 0.1 && w < 0.35)) bad.push(`${name}: median ${m.toFixed(2)}, worst ${w.toFixed(2)} (${off.map((d, i) => (d > 0.25 ? `[${P[i]}] ${d.toFixed(2)}` : '')).filter(Boolean).slice(0, 5).join('; ')})`);
  }
  assert.deepEqual(bad, []);
});

test('no fountain where nobody finds one, none twice', () => {
  // the map has one there, laser and aerial photo show level ground, a planter, or the fountain next to it
  const none = [[-514.8, 867.6], [-724.3, -293.3], [743.3, 543.3], [1200, 640.7], [-160.9, -872.5], [-109.5, -821.9], [-689.9, -657.6], [-450.5, -679.6], [388.9, -729.6]];
  const bad = none.filter(([x, z]) => data.fountains.some((f) => Math.hypot(f.x - x, f.z - z) < 2.2) || items.some(([m, a, , b]) => isWater(m) && Math.hypot(a - x, b - z) < 2.2));
  assert.deepEqual(bad, []);
  const twice = data.fountains.flatMap((f, i) => data.fountains.slice(i + 1).filter((g) => Math.hypot(f.x - g.x, f.z - g.z) < 3).map((g) => `${f.x.toFixed(1)}, ${f.z.toFixed(1)} and ${g.x.toFixed(1)}, ${g.z.toFixed(1)}`));
  assert.deepEqual(twice, []);
});

test('a drinking tap is a slim post (street photo of 2023), a trough of stone stands only where one is known to be', () => {
  const taps = items.filter(([m]) => m === 'drinkTap'), troughs = items.filter(([m]) => m === 'trough');
  assert.ok(taps.length >= 40, `${taps.length} taps`); assert.ok(troughs.length <= 9, `${troughs.length} troughs`);
  const [x, y, z] = [0, 1, 2].map((k) => { const v = buildModel('drinkTap', true).attributes.position.array.filter((_, i) => i % 3 === k); return [Math.min(...v), Math.max(...v)]; });
  assert.ok(x[1] - x[0] < 0.45 && z[1] - z[0] < 0.6 && y[1] > 1 && y[1] < 1.35, `${(x[1] - x[0]).toFixed(2)} × ${(z[1] - z[0]).toFixed(2)} × ${y[1].toFixed(2)} m`);
  // beside each one there is a row in the list of fountains: people, docks and trees keep clear of it
  for (const t of taps) assert.ok(data.fountains.some((f) => Math.hypot(f.x - t[1], f.z - t[3]) < 0.1), `a tap at ${t[1]}, ${t[3]} nobody knows of`);
});

test('a tap one can see from the air or from the street stands there, not where the map has it', () => {
  // [x, z]: Place de la Navigation (street photo); Boulevard de Grancy, the quays in the west, Avenue du Vingt-Quatre-Janvier, Rue Centrale: a slim dark thing with its shadow in the aerial photo of 2023
  const seen = [[-770.4, 696.8], [-489.6, -199.15], [-798.65, 8.2], [-813.9, -1388.2], [43.9, -737.75]], taps = items.filter(([m]) => m === 'drinkTap');
  assert.deepEqual(seen.map(([x, z]) => [x, z, Math.min(...taps.map((t) => Math.hypot(t[1] - x, t[3] - z)))]).filter(([, , d]) => d > 0.3).map(([x, z, d]) => `${x}, ${z}: the next one ${d.toFixed(1)} m away`), []);
});

test('the water lies between its walls and under the rim', () => {
  const bad = [];
  for (const m of Object.keys(OWN).filter((k) => POOLS[k])) for (const hi of [true, false]) {
    const it = [m, 0, 0, 0, 0, 1], W = standing(it, hi, POOLS[m][0]), T = standing(it, hi), edge = new Map(), key = (i) => [W[i], W[i + 1], W[i + 2]].map((v) => v.toFixed(3)).join();
    assert.ok(W.length <= 360, `${m}: ${W.length / 9} triangles of water`);
    for (let i = 0; i < W.length; i += 9) for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) { const [p, q] = [key(i + a), key(i + b)].sort(), k = `${p} ${q}`; edge.set(k, edge.has(k) ? null : [i + a, i + b]); }
    for (const e of edge.values()) if (e) for (const t of [0.25, 0.5, 0.75]) {
      const [x, y, z] = [0, 1, 2].map((k) => W[e[0] + k] + (W[e[1] + k] - W[e[0] + k]) * t);      // (stone within a hand's breadth of its edge, higher than the water)
      let h = -Infinity; for (let a = 0; a < 16; a++) for (const r of [0.04, 0.1, 0.16]) h = Math.max(h, top(T, x + r * Math.cos(a * Math.PI / 8), z + r * Math.sin(a * Math.PI / 8)));
      if (!(h > y + 0.005)) bad.push(`${m} ${hi ? 'near' : 'far'} at ${x.toFixed(2)}, ${z.toFixed(2)}: ${(h - y).toFixed(2)} m`);
    }
  }
  assert.ok(Object.keys(OWN).filter((k) => POOLS[k]).length >= 25); assert.deepEqual(bad.slice(0, 12), []);
});

test('no ground shows in the water of a basin', () => {
  // (the survey of the ground is a grid of 2 m: a corner of it in a basin can lie higher than the water, as in the one before the casino; under a stone it does not matter)
  const bad = [];
  for (const it of items.filter(([m]) => OWN[m] && POOLS[m])) for (const pool of POOLS[it[0]]) {
    const W = standing(it, true, pool), T = standing(it, true); let worst = -0.01, where = null;
    for (let i = 0; i < W.length; i += 9) for (let a = 1 / 3; a < 9; a++) for (let b = 1 / 3; a + b < 9; b++) {
      const [x, y, z] = [0, 1, 2].map((k) => W[i + k] + ((W[i + 3 + k] - W[i + k]) * a + (W[i + 6 + k] - W[i + k]) * b) / 9), d = ground(x, z) - y;
      if (d > worst && !(top(T, x, z) > y + d)) { worst = d; where = `${x.toFixed(1)}, ${z.toFixed(1)}`; }
    }
    if (where) bad.push(`${it[0]} at ${where}: ${worst.toFixed(3)} m over the water`);
  }
  assert.deepEqual(bad, []);
});

test('beside the two walks round the amphitheatre of Montbenon water winds down a strip of stone', () => {
  // aerial photo of 2023: a groove a hand wide that swings from side to side every 45 cm, in a pale strip 0.9 m wide; laser: the strip's height [metres from its upper end, height above sea level], 0.05 to 0.15 m over the walk
  const rills = [[-647.96, -647.98, -654.57, -627.66, 21, [[1, 486.07], [5, 485.69], [9, 485.3], [13, 484.95], [17, 484.58], [19, 484.41]]], [-648.06, -701.58, -654.16, -681.37, 20.6, [[1, 488.45], [5, 488.2], [9, 488.06], [13, 487.85], [17, 487.69], [19, 487.56]]]], bad = [];
  for (const [x0, z0, x1, z1, end, Y] of rills) {
    const L = Math.hypot(x1 - x0, z1 - z0), [a, b] = [(x1 - x0) / L, (z1 - z0) / L], its = around((x0 + x1) / 2, (z0 + z1) / 2, L / 2), T = its.flatMap((it) => standing(it, true)), W = its.filter(([m]) => POOLS[m]).flatMap((it) => standing(it, true, POOLS[it[0]][0]));
    const at = (s, c) => [x0 + a * s - b * c, z0 + b * s + a * c], where = (s) => `${at(s, 0).map((v) => v.toFixed(1))}`; let turns = 0, was = 0, way = 0, lo = 1, hi = -1;
    for (const [s, y] of Y) for (const c of [-0.3, 0.3]) { const h = top(T, ...at(s, c)); if (!(Math.abs(h - y) < 0.1)) bad.push(`${where(s)}: the strip ${h.toFixed(2)}, measured ${y}`); }
    for (let s = 0.3; s < end; s += 0.075) {
      const y = Math.min(top(T, ...at(s, -0.3)), top(T, ...at(s, 0.3))), C = []; for (let c = -0.24; c < 0.25; c += 0.02) { const p = at(s, c), w = top(W, ...p); if (w > top(T, ...p) && w < y - 0.02) C.push(c); }
      if (!C.length) { bad.push(`${where(s)}: no water in the strip`); continue; }
      const c = (C[0] + C[C.length - 1]) / 2, d = Math.sign(c - was); if (C[C.length - 1] - C[0] > 0.2) bad.push(`${where(s)}: ${(C[C.length - 1] - C[0]).toFixed(2)} m of water across`); if (d && way && d !== way) turns++; way = d || way; was = c; lo = Math.min(lo, c); hi = Math.max(hi, c);
      for (const e of [-0.34, 0.34]) { const p = at(s, e), over = top(T, ...p) - ground(...p); if (!(over > 0.005 && over < 0.25)) bad.push(`${where(s)}: the strip ${over.toFixed(2)} m over the ground`); }
    }
    if (!(turns > 60 && hi - lo > 0.12 && hi - lo < 0.35)) bad.push(`${where(L / 2)}: ${turns} bends, ${(hi - lo).toFixed(2)} m wide`);
  }
  assert.deepEqual(bad.slice(0, 8), []);
});

test('the rim of the pool at the Promenade Derrière-Bourg lies flush in the lawn (photos)', () => {
  const [p] = data.park.filter((q) => q.kind === 'bourgPool'), { BOURG: B } = LAY, base = PARK.bourgPool.base, T = standing([p.kind, p.x, base, p.z, p.heading, 1], true), bad = [];
  B.ring.forEach((a, i) => {
    if (B.back.includes(i)) return; const b = B.ring[(i + 1) % B.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
    for (const f of [0.1, 0.5, 0.9]) { const m = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], [x, z] = parkPoint(p, m[0] + n[0] * 0.1, m[1] + n[1] * 0.1), y = top(T, ...parkPoint(p, m[0] - n[0] * 0.1, m[1] - n[1] * 0.1)), d = y - ground(x, z); if (z > -526.5 && !(d > -0.03 && d < 0.055)) bad.push(`${x.toFixed(1)}, ${z.toFixed(1)}: ${d.toFixed(2)} m over the lawn`); }      // (behind it, at the ends of the wall, the lawn is higher)
  });
  assert.deepEqual(bad, []);
});

test('one bumps into a raised basin; a pool in the ground lies lower than the ground round it', () => {
  const own = data.park.filter((p) => OWN[p.kind] && p.kind !== 'drinkTap'), bad = [];
  assert.ok(own.length >= 30, `${own.length} fountains of their own`);
  for (const p of own) {
    const solids = parkSolids(p).filter((s) => s.h >= 0.15), at = `${p.kind} at ${p.x}, ${p.z}`;
    if (OWN[p.kind].pit) { const y = ground(...parkPoint(p, ...OWN[p.kind].pit.at)), b = PARK[p.kind].base; if (!(y < b - 0.05)) bad.push(`${at}: the ground in it ${(y - b).toFixed(2)} m`); }
    for (const { circle, ring, h } of solids) {
      const R = ring ?? Array.from({ length: 8 }, (_, i) => [circle[0] + circle[2] * Math.cos((i * Math.PI) / 4), circle[1] + circle[2] * Math.sin((i * Math.PI) / 4)]), [mx, mz] = R.reduce((s, q) => [s[0] + q[0] / R.length, s[1] + q[1] / R.length], [0, 0]);
      R.forEach((a, i) => {      // from every side: the front wheel at the stone
        const b = R[(i + 1) % R.length], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, d = Math.hypot(x - mx, z - mz) || 1, X = x + ((x - mx) * 0.25) / d, Z = z + ((z - mz) * 0.25) / d, y = ground(X, Z);
        if ((PARK[p.kind].base ?? ground(p.x, p.z)) + h - y > 0.2 && !world.collide(X, Z, 0.35, y).hit) bad.push(`${at}: one rides through it at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      });
    }
    if (!solids.length && !OWN[p.kind].pit && !p.kind.startsWith('rill')) bad.push(`${at}: nothing solid`);      // (the rills are no higher than a kerb: see above)
  }
  assert.deepEqual(bad, []);
});

test('one can walk round a fountain: no bench within 1.2 m of it, no bin, post box, bicycle stand or table within 0.7 m', () => {
  const seats = JSON.parse(fs.readFileSync(new URL('../pipeline/props/places.json', import.meta.url))).filter((o) => o.k === 'bench'), bad = [];      // (benches seen on a photo stand where they stand)
  for (const f of data.fountains.filter((q) => q.style === 4 || q.style === 5)) for (const [k, gap] of [['benches', 1.2], ['bins', 0.7], ['postboxes', 0.7], ['racks', 0.7], ['tables', 0.7], ['planters', 0.7]])
    for (const q of data[k]) { const d = Math.hypot(q.x - f.x, q.z - f.z) - f.r; if (d < gap && !(k === 'benches' && seats.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 0.2))) bad.push(`${k} at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}: ${d.toFixed(2)} m from the fountain`); }
  assert.deepEqual(bad, []);
});

test('the models of the fountains: within their limits', () => {
  let near = 0, far = 0;
  for (const k of Object.keys(OWN)) { const [h, l] = [true, false].map((hi) => buildModel(k, hi).attributes.position.count / 3); near += h; far += l; assert.ok(h < 150 || l <= 0.6 * h, `${k}: ${h}, ${l}`); }      // (a stone of a hundred triangles needs no second, simpler one)
  assert.ok(Object.keys(OWN).length >= 40 && near < 32000 && far < 7800, `${Object.keys(OWN).length} kinds, ${near} triangles, from afar ${far}`);
});
