// Traffic layer: parked cars + moving traffic (cars and articulated trolleybuses). Owner: traffic agent.
//
// Draw calls: 2 BatchedMeshes sharing one physical material (multi-draw: one call each), plus the
// trolleybus overhead line (wires.js): one transparent call for every wire, one for the poles:
//   traffic:parked   ~3.8k parked cars, static matrices, LOD by distance (re-evaluated as the camera moves)
//   traffic:moving   up to ~150 cars + a few buses, matrices every frame; near cars get 4 spinning/steering
//                    wheel instances, far ones use bodies with baked wheels.
// tl buses run their real lines (lines.json) with line number + terminus on the LED displays, stop at the
// real stops with doors open, and (trolleybuses) keep their poles on the overhead wires.
// Cars and buses obey the props layer's traffic lights (props/signals.js: same heads, junction grouping and
// cycle on ctx.time). Parked + moving vehicles cast shadows into the near cascades only (SHADOW_NEAR_LAYER).
// Close-up buses (LOD 0/1) sample a drawn detail texture: panel seams + grime, interior behind the glass.
// API for other layers: busesNear(x, z, r) -> [{ x, z, heading, line, to, stopped, doorsOpen, doors: [{ x, z }] }].
// Data (public/data/traffic/, ~400 kB) is fetched after `ready`; models are generated procedurally
// (models.js) across a few frames. Simulation: sim.js (Node-safe). Colliders for parked cars: colliders.js.
import { buildBayGeometry, createBayTexture } from './bays.js';
import { NETWORK_FILE, PARKED_FILE, LINES_FILE, TYPES, BUS, BUS_SOLO, BUS_SECTIONS, POLE_BASE, COLOURS, PLATE_UV, isBus, parseNetwork, parseParked, parseLines } from './format.js';
import { vehicleMesh, busMesh, poleMesh, wheelMesh, wheelMatrices } from './models.js';
import { createVehicleMaterial, createPlateTexture, createDisplayTexture, createBusDetailTexture, STATE_PARKED, STATE_DRIVING, STATE_BRAKING } from './material.js';
import { createTraffic, busDoors } from './sim.js';
import { vehicleState, junctions as signalJunctions } from '../props/signals.js';
import { parseProps, PROPS_FILE } from '../props/format.js';
import { slice } from '../../core/slice.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { WIRES_FILE, parseWires, createWireMeshes } from './wires.js';
import { mouthField } from '../roads/build.js';

