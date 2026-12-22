// Train consists and a cyclic timetable through the Gare de Lausanne. Pure, Node-safe. Owner: rail agent.
//
// Every movement runs along a pipeline route (west map edge → platform track → one of the two eastern
// lines: E_N = Lausanne–Bern line, E_S = Simplon line along the lake). Kinematics: enter at V_IN, brake at
// ACC to a stop centred on the platform, dwell, accelerate at ACC to V_OUT and leave the map. TGV Lyria
// terminates at Lausanne: it comes in from the west and goes back out west after a long dwell.
// The hourly pattern is close to the 2026 timetable (IC1, IR15, IR90, RE33, RER Vaud S-lines, TGV Lyria):
// about 20 movements an hour, one every ~3 min across all tracks; platform tracks are allocated so two
// trains never share one.

export const ACC = 0.5;        // m/s², both braking and traction (brief: ~0.5)
export const V_IN = 16.7;      // 60 km/h through the station throat
export const V_OUT = 22.2;     // 80 km/h when leaving the map
export const CYCLE = 3600;     // s
export const GAP = 90;         // s of clearance between two trains on one platform track

// Car types (geometry keys in trains.js); length (m) and bogie inset from each car end (m).
export const CARS = {
  re460:   { len: 18.5, bogie: 3.2 },
  ic2a:    { len: 26.8, bogie: 3.6 },   // IC2000 1st class
  ic2b:    { len: 26.8, bogie: 3.6 },   // IC2000 2nd class
  ic2bt:   { len: 26.8, bogie: 3.6 },   // IC2000 Bt control car (cab at the front)
  d502e:   { len: 26.9, bogie: 3.3 },   // FV-Dosto end car (cab)
  d502m:   { len: 24.4, bogie: 3.0 },
  k511e:   { len: 26.0, bogie: 3.3 },   // Regio-Dosto (KISS) end car
  k511m:   { len: 24.5, bogie: 3.0 },
  f523e:   { len: 19.4, bogie: 2.6 },   // FLIRT end car
  f523m:   { len: 17.6, bogie: 1.8 },
  tgvp:    { len: 20.4, bogie: 3.2 },   // TGV 2N2 power car
  tgvt:    { len: 19.2, bogie: 1.6 },   // TGV 2N2 duplex trailer
};

// Consists, front first. `flip` = car turned around (its cab at the rear of the train).
export const CONSISTS = {
  ic2000: { name: 'IC2000 + Re 460', cars: ['re460', 'ic2a', 'ic2a', 'ic2b', 'ic2b', 'ic2b', 'ic2b', 'ic2bt'], flip: [0, 0, 0, 0, 0, 0, 0, 1] },
  fvdosto: { name: 'RABe 502 FV-Dosto', cars: ['d502e', 'd502m', 'd502m', 'd502m', 'd502m', 'd502m', 'd502m', 'd502e'], flip: [0, 0, 0, 0, 0, 0, 0, 1] },
  kiss: { name: 'RABe 511 Regio-Dosto', cars: ['k511e', 'k511m', 'k511m', 'k511m', 'k511m', 'k511e'], flip: [0, 0, 0, 0, 0, 1] },
  flirt: { name: 'RABe 523 FLIRT', cars: ['f523e', 'f523m', 'f523m', 'f523e'], flip: [0, 0, 0, 1] },
  flirt2: { name: '2 × RABe 523 FLIRT', cars: ['f523e', 'f523m', 'f523m', 'f523e', 'f523e', 'f523m', 'f523m', 'f523e'], flip: [0, 0, 0, 1, 0, 0, 0, 1] },
  lyria: { name: 'TGV Lyria (2N2)', cars: ['tgvp', 'tgvt', 'tgvt', 'tgvt', 'tgvt', 'tgvt', 'tgvt', 'tgvt', 'tgvt', 'tgvp'], flip: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1] },
};

export function consistLayout(key) {
  const c = CONSISTS[key];
  let off = 0;
  const cars = c.cars.map((type, i) => {
    const d = CARS[type];
    const car = { type, len: d.len, bogie: d.bogie, off, flip: !!c.flip[i] };
    off += d.len + 0.6; // coupling gap
    return car;
  });
  return { key, name: c.name, cars, length: off - 0.6 };
}

