// World boundary aura geometry — pure math, Node-safe (no three.js, no DOM).
//
// Builds a continuous terrain-hugging vertical curtain along the land perimeter of CONFIG.bounds
// (West → rounded NW corner → North → rounded NE corner → East), sitting just outside the
// CollisionWorld map-edge walls (±1245, −1495) so the rider stops right before the shimmering veil.
// Where the West and East edges enter Lake Geneva, the curtain continues past the shoreline and
// smoothly dissolves into lake mist, leaving Lake Geneva and the Alps panorama to the south open.

export const BOUNDARY = Object.freeze({
  offset: 4.0,          // m inside CONFIG.bounds (collision wall is at 5.0 m → veil sits 1.0 m past collision)
  sealOffset: 3.85,     // m inside CONFIG.bounds for the depth-sealing core (0.15 m behind aura, seals everything behind it from GTAO)
  step: 6.0,            // m between columns along straight sides
  cornerRadius: 2.0,    // m bevel radius at NW / NE corners (still ≥ 0.4 m outside collision corners)
  cornerSteps: 5,       // smooth subdivisions per rounded corner
  below: 12.0,          // m buried below terrain so slopes / retaining walls never show a gap
  height: 145.0,        // m above smoothed terrain to mesh top (upper translucent curtains dissolve cleanly before top)
  sealHeight: 46.0,     // m above smoothed terrain for the opaque depth-seal core (blocks GTAO of hidden geometry)
  waterSolid: 24.0,     // m past the last dry-land point where West/East curtains begin their coastal taper
  waterFade: 210.0,     // m over open water where West/East curtains slope down & dissolve into lake mist
  smoothPasses: 2,      // gentle ground-line smoothing passes along the perimeter
  rows: Object.freeze([-12.0, 0.0, 2.0, 8.0, 24.0, 46.0, 88.0, 145.0]),
  sealRows: Object.freeze([-12.0, 0.0, 46.0]),
});

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Safe ground elevation (metres a.s.l.) at (x, z), falling back to lakeLevel if out of range. */
function groundAt(hf, x, z, lakeLevel) {
  const y = hf?.getHeight ? hf.getHeight(x, z) : lakeLevel;
  return Number.isFinite(y) ? Math.max(y, lakeLevel) : lakeLevel;
}

/** True when (x, z) is open lake water according to the heightfield. */
function isWater(hf, x, z, lakeLevel) {
  if (hf?.isLake) return !!hf.isLake(x, z);
  return groundAt(hf, x, z, lakeLevel) <= lakeLevel + 0.05;
}

/**
 * Scan the West and East boundary lines from north to south to find the southernmost dry-land z
 * on each side (falling back to bounds.zMax if there is no lake along that edge).
 */
export function findShoreEnds(bounds, heightfield, lakeLevel = heightfield?.lakeLevel ?? 372.13, offset = BOUNDARY.offset) {
  const xW = bounds.xMin + offset;
  const xE = bounds.xMax - offset;
  const z0 = bounds.zMin + offset;
  const z1 = bounds.zMax - offset;
  let westLandMaxZ = z0;
  let eastLandMaxZ = z0;
  let anyWestWater = false;
  let anyEastWater = false;

  for (let z = z0; z <= z1; z += 2) {
    if (isWater(heightfield, xW, z, lakeLevel)) anyWestWater = true;
    else westLandMaxZ = z;
    if (isWater(heightfield, xE, z, lakeLevel)) anyEastWater = true;
    else eastLandMaxZ = z;
  }

  return {
    westLandMaxZ: anyWestWater ? westLandMaxZ : z1,
    eastLandMaxZ: anyEastWater ? eastLandMaxZ : z1,
    westHasLake: anyWestWater,
    eastHasLake: anyEastWater,
  };
}

/**
 * Build the ordered perimeter sample points from south-west → NW corner → north → NE corner → south-east.
 * Each point: { x, z, nx, nz, s, rawY, groundY, endFade, waterMask }.
 * Normals (nx, nz) point INWARD toward the playable city.
 */