const LOD0 = 28, LOD1 = 110, PARKED_FAR = 420, MOVING_FAR = 480;
const CAR_TYPES = 5;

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
    let wireSet = null, display = null, wireGrid = null, busTex = null;

    function setShadows(on) {
      for (const m of [parkedMesh, movingMesh]) if (m) { m.castShadow = !!on; m.receiveShadow = !!on; }
      if (wireSet) { wireSet.poles.castShadow = wireSet.poles.receiveShadow = !!on; wireSet.wires.receiveShadow = !!on; }
    }
    const offQuality = ctx.events?.on?.('quality', (q2) => setShadows(q2?.shadows));

    /** vehicle signal heads with their junction axis and cycle offset, exactly as props/signals.js groups them */
    function signalHeads(data) {
      const heads = [...data.signals.map((h) => ({ ...h, ped: false })), ...data.peds.map((h) => ({ ...h, ped: true }))];
      const info = signalJunctions(heads);
      return data.signals.map((h, i) => ({ x: h.x, z: h.z, heading: h.heading, axis: info[i].axis, offset: info[i].j.offset }));
    }

    async function init() {
      const t0 = performance.now();
      const [netJson, parkedJson, wiresJson, linesJson, propsJson, roadsRender] = await Promise.all([ctx.assets.loadJSON(NETWORK_FILE), ctx.assets.loadJSON(PARKED_FILE),
        ctx.assets.loadJSON(WIRES_FILE).catch(() => null), ctx.assets.loadJSON(LINES_FILE).catch(() => null),
        ctx.assets.loadJSON(PROPS_FILE).catch(() => null), ctx.assets.loadJSON('roads/render.json').catch(() => null)]);
      const signals = propsJson ? signalHeads(parseProps(propsJson)) : null;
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
      const tTex = performance.now();
      busTex = createBusDetailTexture(THREE);
      state.busTexMs = Math.round(performance.now() - tTex);
      material = createVehicleMaterial(THREE, plate, display, busTex);
      // ---- geometries (a few per frame so no frame blocks for long)
      geos = { car: [], bus: {}, wheel: null };
      for (let t = 0; t < CAR_TYPES; t++) {
        geos.car[t] = {};
        geos.car[t].l0 = toGeometry(THREE, vehicleMesh(t, 0, { wheels: true }));
        await slice();
        geos.car[t].l0n = toGeometry(THREE, vehicleMesh(t, 0, { wheels: false }));
        await slice();
        geos.car[t].l1 = toGeometry(THREE, vehicleMesh(t, 1, { wheels: true }));
        await slice();
        geos.car[t].l2 = toGeometry(THREE, vehicleMesh(t, 2, { wheels: true }));
        await slice();
      }
      for (const t of [BUS, BUS + 1, BUS_SOLO]) {
        for (let i = 0; i < BUS_SECTIONS[t].length; i++) {
          for (const l of [0, 1, 2]) {
            await slice();
            geos.bus[`${t}:${i}:${l}`] = toGeometry(THREE, busMesh(t, i, l));
            await slice();
            if (l <= 1) geos.bus[`${t}:${i}:${l}o`] = toGeometry(THREE, busMesh(t, i, l, { open: true }));
            if (t === BUS && i === 0 && l <= 1) {                    // diesel articulated (17, 18, 60): no pole bases
              await slice();
              geos.bus[`${t}:${i}:${l}d`] = toGeometry(THREE, busMesh(t, i, l, { trolley: false }));
              await slice();
              geos.bus[`${t}:${i}:${l}od`] = toGeometry(THREE, busMesh(t, i, l, { trolley: false, open: true }));
            }
          }
        }
        await slice();
      }
      geos.pole = toGeometry(THREE, poleMesh());
      geos.wheel = toGeometry(THREE, wheelMesh(0));
      await slice();
      // ---- parked cars
      parked = parseParked(parkedJson);
      // the ground the roads layer drapes on: in front of the through-tunnel mouths (Barre, Fraisse, Ouchy) the
      // heightfield cell straddles the headwall (Barre: +5 m in the last 2.5 m); roads caps it at the portal grade
      // (render.json `mouths`), so cars on the approach links stay on the drawn asphalt (QA oldtown-w12-01)
      const hf = mouthField(ctx.heightfield, roadsRender?.mouths, roadsRender?.lips);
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
        parkedMesh.setColorAt(id, col.set(C.rgb[0] + 2 * C.metal, C.rgb[1], C.rgb[2], STATE_PARKED + 2 * (i % PLATE_UV.rows))); // + plate number variant
        parkedMesh.setVisibleAt(id, false);
        parkedMats.push(c);
        c.id = id; c.y = y;
      }
      parkedMesh.userData.ids = pid;
      parkedMesh.layers.set(SHADOW_NEAR_LAYER); // casts into the near cascades only (ARCHITECTURE §5.3)
      root.add(parkedMesh);
      state.parked = parked.length;
      // bays under the cars in parking areas the roads layer leaves unpaved (one draw call)
      if (Array.isArray(parkedJson.bays) && parkedJson.bays.length) {
        const bg = buildBayGeometry(parked, parkedJson.bays, TYPES.map((T) => T.L), (x, z) => hf.getHeight(x, z));
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(bg.position, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(bg.normal, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(bg.uv, 2));
        geo.setIndex(new THREE.BufferAttribute(bg.index, 1));
        geo.computeBoundingSphere();
        const bayMat = new THREE.MeshStandardMaterial({ map: createBayTexture(THREE), roughness: 0.93, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
        bayMat.name = 'traffic:bays';
        const bays = new THREE.Mesh(geo, bayMat);
        bays.name = 'traffic:bays';
        bays.receiveShadow = true;
        bays.matrixAutoUpdate = false;
        root.add(bays);
        state.bays = parkedJson.bays.length;
      }
      await slice();
      // ---- moving traffic
      const net = parseNetwork(netJson);
      const maxCars = ctx.quality?.preset === 'low' ? 80 : 150;
      sim = createTraffic(net, {
        seed: 11, maxCars, maxBuses: ctx.quality?.preset === 'low' ? 10 : 22, lines, heightAt: (x, z) => hf.getHeight(x, z),
        // the props layer's lamps run on ctx.time: same heads, same junction grouping, same clock
        signals, signalState: vehicleState, signalTime: () => ctx.time ?? 0,
      });
      await slice();
      state.signalLanes = sim.stats.signalLanes;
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
      movingMesh.layers.set(SHADOW_NEAR_LAYER);
      root.add(movingMesh);
      await slice();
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
    /** the car's ground box (padded) is crossed by the line camera → rider, or holds the rider (chase view) */
    function occludesRider(car, cam, p) {
      if (!p || !Number.isFinite(p.x)) return false;
      const lx = p.x - cam.x, lz = p.z - cam.z, L = Math.hypot(lx, lz);
      if (L > 14 || Math.hypot(car.x - p.x, car.z - p.z) > 30) return false;
      if (cam.y > car.y + (car.T?.H ?? 1.5) + 1.6) return false; // from above the roof the rider shows anyway
      const sh = Math.sin(car.heading), ch = Math.cos(car.heading);
      const hl = car.bus ? (car.front + car.rear) / 2 : car.T.L / 2, off = car.bus ? (car.front - car.rear) / 2 : car.front - car.T.L / 2;
      const cx = car.x + sh * off, cz = car.z - ch * off, hw = car.T.W / 2 + 0.35, hl2 = hl + 0.35;
      // segment in box coordinates (u along the car, w across), slab test
      const toU = (x, z) => (x - cx) * sh - (z - cz) * ch, toW = (x, z) => (x - cx) * ch + (z - cz) * sh;
      const u0 = toU(cam.x, cam.z), w0 = toW(cam.x, cam.z), u1 = toU(p.x, p.z), w1 = toW(p.x, p.z);
      let t0 = 0, t1 = 1;
      for (const [a, b, h] of [[u0, u1, hl2], [w0, w1, hw]]) {
        const dd = b - a;
        if (Math.abs(dd) < 1e-6) { if (Math.abs(a) > h) return false; continue; }
        let ta = (-h - a) / dd, tb = (h - a) / dd;
        if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
        if (t0 > t1) return false;
      }
      return true;
    }

    let rider = null;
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
          S.row = car.id % PLATE_UV.rows; // cars: plate number variant (buses: display row)
          if (car.bus) { S.paint = [0.8, 0.81, 0.82]; S.row = car.route?.run.line.displayRow ?? 0; S.tips = null; }
          S.state = -1; S.open = false;
        }
        const S = slotList[si];
        const d = Math.hypot(car.x - cam.x, car.y - cam.y, car.z - cam.z);
        // hidden while it stands between the chase camera and the rider, or the rider is inside it
        const lod = occludesRider(car, cam, rider) ? 3 : d < LOD0 ? 0 : d < LOD1 ? 1 : d < MOVING_FAR ? 2 : 3;
        const st = car.braking ? STATE_BRAKING : STATE_DRIVING;
        const open = !!(car.bus && car.doors && lod <= 1);
        let recolour = st !== S.state;
        if (lod !== S.lod || open !== S.open) {
          if (lod === 3) { movingMesh.setVisibleAt(S.body, false); for (const w of S.extra) movingMesh.setVisibleAt(w, false); }
          else if (car.bus) {
            const nT = BUS_SECTIONS[car.type].length - 1, o = open ? 'o' : '';
            const poles = lod <= 1 && (car.route ? car.route.run.line.trolley : car.type !== BUS_SOLO);
            movingMesh.setVisibleAt(S.body, true);
            const diesel = car.type === BUS && lod <= 1 && car.route && !car.route.run.line.trolley ? 'd' : '';
            movingMesh.setGeometryIdAt(S.body, ids.bus[`${car.type}:0:${lod}${o}${diesel}`]);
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
        e.set(car.pitch, -car.heading, car.roll, 'YXZ');
        q.setFromEuler(e);
        m4.compose(vp.set(car.x, car.y, car.z), q, vs.set(1, 1, 1));
        movingMesh.setMatrixAt(S.body, m4);
        if (car.bus) {
          car.secs.forEach((o, k) => {
            if (k > 1) return;
            e.set(o.p, -o.h, o.r || 0, 'YXZ');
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
      const w = wireGrid ? nearestPair(ex, ez, sh, ch, pB.y + 2) : null;
      const blend = S.tips[2] ? 0.25 : 1;
      S.tips[2] = 1;
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? -1 : 1;
        pB.set(side * POLE_BASE.x, POLE_BASE.y, zl).applyMatrix4(M);
        if (w) pT.set(w.x + w.rx * side * 0.3, w.y - 0.05, w.z + w.rz * side * 0.3);
        else pT.set(pB.x - sh * POLE_BASE.len, pB.y + 0.12, pB.z - ch * POLE_BASE.len); // lowered onto the roof hooks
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
    /** closest wire-pair point to (x, z) whose pair runs along the bus direction (dx, dz), at a height a pole
     *  from a roof at y0 − 2 can reach; null if > 4.5 m away */
    function nearestPair(x, z, dx, dz, y0) {
      let best = 4.5 * 4.5, hit = null;
      const gx = Math.floor(x / wireGrid.C), gz = Math.floor(z / wireGrid.C);
      for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iz = gz - 1; iz <= gz + 1; iz++) {
      const l = wireGrid.grid.get(ix * 100003 + iz);
      if (!l) continue;
      for (const s of l) {
        // only wires a pole can reach from this roof (not a line on a bridge above or a street below)
        if (Math.abs((s[1] + s[4]) / 2 - y0) > 2.6) continue;
        const sx = s[3] - s[0], sz = s[5] - s[2], L2 = sx * sx + sz * sz;
        if (L2 < 1e-6) continue;
        const L = Math.sqrt(L2);
        // a pair along the bus (its points run in road-chain order, either way: wires.json pairs of both
        // directions are stored station by station); the nearest one is the bus's own
        const along = (sx * dx + sz * dz) / L;
        if (Math.abs(along) < 0.5) continue;
        const t = Math.max(0, Math.min(1, ((x - s[0]) * sx + (z - s[2]) * sz) / L2));
        const px = s[0] + sx * t, pz = s[2] + sz * t, d2 = (px - x) ** 2 + (pz - z) ** 2;
        const sg = along > 0 ? 1 : -1; // across vector to the right of the bus, whatever the pair's order
        if (d2 < best) { best = d2; hit = s; near.x = px; near.z = pz; near.y = s[1] + (s[4] - s[1]) * t; near.rx = (-sz / L) * sg; near.rz = (sx / L) * sg; }
      }
      }
      return hit ? near : null;
    }

    // people walking / standing within 70 m of the camera (people layer crowd arrays): cars brake for them
    const peds = [];
    function peopleNear(c, cam) {
      peds.length = 0;
      const cr = c.layers?.people?.crowd;
      if (!cr?.active || !cr.x) return peds;
      const modes = cr.modes || { WALK: 1, STAND: 2 };
      for (let i = 0; i < cr.n; i++) {
        if (!cr.active[i] || (cr.mode[i] !== modes.WALK && cr.mode[i] !== modes.STAND)) continue;
        const dx = cr.x[i] - cam.x, dz = cr.z[i] - cam.z;
        if (dx * dx + dz * dz > 70 * 70) continue;
        peds.push({ x: cr.x[i], z: cr.z[i], r: 0.35 });
      }
      return peds;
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
          bm.setColorAt(id, col.set(t === BUS ? 0.86 : C.rgb[0] + 2 * C.metal, t === BUS ? 0.87 : C.rgb[1], t === BUS ? 0.87 : C.rgb[2], STATE_DRIVING + (t === BUS ? 0 : 2 * t)));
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
          // the rider stands in the street whenever the game isn't in the intro flyover: riding, and also under a
          // tool / photo camera ('debug', QA views), where cars used to drive straight through the stopped bike
          const ps = (c.state === 'ride' || c.state === 'debug') ? c.player?.state : null;
          // spawn ring follows the camera's ground position (aerial views look ahead of the camera)
          // street level: a dense ring (buildings hide the rest); from the air a wider, sparser one
          const agl = Math.max(0, cam.y - c.heightfield.getHeight(cam.x, cam.z));
          sim.step(dt, { x: cam.x, z: cam.z, r: Math.min(460, 230 + agl * 1.3), cam: agl < 12 ? cam : null }, ps, visible, peopleNear(c, cam));
          rider = ps;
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
        material?.dispose(); plate?.dispose(); display?.texture.dispose(); busTex?.dispose();
        if (wireSet) for (const m of [wireSet.wires, wireSet.poles]) { m.geometry.dispose(); m.material.dispose(); }
      },
    };
  },
};
