// Rail data decoding + polyline helpers. Node-safe (no three.js, no DOM). Owner: rail agent.
//
// public/data/rail/rail.json.gz (pipeline/rail/build.py): polylines are delta-coded centimetres
// [x0, z0, y0, dx, dz, dy, ...]; y is the track bed level (sleeper top), rail top = y + railTop.

/** Delta-coded cm → Float32Array [x, z, y, ...] (metres). */
export function decodePoly(arr) {
  const n = Math.floor(arr.length / 3);
  const out = new Float32Array(n * 3);
  let x = 0, z = 0, y = 0;
  for (let i = 0; i < n; i++) {
    x += arr[3 * i]; z += arr[3 * i + 1]; y += arr[3 * i + 2];
    out[3 * i] = x / 100; out[3 * i + 1] = z / 100; out[3 * i + 2] = y / 100;
  }
  return out;
}

/** Cumulative arc length (xz) of a [x,z,y] polyline. */
export function arcLengths(P) {
  const n = P.length / 3;
  const s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(P[3 * i] - P[3 * i - 3], P[3 * i + 1] - P[3 * i - 2]);
  return s;
}

/** A sampled path: { P, s, length, at(d, out) → out {x, y, z, dx, dz} } with a cached segment cursor. */
export function makePath(P) {
  const s = arcLengths(P);
  const n = s.length;
  let k = 0;
  return {
    P, s, length: s[n - 1],
    at(d, out = {}) {
      if (d <= 0) k = 0;
      else if (d >= s[n - 1]) k = n - 2;
      else {
        if (k > n - 2 || s[k] > d) k = 0;
        // gallop from the cursor (queries are coherent)
        while (k < n - 2 && s[k + 1] < d) k++;
      }
      const L = s[k + 1] - s[k] || 1e-6;
      const t = Math.min(1, Math.max(0, (d - s[k]) / L));
      const i = 3 * k;
      out.dx = (P[i + 3] - P[i]) / L; out.dz = (P[i + 4] - P[i + 1]) / L;
      out.x = P[i] + (P[i + 3] - P[i]) * t;
      out.z = P[i + 1] + (P[i + 4] - P[i + 1]) * t;
      out.y = P[i + 2] + (P[i + 5] - P[i + 2]) * t;
      // extrapolate straight past the ends (trains entering/leaving the map)
      if (d < 0) { out.x += out.dx * d; out.z += out.dz * d; }
      else if (d > s[n - 1]) { const e = d - s[n - 1]; out.x += out.dx * e; out.z += out.dz * e; }
      return out;
    },
  };
}

/** rail.json → decoded structure (all polylines as Float32Array [x,z,y,...]). */
export function decodeRail(doc) {
  return {
    railTop: doc.railTop ?? 0.17,
    platformH: doc.platformH ?? 0.55,
    edge: doc.edge ?? 1.68,
    cwH: doc.cwH ?? 5.3,
    sysH: doc.sysH ?? 1.4,
    sysLo: doc.sysLo ?? 0.45,
    tracks: (doc.tracks || []).map((t) => ({ id: t.id, ref: t.ref, kind: t.k, electrified: !!t.e, bridge: !!t.b, concrete: !!t.c, P: decodePoly(t.p) })), // concrete: pale sleepers, else wood,
    switches: doc.switches || [],
    buffers: doc.buffers || [],
    platforms: (doc.platforms || []).map((p) => ({ name: p.name, edges: p.edges, L: decodePoly(p.L), R: decodePoly(p.R), T: p.T ? p.T.map((v) => v / 100) : null, open: p.open ?? [] })), // T: surveyed height at every cut; open: over the stairs, [x, z, x, z, half width]
    masts: doc.masts || [],
    cants: doc.cants || [],
    anchors: doc.anchors || [],
    portals: doc.portals || [],
    wires: (doc.wires || []).map((w) => ({ id: w.id, P: decodePoly(w.sup), m: w.m })),
    bridges: (doc.bridges || []).map(decodePoly),
    routes: (doc.routes || []).map((r) => ({ ref: r.ref, east: r.east, stop: r.stop, P: decodePoly(r.p) })),
    stabled: (doc.stabled || []).map((r) => ({ id: r.id, P: decodePoly(r.p) })),
    signals: doc.signals || [],
    fences: doc.fences || [],
  };
}

/** Deterministic hash → [0, 1). */
export function hash01(a, b = 0) {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul((b | 0) + 0x165667b1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
