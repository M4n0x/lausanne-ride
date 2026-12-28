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
//   traffic:motos    ~0.9k parked scooters and motorbikes (motos.js, moto-models.js), like the parked cars, fetched and built after all the others
// Eleven car bodies (cars.js) and three buses (bus.js). Close-up buses (LOD 0/1) sample a drawn texture (bus-texture.js):
// seams + grime, bumpers, the interior behind the glass. Per vehicle only its matrix and one colour change: the colour
// carries the paint, the lamps that are lit (STATE_*) and, for buses, the bend of the bellows, wheel angle and steering.
// API for other layers: busesNear(x, z, r) -> [{ x, z, heading, line, to, stopped, doorsOpen, doors: [{ x, z }] }];
// carsNear(x, z, r) -> [{ id, x, z, heading, speed, accel }] (the sound of passing cars).
// Data (public/data/traffic/, ~400 kB) is fetched after `ready`; models are generated procedurally
// (models.js) across a few frames. Simulation: sim.js (Node-safe). Colliders for parked cars: colliders.js; the vehicles on their way
// near the rider are solid as well (collision.moving) and never taken out of the picture for being in the way.
import { buildBayGeometry, createBayTexture } from './bays.js';
import { NETWORK_FILE, PARKED_FILE, LINES_FILE, TYPES, BUS, BUS_SOLO, BUS_SECTIONS, BELLOWS, POLE_BASE, COLOURS, PLATE_UV, CARS, isBus, parseNetwork, parseParked, dressParked, parseLines } from './format.js';
import { vehicleMesh, busMesh, poleMesh, wheelMesh, wheelMatrices, wheelKind } from './models.js';
import { createVehicleMaterial, createPlateTexture, createDisplayTexture, STATE_PARKED, STATE_DRIVING, STATE_BRAKING, STATE_LEFT, STATE_RIGHT, STATE_ROW } from './material.js';
import { createBusDetailTexture } from './bus-texture.js';
import { MOTOS_FILE, MOTO_COLOURS, parseMotos, motoPose, motoVersions } from './motos.js';
import { MOTOS, motoMesh } from './moto-models.js';
import { createTraffic, busDoors, indicator } from './sim.js';
import { vehicleState, junctions as signalJunctions } from '../props/signals.js';
import { parseProps, PROPS_FILE } from '../props/format.js';
import { run, slice } from '../../core/slice.js';
import { cellSteps } from '../../core/cells.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { WIRES_FILE, parseWires, createWireMeshes } from './wires.js';
import { mouthField } from '../roads/build.js';
import { streetGround } from '../roads/drape.js';
import { domeOf, withDomes } from '../../physics/domes.js';

