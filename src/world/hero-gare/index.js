// hero-gare layer — the Gare de Lausanne passenger building and its platform roofs, replacing the generic
// swissBUILDINGS3D blocks (ARCHITECTURE §5.6 building replacement). Owner: hero-gare agent.
// Data: public/data/hero-gare/gare.json (pipeline/hero-gare/build.mjs): station frame, LOD2 measurements, platform
// centre lines, canopy outlines, colliders. Geometry is generated here (station.js, canopy.js) in the station frame
// (root group rotated/translated into the world).
//   far LOD (built in load(), ~20k triangles): flat walls with window panes, roofs, glass roofs in front, hall roof + columns
//   near LOD (built after `ready`, spread over frames, ~230k triangles): windows in their reveals, piers, carved fields, porches, eaves with
//     their beams, dormers, lamps, tie rods, passages, the great hall and the hall of the eastern pavilion inside; arches and girders of the platform hall, what carries the platform roofs …
// ≤ 7 draw calls at a time (one mesh per material per LOD). CPU per frame: one distance test (+ clock redraw every 30 s).
import { Builder, rgb, faceNormal } from './geom.js';
import { pieceTasks } from './pieces.js';
import { MARQUEE } from './station-plan.js';
import { rooms } from './hall-plan.js';
import { buildCanopies } from './canopy.js';
import { buildQuays } from './quays.js';
import { buildSquare, fountain, JETS } from './square.js';
import { poolMaterial, jetMesh, poolTick } from '../water/pool.js';
import { createMaterials } from './materials.js';
import { run } from '../../core/slice.js';
import { GARE_FILE, NEAR_DIST, HYST, makeFrame, platformAt, canopyColumns, roofOver } from './layout.js';
import { faceNorth, faceSouth, faceWest, faceEast, polyDir, rect, paneUV, signUV } from './facade.js';

const MATS = ['stone', 'roof', 'metal', 'glass', 'glazing', 'lit', 'sign'];
const NO_SHADOW = new Set(['glazing', 'sign', 'lit']);   // 'glass' = opaque panes in real holes: without them the sun crosses the building