export function buildPerimeterPath(bounds, heightfield, opts = {}) {
  const cfg = { ...BOUNDARY, ...opts };
  const lakeLevel = opts.lakeLevel ?? heightfield?.lakeLevel ?? 372.13;
  const xW = bounds.xMin + cfg.offset;
  const xE = bounds.xMax - cfg.offset;
  const zN = bounds.zMin + cfg.offset;
  const zMaxLimit = bounds.zMax - cfg.offset;
  const R = Math.max(0, Math.min(cfg.cornerRadius, (xE - xW) * 0.1, (zMaxLimit - zN) * 0.1));

  const shore = findShoreEnds(bounds, heightfield, lakeLevel, cfg.offset);
  const westEndZ = shore.westHasLake
    ? Math.min(zMaxLimit, shore.westLandMaxZ + cfg.waterSolid + cfg.waterFade)
    : zMaxLimit;
  const eastEndZ = shore.eastHasLake
    ? Math.min(zMaxLimit, shore.eastLandMaxZ + cfg.waterSolid + cfg.waterFade)
    : zMaxLimit;

  const raw = [];
  const push = (x, z, nx, nz, side) => {
    const l = Math.hypot(nx, nz) || 1;
    raw.push({ x, z, nx: nx / l, nz: nz / l, side });
  };

  // 1. West side: south → north (x = xW, inward normal = +x)
  {
    const zStart = westEndZ;
    const zEnd = zN + R;
    const span = Math.max(0, zStart - zEnd);
    const n = Math.max(1, Math.ceil(span / cfg.step));
    for (let i = 0; i <= n; i++) {
      const z = zStart - (span * i) / n;
      push(xW, z, 1, 0, 'west');
    }
  }

  // 2. NW rounded corner: centre (xW + R, zN + R), angle π → 3π/2 (west edge → north edge)
  if (R > 0) {
    const cx = xW + R, cz = zN + R;
    for (let i = 1; i < cfg.cornerSteps; i++) {
      const a = Math.PI + (Math.PI * 0.5 * i) / cfg.cornerSteps;
      const ca = Math.cos(a), sa = Math.sin(a);
      push(cx + ca * R, cz + sa * R, -ca, -sa, 'nw');
    }
  }

  // 3. North side: west → east (z = zN, inward normal = +z)
  {
    const xStart = xW + R;
    const xEnd = xE - R;
    const span = Math.max(0, xEnd - xStart);
    const n = Math.max(1, Math.ceil(span / cfg.step));
    for (let i = 0; i <= n; i++) {
      const x = xStart + (span * i) / n;
      push(x, zN, 0, 1, 'north');
    }
  }

  // 4. NE rounded corner: centre (xE - R, zN + R), angle −π/2 → 0 (north edge → east edge)
  if (R > 0) {
    const cx = xE - R, cz = zN + R;
    for (let i = 1; i < cfg.cornerSteps; i++) {
      const a = -Math.PI * 0.5 + (Math.PI * 0.5 * i) / cfg.cornerSteps;
      const ca = Math.cos(a), sa = Math.sin(a);
      push(cx + ca * R, cz + sa * R, -ca, -sa, 'ne');
    }
  }

  // 5. East side: north → south (x = xE, inward normal = −x)
  {
    const zStart = zN + R;
    const zEnd = eastEndZ;
    const span = Math.max(0, zEnd - zStart);
    const n = Math.max(1, Math.ceil(span / cfg.step));
    for (let i = 0; i <= n; i++) {
      const z = zStart + (span * i) / n;
      push(xE, z, -1, 0, 'east');
    }
  }

  // Arc length, terrain height, water mask, and coastal fade
  const n = raw.length;
  const rawYs = new Float32Array(n);
  const smoothYs = new Float32Array(n);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const p = raw[i];
    if (i > 0) s += Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z);
    p.s = s;
    const y = groundAt(heightfield, p.x, p.z, lakeLevel);
    rawYs[i] = y;
    smoothYs[i] = y;
    p.rawY = y;

    if (p.side === 'west' && shore.westHasLake) {
      const pastShore = p.z - shore.westLandMaxZ;
      p.endFade = 1.0 - smoothstep(cfg.waterSolid, cfg.waterSolid + cfg.waterFade, pastShore);
      p.waterMask = smoothstep(-10, cfg.waterSolid + cfg.waterFade * 0.85, pastShore);
    } else if (p.side === 'east' && shore.eastHasLake) {
      const pastShore = p.z - shore.eastLandMaxZ;
      p.endFade = 1.0 - smoothstep(cfg.waterSolid, cfg.waterSolid + cfg.waterFade, pastShore);
      p.waterMask = smoothstep(-10, cfg.waterSolid + cfg.waterFade * 0.85, pastShore);
    } else {
      p.endFade = 1.0;
      p.waterMask = 0.0;
    }
  }

  // Smooth the ground-contact elevation gently so the luminous base line flows cleanly over curbs/walls
  const scratch = new Float32Array(n);
  for (let pass = 0; pass < cfg.smoothPasses; pass++) {
    for (let i = 0; i < n; i++) {
      const prev = smoothYs[Math.max(0, i - 1)];
      const cur = smoothYs[i];
      const next = smoothYs[Math.min(n - 1, i + 1)];
      scratch[i] = 0.25 * prev + 0.5 * cur + 0.25 * next;
    }
    smoothYs.set(scratch);
  }
  for (let i = 0; i < n; i++) {
    // Keep groundY close to actual ground so the contact rim never floats high above road level
    raw[i].groundY = Math.min(smoothYs[i], rawYs[i] + 0.6);
  }

  return { points: raw, shore, totalLength: s };
}