const LOD0 = 28, LOD1 = 110, PARKED_FAR = 420, MOVING_FAR = 480;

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
    let motoMeshes = null, motos = [], motoLod = null, motoWant = null, motoIds = null;
    const lastCam = new THREE.Vector3(Infinity, 0, 0), motoCam = new THREE.Vector3(Infinity, 0, 0);
    const m4 = new THREE.Matrix4(), m4b = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    const vp = new THREE.Vector3(), vs = new THREE.Vector3(1, 1, 1), col = new THREE.Vector4();
    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere();
    const slots = new Map(); // car id -> slot
    let freeSlots = [], slotList = [];
    let wheelLocal = null;
    let wireSet = null, display = null, wireGrid = null, busTex = null;

    function setShadows(on) {
      for (const m of [parkedMesh, movingMesh, motoMeshes]) if (m) { m.castShadow = !!on; m.receiveShadow = !!on; }
      if (wireSet) { wireSet.poles.castShadow = wireSet.poles.receiveShadow = wireSet.wires.receiveShadow = !!on; }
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
      geos = { car: {}, bus: {}, wheel: [] };         // car: by type id
      for (const t of CARS) {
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
      for (const kind of [0, 1, 2, 3]) { geos.wheel[kind] = toGeometry(THREE, wheelMesh(0, { kind })); await slice(); }
      await slice();
      // ---- parked cars
      parked = dressParked(parseParked(parkedJson));
      // the ground the roads layer drapes on: in front of the through-tunnel mouths (Barre, Fraisse, Ouchy) the
      // heightfield cell straddles the headwall (Barre: +5 m in the last 2.5 m); roads caps it at the portal grade
      // (render.json `mouths`), so cars on the approach links stay on the drawn asphalt (QA oldtown-w12-01)
      const hf = mouthField(ctx.heightfield, roadsRender?.mouths, roadsRender?.lips);
      const all = [...Object.values(geos.car).flatMap((g) => [g.l0, g.l1, g.l2])];
      const sizeOf = (list) => list.reduce((a, g) => [a[0] + g.attributes.position.count, a[1] + g.index.count], [0, 0]);
      let [nv, ni] = sizeOf(all);
      parkedMesh = new THREE.BatchedMesh(Math.max(1, parked.length), nv, ni, material);
      parkedMesh.name = 'traffic:parked';
      parkedMesh.sortObjects = false;
      const pid = Object.fromEntries(Object.entries(geos.car).map(([t, g]) => [t, { l0: parkedMesh.addGeometry(g.l0), l1: parkedMesh.addGeometry(g.l1), l2: parkedMesh.addGeometry(g.l2) }]));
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
        parkedMesh.setColorAt(id, col.set(C.rgb[0] + 2 * C.metal, C.rgb[1], C.rgb[2], STATE_PARKED + STATE_ROW * (i % PLATE_UV.rows))); // + plate number variant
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
      const domed = withDomes(hf, (roadsRender?.domes || []).map(domeOf)), road = { getHeight: (x, z) => domed.getHeight(x, z) };     // (inner wheels run over the low domes of the small roundabouts)
      sim = createTraffic(net, {
        seed: 11, maxCars, maxBuses: ctx.quality?.preset === 'low' ? 10 : 22, lines, heightAt: road.getHeight, roadAt: streetGround(road),
        // the props layer's lamps run on ctx.time: same heads, same junction grouping, same clock
        signals, signalState: vehicleState, signalTime: () => ctx.time ?? 0,
      });
      await slice();
      state.signalLanes = sim.stats.signalLanes;
      const mvList = [...Object.values(geos.car).flatMap((g) => [g.l0n, g.l1, g.l2]), ...Object.values(geos.bus), ...geos.wheel, geos.pole];
      [nv, ni] = sizeOf(mvList);
      const nSlots = maxCars + 8;
      movingMesh = new THREE.BatchedMesh(nSlots * 5 + 16, nv, ni, material);
      movingMesh.name = 'traffic:moving';
      movingMesh.sortObjects = false;
      movingMesh.frustumCulled = false; // instances move every frame: per-instance culling only (no stale whole-mesh sphere)
      const mid = {
        car: Object.fromEntries(Object.entries(geos.car).map(([t, g]) => [t, { l0: movingMesh.addGeometry(g.l0n), l1: movingMesh.addGeometry(g.l1), l2: movingMesh.addGeometry(g.l2) }])),
        bus: Object.fromEntries(Object.entries(geos.bus).map(([k, g]) => [k, movingMesh.addGeometry(g)])),
        wheel: geos.wheel.map((g) => movingMesh.addGeometry(g)),
        pole: movingMesh.addGeometry(geos.pole),
      };
      movingMesh.userData.ids = mid;
      for (let s = 0; s < nSlots; s++) {
        const body = movingMesh.addInstance(mid.car[0].l2);
        const extra = [0, 1, 2, 3].map(() => movingMesh.addInstance(mid.wheel[0]));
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
        await run(cellSteps(wireSet.wires, 200)); await run(cellSteps(wireSet.poles));
        wireGrid = buildWireGrid(wd);
        root.add(wireSet.wires, wireSet.poles);
        state.wires = { tris: wireSet.tris, poleTris: wireSet.poleTris, ms: Math.round(performance.now() - tw) };
      }
      setShadows(ctx.quality?.shadows);
      state.ready = true;
      state.initMs = Math.round(performance.now() - t0);
    }

    /** Scooters and motorbikes in their parking places: after everything else, a few models a frame. */
    async function initMotos() {
      const list = parseMotos(await ctx.assets.loadJSON(MOTOS_FILE).catch(() => null));
      if (!list.length) return;
      const g = [];
      for (let k = 0; k < MOTOS.length; k++) for (const l of [0, 1, 2]) { g.push(toGeometry(THREE, motoMesh(k, l))); await slice(); }
      const size = (f) => g.reduce((a, x) => a + f(x), 0), mesh = new THREE.BatchedMesh(list.length, size((x) => x.attributes.position.count), size((x) => x.index.count), material);
      mesh.name = 'traffic:motos';
      mesh.sortObjects = false;
      motoIds = g.map((x) => { const id = mesh.addGeometry(x); x.dispose(); return id; });
      const render = await ctx.assets.loadJSON('roads/render.json').catch(() => null), hf = mouthField(ctx.heightfield, render?.mouths, render?.lips);
      list.forEach((m, i) => {
        const p = motoPose(m, (x, z) => hf.getHeight(x, z)), C = MOTO_COLOURS[m.colour] ?? MOTO_COLOURS[0];
        m.y = p.y;
        q.setFromEuler(e.set(p.pitch, -m.heading, p.roll, 'YXZ'));
        const id = mesh.addInstance(motoIds[3 * m.kind + 2]);                     // (ids count up from 0: the place in the list)
        mesh.setMatrixAt(id, m4.compose(vp.set(m.x, p.y, m.z), q, vs.set(1, 1, 1)));
        mesh.setColorAt(id, col.set(C.rgb[0] + 2 * C.metal, C.rgb[1], C.rgb[2], STATE_PARKED + STATE_ROW * (i % PLATE_UV.rows)));
        mesh.setVisibleAt(id, false);
      });
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      mesh.layers.set(SHADOW_NEAR_LAYER);
      motos = list; motoLod = new Int8Array(list.length).fill(3); motoWant = new Int8Array(list.length);
      motoMeshes = mesh;
      root.add(mesh);
      setShadows(ctx.quality?.shadows);
      state.motos = list.length;
    }
    function updateMotos(cam) {
      if (!motoMeshes || cam.distanceToSquared(motoCam) < 4) return;
      motoCam.copy(cam);
      motoVersions(motos, cam.x, cam.y, cam.z, motoWant);
      for (let i = 0; i < motos.length; i++) {
        const lod = motoWant[i];
        if (lod === motoLod[i]) continue;
        if (lod === 3 || motoLod[i] === 3) motoMeshes.setVisibleAt(i, lod !== 3);
        if (lod !== 3) motoMeshes.setGeometryIdAt(i, motoIds[3 * motos[i].kind + lod]);
        motoLod[i] = lod;
      }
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
    /** Where every part was in the picture before (render/moves.js); in the paused game too, or they would go on moving. */
    function remember() {
      const at = movingMesh._matricesTexture, was = material.userData.was; // where every part was in the picture before (render/moves.js)
      if (was.value?.image.width !== at.image.width) was.value = new THREE.DataTexture(at.image.data.slice(), at.image.width, at.image.height, at.format, at.type);
      else was.value.image.data.set(at.image.data);
      was.value.needsUpdate = true;
    }
    function updateMoving(cam, dt) {
      const ease = Math.min(1, dt * 7), time = ctx.time ?? 0;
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
          S.state = -1; S.open = false; S.dive = S.lean = 0; S.steer = car.steer || 0;
        }
        const S = slotList[si];
        const d = Math.hypot(car.x - cam.x, car.y - cam.y, car.z - cam.z);
        const lod = d < LOD0 ? 0 : d < LOD1 ? 1 : d < MOVING_FAR ? 2 : 3;
        const side = lod <= 1 && (time * 1.5 + car.id * 0.37) % 1 < 0.5 ? indicator(car) : 0;
        const st = STATE_DRIVING + (car.braking ? STATE_BRAKING : 0) + (side < 0 ? STATE_LEFT : side > 0 ? STATE_RIGHT : 0);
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
            for (const w of S.extra) { movingMesh.setVisibleAt(w, lod === 0); movingMesh.setGeometryIdAt(w, ids.wheel[wheelKind(car.type)]); }
          }
          S.lod = lod; S.open = open;
        }
        if (recolour) {
          col.set(S.paint[0], S.paint[1], S.paint[2], st + STATE_ROW * S.row);
          movingMesh.setColorAt(S.body, col);
          if (car.bus) { for (const w of S.extra) movingMesh.setColorAt(w, col); S.bend = null; }
          S.state = st;
        }
        if (lod === 3) continue;
        e.set(car.pitch, -car.heading, car.roll, 'YXZ');
        q.setFromEuler(e);
        m4.compose(vp.set(car.x, car.y, car.z), q, vs.set(1, 1, 1));
        if (lod <= 1) S.steer += ((car.steer || 0) - S.steer) * ease;
        if (lod === 0 && !car.bus) {
          // the body on its springs: the nose dips when braking, the outer side in a bend; the wheels stay on the road
          S.dive += (Math.max(-0.028, Math.min(0.016, car.a * 0.007)) - S.dive) * ease;
          S.lean += (Math.max(-0.03, Math.min(0.03, (car.v * car.v * Math.tan(S.steer) * 0.008) / car.T.WB)) - S.lean) * ease;
          e.set(car.pitch + S.dive, -car.heading, car.roll + S.lean, 'YXZ');
          movingMesh.setMatrixAt(S.body, m4b.compose(vp, q.setFromEuler(e), vs));
        } else movingMesh.setMatrixAt(S.body, m4);
        if (car.bus) {
          const bend = (S.bend ??= [9, 9, 9, 9]);
          const roll = lod <= 1 ? 10 + (car.wheelRot % (2 * Math.PI)) : 10;
          const moved = roll !== S.roll || S.bend[0] === 9;           // near: the wheels turn (material.js code 10)
          S.roll = roll;
          if (!car.secs.length) bend[0] = 0;
          if (moved) movingMesh.setColorAt(S.body, col.set(roll, 10, 10 + (lod <= 1 ? S.steer : 0), st + STATE_ROW * S.row));
          car.secs.forEach((o, k) => {
            if (k > 1) return;
            // how the section ahead stands to this one: the bellows between them follow it (material.js code 9)
            const a = k ? car.secs[k - 1] : car, yaw = Math.atan2(Math.sin((a.h ?? a.heading) - o.h), Math.cos((a.h ?? a.heading) - o.h)), pit = (a.p ?? a.pitch) - o.p;
            if (moved || Math.abs(yaw - bend[2 * k]) > 0.003 || Math.abs(pit - bend[2 * k + 1]) > 0.003) {
              bend[2 * k] = yaw; bend[2 * k + 1] = pit;
              movingMesh.setColorAt(S.extra[k], col.set(roll, 10 + pit, 10 + yaw, st + STATE_ROW * S.row));
            }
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
            steerM.makeRotationY(k < 2 ? -S.steer : 0);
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

    /** Moving and waiting cars near (x, z), without the buses. */
    function carsNear(x, z, r = 50) {
      const out = [];
      for (const c of sim?.cars ?? []) if (!c.bus && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r) out.push({ id: c.id, x: c.x, z: c.z, heading: c.heading, speed: c.v, accel: c.a });
      return out;
    }

    /**
     * debug / QA: vehicles side by side at (x, z), facing heading: list = type ids (default: every car body and one bus),
     * opts: lod, colours, bend (rad, between the bus sections), state (STATE_* bits), gap. Returns the places [{ x, z, type }].
     */
    function showroom(x, z, heading = 0, { list = [...CARS, BUS], lod = 0, colours = [5, 0, 2, 6, 7, 3, 4, 1], bend = 0, state: bits = STATE_DRIVING, gap = 1.6 } = {}) {
      if (!state.ready) return null;
      const gs = new Map(), use = (k, g) => { if (!gs.has(k)) gs.set(k, g); return k; }, put = [], places = [];
      const sh = Math.sin(heading), ch = -Math.cos(heading), rx = -ch, rz = sh;
      let off = 0;
      list.forEach((t, n) => {
        const T = TYPES[t], lat = off + T.W / 2, C = COLOURS[colours[n % colours.length]];
        off += T.W + gap;
        let px = x + rx * lat, pz = z + rz * lat, h = heading;
        const y = ctx.heightfield.getHeight(px, pz);
        places.push({ x: px, z: pz, type: t });
        if (!isBus(t)) { put.push([use(`c${t}`, geos.car[t][`l${lod}`]), px, y, pz, h, [C.rgb[0] + 2 * C.metal, C.rgb[1], C.rgb[2], bits + STATE_ROW * (n % PLATE_UV.rows)]]); return; }
        const secs = BUS_SECTIONS[t];
        put.push([use(`b${t}:0`, geos.bus[`${t}:0:${lod}`]), px, y, pz, h, [10, 10, 10 - bend, bits + STATE_ROW]]);
        let back = secs[0].L - (secs[0].axles[0] + secs[0].axles[1]) / 2 + BELLOWS / 2;
        for (let k = 1; k < secs.length; k++) {
          px -= Math.sin(h) * back; pz += Math.cos(h) * back; h -= bend;
          const to = BELLOWS / 2 + secs[k].axles[0];
          px -= Math.sin(h) * to; pz += Math.cos(h) * to; back = secs[k].L - secs[k].axles[0] + BELLOWS / 2;
          put.push([use(`b${t}:${k}`, geos.bus[`${t}:${k}:${lod}`]), px, y, pz, h, [10, 10, 10 + bend, bits + STATE_ROW]]);
        }
      });
      const [nv, ni] = [...gs.values()].reduce((a, g) => [a[0] + g.attributes.position.count, a[1] + g.index.count], [0, 0]);
      const bm = new THREE.BatchedMesh(put.length, nv, ni, material), gid = new Map([...gs].map(([k, g]) => [k, bm.addGeometry(g)]));
      bm.name = 'traffic:showroom';
      for (const [k, px, y, pz, h, c4] of put) {
        const id = bm.addInstance(gid.get(k));
        e.set(0, -h, 0, 'YXZ'); q.setFromEuler(e);
        bm.setMatrixAt(id, m4.compose(vp.set(px, y, pz), q, vs.set(1, 1, 1)));
        bm.setColorAt(id, col.set(...c4));
      }
      bm.castShadow = bm.receiveShadow = true;
      root.add(bm);
      return places;
    }

    /** QA: instances and triangles submitted (before per-instance frustum culling), per mesh and LOD */
    function stats() {
      if (!state.ready) return null;
      const out = { cpuAvgMs: +state.cpuAvg.toFixed(3), cars: sim.cars.length, buses: sim.cars.filter((c) => c.bus).length, parked: parked.length };
      for (const m of [parkedMesh, movingMesh, motoMeshes].filter(Boolean)) {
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
      carsNear,
      get sim() { return sim; },
      get meshes() { return [parkedMesh, movingMesh, motoMeshes].filter(Boolean); },
      get wires() { return wireSet; },
      update(dt, c) {
        if (!started && c.state !== 'loading') {
          started = true;
          init().then(initMotos).catch((err) => { state.error = String(err?.stack || err); console.error('[traffic]', err); });
        }
        if (!state.ready) return;
        const t0 = performance.now();
        const cam = c.camera.position;
        updateParked(cam);
        updateMotos(cam);
        if (c.post?.small) remember();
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
          if (c.collision) c.collision.moving = ps ? sim.bodies(ps.x, ps.z, 30) : [];   // the bike runs into them, its camera keeps clear of them
          updateMoving(cam, dt);
        }
        const ms = performance.now() - t0;
        state.cpuMs = ms;
        state.frames++;
        state.cpuAvg += (ms - state.cpuAvg) * 0.02;
      },
      dispose() {
        offQuality?.();
        ctx.scene.remove(root);
        parkedMesh?.dispose(); movingMesh?.dispose(); motoMeshes?.dispose();
        if (geos) { for (const g of Object.values(geos.car)) for (const x of Object.values(g)) x.dispose(); for (const g of Object.values(geos.bus)) g.dispose(); for (const g of geos.wheel) g.dispose(); geos.pole?.dispose(); }
        material?.dispose(); plate?.dispose(); display?.texture.dispose(); busTex?.dispose();
        if (wireSet) for (const m of [wireSet.wires, wireSet.poles]) { m.geometry.dispose(); m.material.dispose(); }
      },
    };
  },
};
