// Traffic layer: parked cars + moving traffic (cars and articulated trolleybuses). Owner: traffic agent.
//
// Draw calls: 2 BatchedMeshes sharing one physical material (multi-draw: one call each), plus the
// trolleybus overhead line (wires.js): one transparent call for every wire, one for the poles:
//   traffic:parked   ~3.8k parked cars, static matrices, LOD by distance (re-evaluated as the camera moves)
//   traffic:moving   up to ~150 cars + a few buses, matrices every frame; near cars get 4 spinning/steering
//                    wheel instances, far ones use bodies with baked wheels.
// tl buses run their real lines (lines.json) with line number + terminus on the LED displays, stop at the
// real stops with doors open, and (trolleybuses) keep their poles on the overhead wires.
// API for other layers: busesNear(x, z, r) -> [{ x, z, heading, line, to, stopped, doorsOpen, doors: [{ x, z }] }].
// Data (public/data/traffic/, ~400 kB) is fetched after `ready`; models are generated procedurally
// (models.js) across a few frames. Simulation: sim.js (Node-safe). Colliders for parked cars: colliders.js.
import { NETWORK_FILE, PARKED_FILE, LINES_FILE, TYPES, BUS, BUS_SOLO, BUS_SECTIONS, POLE_BASE, COLOURS, isBus, parseNetwork, parseParked, parseLines } from './format.js';
import { vehicleMesh, busMesh, poleMesh, wheelMesh, wheelMatrices } from './models.js';
import { createVehicleMaterial, createPlateTexture, createDisplayTexture, STATE_PARKED, STATE_DRIVING, STATE_BRAKING } from './material.js';
import { createTraffic, busDoors } from './sim.js';
import { WIRES_FILE, parseWires, createWireMeshes } from './wires.js';

const LOD0 = 28, LOD1 = 110, PARKED_FAR = 420, MOVING_FAR = 480;
const CAR_TYPES = 5;
const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