// Hourly pattern: minute the train front crosses the map edge, consist, direction (+1 eastbound W→E,
// -1 westbound), eastern line, dwell (s), preferred platform tracks.
export const PATTERN = [
  { m: 1, c: 'fvdosto', dir: 1, east: 'E_N', dwell: 180, tracks: ['3', '4', '1'], line: 'IC1 St. Gallen' },
  { m: 4, c: 'flirt', dir: -1, east: 'E_S', dwell: 90, tracks: ['7', '8', '6'], line: 'S3 Allaman' },
  { m: 6, c: 'kiss', dir: 1, east: 'E_S', dwell: 150, tracks: ['5', '6', '4'], line: 'RE33 St-Maurice' },
  { m: 9, c: 'ic2000', dir: -1, east: 'E_N', dwell: 210, tracks: ['1', '3', '4'], line: 'IR15 Genève-Aéroport' },
  { m: 12, c: 'flirt2', dir: 1, east: 'E_N', dwell: 90, tracks: ['8', '7', '6'], line: 'S2 Palézieux' },
  { m: 14, c: 'lyria', dir: 1, east: 'E_S', term: true, dwell: 1500, tracks: ['9', '8', '7', '5'], line: 'TGV Lyria Paris' },
  { m: 2, c: 'flirt', dir: -1, east: 'E_N', term: true, dwell: 840, tracks: ['8', '7', '6'], line: 'S9 Lausanne' },
  { m: 24, c: 'kiss', dir: 1, east: 'E_N', term: true, dwell: 720, tracks: ['1', '3', '4'], line: 'R Vallorbe' },
  { m: 44, c: 'flirt', dir: -1, east: 'E_S', term: true, dwell: 780, tracks: ['6', '5', '7'], line: 'S1 Lausanne' },
  { m: 16, c: 'ic2000', dir: 1, east: 'E_S', dwell: 180, tracks: ['4', '5', '3'], line: 'IR90 Brig' },
  { m: 19, c: 'flirt', dir: -1, east: 'E_N', dwell: 90, tracks: ['6', '7', '5'], line: 'S5 Grandson' },
  { m: 22, c: 'fvdosto', dir: -1, east: 'E_N', dwell: 180, tracks: ['1', '3', '4'], line: 'IC1 Genève-Aéroport' },
  { m: 25, c: 'flirt', dir: 1, east: 'E_S', dwell: 90, tracks: ['7', '8', '6'], line: 'S3 Villeneuve' },
  { m: 28, c: 'kiss', dir: -1, east: 'E_S', dwell: 150, tracks: ['5', '4', '6'], line: 'RE33 Annemasse' },
  { m: 31, c: 'fvdosto', dir: 1, east: 'E_N', dwell: 180, tracks: ['3', '4', '1'], line: 'IC1 St. Gallen' },
  { m: 34, c: 'flirt', dir: -1, east: 'E_S', dwell: 90, tracks: ['8', '7', '6'], line: 'S4 Allaman' },
  { m: 37, c: 'ic2000', dir: 1, east: 'E_N', dwell: 210, tracks: ['4', '3', '5'], line: 'IR15 Luzern' },
  { m: 40, c: 'flirt2', dir: -1, east: 'E_N', dwell: 90, tracks: ['6', '7', '8'], line: 'S2 Vallorbe' },
  { m: 43, c: 'ic2000', dir: -1, east: 'E_S', dwell: 180, tracks: ['1', '3', '4'], line: 'IR90 Genève-Aéroport' },
  { m: 46, c: 'kiss', dir: 1, east: 'E_S', dwell: 150, tracks: ['5', '6', '4'], line: 'RE33 St-Maurice' },
  { m: 49, c: 'flirt', dir: 1, east: 'E_N', dwell: 90, tracks: ['7', '8', '6'], line: 'S5 Palézieux' },
  { m: 52, c: 'fvdosto', dir: -1, east: 'E_N', dwell: 180, tracks: ['3', '1', '4'], line: 'IC1 Genève-Aéroport' },
  { m: 55, c: 'flirt', dir: -1, east: 'E_S', dwell: 90, tracks: ['8', '6', '7'], line: 'S3 Allaman' },
  { m: 58, c: 'kiss', dir: -1, east: 'E_S', dwell: 150, tracks: ['6', '5', '4'], line: 'RE33 Annemasse' },
];

/**
 * Motion profile along a path: front starts at distance 0 (map edge) at speed v0, brakes at `a` to stop
 * at `stopD`, dwells, then accelerates to v1 and runs to `endD`.
 * → { tArr, tDep, tEnd, at(t) → { d, v } } (t relative to the start).
 */
