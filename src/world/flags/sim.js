// Real-time aerodynamic Verlet cloth simulator for Lausanne's flags (Node-safe: plain typed arrays).
// Simulates gravity, inextensible structural/shear/bend cloth constraints, nonlinear aerodynamic
// pressure + tangential skin-friction drag in a travelling turbulent Lake Geneva breeze ("le vent"),
// Karman vortex shedding off each flagpole, and cylindrical mast collision/ring tethering.
// Zero per-frame heap allocations; pre-warmed so flags billow organically from the very first frame.

/** Prevailing summer afternoon breeze in Lausanne: south-west → north-east (matches water, grass, boats). */
const WL = Math.hypot(0.78, -0.62);
export const WIND_DIR = [0.78 / WL, -0.62 / WL];

export const FLAG_MODE = {
  HOIST: 0,   // vertical mast with swivel grommets along hoist (free to weathervane & ripple downwind)
  BANNER: 1,  // top horizontal crossbar (potence) + loose mast guide rings along hoist edge (Ouchy, flagCube)
  SLANT: 2,   // slanting facade outrigger pole (Lausanne Palace)
};

export const ATLAS_GRID = 4;
export const ATLAS_SIZE = 1024;
export const ATLAS_PAD = 16;

export const FLAG_TILES = {
  ch: [0, 0],         // Swiss Confederation (1:1 federal cross)
  vd: [1, 0],         // Canton of Vaud (white over green, "LIBERTÉ ET PATRIE")
  lsne: [2, 0],       // City of Lausanne (40% white over 60% crimson)
  ioc: [3, 0],        // Olympic flag (3:2 aspect-compensated interlocking 5 rings)
  bannerRed: [0, 1],  // Drapeaux d'Ouchy red vertical banner
  bannerBlue: [1, 1], // Drapeaux d'Ouchy blue vertical banner
  cubeBlue: [2, 1],   // Place du Port cube banner (blue over white)
  white: [3, 1],      // Plain warm ivory hotel bunting
  navy: [0, 2],       // Deep royal navy hotel flag
  wine: [1, 2],       // Deep wine vertical banner
};

