// The names on the steps up through the Olympic park (w19, report 122): on every second riser from the quay upwards the Games and who lit their flame.
// Order, wording and place up to 1984: free photos of the steps (2015 to 2022). From 1988 on: Wikipedia, "List of torchbearers who have lit the Olympic cauldron",
// in the same order and spelling; the last two risers stay blank. Node-safe but for `engrave` (canvas). One texture of 512 x 512, one draw call, only near by.
import { treads } from '../stairs/mesh.js';

/** Flight -> its lines from the lowest riser up ('' = blank): [left of the middle joint, right of it]. */
export const LINES = {
  1494542506: { from: 0, names: [["CEUX QUI ONT ALLUMÉ LA VASQUE OLYMPIQUE", 'THOSE WHO LIT THE OLYMPIC CAULDRON'], ['1936  BERLIN', 'F. Schilgen'], ['1948  LONDON', 'J. Mark'], ['1952  OSLO', 'E. Nansen'], ['1952  HELSINKI', 'H. Kolehmainen']] },
  44784274: { from: 1, names: [["1956  CORTINA D'AMPEZZO", 'G. Caroli'], ['1956  MELBOURNE', 'R. Clarke'], ['1960  SQUAW VALLEY', 'K.C. Henry'], ['1960  ROME', 'G. Peris'], ['1964  INNSBRUCK', 'J. Rieder'],
    ['1964  TOKYO', 'Y. Sakai'], ['1968  GRENOBLE', 'A. Calmat'], ['1968  MEXICO', 'E. Basilio Sotelo'], ['1972  SAPPORO', 'H. Takada'], ['1972  MUNICH', 'G. Zahn'], ['1976  INNSBRUCK', 'C. Haas, J. Feistmantl'],
    ['1976  MONTREAL', 'S. Henderson, S. Préfontaine'], ['1980  LAKE PLACID', 'C.M. Kerr'], ['1980  MOSCOW', 'S. Belov'], ['1984  SARAJEVO', 'S. Dubravčić'], ['1984  LOS ANGELES', 'R. Johnson']] },
  339247314: { from: 1, names: [['1988  CALGARY', 'R. Perry'], ['1988  SEOUL', 'Chung S., Sohn M., Kim W.'], ['1992  ALBERTVILLE', 'M. Platini, F.-C. Grange'], ['1992  BARCELONA', 'A. Rebollo'], ['1994  LILLEHAMMER', 'Haakon'],
    ['1996  ATLANTA', 'M. Ali'], ['1998  NAGANO', 'M. Ito'], ['2000  SYDNEY', 'C. Freeman'], ['2002  SALT LAKE CITY', 'US Hockey Team 1980'], ['2004  ATHENS', 'N. Kaklamanakis'], ['2006  TURIN', 'S. Belmondo'],
    ['2008  BEIJING', 'Li Ning'], ['2010  VANCOUVER', 'W. Gretzky'], ['2012  LONDON', 'seven young athletes'], ['2014  SOCHI', 'I. Rodnina, V. Tretiak'], ['2016  RIO', 'V. Cordeiro de Lima'], ['2018  PYEONGCHANG', 'Yuna Kim'],
    ['2020  TOKYO', 'N. Osaka'], ['2022  BEIJING', 'D. Ilhamjan, Zhao J.']] },
};
const CAP = 0.045;             // m: height of a capital

/** The risers of a flight from its foot: { x, z (middle of the tread's edge), tx, tz (uphill), y0, y1 }. */
export function risers(f) {
  const P = [], p = f.p; let s = 0;
  for (let i = 0; i + 1 < p.length; i += 2) { if (i) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); P.push([s, p[i], p[i + 1]]); }
  const scale = s / f.y[f.y.length - 2], T = treads(f), out = [];
  for (let k = 0; k + 1 < T.length; k++) {
    const y0 = typeof T[k][2] === 'number' ? T[k][2] : T[k][2][1], y1 = typeof T[k + 1][2] === 'number' ? T[k + 1][2] : T[k + 1][2][0];
    if (y1 - y0 < 0.05) continue;
    const at = T[k][1] * scale; let i = 0; while (i + 2 < P.length && P[i + 1][0] < at) i++;
    const [a, ax, az] = P[i], [b, bx, bz] = P[i + 1], t = (at - a) / (b - a);
    out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, tx: (bx - ax) / (b - a), tz: (bz - az) / (b - a), y0, y1 });
  }
  return out;
}

/** What stands where: { left, right, ...riser }. */
export function inscriptions(flights) {
  return Object.entries(LINES).flatMap(([id, { from, names }]) => {
    const f = flights.find((q) => q.id === +id), R = f ? risers(f) : [];
    return names.flatMap(([left, right], i) => (R[from + 2 * i] ? [{ left, right, flight: f, ...R[from + 2 * i] }] : []));
  });
}

/** The mesh (browser): dark letters cut into the risers. */
export function engrave(THREE, flights) {
  const L = inscriptions(flights), N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'); let size = 24, at = null;
  const words = L.flatMap((l) => [l.left, l.right]);
  for (; size > 7 && !at; size--) {            // the largest letters with which all lines find room, on shelves
    g.font = `500 ${size}px Futura, "Century Gothic", Jost, "Avenir Next", Arial, sans-serif`;
    const h = Math.ceil(size * 1.25), q = []; let x = 0, y = 0;
    for (const w of words) { const len = Math.ceil(g.measureText(w).width) + 3; if (x + len > N) { x = 0; y += h; } q.push([x, y, len, h]); x += len; }
    if (y + h <= N) at = q;
  }
  size++;
  g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; words.forEach((w, i) => g.fillText(w, at[i][0] + 1, at[i][1] + size));
  const pos = [], nor = [], uv = [], idx = [], m = CAP / (0.72 * size);
  L.forEach((l, i) => [-1, 1].forEach((side, k) => {
    const [x, y, w, h] = at[2 * i + k], len = Math.min(w * m, l.flight.w / 2 - 0.15), tall = h * m, rx = -l.tz, rz = l.tx, a = side < 0 ? -0.05 - len : 0.05, base = l.y1 - Math.min(0.105, (l.y1 - l.y0) * 0.68) - (h - size) * m;
    const o = pos.length / 3;
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { pos.push(l.x + rx * (a + s * len) - l.tx * 0.005, base + t * tall, l.z + rz * (a + s * len) - l.tz * 0.005); nor.push(-l.tx, 0, -l.tz); uv.push((x + s * w) / N, 1 - (y + (1 - t) * h) / N); }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }));
  const geo = new THREE.BufferGeometry(), map = new THREE.CanvasTexture(cv);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  map.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ color: 0x62625f, roughness: 0.95, alphaMap: map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv).a;'); };
  mat.customProgramCacheKey = () => 'olympic-names';
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'hero-lakeside:names'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  geo.computeBoundingSphere();
  return mesh;
}
