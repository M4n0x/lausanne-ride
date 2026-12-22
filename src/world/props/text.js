// Everything with lettering: street-name plates, tl stop flags and road signs. Drawn by us on one canvas
// atlas (system fonts, no logo files) and shown as merged quads: one draw call.
// Reference: Lausanne plates are blue enamel, white condensed serif capitals, white rim (reports/props/ref).
import * as THREE from 'three';

const W = 2048, H = 4096;
// cell sizes in the atlas; the drawing functions work at DRAW size and are scaled down
const DRAW = { plate: [192, 88], flag: [256, 160], sign: [256, 256] };
const PLATE = [168, 77], FLAG = [200, 125], SIGN = 200;
export const SIGN_KINDS = 9; // one-way, no entry, pedestrian, zone 30, parking, give way, priority, stop, meeting zone

const BLUE = '#1b4fb4', RED = '#c8101a', WHITE = '#f4f4f0';
const SANS = "bold %px 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SERIF = "bold %px Rockwell, 'Roboto Slab', 'Zilla Slab', Georgia, serif";

/** Text centred at (x, y), squeezed to fit maxW. */
function text(g, str, x, y, size, maxW, colour, font = SANS) {
  g.font = font.replace('%', size);
  g.fillStyle = colour;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(str, x, y, maxW);
}

/** Split a street name over at most two balanced lines. */
export function wrap(name) {
  const words = name.split(' ');
  if (words.length < 2 || name.length <= 11) return [name];
  let best = 1, score = Infinity;
  for (let i = 1; i < words.length; i++) {
    const s = Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length);
    if (s < score) { score = s; best = i; }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

function drawPlate(g, name) {
  const [w, h] = DRAW.plate;
  g.fillStyle = WHITE; g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, 9); g.fill();
  g.fillStyle = '#1747ad'; g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 6); g.fill();
  const lines = wrap(name.toLocaleUpperCase('fr-CH'));
  lines.forEach((l, i) => text(g, l, w / 2, h / 2 + (lines.length === 1 ? 0 : i ? 18 : -18), 31, w - 24, WHITE, SERIF));
}

function drawFlag(g, name, lines) {
  const [w, h] = DRAW.flag;
  g.fillStyle = WHITE; g.fillRect(0, 0, w, h);
  g.fillStyle = BLUE; g.fillRect(0, 0, w, 58);
  g.font = "italic bold 46px 'Helvetica Neue', Arial, sans-serif";
  g.fillStyle = WHITE; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('tl', 14, 30);
  text(g, 'arrêt', w - 48, 32, 22, 80, WHITE);
  text(g, name, w / 2, 86, 32, w - 16, '#14161a');
  const list = lines ? lines.split(' ') : [];
  list.forEach((n, i) => {
    const x = w / 2 + (i - (list.length - 1) / 2) * 48;
    g.fillStyle = BLUE; g.beginPath(); g.roundRect(x - 21, 112, 42, 38, 6); g.fill();
    text(g, n, x, 132, 27, 38, WHITE);
  });
}