/** Deterministic spatial seed in [0, 1) from world XZ coordinates. */
export function flagSeed(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

const norm3 = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export function resolveBasis(spec) {
  const mode = spec.mode ?? FLAG_MODE.HOIST;
  const seed = spec.seed ?? flagSeed(spec.anchor[0], spec.anchor[2]);
  const down = spec.down ? norm3(spec.down) : [0, -1, 0];
  let fly;
  if (spec.fly) {
    fly = norm3(spec.fly);
  } else {
    const eddy = (seed - 0.5) * 0.18;
    const c = Math.cos(eddy), s = Math.sin(eddy);
    fly = [WIND_DIR[0] * c - WIND_DIR[1] * s, 0, WIND_DIR[0] * s + WIND_DIR[1] * c];
  }
  const nx = down[1] * fly[2] - down[2] * fly[1];
  const ny = down[2] * fly[0] - down[0] * fly[2];
  const nz = down[0] * fly[1] - down[1] * fly[0];
  const nl = Math.hypot(nx, ny, nz) || 1;
  return { mode, seed, fly, down, normal: [nx / nl, ny / nl, nz / nl] };
}

/**
 * Group flag specs into compact spatial clusters (for tight bounding spheres, frustum culling,
 * and near-cascade shadow culling). Each cluster returns { specs, center: [x, y, z], far }.
 */
export function clusterSpecs(specs, radius = 90) {
  const clusters = [];
  for (const s of specs) {
    const [x, y, z] = s.anchor;
    let best = null, bd = radius;
    for (const c of clusters) {
      const d = Math.hypot(x - c.cx, z - c.cz);
      if (d < bd) { bd = d; best = c; }
    }
    if (best) {
      const n = best.specs.length;
      best.cx = (best.cx * n + x) / (n + 1);
      best.cy = (best.cy * n + y) / (n + 1);
      best.cz = (best.cz * n + z) / (n + 1);
      best.far = Math.max(best.far, s.far ?? 600);
      best.specs.push(s);
    } else {
      clusters.push({ cx: x, cy: y, cz: z, far: s.far ?? 600, specs: [s] });
    }
  }
  return clusters.map((c) => ({ specs: c.specs, center: [c.cx, c.cy, c.cz], far: c.far }));
}

const GRAVITY = -9.81;
const AIR_DENSITY = 1.225;
const SUB_DT = 1 / 75;  // 1 substep at 60 Hz, 2 substeps at 30–40 Hz (PBD distance constraints stay unconditionally stable)
const DAMPING = 0.994;  // light internal yarn hysteresis per substep (aerodynamic drag provides real physical damping)

/** Square-root-free red-black Padé distance constraint solver (hoisted for V8 inlining). */
function solvePool(pos, pool) {
  const { n, a, b, l2, wa, wb } = pool;
  for (let c = 0; c < n; c++) {
    const ka = a[c], kb = b[c];
    const dx = pos[kb] - pos[ka], dy = pos[kb + 1] - pos[ka + 1], dz = pos[kb + 2] - pos[ka + 2];
    const d2 = dx * dx + dy * dy + dz * dz;
    const L2 = l2[c];
    const e = (d2 - L2) / (d2 + L2 + 1e-12);
    const ea = e * wa[c], eb = e * wb[c];
    pos[ka] += dx * ea; pos[ka + 1] += dy * ea; pos[ka + 2] += dz * ea;
    pos[kb] -= dx * eb; pos[kb + 1] -= dy * eb; pos[kb + 2] -= dz * eb;
  }
}

/**
 * Aerodynamic Verlet cloth simulation for one or more flags packed into contiguous typed arrays.
 * Attributes `position`, `normal`, and `aFoldAO` are updated in-place for direct GPU upload.
 */
export class FlagCloth {
  constructor(specs) {
    this.specs = specs;
    this.simTime = 0;
    this.warmed = false;
    this.warmStepsLeft = 66; // ~1.1 s at 60 Hz (used by zero-hitch warmBudget)

    let totalVerts = 0, totalIndices = 0;
    const metas = specs.map((spec) => {
      const mode = spec.mode ?? FLAG_MODE.HOIST;
      const nu = spec.segU ?? (mode === FLAG_MODE.BANNER ? 8 : 20);
      const nv = spec.segV ?? (mode === FLAG_MODE.BANNER ? 24 : 14);
      const vCount = (nu + 1) * (nv + 1);
      const iCount = nu * nv * 6;
      const m = { spec, mode, nu, nv, baseV: totalVerts, vCount, baseI: totalIndices, iCount };
      totalVerts += vCount;
      totalIndices += iCount;
      return m;
    });

    this.vertexCount = totalVerts;
    this.triangleCount = totalIndices / 3;
    this.pos = new Float32Array(totalVerts * 3);
    this.prev = new Float32Array(totalVerts * 3);
    this.nrm = new Float32Array(totalVerts * 3);
    this.force = new Float32Array(totalVerts * 3);
    this.invMass = new Float32Array(totalVerts);
    this.foldAO = new Float32Array(totalVerts).fill(1);
    this.clothUV = new Float32Array(totalVerts * 2);
    this.clothM = new Float32Array(totalVerts * 2);
    this.flagInfo = new Float32Array(totalVerts * 4); // W, H, tileId, mode
    this.index = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

    // Pre-bucket constraints into red-black ordered pools (structural, shear, bend) so adjacent
    // iterations never touch the same vertex (eliminates CPU store-to-load forwarding stalls)
    const rawStruct = [], rawShear = [], rawBend = [];

    // Per-flag simulation metadata & pole/pin descriptors
    this.flags = [];
    let iOff = 0;

    for (const m of metas) {
      const { spec, mode, nu, nv, baseV } = m;
      const { seed, fly, down, normal } = resolveBasis(spec);
      const W = spec.width, H = spec.height;
      const tile = FLAG_TILES[spec.pattern] ?? FLAG_TILES.ch;
      const tileId = tile[0] + tile[1] * ATLAS_GRID;
      const offset = spec.offset ?? (mode === FLAG_MODE.HOIST ? 0.06 : 0.055);
      const ax = spec.anchor[0], ay = spec.anchor[1], az = spec.anchor[2];
      // Mast centerline for BANNER sits behind anchor along -fly by mastGap
      const mastGap = mode === FLAG_MODE.BANNER ? (spec.mastGap ?? 0.08) : 0;
      const mastX = ax - fly[0] * mastGap;
      const mastZ = az - fly[2] * mastGap;
      const poleRadius = mode === FLAG_MODE.HOIST ? offset : (spec.poleRadius ?? Math.max(0.035, mastGap - 0.02));

      // Real knitted polyester flag cloth: ~0.135 kg/m² (hoist/slant), outdoor banner cloth ~0.21 kg/m²
      const arealMass = mode === FLAG_MODE.BANNER ? 0.21 : 0.135;
      const cellArea = (W / nu) * (H / nv);
      const baseParticleMass = Math.max(0.002, arealMass * cellArea);
      const row = nu + 1;

      const pinIdx = [];
      const pinPos = [];
      const hoistIdx = []; // hoist edge particles for swivel/ring constraints
      const hoistY = [];
      const hoistPinEnd = []; // 1 for top/bottom grommet, 0 for mid-hoist

      for (let j = 0; j <= nv; j++) {
        const v = j / nv;
        for (let i = 0; i <= nu; i++) {
          const u = i / nu;
          const vi = baseV + j * row + i;
          const k3 = vi * 3, k2 = vi * 2, k4 = vi * 4;

          // Seed initial pose with a gentle natural wind bias + tiny organic asymmetry so flutter starts immediately
          const initWave = Math.sin(u * 6.5 - v * 2.0 + seed * 6.28) * 0.04 * u * W;
          let px, py, pz;
          if (mode === FLAG_MODE.HOIST) {
            const reach = offset + W * u;
            px = ax + fly[0] * reach + normal[0] * initWave;
            py = ay - H * v - 0.08 * W * u * u;
            pz = az + fly[2] * reach + normal[2] * initWave;
          } else if (mode === FLAG_MODE.BANNER) {
            px = ax + fly[0] * (W * u) + down[0] * (H * v) + normal[0] * (Math.sin(v * 7.0 + seed * 6.28) * 0.05 * v);
            py = ay + fly[1] * (W * u) + down[1] * (H * v);
            pz = az + fly[2] * (W * u) + down[2] * (H * v) + normal[2] * (Math.sin(v * 7.0 + seed * 6.28) * 0.05 * v);
          } else {
            // SLANT: hoist along slanted pole, body hanging downward
            px = ax + down[0] * (H * v) + fly[0] * (W * u) + normal[0] * initWave;
            py = ay + down[1] * (H * v) + fly[1] * (W * u) - 0.12 * W * u;
            pz = az + down[2] * (H * v) + fly[2] * (W * u) + normal[2] * initWave;
          }

          this.pos[k3] = this.prev[k3] = px;
          this.pos[k3 + 1] = this.prev[k3 + 1] = py;
          this.pos[k3 + 2] = this.prev[k3 + 2] = pz;
          this.nrm[k3] = normal[0]; this.nrm[k3 + 1] = normal[1]; this.nrm[k3 + 2] = normal[2];
          this.clothUV[k2] = u; this.clothUV[k2 + 1] = v;
          this.clothM[k2] = u * W; this.clothM[k2 + 1] = v * H;
          this.flagInfo[k4] = W; this.flagInfo[k4 + 1] = H; this.flagInfo[k4 + 2] = tileId; this.flagInfo[k4 + 3] = mode;

          // Mass & pinning
          let pinned = false;
          if (mode === FLAG_MODE.BANNER && j === 0) {
            pinned = true; // top crossbar sleeve
          } else if (mode === FLAG_MODE.SLANT && i === 0) {
            pinned = true; // hoist along slanted outrigger pole
          } else if (mode === FLAG_MODE.HOIST && i === 0) {
            // Top & bottom grommets stay at fixed height and swivel on mast; mid-hoist slides loosely beside mast
            hoistIdx.push(vi);
            hoistY.push(ay - H * v);
            hoistPinEnd.push(j === 0 || j === nv ? 1 : 0);
            if (j === 0 || j === nv) pinned = true;
          } else if (mode === FLAG_MODE.BANNER && i === 0 && j > 0) {
            // Vertical banner hoist edge rides alongside the mast with loose guide rings
            hoistIdx.push(vi);
            hoistY.push(ay - H * v);
            // Guide rings at ~25%, 50%, 75%, 100% of banner height
            const isRing = j === nv || j === Math.round(nv * 0.25) || j === Math.round(nv * 0.5) || j === Math.round(nv * 0.75);
            hoistPinEnd.push(isRing ? 1 : 0);
          }

          if (pinned) {
            this.invMass[vi] = 0;
            pinIdx.push(vi);
            pinPos.push(px, py, pz);
          } else {
            // Weighted hem bar along bottom of tall vertical banners (drapes cleanly without flipping over crossbar)
            let mass = baseParticleMass;
            if (mode === FLAG_MODE.BANNER && j === nv) mass *= 3.2;
            else if (mode === FLAG_MODE.BANNER && j === nv - 1) mass *= 1.5;
            else if (i === 0 || i === nu || j === 0 || j === nv) mass *= 1.15; // double-stitched hem weight
            this.invMass[vi] = 1 / mass;
          }
        }
      }

      // Triangles: winding (a, d, c) and (a, c, b) where d = +v (down), b = +u (fly)
      for (let j = 0; j < nv; j++) {
        for (let i = 0; i < nu; i++) {
          const a = baseV + j * row + i;
          const b = a + 1;
          const d = a + row;
          const c = d + 1;
          this.index[iOff++] = a; this.index[iOff++] = d; this.index[iOff++] = c;
          this.index[iOff++] = a; this.index[iOff++] = c; this.index[iOff++] = b;
        }
      }

      // Red-black ordered constraints: even/odd stripes ensure consecutive solves touch disjoint vertices
      const dx = W / nu, dy = H / nv, diag = Math.hypot(dx, dy);
      const pushCon = (arr, a, b, len, stiff) => {
        const wa = this.invMass[a], wb = this.invMass[b], ws = wa + wb;
        if (ws === 0) return;
        arr.push(a * 3, b * 3, len * len, (wa / ws) * stiff, (wb / ws) * stiff);
      };
      // Structural: horizontal even, horizontal odd, vertical even, vertical odd
      for (let p = 0; p < 2; p++) {
        for (let j = 0; j <= nv; j++) for (let i = p; i < nu; i += 2) {
          const a = baseV + j * row + i; pushCon(rawStruct, a, a + 1, dx, 1.0);
        }
      }
      for (let p = 0; p < 2; p++) {
        for (let j = p; j < nv; j += 2) for (let i = 0; i <= nu; i++) {
          const a = baseV + j * row + i; pushCon(rawStruct, a, a + row, dy, 1.0);
        }
      }
      // Shear (diagonal bias): supple woven cloth allows diagonal gravity & wind creases
      for (let p = 0; p < 2; p++) {
        for (let j = p; j < nv; j += 2) for (let i = 0; i < nu; i++) {
          const a = baseV + j * row + i; pushCon(rawShear, a, a + row + 1, diag, 0.36);
        }
      }
      for (let p = 0; p < 2; p++) {
        for (let j = p; j < nv; j += 2) for (let i = 0; i < nu; i++) {
          const a = baseV + j * row + i; pushCon(rawShear, a + 1, a + row, diag, 0.36);
        }
      }
      // Bend (skip-2): soft fabric bending allows rich billowing S-folds; banner top sleeve slightly stiffer to prevent crossbar hinge kink
      for (let p = 0; p < 4; p++) {
        for (let j = 0; j <= nv; j++) for (let i = p; i + 2 <= nu; i += 4) {
          const a = baseV + j * row + i; pushCon(rawBend, a, a + 2, dx * 2, 0.14);
        }
      }
      for (let p = 0; p < 4; p++) {
        for (let j = p; j + 2 <= nv; j += 4) for (let i = 0; i <= nu; i++) {
          const a = baseV + j * row + i;
          const bStiff = (mode === FLAG_MODE.BANNER && j <= 2) ? 0.48 : 0.14;
          pushCon(rawBend, a, a + row * 2, dy * 2, bStiff);
        }
      }

      this.flags.push({
        mode, seed, nu, nv, baseV, vCount: m.vCount, baseI: m.baseI, iCount: m.iCount,
        W, H, ax, ay, az, mastX, mastZ, poleRadius, fly, down, normal,
        pinIdx: Uint32Array.from(pinIdx),
        pinPos: Float32Array.from(pinPos),
        hoistIdx: Uint32Array.from(hoistIdx),
        hoistY: Float32Array.from(hoistY),
        hoistPinEnd: Uint8Array.from(hoistPinEnd),
      });
    }

    const packPool = (raw) => {
      const n = raw.length / 5;
      const a = new Int32Array(n), b = new Int32Array(n);
      const l2 = new Float32Array(n), wa = new Float32Array(n), wb = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        const o = k * 5;
        a[k] = raw[o]; b[k] = raw[o + 1]; l2[k] = raw[o + 2]; wa[k] = raw[o + 3]; wb[k] = raw[o + 4];
      }
      return { n, a, b, l2, wa, wb };
    };
    this.structPool = packPool(rawStruct);
    this.shearPool = packPool(rawShear);
    this.bendPool = packPool(rawBend);
    this.cCount = this.structPool.n + this.shearPool.n + this.bendPool.n;

    this.computeNormals();
  }

  /**
   * Advance cloth physics by `dt` seconds.
   * Primitive args avoid object-shape polymorphism in V8: `normals` (false during warm steps),
   * `maxSubsteps` (1 for true 30 Hz mid-range LOD), `iters` (structural solver passes: 7 close, 4 mid).
   */
  step(dt, worldTime = null, normals = true, maxSubsteps = 4, iters = 7) {
    const clamped = Math.min(Math.max(dt, 0), 0.045);
    if (clamped <= 1e-6) return;
    if (worldTime != null && !this.warmed) this.simTime = worldTime;
    const substeps = Math.max(1, Math.min(maxSubsteps, Math.round(clamped / SUB_DT)));
    const h = clamped / substeps;
    const h2 = h * h;
    const invH = 1 / h;
    const damp = h > 0.02 ? Math.pow(DAMPING, h * 60) : DAMPING;
    const maxAcc = h > 0.02 ? 120 : 220;

    const pos = this.pos, prev = this.prev, force = this.force, invMass = this.invMass;
    const wx0 = WIND_DIR[0], wz0 = WIND_DIR[1];
    const px0 = -wz0, pz0 = wx0; // perpendicular to prevailing wind

    for (let sub = 0; sub < substeps; sub++) {
      this.simTime += h;
      const t = this.simTime;

      // 1. Clear forces and apply gravity
      force.fill(0);
      for (let i = 0, n = this.vertexCount; i < n; i++) {
        const im = invMass[i];
        if (im > 0) force[i * 3 + 1] = GRAVITY / im;
      }

      // 2. Aerodynamic wind forces per flag & per quad (exact symmetric vector area = (d - b) × (c - a))
      for (let fi = 0; fi < this.flags.length; fi++) {
        const fl = this.flags[fi];
        const s = fl.seed;

        // Spatially travelling Lausanne gust field across world XZ (wavelengths ~135 m & ~55 m)
        const wp = (fl.ax * wx0 + fl.az * wz0) * 0.046 - t * 0.52;
        const cp = (fl.ax * px0 + fl.az * pz0) * 0.032 - t * 0.21;
        // Organic non-periodic wind speed (lulls ~4.0 m/s, fresh gusts ~11.2 m/s)
        const gustWave = 0.56
          + 0.24 * Math.sin(wp + s * 1.3)
          + 0.14 * Math.sin(wp * 2.17 + cp + s * 2.9)
          + 0.08 * Math.sin(t * 0.37 + s * 5.7)
          + 0.06 * Math.sin(t * 1.11 + wp * 1.3 - s * 3.1);
        const speed = (fl.mode === FLAG_MODE.SLANT ? 6.6 : fl.mode === FLAG_MODE.BANNER ? 6.4 : 7.8) * Math.max(0.45, Math.min(1.45, gustWave));

        // Slow turbulent wind direction veer (±14° eddies)
        const veer = 0.18 * Math.sin(t * 0.43 + wp * 0.7 + s * 6.2831)
                   + 0.09 * Math.sin(t * 1.07 - cp * 1.1 + s * 11.4);
        const cv = Math.cos(veer), sv = Math.sin(veer);
        const dirX = wx0 * cv - wz0 * sv;
        const dirZ = wx0 * sv + wz0 * cv;
        const bwx = dirX * speed;
        const bwz = dirZ * speed;
        const cwx = -dirZ, cwz = dirX; // cross-wind unit axis perpendicular to instantaneous breeze

        // Aeroelastic Kelvin-Helmholtz / Karman vortex flutter waves (~1.6–2.4 full wavelengths across cloth)
        const isBanner = fl.mode === FLAG_MODE.BANNER;
        const vortexFreq = isBanner
          ? (3.4 + 0.36 * speed)
          : (4.4 + 0.44 * speed) / Math.sqrt(Math.max(fl.W * 0.55, 0.75));
        const vortexAmp = speed * (isBanner ? 0.62 : 0.92);
        const vortexK = isBanner
          ? (6.8 / Math.max(fl.H * 0.55, 1.2))
          : (9.2 / Math.max(fl.W, 0.8));
        const diagK = isBanner ? 2.2 : (3.1 / Math.max(fl.H, 0.8));
        const bwy = speed * (isBanner ? 0.02 : (0.07 + 0.10 * Math.sin(t * 1.35 + s * 8.3)));

        // Realistic knitted bunting drag:
        // - Lower tangential drag (0.068) keeps natural ~15-25° gravity drape & slack for deep billowing S-folds
        // - Banner strip pressure (0.36) gives graceful 15-28° sail billow without blowing cloth over its crossbar
        const cNormal = 0.5 * AIR_DENSITY * (isBanner ? 0.56 : 1.15);
        const cTang = 0.5 * AIR_DENSITY * (isBanner ? 0.055 : 0.068);
        // Active aeroelastic flutter pressure (drives crisp travelling S-waves instead of purely damping flat)
        const flutterGain = isBanner ? 0.30 : 0.34;

        const row = fl.nu + 1, nu = fl.nu, nv = fl.nv, baseV = fl.baseV;
        const flAx = fl.ax, flAy = fl.ay, flAz = fl.az;
        const flyX = fl.fly[0], flyZ = fl.fly[2];
        const phase1 = -t * vortexFreq + s * 6.2831;
        const phase2 = -t * vortexFreq * 1.63 + s * 13.7;
        const phase3 = -t * vortexFreq * 2.27 + s * 21.1;
        const inv4H = invH * 0.25;
        const invW = 1 / Math.max(fl.W, 0.5);
        const invHFlag = 1 / Math.max(fl.H, 0.5);

        for (let j = 0; j < nv; j++) {
          let va = baseV + j * row;
          const vNorm = (j + 0.5) / nv;
          for (let i = 0; i < nu; i++, va++) {
            const ka = va * 3, kb = ka + 3, kd = (va + row) * 3, kc = kd + 3;
            const uNorm = (i + 0.5) / nu;

            // Diagonals: db = d - b, ca = c - a → (d - b) × (c - a) = exact 2× vector area of quad (a, d, c, b)
            const dbx = pos[kd] - pos[kb], dby = pos[kd + 1] - pos[kb + 1], dbz = pos[kd + 2] - pos[kb + 2];
            const cax = pos[kc] - pos[ka], cay = pos[kc + 1] - pos[ka + 1], caz = pos[kc + 2] - pos[ka + 2];
            const nx = dby * caz - dbz * cay;
            const ny = dbz * cax - dbx * caz;
            const nz = dbx * cay - dby * cax;
            const area2 = Math.sqrt(nx * nx + ny * ny + nz * nz);
            if (area2 < 1e-8) continue;
            const area = area2 * 0.5;
            const invA2 = 1 / area2;
            const unx = nx * invA2, uny = ny * invA2, unz = nz * invA2;

            // Quad centroid & cloth velocity
            const mx = (pos[ka] + pos[kb] + pos[kc] + pos[kd]) * 0.25;
            const my = (pos[ka + 1] + pos[kb + 1] + pos[kc + 1] + pos[kd + 1]) * 0.25;
            const mz = (pos[ka + 2] + pos[kb + 2] + pos[kc + 2] + pos[kd + 2]) * 0.25;
            const vx = ((pos[ka] - prev[ka]) + (pos[kb] - prev[kb]) + (pos[kc] - prev[kc]) + (pos[kd] - prev[kd])) * inv4H;
            const vy = ((pos[ka + 1] - prev[ka + 1]) + (pos[kb + 1] - prev[kb + 1]) + (pos[kc + 1] - prev[kc + 1]) + (pos[kd + 1] - prev[kd + 1])) * inv4H;
            const vz = ((pos[ka + 2] - prev[ka + 2]) + (pos[kb + 2] - prev[kb + 2]) + (pos[kc + 2] - prev[kc + 2]) + (pos[kd + 2] - prev[kd + 2])) * inv4H;

            // Multi-harmonic aeroelastic vortex wake trailing downwind / downward from the pole
            const dxM = mx - flAx, dyM = flAy - my, dzM = mz - flAz;
            const along = isBanner
              ? dyM * vortexK + (dxM * flyX + dzM * flyZ) * diagK
              : (dxM * dirX + dzM * dirZ) * vortexK - dyM * diagK;
            const env = isBanner ? (0.25 + 0.75 * vNorm) * (0.35 + 0.65 * uNorm) : (0.18 + 0.82 * uNorm);
            const vWave = Math.sin(along + phase1)
                        + 0.48 * Math.sin(along * 1.83 + (isBanner ? -uNorm * 3.1 : dyM * 2.2 * invHFlag) + phase2)
                        + 0.26 * (isBanner ? vNorm * vNorm : uNorm * uNorm) * Math.sin(along * 2.75 + phase3);
            const vLift = Math.cos(along * 1.15 + phase2 * 0.7);

            // Relative airflow vector
            const rvx = bwx + cwx * (vortexAmp * vWave * env) - vx;
            const rvy = bwy + vortexAmp * (isBanner ? 0.08 : 0.26) * vLift * env - vy;
            const rvz = bwz + cwz * (vortexAmp * vWave * env) - vz;

            const rvMag = Math.sqrt(rvx * rvx + rvy * rvy + rvz * rvz);
            if (rvMag < 1e-5) continue;

            const vn = rvx * unx + rvy * uny + rvz * unz;
            // Aerodynamic pressure drag + travelling vortex flutter pressure (Bernoulli crest amplification)
            const fn = cNormal * area * vn * Math.abs(vn);
            const fFlut = flutterGain * 0.5 * AIR_DENSITY * area * speed * speed * vWave * env;
            // Tangential skin friction streams the flag downwind against gravity
            const ft = cTang * area * rvMag;

            // Distribute 1/4 of quad force to each corner vertex
            const fx = (fn * unx + fFlut * cwx + ft * (rvx - vn * unx)) * 0.25;
            const fy = (fn * uny + ft * (rvy - vn * uny)) * 0.25;
            const fz = (fn * unz + fFlut * cwz + ft * (rvz - vn * unz)) * 0.25;

            force[ka] += fx; force[ka + 1] += fy; force[ka + 2] += fz;
            force[kb] += fx; force[kb + 1] += fy; force[kb + 2] += fz;
            force[kc] += fx; force[kc + 1] += fy; force[kc + 2] += fz;
            force[kd] += fx; force[kd + 1] += fy; force[kd + 2] += fz;
          }
        }
      }

      // 3. Verlet integration
      for (let i = 0, n = this.vertexCount; i < n; i++) {
        const im = invMass[i];
        const k = i * 3;
        if (im === 0) {
          // Keep prev synced with pinned/swivelled vertices so triangle aerodynamic velocity stays exact
          prev[k] = pos[k]; prev[k + 1] = pos[k + 1]; prev[k + 2] = pos[k + 2];
          continue;
        }
        const x = pos[k], y = pos[k + 1], z = pos[k + 2];
        const vx = (x - prev[k]) * damp;
        const vy = (y - prev[k + 1]) * damp;
        const vz = (z - prev[k + 2]) * damp;
        // Guard against extreme impulses
        const ax = Math.max(-maxAcc, Math.min(maxAcc, force[k] * im));
        const ay = Math.max(-maxAcc, Math.min(maxAcc, force[k + 1] * im));
        const az = Math.max(-maxAcc, Math.min(maxAcc, force[k + 2] * im));
        prev[k] = x; prev[k + 1] = y; prev[k + 2] = z;
        pos[k] = x + vx + ax * h2;
        pos[k + 1] = y + vy + ay * h2;
        pos[k + 2] = z + vz + az * h2;
      }

      // 4. Constraint projection (red-black Padé distance solver + pole swivel/rings + mast collision)
      const projectPinsAndPoles = () => {
        for (let fi = 0; fi < this.flags.length; fi++) {
          const fl = this.flags[fi];

          if (fl.mode === FLAG_MODE.HOIST) {
            const hIdx = fl.hoistIdx, hY = fl.hoistY, hEnd = fl.hoistPinEnd;
            let sx = 0, sz = 0;
            for (let k = 0; k < hIdx.length; k++) {
              const adj = (hIdx[k] + 1) * 3;
              sx += pos[adj] - fl.ax;
              sz += pos[adj + 2] - fl.az;
            }
            const sl = Math.sqrt(sx * sx + sz * sz);
            const ux = sl > 1e-4 ? sx / sl : fl.fly[0];
            const uz = sl > 1e-4 ? sz / sl : fl.fly[2];
            const rPole = fl.poleRadius;

            for (let k = 0; k < hIdx.length; k++) {
              const p = hIdx[k] * 3;
              if (hEnd[k]) {
                pos[p] = fl.ax + ux * rPole;
                pos[p + 1] = hY[k];
                pos[p + 2] = fl.az + uz * rPole;
              } else {
                const rx = pos[p] - fl.ax, rz = pos[p + 2] - fl.az;
                const r = Math.sqrt(rx * rx + rz * rz);
                const minR = rPole, maxR = rPole + 0.045;
                if (r < minR) {
                  const nx = r > 1e-5 ? rx / r : ux, nz = r > 1e-5 ? rz / r : uz;
                  pos[p] = fl.ax + nx * minR;
                  pos[p + 2] = fl.az + nz * minR;
                } else if (r > maxR) {
                  pos[p] = fl.ax + (rx / r) * maxR;
                  pos[p + 2] = fl.az + (rz / r) * maxR;
                }
              }
            }
            const minClear = rPole + 0.01;
            const minClear2 = minClear * minClear;
            for (let v = fl.baseV, ve = fl.baseV + fl.vCount; v < ve; v++) {
              if (invMass[v] === 0) continue;
              const p = v * 3;
              const rx = pos[p] - fl.ax, rz = pos[p + 2] - fl.az;
              const r2 = rx * rx + rz * rz;
              if (r2 < minClear2) {
                const r = Math.sqrt(r2);
                const nx = r > 1e-5 ? rx / r : ux, nz = r > 1e-5 ? rz / r : uz;
                pos[p] = fl.ax + nx * minClear;
                pos[p + 2] = fl.az + nz * minClear;
              }
            }
          } else if (fl.mode === FLAG_MODE.BANNER) {
            const pIdx = fl.pinIdx, pPos = fl.pinPos;
            for (let k = 0; k < pIdx.length; k++) {
              const p = pIdx[k] * 3, q = k * 3;
              pos[p] = pPos[q]; pos[p + 1] = pPos[q + 1]; pos[p + 2] = pPos[q + 2];
            }
            const hIdx = fl.hoistIdx, hEnd = fl.hoistPinEnd;
            const rMin = fl.poleRadius + 0.014, rMaxRing = fl.poleRadius + 0.13;
            for (let k = 0; k < hIdx.length; k++) {
              const p = hIdx[k] * 3;
              const rx = pos[p] - fl.mastX, rz = pos[p + 2] - fl.mastZ;
              const r = Math.sqrt(rx * rx + rz * rz);
              if (r < rMin) {
                const nx = r > 1e-5 ? rx / r : fl.fly[0], nz = r > 1e-5 ? rz / r : fl.fly[2];
                pos[p] = fl.mastX + nx * rMin;
                pos[p + 2] = fl.mastZ + nz * rMin;
              } else if (hEnd[k] && r > rMaxRing) {
                pos[p] = fl.mastX + (rx / r) * rMaxRing;
                pos[p + 2] = fl.mastZ + (rz / r) * rMaxRing;
              }
            }
            const rClear2 = rMin * rMin;
            const maxY = fl.ay - 0.01; // free banner cloth stays below the horizontal crossbar
            for (let v = fl.baseV, ve = fl.baseV + fl.vCount; v < ve; v++) {
              if (invMass[v] === 0) continue;
              const p = v * 3;
              if (pos[p + 1] > maxY) pos[p + 1] = maxY;
              const rx = pos[p] - fl.mastX, rz = pos[p + 2] - fl.mastZ;
              const r2 = rx * rx + rz * rz;
              if (r2 < rClear2) {
                const r = Math.sqrt(r2);
                const nx = r > 1e-5 ? rx / r : fl.fly[0], nz = r > 1e-5 ? rz / r : fl.fly[2];
                pos[p] = fl.mastX + nx * rMin;
                pos[p + 2] = fl.mastZ + nz * rMin;
              }
            }
          } else {
            const pIdx = fl.pinIdx, pPos = fl.pinPos;
            for (let k = 0; k < pIdx.length; k++) {
              const p = pIdx[k] * 3, q = k * 3;
              pos[p] = pPos[q]; pos[p + 1] = pPos[q + 1]; pos[p + 2] = pPos[q + 2];
            }
          }
        }
      };

      solvePool(pos, this.bendPool);
      const midIter = iters >> 1;
      const lastIter = iters - 1;
      const shearIters = iters >= 6 ? 3 : 2;
      for (let iter = 0; iter < iters; iter++) {
        solvePool(pos, this.structPool);
        if (iter < shearIters) solvePool(pos, this.shearPool);
        if (iter === 0 || iter === midIter || iter === lastIter) projectPinsAndPoles();
      }
    }

    if (normals) this.computeNormals();
  }

  /** Recompute area-weighted smooth normals and real geometric fold ambient occlusion. */
  computeNormals() {
    const pos = this.pos, nrm = this.nrm, foldAO = this.foldAO;
    nrm.fill(0);

    // Exact quad vector area = (d - b) × (c - a) accumulated onto all 4 corners (symmetric & 2× faster)
    for (let fi = 0; fi < this.flags.length; fi++) {
      const fl = this.flags[fi], row = fl.nu + 1, nu = fl.nu, nv = fl.nv, baseV = fl.baseV;
      for (let j = 0; j < nv; j++) {
        let va = baseV + j * row;
        for (let i = 0; i < nu; i++, va++) {
          const ka = va * 3, kb = ka + 3, kd = (va + row) * 3, kc = kd + 3;
          const dbx = pos[kd] - pos[kb], dby = pos[kd + 1] - pos[kb + 1], dbz = pos[kd + 2] - pos[kb + 2];
          const cax = pos[kc] - pos[ka], cay = pos[kc + 1] - pos[ka + 1], caz = pos[kc + 2] - pos[ka + 2];
          const nx = dby * caz - dbz * cay;
          const ny = dbz * cax - dbx * caz;
          const nz = dbx * cay - dby * cax;
          nrm[ka] += nx; nrm[ka + 1] += ny; nrm[ka + 2] += nz;
          nrm[kb] += nx; nrm[kb + 1] += ny; nrm[kb + 2] += nz;
          nrm[kc] += nx; nrm[kc + 1] += ny; nrm[kc + 2] += nz;
          nrm[kd] += nx; nrm[kd + 1] += ny; nrm[kd + 2] += nz;
        }
      }
    }

    for (let i = 0, n = this.vertexCount; i < n; i++) {
      const k = i * 3;
      const l = Math.sqrt(nrm[k] * nrm[k] + nrm[k + 1] * nrm[k + 1] + nrm[k + 2] * nrm[k + 2]);
      if (l > 1e-8) { const inv = 1 / l; nrm[k] *= inv; nrm[k + 1] *= inv; nrm[k + 2] *= inv; }
      else { nrm[k] = 0; nrm[k + 1] = 1; nrm[k + 2] = 0; }
    }

    // Real geometric crease AO: compare each vertex normal against its neighbors' normals
    for (let fi = 0; fi < this.flags.length; fi++) {
      const fl = this.flags[fi], row = fl.nu + 1, base = fl.baseV;
      for (let j = 0; j <= fl.nv; j++) {
        for (let i = 0; i <= fl.nu; i++) {
          const v = base + j * row + i, k = v * 3;
          const nx = nrm[k], ny = nrm[k + 1], nz = nrm[k + 2];
          let dSum = 0, cnt = 0;
          if (i > 0) { const q = k - 3; dSum += nx * nrm[q] + ny * nrm[q + 1] + nz * nrm[q + 2]; cnt++; }
          if (i < fl.nu) { const q = k + 3; dSum += nx * nrm[q] + ny * nrm[q + 1] + nz * nrm[q + 2]; cnt++; }
          if (j > 0) { const q = k - row * 3; dSum += nx * nrm[q] + ny * nrm[q + 1] + nz * nrm[q + 2]; cnt++; }
          if (j < fl.nv) { const q = k + row * 3; dSum += nx * nrm[q] + ny * nrm[q + 1] + nz * nrm[q + 2]; cnt++; }
          const align = cnt > 0 ? dSum / cnt : 1; // 1 = flat, < 1 = sharp crease/fold
          foldAO[v] = Math.max(0.56, Math.min(1.0, 1.0 - 2.4 * (1.0 - Math.max(0, align))));
        }
      }
    }
  }

  /** Pre-warm synchronously (used at close spawn/teleport so flags billow immediately on frame 1). */
  warm(seconds = 1.1) {
    if (this.warmed) return;
    this.warmed = true;
    this.warmStepsLeft = 0;
    const steps = Math.max(1, Math.ceil(seconds * 60));
    for (let k = 0; k < steps; k++) this.step(1 / 60, null, false, 1, 6);
    this.computeNormals();
  }

  /**
   * Zero-hitch incremental warm-up: advances cloth physics within `budgetMs` per frame while
   * approaching from afar, rebuilding normals only once per slice. Returns true when fully warmed.
   */
  warmBudget(budgetMs = 1.8) {
    if (this.warmed) return true;
    const t0 = performance.now();
    let ran = 0;
    while (this.warmStepsLeft > 0) {
      this.step(1 / 60, null, false, 1, 6);
      this.warmStepsLeft--;
      ran++;
      if (performance.now() - t0 >= budgetMs) break;
    }
    if (ran > 0) this.computeNormals();
    if (this.warmStepsLeft <= 0) this.warmed = true;
    return this.warmed;
  }
}
