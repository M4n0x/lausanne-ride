// Bus shelters: what their models (shelter-models.js), glass and lettering (index.js, text.js), colliders and the pipeline share. Places and sizes, measured one by one:
// pipeline/props/shelters.json. Node-safe, no three.js.
// A shelter's own axes: u to the right of somebody who waits in it and looks at the street, v towards its back; the middle of the roof is 0, 0; its floor is 0.
export const SHELTER_KINDS = ['city', 'pully', 'small', 'canopy'];
/** Metres. rear: from the rear edge of the roof forward to the glass of the back wall, to its columns, to the posts at the front of the end walls; end: from the end of the roof to the end wall;
 *  stub: how far the plinth of the back wall runs on past the left end wall; plinth: its height; base: how deep its posts go into the ground. */
export const CITY = { pane: 1.7, high: 2.6, tilt: 0.05, glass: 0.3, column: 0.75, front: 1.45, end: 0.45, stub: 0.9, plinth: 0.58, frame: 2.2, base: 0.75, seat: 3.2 };
export const PULLY = { pane: 1.75, high: 2.6, post: 0.5, front: 1.4, end: 0.35, plinth: 0.48, frame: 2.2 };
export const UNIT = 7.32;      // one unit of the planted canopy at the Place Chauderon: two trays

export const shelterAt = (s, u, v) => { const c = Math.cos(s.heading), k = Math.sin(s.heading); return [s.x + u * c - v * k, s.z + u * k + v * c]; };
export const shelterLocal = (s, x, z) => { const c = Math.cos(s.heading), k = Math.sin(s.heading), a = x - s.x, b = z - s.z; return [a * c + b * k, -a * k + b * c]; };
const isCity = (s) => s.kind === 'city';
/** City shelters are 2.1 or 2.75 m deep; where a wall leaves less room 1.7 or 1.25 m: whatever is measured from the rear edge is as much nearer to it. */
export const across = (s) => (isCity(s) ? s.w / (s.w > 2.4 ? 2.75 : 2.1) : 1);
/** The level of its floor: the middle one of five points along its front posts. The shelter itself is level, its posts and plinths reach the ground on a slope. */
export function shelterFloor(s, ground) {
  return [-1, -0.5, 0, 0.5, 1].map((t) => ground(...shelterAt(s, t * (s.l / 2 - 0.45), s.w / 2 - 1.45 * across(s)))).sort((a, b) => a - b)[2];
}
/** How many panes the roof has. */
export const panesOf = (s) => Math.round(s.l / (s.w < 1.5 ? 1.42 : 1.68));

/** What it is built of: [model, u, v, scale along u, scale along v, on the ground of its own place?]. joined: 'r' / 'l' the next roof follows at its right / left end: no end wall there; desk: a ticket machine and a bin stand outside its right end. */
export function shelterParts(s) {
  const n = panesOf(s), out = [], R = s.w / 2, box = s.l / 2;
  if (isCity(s)) {
    const D = s.w > 2.4 ? 'Deep' : '', k = across(s);
    if (n === 4 && !s.joined) out.push([`shelterFour${D}`, 0, 0, s.l / 6.8, k]);
    else {
      const p = s.l / n, seats = Math.max(1, Math.round(s.l / 6.8));
      for (let i = 0; i < n; i++) out.push([`shelterBay${D}`, (i + 0.5) * p - box, 0, p / CITY.pane, k]);
      for (let i = 0; i < seats; i++) out.push(['shelterSeat', ((i + 0.5) / seats - 0.5) * s.l, R, Math.min(1, (s.l / seats - 2.4) / CITY.seat), k]);
      if (s.joined !== 'r') out.push([`shelterEndRight${D}`, box, 0, 1, k]);
      if (s.joined !== 'l') out.push(['shelterEndLeft', -box, R, 1, k]);
      out.push(['shelterBoard', box - (s.joined === 'r' ? 0.6 : 0), R, 1, k]);
    }
  } else if (s.kind === 'pully') out.push(['shelterPully', 0, 0, s.l / 7, s.w / 2]);
  else if (s.kind === 'small') out.push(['shelterSmall', 0, 0, s.l / 4.2, s.w / 1.5]);
  else if (s.kind === 'canopy') { const m = Math.round(s.l / UNIT); for (let i = 0; i < m; i++) out.push(['shelterTray', ((i + 0.5) / m - 0.5) * s.l, 0, s.l / m / UNIT, s.w / 2.9]); }
  if (s.desk) out.push(['shelterDesk', box, R, 1, 1, true]);
  return out;
}

/** Its clear glass, upright panes from (u0, v0) to (u1, v1) between two heights over the floor. */
export function shelterGlass(s) {
  const R = s.w / 2, L = s.l / 2, out = [], k = s.h / CITY.high, q = across(s);
  if (isCity(s)) {
    const v = R - CITY.glass * q, f = R - CITY.front * q, a = -L + (s.joined === 'l' ? 0 : CITY.end), b = L - (s.joined === 'r' ? 0 : CITY.end);
    out.push([a, v, b, v, CITY.plinth, CITY.frame - 0.03]);
    if (s.joined !== 'l') out.push([a, f, a, v, 0.6, CITY.frame - 0.03]);
    if (s.joined !== 'r') out.push([b, f, b, v, 0.6, CITY.frame - 0.03]);
  } else if (s.kind === 'pully') {
    const v = R - 0.42, u = L - PULLY.end;
    out.push([-u, v, u, v, 0.35, 2.2]);
    for (const q of [-u, u]) out.push([q, R - PULLY.front, q, v, PULLY.plinth, PULLY.frame]);
  } else if (s.kind === 'small') {
    const v = R - 0.12, u = L - 0.15;
    out.push([-u, v, u, v, 0.15, 2.3]);
    for (const q of [-u, u]) out.push([q, 0, q, v, 0.15, 2.3]);
  }
  return out.map(([a, b, c, d, y0, y1]) => [a, b, c, d, y0 * k, y1 * k]);
}

