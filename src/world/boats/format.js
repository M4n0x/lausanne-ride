// boats.json format + shared constants. Node-safe (no three.js). Owner: boats agent.
//
// public/data/boats/boats.json
//   moored: { fields: MOORED_FIELDS, count, data: flat number array (count × fields) }
//           x, z (local m), h (bow heading, rad cw from north), len, beam (m),
//           type (0 sail, 1 motor), hull / cover (palette index), bits (BITS: parts shown), mast, finish, gap
//   steamer: { name, x, z, heading, length, beam, paddleBeam }
//   lake:    [{ type, len, cx, cz, rx, rz, rot, speed, phase, hull, cover }]  ellipse loops
//   hulls / covers: sRGB hex palettes

export const MOORED_FIELDS = ['x', 'z', 'h', 'len', 'beam', 'type', 'hull', 'cover', 'bits', 'mast', 'finish', 'gap'];
// mast: rig height factor (≈ 0.85–1.15); finish: FINISH bits; gap: metres from the bow to the pontoon / quay
// face the bow lines run to (0 = no bow lines)
export const FINISH = Object.freeze({ WOOD_HULL: 1, TEAK_DECK: 2 });

/** Part groups. Per vertex: the bits it requires; per instance: the bits it has. Drawn when all are present. */
export const BITS = Object.freeze({
  HULL: 1,          // hull + deck (every boat)
  SAIL: 2,          // sailboat: cabin trunk, mast, boom, standing rigging, furled genoa, lifelines
  MAIN_COVER: 4,    // furled mainsail under its cover (moored)
  SAILS_UP: 8,      // mainsail + jib hoisted (sailing)
  MOTOR: 16,        // motorboat: deck saloon, windscreen, rails
  MOTOR_COVER: 32,  // canvas cockpit cover on a motorboat
  COCKPIT: 64,      // sailboat cockpit (teak, coamings)
  SPRAYHOOD: 128,   // sailboat sprayhood (canvas)
  FENDERS: 256,     // fenders over the side (moored)
  LINES: 512,       // mooring lines (moored)
  BUOY: 1024,       // mooring buoy ahead of the bow (swinging moorings)
});

// Gelcoat / paint (sRGB). Real albedo: white gelcoat ≈ 0.75–0.8, never pure white.
// 0-2 whites / off-whites, 3 navy, 4 cream, 5 dark green, 6 burgundy, 7 pale blue-grey, 8 charcoal, 9 varnished wood,
// 10 mid grey, 11 light grey
export const HULLS = ['#e9e8e2', '#f1efe6', '#dedcd3', '#1f2b40', '#e3d8bf', '#24392f', '#6f1f23', '#9fb2bd', '#2f3337', '#7a4a2a', '#8d9296', '#bfc2c1'];
// Sail covers / canvas (sRGB): navy, royal, steel blue, off-white, sand, grey, burgundy
// + 7 bottle green, 8 white, 9 black, 10 teal
export const COVERS = ['#1d2f52', '#28498a', '#4f6f8f', '#d9d6cb', '#b9ab88', '#7c8186', '#5a2329', '#2f4436', '#e6e3d8', '#2a2b2d', '#2d6170'];

// Rendered footprint of a moored boat (kit.js LOD 0, scaled by len / 9 and beam / 3): the raked bow
// reaches 4.95 m ahead of the reference centre, the transom 4.62 m (sail) / 5.24 m (motor, swim platform)
// aft, fenders hang 1.7 m out on a 3 m beam. build.mjs spaces berths on this, not on len × beam.
export const FOOT = Object.freeze({ fore: 4.95 / 9, aftSail: 4.62 / 9, aftMotor: 5.24 / 9, side: 1.7 / 1.5 });
export function footprint(b) {
  return { fore: b.len * FOOT.fore, aft: b.len * (b.type === 1 ? FOOT.aftMotor : FOOT.aftSail), half: (b.beam / 2) * FOOT.side };
}

export function encodeMoored(boats) {
  const out = [];
  for (const b of boats) {
    out.push(+b.x.toFixed(2), +b.z.toFixed(2), +b.h.toFixed(3), +b.len.toFixed(2), +b.beam.toFixed(2), b.type, b.hull, b.cover, b.bits,
      +(b.mast ?? 1).toFixed(2), b.finish ?? 0, +(b.gap ?? 0).toFixed(2));
  }
  return out;
}

export function decodeMoored(m) {
  const n = m.fields.length;
  const idx = Object.fromEntries(m.fields.map((f, i) => [f, i]));
  const out = [];
  for (let i = 0; i + n <= m.data.length; i += n) {
    const r = {};
    for (const f in idx) r[f] = m.data[i + idx[f]];
    out.push(r);
  }
  return out;
}

const arcTables = new WeakMap();
function arcTable(b) {
  let T = arcTables.get(b);
  if (!T) {
    const n = 512, len = new Float64Array(n + 1);
    let px = b.rx, pz = 0;
    for (let i = 1; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, x = b.rx * Math.cos(a), z = b.rz * Math.sin(a);
      len[i] = len[i - 1] + Math.hypot(x - px, z - pz); px = x; pz = z;
    }
    T = { n, len, P: len[n] };
    arcTables.set(b, T);
  }
  return T;
}

/** Lake boat pose at time t (s): constant speed along its ellipse, heading along the path (bow forward). */
export function lakePose(b, t, out = {}) {
  const T = arcTable(b);
  let s = ((b.phase / (Math.PI * 2)) * T.P + t * b.speed) % T.P;
  if (s < 0) s += T.P;
  let lo = 0, hi = T.n;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T.len[m] <= s) lo = m; else hi = m; }
  const a = ((lo + (s - T.len[lo]) / (T.len[hi] - T.len[lo] || 1)) / T.n) * Math.PI * 2;
  const ex = b.rx * Math.cos(a), ez = b.rz * Math.sin(a);
  const dx = -b.rx * Math.sin(a), dz = b.rz * Math.cos(a);   // d/da
  const c = Math.cos(b.rot), si = Math.sin(b.rot);
  out.x = b.cx + ex * c - ez * si;
  out.z = b.cz + ex * si + ez * c;
  const tx = dx * c - dz * si, tz = dx * si + dz * c;
  out.heading = Math.atan2(tx, -tz);
  // path curvature (1/m), for the motorboat's heel in turns
  const sp = Math.hypot(dx, dz);
  out.curv = (b.rx * b.rz) / (sp * sp * sp + 1e-9);
  return out;
}

/**
 * Choose which moored boats get the detailed mesh: the `max` nearest to (cx, cz) within `radius`
 * that pass `visible(i)`. Returns sorted indices (stable output for equal input).
 */
export function selectNear(boats, cx, cz, max, radius, visible = () => true) {
  const r2 = radius * radius;
  const cand = [];
  for (let i = 0; i < boats.length; i++) {
    const dx = boats[i].x - cx, dz = boats[i].z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r2 && visible(i)) cand.push([d2, i]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  return cand.slice(0, max).map((c) => c[1]).sort((a, b) => a - b);
}