function disc(g, r, colour) { g.fillStyle = colour; g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.fill(); }
function poly(g, pts, colour) { g.fillStyle = colour; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
function walker(g, x, y, s, colour) {
  g.fillStyle = g.strokeStyle = colour;
  g.beginPath(); g.arc(x, y - 30 * s, 8 * s, 0, 7); g.fill();
  g.lineWidth = 8 * s; g.lineCap = 'round';
  for (const [a, b, c, d] of [[0, -20, -3, 6], [-3, 6, -14, 30], [-3, 6, 12, 28], [-1, -14, 15, -2], [-1, -14, -14, -1]]) {
    g.beginPath(); g.moveTo(x + a * s, y + b * s); g.lineTo(x + c * s, y + d * s); g.stroke();
  }
}

/** Swiss road signs, each on a transparent 256 px cell. */
function drawSign(g, kind) {
  const zone = (inner) => {
    g.fillStyle = WHITE; g.fillRect(28, 4, 200, 248);
    g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(34, 10, 188, 236);
    text(g, 'ZONE', 128, 40, 40, 170, '#111');
    inner();
  };
  if (kind === 0) { // one way: blue square, white arrow
    g.fillStyle = BLUE; g.fillRect(12, 12, 232, 232);
    poly(g, [[128, 34], [186, 108], [148, 108], [148, 224], [108, 224], [108, 108], [70, 108]], WHITE);
  } else if (kind === 1) {
    disc(g, 124, WHITE); disc(g, 118, RED); g.fillStyle = WHITE; g.fillRect(50, 108, 156, 40);
  } else if (kind === 2) zone(() => { g.fillStyle = BLUE; g.beginPath(); g.arc(128, 152, 82, 0, 7); g.fill(); walker(g, 108, 160, 1.45, WHITE); walker(g, 160, 170, 1.05, WHITE); });
  else if (kind === 3) zone(() => { g.fillStyle = RED; g.beginPath(); g.arc(128, 152, 82, 0, 7); g.fill(); g.fillStyle = WHITE; g.beginPath(); g.arc(128, 152, 64, 0, 7); g.fill(); text(g, '30', 128, 156, 76, 110, '#111'); });
  else if (kind === 4) { g.fillStyle = BLUE; g.fillRect(12, 12, 232, 232); text(g, 'P', 128, 136, 190, 200, WHITE); }
  else if (kind === 5) { poly(g, [[4, 24], [252, 24], [128, 244]], RED); poly(g, [[46, 49], [210, 49], [128, 194]], WHITE); }
  else if (kind === 6) { poly(g, [[128, 4], [252, 128], [128, 252], [4, 128]], WHITE); poly(g, [[128, 20], [236, 128], [128, 236], [20, 128]], '#222'); poly(g, [[128, 30], [226, 128], [128, 226], [30, 128]], '#f3c316'); }
  else if (kind === 7) {
    const oct = (r) => Array.from({ length: 8 }, (_, i) => [128 + r * Math.cos((i + 0.5) * Math.PI / 4), 128 + r * Math.sin((i + 0.5) * Math.PI / 4)]);
    poly(g, oct(132), WHITE); poly(g, oct(124), RED); text(g, 'STOP', 128, 132, 78, 200, WHITE);
  } else {
    g.fillStyle = BLUE; g.fillRect(12, 12, 232, 232);
    walker(g, 80, 120, 1.7, WHITE); walker(g, 140, 150, 1.1, WHITE);
    g.fillStyle = WHITE; g.fillRect(150, 70, 70, 80); g.fillStyle = BLUE; g.fillRect(162, 82, 46, 30);
    text(g, '20', 128, 212, 52, 110, WHITE);
  }
}

/** Where each thing sits in the atlas: {x, y, w, h} in pixels. */
export function layout(data) {
  const plateNames = [...new Set(data.plates.map((p) => p.name))];
  const flags = [...new Set(data.stops.map((s) => `${s.name}|${s.lines}`))];
  const cells = new Map();
  let y = 0;
  const grid = (keys, [w, h]) => {
    const per = Math.floor(W / w);
    keys.forEach((k, i) => cells.set(k, { x: (i % per) * w, y: y + Math.floor(i / per) * h, w, h }));
    y += Math.ceil(keys.length / per) * h;
  };
  grid([...Array.from({ length: SIGN_KINDS }, (_, k) => `sign:${k}`), 'grey'], [SIGN, SIGN]);
  grid(flags.map((f) => `flag:${f}`), FLAG);
  grid(plateNames.map((n) => `plate:${n}`), PLATE);
  return { cells, height: y, plateNames, flags };
}

export function createText(data, ground) {
  const { cells } = layout(data);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  for (const [key, c] of cells) {
    g.save();
    g.translate(c.x, c.y);
    const [kind, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (DRAW[kind]) g.scale(c.w / DRAW[kind][0], c.h / DRAW[kind][1]);
    if (kind === 'sign') drawSign(g, +rest);
    else if (kind === 'flag') drawFlag(g, ...rest.split('|'));
    else if (kind === 'plate') drawPlate(g, rest);
    else { g.fillStyle = '#8a8f91'; g.fillRect(0, 0, c.w, c.h); }
    g.restore();
  }

  const pos = [], nor = [], uv = [];
  const v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  /** quad of size w×h at local (lx, y, lz) facing local yaw (0 = -z) of an item at heading. */
  const quad = (it, key, w, h, lx, y, lz, yaw = 0, mirrorShape = false) => {
    const c = cells.get(key), a = -it.heading, gy = ground(it.x, it.z) - 0.03;
    const centre = new THREE.Vector3(lx, y, lz).applyAxisAngle(up, a).add(v.set(it.x, gy, it.z));
    const right = new THREE.Vector3(-1, 0, 0).applyAxisAngle(up, a + yaw), n = new THREE.Vector3(0, 0, -1).applyAxisAngle(up, a + yaw);
    let u0 = c.x / W, u1 = (c.x + c.w) / W;
    if (mirrorShape) [u0, u1] = [u1, u0];
    const v0 = 1 - (c.y + c.h) / H, v1 = 1 - c.y / H;
    const corner = (sx, sy) => centre.clone().addScaledVector(right, (sx * w) / 2).addScaledVector(up, (sy * h) / 2);
    const P = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    const T = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...P[i].toArray()); nor.push(...n.toArray()); uv.push(...T[i]); }
  };
  for (const p of data.plates) quad(p, `plate:${p.name}`, 0.64, 0.29, 0, 2.9, -0.015);
  for (const s of data.stops) {
    const key = `flag:${s.name}|${s.lines}`;
    // flag stands across the pavement so it reads for people walking along the street
    quad(s, key, 0.58, 0.36, 0, 2.82, 0, Math.PI / 2);
    quad(s, key, 0.58, 0.36, 0, 2.82, 0, -Math.PI / 2);
  }
  for (const s of data.roadsigns) {
    const size = s.kind === 2 || s.kind === 3 ? 0.8 : 0.64;
    quad(s, `sign:${s.kind}`, size, size, 0, 2.42, -0.045);
    // unlettered grey back, inside the outline of the face
    const [bw, by] = s.kind === 1 || s.kind === 7 ? [0.68, 2.42] : s.kind === 5 || s.kind === 6 ? [0.34, 2.5] : [0.78, 2.42];
    quad(s, 'grey', size * bw, size * bw, 0, by, -0.03, Math.PI);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.35, metalness: 0.05 });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'props:text';
  return { mesh, dispose() { geo.dispose(); map.dispose(); material.dispose(); } };
}