/** What is written on it: { what: 'strip' (the name upright at the front of the right end), 'band' (over the back glass), 'times' (the board beside it), w, h, u, y, v, yaw: 0 = towards the street }. */
export function shelterSigns(s) {
  const R = s.w / 2, L = s.l / 2, k = s.h / CITY.high, q = across(s), out = [], add = (what, w, h, u, y, v, yaw = 0) => out.push({ what, w, h: h * k, u, y: y * k, v, yaw });
  if (isCity(s)) {
    const e = s.joined === 'r' ? 0.6 : 0;
    add('band', 1.7, 0.25, L - e - 2.8, 2.02, R - (CITY.glass + 0.042) * q); add('times', 0.58, 0.94, L - e - 1.05, 1.5, R - (CITY.glass + 0.052) * q);
    if (!e) for (const f of [-1, 1]) add('strip', 0.2 * q, 1.6, L - CITY.end + f * 0.016, 1.4, R - (CITY.front - 0.14) * q, f * -Math.PI / 2);
  } else if (s.kind === 'pully') {
    add('band', 1.6, 0.25, L - 2.625, 2.02, R - 0.445); add('times', 0.86, 0.86, L - 1.05, 1.5, R - 0.452);
    for (const f of [-1, 1]) add('strip', 0.25, 1.68, L - PULLY.end + f * 0.016, 1.36, R - PULLY.front + 0.17, f * -Math.PI / 2);
  } else if (s.kind === 'small') add('band', 1.6, 0.25, 0, 2.08, R - 0.16);
  return out;
}

/** The line in the middle of its depth from end to end, with its ticket machine and bin: [x0, z0, x1, z1], for whatever keeps away from it. */
export const shelterLine = (s) => [...shelterAt(s, -s.l / 2, 0), ...shelterAt(s, s.l / 2 + (s.desk ? 1 : 0), 0)];

/** What one runs into: { ring: [[x, z] …], h } on the map. */
export function shelterSolids(s) {
  const R = s.w / 2, L = s.l / 2, q = [], n = across(s), box = (u0, v0, u1, v1, h) => q.push([[u0, v0], [u1, v0], [u1, v1], [u0, v1], h]);
  if (isCity(s)) {
    const a = -L + CITY.end, b = L - CITY.end, g = R - CITY.glass * n;
    box(s.joined === 'l' ? -L : a - CITY.stub, R - 0.55 * n, s.joined === 'r' ? L : b, R - 0.05 * n, CITY.plinth);
    box(s.joined === 'l' ? -L : a, g - 0.04, s.joined === 'r' ? L : b, g + 0.04, CITY.frame);
    for (const [u, end] of [[a, 'l'], [b, 'r']]) if (s.joined !== end) box(u - 0.05, R - CITY.front * n - 0.03, u + 0.05, g, CITY.frame);
    for (const [m, u, , k] of shelterParts(s)) if (m === 'shelterSeat' || m.startsWith('shelterFour')) box(u - 1.6 * k, R - 1.27 * n, u + 1.6 * k, R - 0.55 * n, 0.45);
  } else if (s.kind === 'pully') {
    const u = L - PULLY.end;
    box(-u, R - 0.62, u, R - 0.36, PULLY.frame);
    for (const e of [-u, u]) box(e - 0.13, R - PULLY.front, e + 0.13, R - 0.36, PULLY.frame);
    box(-u + 1, R - 1.1, u - 1, R - 0.62, 0.46);
  } else if (s.kind === 'small') {
    const u = L - 0.15;
    box(-u, R - 0.16, u, R - 0.08, 2.3);
    for (const e of [-u, u]) box(e - 0.04, 0, e + 0.04, R - 0.1, 2.3);
  } else if (s.kind === 'canopy') for (const [, u, , k] of shelterParts(s)) for (const e of [-0.33, 0.33]) box(u + e * UNIT * k - 0.09, 0.11, u + e * UNIT * k + 0.09, 0.29, 2.3);
  else for (const [a, b, c, d] of shelterGlass(s)) box(Math.min(a, c) - 0.04, Math.min(b, d) - 0.04, Math.max(a, c) + 0.04, Math.max(b, d) + 0.04, 2.45);
  if (s.desk) { box(L - 0.33, R - 0.85, L + 0.37, R - 0.35, 1.9); box(L + 0.5, R - 0.83, L + 0.96, R - 0.37, 1.1); }      // the ticket machine and the bin beside the right end
  return q.map((c) => ({ ring: c.slice(0, 4).map(([u, v]) => shelterAt(s, u, v)), h: c[4] }));
}