function toMeshes(THREE, B, mats, group) {
  const out = [];
  for (const name of MATS) {
    const p = B.parts[name];
    if (!p || !p.ni) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.pos.slice(0, p.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(p.nrm.slice(0, p.n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(p.col.slice(0, p.n * 3), 3));
    const uv = new THREE.BufferAttribute(p.uv.slice(0, p.n * 2), 2);
    g.setAttribute('uv', uv);
    g.setAttribute('uv1', uv);
    g.setAttribute('jt', new THREE.BufferAttribute(p.jt.slice(0, p.n), 1));
    g.setIndex(new THREE.BufferAttribute(p.n > 65535 ? p.idx.slice(0, p.ni) : Uint16Array.from(p.idx.subarray(0, p.ni)), 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mats[name]);
    m.name = `hero-gare:${group}:${name}`;
    m.matrixAutoUpdate = false;
    m.userData.shadow = !NO_SHADOW.has(name);
    if (name === 'glazing') m.renderOrder = 2;
    out.push(m);
  }
  return out;
}

/** Sign quads (sign atlas): the clock and the lettering on the main hall, SBB CFF FFS on the marquee. */
function buildSigns(B, hall, near) {
  B.use('sign'); B.jt = 0;
  const quad = (F, s0, s1, y0, y1, d, region) => {
    // north faces run +u (west → east); a viewer on the north side looking south has east on the left,
    // so the image's left edge goes at s1
    const pts = [F.P(s1, y0, d), F.P(s0, y0, d), F.P(s0, y1, d), F.P(s1, y1, d)];
    polyDir(B, pts, [1, 1, 1], F.N, signUV(region));
  };
  if (hall) {
    quad(hall.clock, hall.uc - 1.33, hall.uc + 1.33, hall.clockY - 1.33, hall.clockY + 1.33, 0, 'clock');
    quad(hall.face, hall.uc - 6.3, hall.uc + 5.7, hall.letterY - 0.28, hall.letterY + 0.84, 0.05, 'hallText');
  }
  // SBB CFF FFS: a red panel and white letters, standing on the edge of the glass roofs west and east of the hall (photos of 2011 to 2020)
  const M = MARQUEE.wings;
  for (const [u, v] of [[76.5, M.runs[0][2]], [133.95, M.runs[1][2]]]) {
    const F = faceNorth(v + 0.05);
    quad(F, u + 4.25, u + 6.4, 452.62, 453.45, 0, 'sbbBox'); // on the viewer's left (east)
    quad(F, u, u + 4.23, 452.6, 453.5, 0, 'sbbText');
    if (!near) continue;
    B.use('metal'); B.jt = 2; for (const s of [0.3, 1.5, 2.8, 4.0, 4.7, 6.0]) B.beam([u + s, 452.4, v + 0.12], [u + s, 453.3, v + 0.12], 0.05, 0.05, rgb('#4c5556'), [1, 0, 0]);
    B.beam([u + 0.1, 453.05, v + 0.12], [u + 6.3, 453.05, v + 0.12], 0.05, 0.05, rgb('#4c5556'), [0, 1, 0]); B.jt = 0; B.use('sign');
  }
}

/** Closed passages through the ground floor (visual QA gare-w11-02): plaster walls along the corridor edges inside
 *  the building and a ceiling, from gare.json interior (pipeline: footprint cells that a way's corridor crosses).
 *  Without them the footways ran through the hollow shell (single-sided facades seen from behind). */
function buildInterior(B, I) {
  if (!I) return;
  const H = I.height, wallCol = rgb('#b9ae9b'), ceilCol = rgb('#8f877a'), base = rgb('#6e675c'), frame = rgb('#4b4f50');
  const face = (pts, want, col) => {
    const n = faceNormal(pts);
    B.poly(n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0 ? pts : pts.slice().reverse(), col);
  };
  B.use('stone');
  for (const [u0, v0, u1, v1, g, side] of I.walls) {
    const want = side === 1 ? [0, 0, -1] : side === -1 ? [0, 0, 1] : side === 2 ? [-1, 0, 0] : [1, 0, 0];
    const o = 0.02; // a hair into the passage
    const du = want[0] * o, dv = want[2] * o;
    // ... and as much longer at both ends, or a black line stays open at every corner
    const e = 2 * o, [ua, va, ub, vb] = Math.abs(side) === 1 ? [u0 - e, v0, u1 + e, v1] : [u0, v0 - e, u1, v1 + e];
    face([[ua + du, g - 0.4, va + dv], [ub + du, g - 0.4, vb + dv], [ub + du, g + H, vb + dv], [ua + du, g + H, va + dv]], want, wallCol);
    face([[ua + 2 * du, g - 0.4, va + 2 * dv], [ub + 2 * du, g - 0.4, vb + 2 * dv], [ub + 2 * du, g + 0.25, vb + 2 * dv], [ua + 2 * du, g + 0.25, va + 2 * dv]], want, base); // skirting
  }
  // the mouths: sliding doors of glass under a plaster head, open where one walks through (from the street the facade has an opening there). They stand
  // inside the reveals of the facade's openings (0.35–0.7 m deep). Without them both ends showed the raw back of the facade, with slits of sky beside it
  // (visual QA gare-w15-02).
  for (const [ua, va, ub, vb, g, side] of I.doors ?? []) {
    const F = side === 1 ? faceNorth(va) : side === -1 ? faceSouth(va) : side === 2 ? faceWest(ua) : faceEast(ua);
    const [a, b] = Math.abs(side) === 1 ? [ua, ub] : [va, vb];
    const d = 0.7, top = g + 3.2, w = b - a, head = g + 2.45;
    if (w < 1.2) { B.use('stone'); rect(B, F, a, b, g - 0.4, g + H, d, wallCol); continue; } // a step of the raster
    B.use('stone');
    rect(B, F, a, b, top, g + H, d, wallCol);
    const pane = (s0, s1, y0, y1, region) => { B.use('glass'); B.uvFn = paneUV(F, s0, s1, y0, y1, region); rect(B, F, s0, s1, y0, y1, d, [1, 1, 1]); B.uvFn = null; };
    const n = Math.max(1, Math.round(w / 3.4)), open = Math.min(2.2, w / n - 0.8);
    for (let k = 0; k < n; k++) {
      const s0 = a + (w * k) / n, s1 = a + (w * (k + 1)) / n, c = (s0 + s1) / 2;
      pane(s0, s1, head, top, 'latticeTop'); pane(s0, c - open / 2, g - 0.1, head, 'skylight'); pane(c + open / 2, s1, g - 0.1, head, 'skylight');
      B.use('metal'); B.jt = 2; for (const s of [s0 + 0.03, c - open / 2, c + open / 2, s1 - 0.03]) B.beam(F.P(s, g - 0.3, d), F.P(s, top, d), 0.07, 0.07, frame, [1, 0, 1]); B.beam(F.P(s0, head, d), F.P(s1, head, d), 0.1, 0.16, frame, [0, 1, 0]); B.jt = 0;
    }
  }
  B.use('stone');
  for (const [ua, va, ub, vb, g] of I.ceil) face([[ua, g + H, va], [ub, g + H, va], [ub, g + H, vb], [ua, g + H, vb]], [0, -1, 0], ceilCol);
}

export default {
  name: 'hero-gare',
  async load(ctx) {
    const { THREE, scene, assets, heightfield: hf } = ctx;
    const D = await assets.loadJSON(GARE_FILE);
    // hide the generic swissBUILDINGS3D blocks (§5.6)
    const hidden = (ctx.hiddenBuildings ??= new Set());
    for (const id of D.ids) hidden.add(id);
    ctx.events?.emit?.('buildings:hidden', { ids: D.ids.slice() });

    const fr = makeFrame(D.frame);
    const p1 = platformAt(D, '1');
    const env = {
      ground: (u, v) => { const [x, z] = fr.toWorld(u, v); return hf.getHeight(x, z); },
      south: (u) => { const p = p1(u); return p ? p[2] : env.ground(u, D.station.wing.vS + 3); },
    };
    const root = new THREE.Group();
    root.name = 'layer:hero-gare';
    root.position.set(D.frame.ox, 0, D.frame.oz);
    root.rotation.y = -D.frame.theta;
    root.updateMatrix(); root.updateMatrixWorld(true);
    root.matrixAutoUpdate = false;
    const M = createMaterials(ctx);
    const stats = { far: 0, near: 0, drawCalls: 0, nearBuiltMs: null };

    // far LOD now
    const Bf = new Builder();
    const outF = {};
    for (const t of pieceTasks(Bf, D, env, 'far', outF)) t();
    buildCanopies(Bf, D, 'far');
    buildQuays(Bf, D, 'far');
    buildSquare(Bf, env, 'far');
    buildSigns(Bf, outF.hallSigns, false);
    M.uniforms.uGround.value = outF.G;
    const far = toMeshes(THREE, Bf, M.mats, 'far');
    stats.far = Math.round(Bf.triangles);
    const farGroup = new THREE.Group(); farGroup.name = 'hero-gare:far';
    for (const m of far) farGroup.add(m);
    root.add(farGroup);
    const nearGroup = new THREE.Group(); nearGroup.name = 'hero-gare:near'; nearGroup.visible = false;
    root.add(nearGroup);
    scene.add(root);
    // the fountain in the western roundabout, in world metres (its jets turn to the viewer): two draw calls, near only
    const wet = new THREE.Group(); wet.name = 'hero-gare:fountain'; wet.visible = false;
    {
      const F = fountain(env), [x, z] = fr.toWorld(...F.at), g = new THREE.CircleGeometry(F.r, 48).rotateX(-Math.PI / 2).translate(x, F.y, z), slab = rgb('#c9b795');
      g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: 3 * g.attributes.position.count }, (_, i) => slab[i % 3]), 3));
      const film = new THREE.Mesh(g, poolMaterial(ctx, { name: 'hero-gare:film', depth: 0.02 }));
      film.name = 'hero-gare:film'; film.receiveShadow = true;
      wet.add(film, jetMesh(ctx, F.jets.map((p) => { const [a, b] = fr.toWorld(...p); return { x: a, y: F.y, z: b, h: JETS.h, w: JETS.w, ring: F.y }; })));
    }
    scene.add(wet);

    const shadows = () => !!ctx.quality?.shadows;
    const applyShadow = (list) => { for (const m of list) { m.castShadow = m.userData.shadow && shadows(); m.receiveShadow = m.material !== M.mats.glazing && m.material !== M.mats.lit; } };
    applyShadow(far);
    const offQuality = ctx.events?.on?.('quality', () => { applyShadow(far); applyShadow(near); });

    // near LOD: built in small pieces once the game is ready (core/slice.js)
    let near = [];
    const Bn = new Builder();
    const outN = {};
    const tasks = [...pieceTasks(Bn, D, env, 'near', outN), () => buildCanopies(Bn, D, 'near'), () => buildQuays(Bn, D, 'near'), () => buildSquare(Bn, env, 'near'), () => buildSigns(Bn, outN.hallSigns, true), () => buildInterior(Bn, D.interior)];
    let nearStarted = false, disposed = false, pbrStarted = false;
    const buildNear = async () => {
      nearStarted = true;
      const tStart = performance.now();
      await run((function* () { for (const task of tasks) { task(); yield; } })());
      if (disposed) return;
      M.startHalls();
      near = toMeshes(THREE, Bn, M.mats, 'near');
      for (const m of near) nearGroup.add(m);
      applyShadow(near);
      stats.near = Math.round(Bn.triangles);
      stats.nearBuiltMs = Math.round(performance.now() - tStart);
    };

    // camera ceilings (§5.6): marquee, vestibule / station interior, hall and platform canopies
    const st = D.station;
    const inRect = (u, v, a, b, c, d) => u > a && u < b && v > c && v < d;
    const ceiling = (x, z) => {
      const [u, v] = fr.toLocal(x, z);
      if (u < -70 || u > 322 || v < -14 || v > 90) return null;
      for (const c of outF.ceilings || []) if (inRect(u, v, c.u0, c.u1, c.v0, c.v1)) return c.y;
      const g = outF.G;
      if (inRect(u, v, st.wing.u0, st.wing.u1, st.hall.vN, st.wing.vS)) return g + 4.2;
      return roofOver(D, u, v);
    };
    (ctx.cameraCeilings ??= []).push(ceiling);

    // LOD switch: distance from the camera to the footprint (station frame rectangle incl. the hall)
    const cam = new THREE.Vector3();
    let isNear = false, clockT = 0, frames = 0;
    const box = { u0: -84, u1: 290, v0: -48, v1: 84 };     // (with the square in front and the old turntable in the west)
    ctx.heroGare = stats;
    const countCalls = () => { stats.drawCalls = (isNear ? near : far).length; };
    countCalls();
    return {
      stats,
      rooms: rooms(fr),                                    // for the light map (sky/visibility.js)
      update(dt) {
        frames++;
        if (ctx.state !== 'loading' && frames > 2 && !pbrStarted) { pbrStarted = true; M.startPbr(); }
        if (!nearStarted && frames > 2) buildNear().catch((err) => console.warn('[hero-gare] near model', err));
        ctx.camera.getWorldPosition(cam);
        const [u, v] = fr.toLocal(cam.x, cam.z);
        const du = Math.max(box.u0 - u, 0, u - box.u1), dv = Math.max(box.v0 - v, 0, v - box.v1);
        const d = Math.hypot(du, dv, Math.max(0, cam.y - 480));
        const want = near.length ? (isNear ? d < NEAR_DIST + HYST : d < NEAR_DIST) : false;
        if (want !== isNear) { isNear = want; nearGroup.visible = wet.visible = isNear; farGroup.visible = !isNear; countCalls(); }
        if (isNear) poolTick(ctx.time);
        clockT += dt || 0;
        if (M.clock && clockT > 30) { clockT = 0; if (d < 600) M.clock.draw(); }
      },
      dispose() {
        disposed = true;
        const k = ctx.cameraCeilings?.indexOf(ceiling) ?? -1;
        if (k >= 0) ctx.cameraCeilings.splice(k, 1);
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root, wet);
        for (const m of [...far, ...near, ...wet.children]) m.geometry.dispose();
        for (const m of wet.children) m.material.dispose();
        for (const m of Object.values(M.mats)) { m.userData.disposed = true; m.dispose(); }
        for (const t of M.textures) t.dispose();
      },
    };
  },
};

export { canopyColumns };