/**
 * Extrude the perimeter polyline into an indexed vertical curtain mesh.
 * Winding is CCW when viewed from the INSIDE (along the inward normal).
 * Attributes:
 *   positions  Float32Array (3 × V)  world (x, y, z)
 *   normals    Float32Array (3 × V)  inward horizontal unit normal (nx, 0, nz)
 *   wall       Float32Array (4 × V)  [arcLength, relY, endFade, waterMask]
 *   index      Uint32Array           triangle indices
 *   boundsBox  { min: [x,y,z], max: [x,y,z] }
 */
export function buildCurtainGeometry(path, opts = {}) {
  const rows = opts.rows ?? BOUNDARY.rows;
  const pts = path.points;
  const cols = pts.length;
  const rCount = rows.length;
  const vCount = cols * rCount;
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const wall = new Float32Array(vCount * 4);
  const index = new Uint32Array((cols - 1) * (rCount - 1) * 6);

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (let i = 0; i < cols; i++) {
    const p = pts[i];
    const baseY = p.groundY;
    for (let r = 0; r < rCount; r++) {
      const v = i * rCount + r;
      const rel = rows[r];
      // Bottom row always clears raw terrain by at least `below` metres
      const y = r === 0 ? Math.min(p.rawY, baseY) + rel : baseY + rel;
      positions[v * 3] = p.x;
      positions[v * 3 + 1] = y;
      positions[v * 3 + 2] = p.z;
      normals[v * 3] = p.nx;
      normals[v * 3 + 1] = 0;
      normals[v * 3 + 2] = p.nz;
      wall[v * 4] = p.s;
      wall[v * 4 + 1] = y - baseY;
      wall[v * 4 + 2] = p.endFade;
      wall[v * 4 + 3] = p.waterMask;

      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
  }

  let k = 0;
  for (let i = 0; i < cols - 1; i++) {
    const a0 = i * rCount;
    const b0 = (i + 1) * rCount;
    for (let r = 0; r < rCount - 1; r++) {
      // Path runs SW → NW → NE → SE (clockwise seen from above), so (b − a) × up points INWARD;
      // (a, b, a+1) is therefore CCW when viewed from the INSIDE (matching inward vertex normals).
      const a = a0 + r;
      const b = b0 + r;
      index[k++] = a;
      index[k++] = b;
      index[k++] = a + 1;
      index[k++] = b;
      index[k++] = b + 1;
      index[k++] = a + 1;
    }
  }

  return {
    positions,
    normals,
    wall,
    index,
    vertexCount: vCount,
    triangleCount: index.length / 3,
    boundsBox: { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
  };
}

/** Shortest horizontal distance (m) from (x, z) to the three land boundary walls (West, North, East). */
export function distanceToLandBoundary(x, z, bounds, offset = BOUNDARY.offset) {
  const xW = bounds.xMin + offset;
  const xE = bounds.xMax - offset;
  const zN = bounds.zMin + offset;
  const dW = Math.abs(x - xW);
  const dE = Math.abs(xE - x);
  const dN = Math.abs(z - zN);
  return Math.min(dW, dE, dN);
}
