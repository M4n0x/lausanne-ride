// Dock layout — shared by the pipeline, the colliders and the renderer. Node-safe (no three.js, no DOM).
//
// Dock frame: the row of posts runs along u = (sin h, −cos h) (h = dock.heading, clockwise from north),
// centred on (dock.x, dock.z). Parked bikes stick out to the right of the row, n = (cos h, sin h),
// front wheel in the post. The terminal totem stands at the −u end. The spawn pose is beside the row on
// the bikes' side, SPAWN_OFFSET m out, so the player's bike looks like it just left the empty slot.
// A station on painted bays beside a street (report 150) says what differs, all optional: `step` m between the posts,
// `slant` radians its bikes are turned from square to the row (+ towards +u), `totem` [u, n] of the terminal,
// `painted` true: its ground are the white bays of the street survey, no plate is drawn under it.

export const POST_SPACING = 0.9;  // m between docking posts
export const BIKE_LENGTH = 1.75;  // m, parked bike from post to rear wheel
export const SPAWN_OFFSET = 3.4;  // m from the posts line to the spawn point
export const RANGE = 6;           // m around a dock: its spawn pose is inside, story posts stay outside

export function dockLayout(dock) {
  const h = dock.heading || 0;
  const ux = Math.sin(h), uz = -Math.cos(h);
  const nx = Math.cos(h), nz = Math.sin(h);
  const N = dock.capacity || 10, step = dock.step || POST_SPACING, slant = dock.slant || 0;
  const half = ((N - 1) * step) / 2, lean = Math.tan(slant), deep = BIKE_LENGTH * Math.cos(slant);
  const at = (u, n) => [dock.x + ux * u + nx * n, dock.z + uz * u + nz * n];
  const [terminalU, terminalN] = dock.totem || [-half - 1.1, 0.1];
  const uMin = Math.min(-half, terminalU);
  return {
    ux, uz, nx, nz, half, terminalU, slant, at,
    /** World x,z of the spot t m from the post at u along the bike parked in it. */
    along: (u, t) => at(u + t * Math.sin(slant), t * Math.cos(slant)),
    /** Post i (0..N-1): world x,z and the slot's u coordinate. */
    posts() {
      const out = [];
      for (let i = 0; i < N; i++) {
        const u = -half + i * step;
        const [x, z] = at(u, 0);
        out.push({ i, u, x, z });
      }
      return out;
    },
    terminal() { const [x, z] = at(terminalU, terminalN); return { x, z }; },
    /** Sample points covering posts + bikes + terminal, grown by `margin`, every `step` m. */
    footprint(margin = 0.4, step = 0.5) {
      const pts = [];
      const u0 = uMin - 0.4 - margin, u1 = half + 0.4 + margin;
      const n0 = Math.min(0, terminalN) - 0.35 - margin, n1 = deep + 0.15 + margin;
      for (let u = u0; u <= u1 + 1e-6; u += step) for (let n = n0; n <= n1 + 1e-6; n += step) pts.push(at(u + Math.max(0, n) * lean, n));
      return pts;
    },
    spawnPoint() { const [x, z] = at(0, SPAWN_OFFSET); return { x, z }; },
    /** Distance from a point to the dock (row segment incl. terminal). */
    distance(x, z) {
      const dx = x - dock.x, dz = z - dock.z;
      const u = Math.max(uMin, Math.min(half, dx * ux + dz * uz));
      const n = dx * nx + dz * nz;
      const du = dx * ux + dz * uz - u;
      return Math.hypot(du, Math.max(0, Math.abs(n - 0.8) - 0.8));
    },
  };
}

/** Collider circles {x, z, r, h} (h = height above ground) for posts, parked bikes and the terminal. */
export function dockCircles(dock, isSpawn) {
  const L = dockLayout(dock);
  const empty = emptySlots(dock, isSpawn);
  const out = [];
  for (const p of L.posts()) {
    out.push({ x: p.x, z: p.z, r: 0.14, h: 1.0 });
    if (empty.has(p.i)) continue;
    for (const t of [0.55, BIKE_LENGTH - 0.45]) { const [x, z] = L.along(p.u, t); out.push({ x, z, r: 0.32, h: 1.1 }); }
  }
  const t = L.terminal();
  out.push({ x: t.x, z: t.z, r: 0.35, h: 2.2 });
  return out;
}

/** Which slots are empty (deterministic per dock; the spawn dock always has the middle slot free). */
export function emptySlots(dock, isSpawn) {
  const N = dock.capacity || 10;
  let s = 0;
  for (const c of String(dock.id)) s = (s * 33 + c.charCodeAt(0)) >>> 0;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const empty = new Set();
  const nEmpty = 1 + Math.floor(rand() * 3); // 1..3 free slots
  while (empty.size < nEmpty) empty.add(Math.floor(rand() * N));
  if (isSpawn) empty.add(Math.floor(N / 2));
  return empty;
}