function toGeometry(THREE, m) {
  const d = m.build();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(d.color, 3));
  g.setAttribute('pbr', new THREE.BufferAttribute(d.pbr, 4));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export default {
  name: 'traffic',
  async load(ctx) {
    const { THREE } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:traffic';
    ctx.scene.add(root);
    const state = { ready: false, error: null, cpuMs: 0, cpuAvg: 0, frames: 0, parked: 0 };
    let started = false;
    let parkedMesh = null, movingMesh = null, sim = null, geos = null, material = null, plate = null;
    let parked = [], parkedMats = [], parkedLod = null;
    const lastCam = new THREE.Vector3(Infinity, 0, 0);
    const m4 = new THREE.Matrix4(), m4b = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    const vp = new THREE.Vector3(), vs = new THREE.Vector3(1, 1, 1), col = new THREE.Vector4();
    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere();
    const slots = new Map(); // car id -> slot
    let freeSlots = [], slotList = [];
    let wheelLocal = null;
    let wireSet = null, display = null, wireGrid = null;

    function setShadows(on) {
      for (const m of [parkedMesh, movingMesh]) if (m) { m.castShadow = !!on; m.receiveShadow = !!on; }
      if (wireSet) { wireSet.poles.castShadow = wireSet.poles.receiveShadow = !!on; wireSet.wires.receiveShadow = !!on; }
    }
    const offQuality = ctx.events?.on?.('quality', (q2) => setShadows(q2?.shadows));

    async function init() {
      const t0 = performance.now();
      const [netJson, parkedJson, wiresJson, linesJson] = await Promise.all([ctx.assets.loadJSON(NETWORK_FILE), ctx.assets.loadJSON(PARKED_FILE),
        ctx.assets.loadJSON(WIRES_FILE).catch(() => null), ctx.assets.loadJSON(LINES_FILE).catch(() => null)]);
      const lines = linesJson ? parseLines(linesJson).lines : [];
      // one display row per (line, terminus)
      const entries = [], seen = new Set();
      for (const l of lines) {
        l.displayKey = `${l.ref}|${l.display.join('/')}`;
        if (!seen.has(l.displayKey)) { seen.add(l.displayKey); entries.push({ key: l.displayKey, ref: l.ref, lines: l.display }); }
      }
      plate = createPlateTexture(THREE);
      display = createDisplayTexture(THREE, entries);
      for (const l of lines) l.displayRow = display?.index.get(l.displayKey) ?? 0;
      material = createVehicleMaterial(THREE, plate, display);
      // ---- geometries (a few per frame so no frame blocks for long)
      geos = { car: [], bus: {}, wheel: null };
      for (let t = 0; t < CAR_TYPES; t++) {
        geos.car[t] = {};
        geos.car[t].l0 = toGeometry(THREE, vehicleMesh(t, 0, { wheels: true }));
        geos.car[t].l0n = toGeometry(THREE, vehicleMesh(t, 0, { wheels: false }));
        await nextFrame();
        geos.car[t].l1 = toGeometry(THREE, vehicleMesh(t, 1, { wheels: true }));
        geos.car[t].l2 = toGeometry(THREE, vehicleMesh(t, 2, { wheels: true }));
        await nextFrame();
      }
      for (const t of [BUS, BUS + 1, BUS_SOLO]) {
        BUS_SECTIONS[t].forEach((_, i) => {
          for (const l of [0, 1, 2]) {
            geos.bus[`${t}:${i}:${l}`] = toGeometry(THREE, busMesh(t, i, l));
            if (l <= 1) geos.bus[`${t}:${i}:${l}o`] = toGeometry(THREE, busMesh(t, i, l, { open: true }));
          }
        });
        await nextFrame();
      }
      geos.pole = toGeometry(THREE, poleMesh());
      geos.wheel = toGeometry(THREE, wheelMesh(0));
      await nextFrame();
      // ---- parked cars
      parked = parseParked(parkedJson);
      const hf = ctx.heightfield;
      const all = [...geos.car.flatMap((g) => [g.l0, g.l1, g.l2])];
      const sizeOf = (list) => list.reduce((a, g) => [a[0] + g.attributes.position.count, a[1] + g.index.count], [0, 0]);
      let [nv, ni] = sizeOf(all);
      parkedMesh = new THREE.BatchedMesh(Math.max(1, parked.length), nv, ni, material);
      parkedMesh.name = 'traffic:parked';
      parkedMesh.sortObjects = false;
      const pid = geos.car.map((g) => ({ l0: parkedMesh.addGeometry(g.l0), l1: parkedMesh.addGeometry(g.l1), l2: parkedMesh.addGeometry(g.l2) }));
      parkedLod = new Int8Array(parked.length).fill(-1);
      for (let i = 0; i < parked.length; i++) {
        const c = parked[i], T = TYPES[c.type];
        const sh = Math.sin(c.heading), ch = -Math.cos(c.heading), rx = -ch, rz = sh;
        const at = (f, r) => hf.getHeight(c.x + sh * f + rx * r, c.z + ch * f + rz * r);
        const yFL = at(T.WB / 2, -T.T / 2), yFR = at(T.WB / 2, T.T / 2), yRL = at(-T.WB / 2, -T.T / 2), yRR = at(-T.WB / 2, T.T / 2);
        const y = (yFL + yFR + yRL + yRR) / 4;
        e.set(Math.atan2((yFL + yFR - yRL - yRR) / 2, T.WB), -c.heading, Math.atan2((yFR + yRR - yFL - yRL) / 2, T.T), 'YXZ');
        q.setFromEuler(e);
        m4.compose(vp.set(c.x, y, c.z), q, vs.set(1, 1, 1));
        const id = parkedMesh.addInstance(pid[c.type].l2);
        parkedMesh.setMatrixAt(id, m4);
        const C = COLOURS[c.colour] ?? COLOURS[0];
        parkedMesh.setColorAt(id, col.set(C.rgb[0] + 2 * C.metal, C.rgb[1], C.rgb[2], STATE_PARKED));
        parkedMesh.setVisibleAt(id, false);
        parkedMats.push(c);
        c.id = id; c.y = y;
      }
      parkedMesh.userData.ids = pid;
      root.add(parkedMesh);
      state.parked = parked.length;
      await nextFrame();
      // ---- moving traffic
      const net = parseNetwork(netJson);
      const maxCars = ctx.quality?.preset === 'low' ? 80 : 150;
      sim = createTraffic(net, { seed: 11, maxCars, maxBuses: ctx.quality?.preset === 'low' ? 10 : 22, lines, heightAt: (x, z) => hf.getHeight(x, z) });
      const mvList = [...geos.car.flatMap((g) => [g.l0n, g.l1, g.l2]), ...Object.values(geos.bus), geos.wheel, geos.pole];
      [nv, ni] = sizeOf(mvList);
      const nSlots = maxCars + 8;
      movingMesh = new THREE.BatchedMesh(nSlots * 5 + 16, nv, ni, material);
      movingMesh.name = 'traffic:moving';
      movingMesh.sortObjects = false;
      movingMesh.frustumCulled = false; // instances move every frame: per-instance culling only (no stale whole-mesh sphere)
      const mid = {
        car: geos.car.map((g) => ({ l0: movingMesh.addGeometry(g.l0n), l1: movingMesh.addGeometry(g.l1), l2: movingMesh.addGeometry(g.l2) })),
        bus: Object.fromEntries(Object.entries(geos.bus).map(([k, g]) => [k, movingMesh.addGeometry(g)])),
        wheel: movingMesh.addGeometry(geos.wheel),
        pole: movingMesh.addGeometry(geos.pole),
      };
      movingMesh.userData.ids = mid;
      for (let s = 0; s < nSlots; s++) {
        const body = movingMesh.addInstance(mid.car[0].l2);
        const extra = [0, 1, 2, 3].map(() => movingMesh.addInstance(mid.wheel));
        for (const id of [body, ...extra]) movingMesh.setVisibleAt(id, false);
        slotList.push({ body, extra, car: null, lod: -1, kind: '' });
      }
      freeSlots = slotList.map((_, i) => i).reverse();
      // wheel local transforms (per type): translation + left/right flip + scale
      wheelLocal = TYPES.map((T, t) => (isBus(t) ? null : wheelMatrices(t).map((M) => new THREE.Matrix4().set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1))));
      root.add(movingMesh);
      await nextFrame();
      // ---- trolleybus overhead line
      if (wiresJson) {
        const tw = performance.now();
        const wd = parseWires(wiresJson);
        wireSet = createWireMeshes(THREE, wd);
        wireGrid = buildWireGrid(wd);
        root.add(wireSet.wires, wireSet.poles);
        state.wires = { tris: wireSet.tris, poleTris: wireSet.poleTris, ms: Math.round(performance.now() - tw) };
      }
      setShadows(ctx.quality?.shadows);
      state.ready = true;
      state.initMs = Math.round(performance.now() - t0);
    }

    function updateParked(cam) {
      if (cam.distanceToSquared(lastCam) < 16) return;
      lastCam.copy(cam);
      const ids = parkedMesh.userData.ids;
      for (const c of parked) {
        const d2 = (c.x - cam.x) ** 2 + (c.y - cam.y) ** 2 + (c.z - cam.z) ** 2;
        const lod = d2 < LOD0 * LOD0 ? 0 : d2 < LOD1 * LOD1 ? 1 : d2 < PARKED_FAR * PARKED_FAR ? 2 : 3;
        if (lod === parkedLod[c.id]) continue;
        if (lod === 3) parkedMesh.setVisibleAt(c.id, false);
        else {
          if (parkedLod[c.id] === 3 || parkedLod[c.id] < 0) parkedMesh.setVisibleAt(c.id, true);
          parkedMesh.setGeometryIdAt(c.id, ids[c.type][`l${lod}`]);
        }
        parkedLod[c.id] = lod;
      }
    }

    const tmpM = new THREE.Matrix4(), wheelM = new THREE.Matrix4(), rotM = new THREE.Matrix4(), steerM = new THREE.Matrix4();
    function updateMoving(cam) {
      const ids = movingMesh.userData.ids;
      const live = new Set();
      for (const car of sim.cars) {
        live.add(car.id);
        let si = slots.get(car.id);
        if (si === undefined) {
          if (!freeSlots.length) continue;
          si = freeSlots.pop();
          slots.set(car.id, si);
          const S = slotList[si];
          S.car = car; S.lod = -1;
          const C = COLOURS[car.colour] ?? COLOURS[0];
          S.paint = [C.rgb[0] + 2 * C.metal, C.rgb[1], C.rgb[2]];
          S.row = 0;
          if (car.bus) { S.paint = [0.8, 0.81, 0.82]; S.row = car.route?.run.line.displayRow ?? 0; S.tips = null; }
          S.state = -1; S.open = false;
        }
        const S = slotList[si];
        const d = Math.hypot(car.x - cam.x, car.y - cam.y, car.z - cam.z);
        const lod = d < LOD0 ? 0 : d < LOD1 ? 1 : d < MOVING_FAR ? 2 : 3;
        const st = car.braking ? STATE_BRAKING : STATE_DRIVING;
        const open = !!(car.bus && car.doors && lod <= 1);
        let recolour = st !== S.state;
        if (lod !== S.lod || open !== S.open) {
          if (lod === 3) { movingMesh.setVisibleAt(S.body, false); for (const w of S.extra) movingMesh.setVisibleAt(w, false); }
          else if (car.bus) {
            const nT = BUS_SECTIONS[car.type].length - 1, o = open ? 'o' : '';
            const poles = lod <= 1 && (car.route ? car.route.run.line.trolley : car.type !== BUS_SOLO);
            movingMesh.setVisibleAt(S.body, true);
            movingMesh.setGeometryIdAt(S.body, ids.bus[`${car.type}:0:${lod}${o}`]);
            for (let k = 0; k < 2; k++) {
              movingMesh.setVisibleAt(S.extra[k], k < nT);
              if (k < nT) movingMesh.setGeometryIdAt(S.extra[k], ids.bus[`${car.type}:${k + 1}:${lod}${o}`]);
            }
            for (let k = 2; k < 4; k++) { movingMesh.setVisibleAt(S.extra[k], poles); if (poles) movingMesh.setGeometryIdAt(S.extra[k], ids.pole); }
            S.poles = poles;
            recolour = true;
          } else {
            movingMesh.setVisibleAt(S.body, true);
            movingMesh.setGeometryIdAt(S.body, ids.car[car.type][`l${lod}`]);
            for (const w of S.extra) { movingMesh.setVisibleAt(w, lod === 0); movingMesh.setGeometryIdAt(w, ids.wheel); }
          }
          S.lod = lod; S.open = open;
        }
        if (recolour) {
          col.set(S.paint[0], S.paint[1], S.paint[2], st + 2 * S.row);
          movingMesh.setColorAt(S.body, col);
          if (car.bus) for (const w of S.extra) movingMesh.setColorAt(w, col);
          S.state = st;
        }
        if (lod === 3) continue;
        e.set(car.pitch, -car.heading, 0, 'YXZ');
        q.setFromEuler(e);
        m4.compose(vp.set(car.x, car.y, car.z), q, vs.set(1, 1, 1));
        movingMesh.setMatrixAt(S.body, m4);
        if (car.bus) {
          car.secs.forEach((o, k) => {
            if (k > 1) return;
            e.set(o.p, -o.h, 0, 'YXZ');
            q.setFromEuler(e);
            m4b.compose(vp.set(o.x, o.y, o.z), q, vs.set(1, 1, 1));
            movingMesh.setMatrixAt(S.extra[k], m4b);
          });
          if (S.poles) updatePoles(car, S, m4);
        } else if (lod === 0) {
          const W = wheelLocal[car.type];
          rotM.makeRotationX(-car.wheelRot);
          for (let k = 0; k < 4; k++) {
            // W[k] = translate · flip · scale ; insert steer (front) and spin before the flip
            const L = W[k];
            tmpM.copy(L);
            tmpM.setPosition(0, 0, 0);
            steerM.makeRotationY(k < 2 ? -car.steer : 0);
            wheelM.copy(steerM).multiply(rotM).multiply(tmpM);
            wheelM.elements[12] = L.elements[12]; wheelM.elements[13] = L.elements[13]; wheelM.elements[14] = L.elements[14];
            movingMesh.setMatrixAt(S.extra[k], tmpM.multiplyMatrices(m4, wheelM));
          }
        }
      }
      // free slots of despawned cars
      for (const [id, si] of slots) {
        if (live.has(id)) continue;
        const S = slotList[si];
        movingMesh.setVisibleAt(S.body, false);
        for (const w of S.extra) movingMesh.setVisibleAt(w, false);
        S.car = null;
        slots.delete(id);
        freeSlots.push(si);
      }
    }

    // ---- trolley poles: from the roof bases to the contact wires of the pair over the bus (or lowered)
    const pB = new THREE.Vector3(), pT = new THREE.Vector3(), ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    function updatePoles(car, S, M) {
      const sec = BUS_SECTIONS[car.type][0];
      const zl = POLE_BASE.fromFront - (sec.axles[0] + sec.axles[1]) / 2;
      const sh = Math.sin(car.heading), ch = -Math.cos(car.heading);
      if (!S.tips) S.tips = [new THREE.Vector3(), new THREE.Vector3(), 0];
      // expected tips: 5.7 m behind the bases, 2 m up
      pB.set(0, POLE_BASE.y, zl).applyMatrix4(M);
      const ex = pB.x - sh * 5.6, ez = pB.z - ch * 5.6;
      const w = wireGrid ? nearestPair(ex, ez, sh, ch) : null;
      const blend = S.tips[2] ? 0.25 : 1;
      S.tips[2] = 1;
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? -1 : 1;
        pB.set(side * POLE_BASE.x, POLE_BASE.y, zl).applyMatrix4(M);
        if (w) pT.set(w.x + w.rx * side * 0.3, w.y - 0.05, w.z + w.rz * side * 0.3);
        else pT.set(pB.x - sh * POLE_BASE.len, pB.y + 0.25, pB.z - ch * POLE_BASE.len); // lowered onto the roof hooks
        S.tips[k].lerp(pT, blend);
        az.subVectors(S.tips[k], pB);
        const len = az.length() || 1;
        az.multiplyScalar(1 / len);
        ax.crossVectors(UP, az).normalize();
        ay.crossVectors(az, ax);
        m4b.makeBasis(ax, ay, az.multiplyScalar(len));
        m4b.setPosition(pB);
        movingMesh.setMatrixAt(S.extra[2 + k], m4b);
      }
    }
    function buildWireGrid(wd) {
      const grid = new Map(), C = 20;
      for (const c of wd.pairs) {
        for (let i = 0; i + 1 < c.length; i++) {
          const a = c[i], b = c[i + 1];
          const seg = [a[0], a[1], a[2], b[0], b[1], b[2]];
          for (let gx = Math.floor((Math.min(a[0], b[0]) - 4) / C); gx <= Math.floor((Math.max(a[0], b[0]) + 4) / C); gx++) {
            for (let gz = Math.floor((Math.min(a[2], b[2]) - 4) / C); gz <= Math.floor((Math.max(a[2], b[2]) + 4) / C); gz++) {
              const key = gx * 100003 + gz;
              let l = grid.get(key);
              if (!l) grid.set(key, (l = []));
              l.push(seg);
            }
          }
        }
      }
      return { grid, C };
    }
    const near = { x: 0, y: 0, z: 0, rx: 0, rz: 0 };
    /** closest wire-pair point to (x, z) whose pair runs along the bus direction (dx, dz); null if > 3.5 m */
    function nearestPair(x, z, dx, dz) {
      const l = wireGrid.grid.get(Math.floor(x / wireGrid.C) * 100003 + Math.floor(z / wireGrid.C));
      if (!l) return null;
      let best = 3.5 * 3.5, hit = null;
      for (const s of l) {
        const sx = s[3] - s[0], sz = s[5] - s[2], L2 = sx * sx + sz * sz;
        if (L2 < 1e-6) continue;
        const L = Math.sqrt(L2);
        if ((sx * dx + sz * dz) / L < 0.5) continue; // the other direction's pair
        const t = Math.max(0, Math.min(1, ((x - s[0]) * sx + (z - s[2]) * sz) / L2));
        const px = s[0] + sx * t, pz = s[2] + sz * t, d2 = (px - x) ** 2 + (pz - z) ** 2;
        if (d2 < best) { best = d2; hit = s; near.x = px; near.z = pz; near.y = s[1] + (s[4] - s[1]) * t; near.rx = -sz / L; near.rz = sx / L; }
      }
      return hit ? near : null;
    }

    /** Buses near (x, z) for other layers (people boarding): positions, line, stopped, kerb-side door centres. */
    function busesNear(x, z, r = 60) {
      const out = [];
      if (!sim) return out;
      for (const c of sim.cars) {
        if (!c.bus || Math.hypot(c.x - x, c.z - z) > r + c.L) continue;
        out.push({
          x: c.x, z: c.z, heading: c.heading, line: c.route?.run.line.ref ?? null, to: c.route?.run.line.to ?? null,
          stopped: c.dwell > 0, doorsOpen: !!c.doors, doors: busDoors(c),
        });
      }
      return out;
    }

    /** debug / QA: a row of every vehicle type (LOD lod) at (x, z), facing heading; returns the camera target */
    function showroom(x, z, heading = 0, lod = 0, colours = [5, 0, 2, 6, 7, 3]) {
      if (!state.ready) return null;
      const list = [...geos.car.map((g) => g[`l${lod}`]), geos.bus[`${BUS}:0:${lod}`], geos.bus[`${BUS}:1:${lod}`]];
      const [nv, ni] = list.reduce((a, g) => [a[0] + g.attributes.position.count, a[1] + g.index.count], [0, 0]);
      const bm = new THREE.BatchedMesh(16, nv, ni, material);
      bm.name = 'traffic:showroom';
      const gids = list.map((g) => bm.addGeometry(g));
      const sh = Math.sin(heading), ch = -Math.cos(heading), rx = -ch, rz = sh;
      let off = 0;
      for (let t = 0; t < 6; t++) {
        const T = TYPES[t];
        const lat = off + T.W / 2;
        off += T.W + 1.6;
        const px = x + rx * lat, pz = z + rz * lat;
        e.set(0, -heading, 0, 'YXZ'); q.setFromEuler(e);
        const ids = t === BUS ? [gids[5], gids[6]] : [gids[t]];
        ids.forEach((gid, k) => {
          const id = bm.addInstance(gid);
          const S0 = BUS_SECTIONS[BUS];
          const f = k === 0 ? 0 : -((S0[0].axles[1] - S0[0].axles[0]) / 2 + S0[0].L - S0[0].axles[1] + 0.9 + S0[1].axles[0]);
          m4.compose(vp.set(px + sh * f, ctx.heightfield.getHeight(px, pz), pz + ch * f), q, vs.set(1, 1, 1));
          bm.setMatrixAt(id, m4);
          const C = COLOURS[colours[t] ?? 0];
          bm.setColorAt(id, col.set(t === BUS ? 0.86 : C.rgb[0] + 2 * C.metal, t === BUS ? 0.87 : C.rgb[1], t === BUS ? 0.87 : C.rgb[2], STATE_DRIVING));
        });
      }
      bm.castShadow = bm.receiveShadow = true;
      root.add(bm);
      return { x: x + rx * off / 2, z: z + rz * off / 2 };
    }

    /** QA: instances and triangles submitted (before per-instance frustum culling), per mesh and LOD */
    function stats() {
      if (!state.ready) return null;
      const out = { cpuAvgMs: +state.cpuAvg.toFixed(3), cars: sim.cars.length, buses: sim.cars.filter((c) => c.bus).length, parked: parked.length };
      for (const m of [parkedMesh, movingMesh]) {
        let inst = 0, tris = 0, near = 0;
        const cam = ctx.camera.position, tmpV = new THREE.Vector3(), r = {};
        for (let i = 0; i < m.instanceCount ?? 0; i++) {
          if (!m.getVisibleAt(i)) continue;
          inst++;
          m.getGeometryRangeAt(m.getGeometryIdAt(i), r);
          const t = r.count / 3;
          tris += t;
          m.getMatrixAt(i, m4); tmpV.setFromMatrixPosition(m4);
          if (tmpV.distanceTo(cam) < 60) near += t;
        }
        out[m.name] = { instances: inst, triangles: tris, trianglesWithin60m: near };
      }
      return out;
    }

    return {
      state,
      stats,
      showroom,
      busesNear,
      get sim() { return sim; },
      get meshes() { return [parkedMesh, movingMesh]; },
      get wires() { return wireSet; },
      update(dt, c) {
        if (!started && c.state !== 'loading') {
          started = true;
          init().catch((err) => { state.error = String(err?.stack || err); console.error('[traffic]', err); });
        }
        if (!state.ready) return;
        const t0 = performance.now();
        const cam = c.camera.position;
        updateParked(cam);
        if (c.state !== 'paused') {
          c.camera.updateMatrixWorld();
          pv.multiplyMatrices(c.camera.projectionMatrix, c.camera.matrixWorldInverse);
          frustum.setFromProjectionMatrix(pv);
          const visible = (x, z) => { sph.center.set(x, c.heightfield.getHeight(x, z) + 1, z); sph.radius = 5; return frustum.intersectsSphere(sph); };
          const ps = c.state === 'ride' ? c.player?.state : null;
          // spawn ring follows the camera's ground position (aerial views look ahead of the camera)
          // street level: a dense ring (buildings hide the rest); from the air a wider, sparser one
          const agl = Math.max(0, cam.y - c.heightfield.getHeight(cam.x, cam.z));
          sim.step(dt, { x: cam.x, z: cam.z, r: Math.min(460, 230 + agl * 1.3) }, ps, visible);
          updateMoving(cam);
        }
        const ms = performance.now() - t0;
        state.cpuMs = ms;
        state.frames++;
        state.cpuAvg += (ms - state.cpuAvg) * 0.02;
      },
      dispose() {
        offQuality?.();
        ctx.scene.remove(root);
        parkedMesh?.dispose(); movingMesh?.dispose();
        if (geos) { for (const g of geos.car) for (const x of Object.values(g)) x.dispose(); for (const g of Object.values(geos.bus)) g.dispose(); geos.wheel.dispose(); geos.pole?.dispose(); }
        material?.dispose(); plate?.dispose(); display?.texture.dispose();
        if (wireSet) for (const m of [wireSet.wires, wireSet.poles]) { m.geometry.dispose(); m.material.dispose(); }
      },
    };
  },
};