export function motionProfile(stopD, endD, dwell, { v0 = V_IN, v1 = V_OUT, a = ACC } = {}) {
  const brake = (v0 * v0) / (2 * a);
  let vIn = v0, tCruise;
  if (stopD < brake) { vIn = Math.sqrt(2 * a * Math.max(stopD, 0)); tCruise = 0; } else tCruise = (stopD - brake) / v0;
  const tBrake = vIn / a;
  const tArr = tCruise + tBrake;
  const tDep = tArr + dwell;
  const run = Math.max(0, endD - stopD);
  const accD = (v1 * v1) / (2 * a);
  const tAcc = run < accD ? Math.sqrt((2 * run) / a) : v1 / a;
  const tEnd = tDep + tAcc + (run < accD ? 0 : (run - accD) / v1);
  return {
    tArr, tDep, tEnd,
    at(t) {
      if (t <= 0) return { d: vIn * t, v: vIn };
      if (t < tCruise) return { d: vIn * t, v: vIn };
      if (t < tArr) { const u = t - tCruise; return { d: (stopD - (vIn * vIn) / (2 * a)) + vIn * u - 0.5 * a * u * u, v: vIn - a * u }; }
      if (t < tDep) return { d: stopD, v: 0 };
      const u = t - tDep;
      if (u < v1 / a) return { d: stopD + 0.5 * a * u * u, v: a * u };
      return { d: stopD + accD + v1 * (u - v1 / a), v: v1 };
    },
  };
}

/**
 * Build the trips of one cycle. routes: [{ref, east, stop, length}] (length = route length in m).
 * → trips [{ id, consist, layout, route (index), dir, t0, prof, plat, line, term }]
 */
export function buildTimetable(routes, pattern = PATTERN) {
  const occ = new Map(); // platform ref -> [[t0, t1], ...] (cycle times)
  const overlaps = (ref, a, b) => (occ.get(ref) || []).some(([c, d]) => [0, -CYCLE, CYCLE].some((k) => a < d + k + GAP && c + k < b + GAP));
  const trips = [];
  pattern.forEach((p, i) => {
    const layout = consistLayout(p.c);
    const term = !!p.term;
    for (const ref of p.tracks) {
      const ri = routes.findIndex((r) => r.ref === ref && (term && p.dir > 0 ? true : r.east === p.east));
      if (ri < 0) continue;
      const r = routes[ri];
      const L = r.length;
      const half = layout.length / 2;
      // distance the front travels from the map edge to its stop (train centred on the platform)
      const dir = p.dir;
      const stopD = dir > 0 ? r.stop + half : (L - r.stop) + half;
      const endD = term ? stopD : L + layout.length + 20;
      const prof = term ? terminating(stopD, p.dwell, layout.length) : motionProfile(stopD, endD, p.dwell);
      const t0 = p.m * 60;
      const a = t0 + prof.tArr - 30, b = t0 + prof.tDep + 30;
      if (overlaps(ref, a, b)) continue;
      if (!occ.has(ref)) occ.set(ref, []);
      occ.get(ref).push([a, b]);
      trips.push({ id: i, consist: p.c, layout, route: ri, dir, t0, prof, plat: ref, line: p.line, term });
      return;
    }
  });
  return trips;
}

/** Terminating train: in from the edge, dwell, back out the same way (the front car stays the same). */
function terminating(stopD, dwell, len) {
  const p = motionProfile(stopD, stopD, dwell);
  const accD = (V_OUT * V_OUT) / (2 * ACC);
  const tA = V_OUT / ACC;
  const run = stopD + len + 20;            // until the last car has left the map
  const tOut = run < accD ? Math.sqrt((2 * run) / ACC) : tA + (run - accD) / V_OUT;
  return {
    tArr: p.tArr, tDep: p.tDep, tEnd: p.tDep + tOut,
    at(t) {
      if (t < p.tDep) return p.at(t);
      const u = t - p.tDep;
      const d = u < tA ? 0.5 * ACC * u * u : accD + V_OUT * (u - tA);
      return { d: stopD - d, v: -(u < tA ? ACC * u : V_OUT) };
    },
  };
}

/**
 * Active trips at cycle time t (s). → [{ trip, d (front distance from the trip's start edge), v (m/s, signed) }]
 */
export function activeAt(trips, t) {
  const out = [];
  const tc = ((t % CYCLE) + CYCLE) % CYCLE;
  for (const tr of trips) {
    let u = tc - tr.t0;
    if (u < 0) u += CYCLE;
    if (u > tr.prof.tEnd) continue;
    const m = tr.prof.at(u);
    out.push({ trip: tr, d: m.d, v: m.v });
  }
  return out;
}
