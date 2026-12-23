// People layer (Wave 7, city life). Owner: people agent.
// Pedestrians of Lausanne on a summer afternoon: walking the pavements, squares, quays and steps, sitting on
// benches and café terraces, waiting at bus stops. See crowd.js (behaviour), render.js (instancing),
// body.js / rig.js / looks.js / material.js (the person itself), pipeline/people/build.py (walk network).
// Not colliders: people step aside for the bike instead. Data loads after `ready`.
import { createPeopleRenderer } from './render.js';
import { createCrowd } from './crowd.js';
import { makeLook, HAIR_MASK, HEAD_ROW } from './looks.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

export const CAP = 600;
export const DATA_FILE = 'people/people.bin.gz';

export default {
  name: 'people',
  async load(ctx) {
    const { THREE, scene, events } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:people';
    scene.add(root);
    ctx.camera?.layers.enable(SHADOW_NEAR_LAYER); // our meshes live there (near-cascade shadows); the sky does the same
    const renderer = createPeopleRenderer(ctx, root, CAP);
    let crowd = null, disposed = false, loading = false;
    let cpuMs = 0;

    const sp = new URLSearchParams(globalThis.location?.search || '');
    const test = sp.has('peopleTest');
    const start = () => {
      if (crowd || loading || disposed) return;
      loading = true;
      if (test) { crowd = lineup(ctx, renderer); return; }
      ctx.assets.loadBinary(DATA_FILE)
        .then((buf) => { if (!disposed) crowd = createCrowd(ctx, buf, { cap: CAP, clips: renderer.clips, cycle: renderer.cycle, makeLook }); })
        .catch((err) => { console.warn('[people]', err); });
    };
    let offState = null;
    if (ctx.state && ctx.state !== 'loading') start();
    else offState = events?.on?.('state', ({ from }) => { if (from === 'loading') start(); });
    const offQuality = events?.on?.('quality', (q) => renderer.setShadows(q.shadows));

    return {
      object3D: root,
      get crowd() { return crowd; },
      get ready() { return !!crowd; },
      get stats() { return { ...renderer.stats, live: crowd?.live ?? 0, cpuMs, ...(crowd?.counts || {}) }; },
      update(dt) {
        if (!crowd) return;
        const t0 = performance.now();
        const view = renderer.computeView(ctx.camera);
        crowd.update(Math.min(dt, 0.1), ctx, view);
        renderer.update(crowd, view);
        cpuMs = cpuMs * 0.95 + (performance.now() - t0) * 0.05;
      },
      dispose() {
        disposed = true;
        if (typeof offState === 'function') offState();
        if (typeof offQuality === 'function') offQuality();
        crowd?.dispose?.();
        renderer.dispose();
        scene.remove(root);
      },
    };
  },
};

// ?peopleTest: a lineup in front of the camera to judge the model up close (all clips, many looks)
function lineup(ctx, renderer) {
  const n = 40;
  const C = renderer.clips;
  const c = {
    n, live: n, active: new Uint8Array(n).fill(1), mode: new Uint8Array(n).fill(2), // same shape as the crowd (traffic / audio read it)
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), s: new Float32Array(n),
    animA: new Float32Array(n * 4), animB: new Float32Array(n * 4), look0: new Float32Array(n * 4), look1: new Float32Array(n * 4),
    phase: new Float32Array(n), clip: [],
  };
  const sp = new URLSearchParams(globalThis.location?.search || '');
  const P = sp.get('peopleTest'), freeze = sp.has('peopleFreeze');
  const [bx, bz, bh] = typeof P === 'string' && P.includes(',') ? P.split(',').map(Number) : [-560, 840, 0];
  const names = ['walk', 'walk', 'idle', 'walk', 'phone', 'walk', 'chat', 'walk', 'sit', 'walk'];
  // &peopleHeads: one row of standing people, every hair style, for 2–5 m close-ups (camera at z − 2.6)
  const heads = sp.has('peopleHeads') ? HEAD_ROW : null;
  for (let i = 0; i < n; i++) {
    if (heads) {
      const [fem, age, hairBits, sd] = heads[i % heads.length];
      let L, k = 0;
      do L = makeLook(sd + 1000 * k++, { age }); while (L.female !== fem && k < 200);
      const keep = L.look1[2] & ~HAIR_MASK;
      L.look1 = [L.look1[0], L.look1[1], keep | hairBits, L.look1[3]];
      const row = Math.floor(i / heads.length);
      c.x[i] = bx + (i % heads.length - (heads.length - 1) / 2) * 0.75; c.z[i] = bz + row * 40;
      c.y[i] = ctx.heightfield.getHeight(c.x[i], c.z[i]) + 0.02;
      c.h[i] = bh + ((i % 3) - 1) * 0.25;
      c.s[i] = L.scale; c.clip[i] = 'idle';
      c.look0.set(L.look0, i * 4); c.look1.set(L.look1, i * 4);
      c.phase[i] = (i * 0.137) % 1;
      continue;
    }
    const L = makeLook(i * 7 + 3);
    const row = Math.floor(i / 10), col = i % 10;
    c.x[i] = bx + (col - 4.5) * 1.3; c.z[i] = bz + row * 2.2;
    c.y[i] = ctx.heightfield.getHeight(c.x[i], c.z[i]) + 0.06;
    c.h[i] = bh + (row % 2 ? Math.PI : 0) + (i % 3) * 0.3;
    c.s[i] = L.scale;
    c.clip[i] = names[col];
    c.look0.set(L.look0, i * 4); c.look1.set(L.look1, i * 4);
    if (names[col] === 'phone') c.look1[i * 4 + 2] += 1 << 15; // phone mesh
    c.phase[i] = (i * 0.137) % 1;
  }
  c.update = (dt) => {
    for (let i = 0; i < n; i++) {
      const k = C[c.clip[i]];
      const rate = c.clip[i] === 'walk' ? 1.3 / (renderer.cycle * c.s[i]) : 0.12;
      if (!freeze) c.phase[i] = (c.phase[i] + dt * rate) % 1;
      c.animA.set([k.row, k.frames, c.phase[i], 0], i * 4);
      c.animB.set([k.row, k.frames, 0, 0], i * 4);
    }
  };
  return c;
}
