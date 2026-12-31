// People layer (Wave 7, city life; Wave 15: photographed avatars). Owner: people agent.
// Pedestrians of Lausanne on a summer afternoon: walking the pavements, squares, quays and steps, sitting on
// benches and café terraces, waiting at bus stops. See crowd.js (behaviour), looks.js (who wears what), render.js and
// material.js (one draw call per pass), avatars.js / worker.js (the Rocketbox models), pipeline/people/ (data).
// Not colliders: people step aside for the bike instead. Data loads after `ready`; no shader is compiled then.
import { createPeopleRenderer } from './render.js';
import { createCrowd } from './crowd.js';
import { makeLook, PEOPLE, BIT } from './looks.js';
import { WALKS } from './avatars.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

export const CAP = 600;
const HALL = 96; // more on the platforms of the metro and in its trains (metro/ride/passengers.js: CROWD + RIDERS)
export const DATA_FILE = 'people/people.bin.gz';
export const AVATAR_FILE = 'people/avatars.bin.gz';

export default {
  name: 'people',
  async load(ctx) {
    const { THREE, scene, events } = ctx;
    let guest = null, hall = null, walk = null;
    const root = new THREE.Group();
    root.name = 'layer:people';
    scene.add(root);
    ctx.camera?.layers.enable(SHADOW_NEAR_LAYER); // our mesh lives there (near-cascade shadows); the sky does the same
    const renderer = createPeopleRenderer(ctx, root, CAP + 1, HALL);
    let crowd = null, disposed = false, loading = false;
    let cpuMs = 0, clips = null;

    const sp = new URLSearchParams(globalThis.location?.search || '');
    const test = sp.has('peopleTest');
    const start = async () => {
      if (loading || disposed) return;
      loading = true;
      try {
        const [net, model] = await Promise.all([test ? null : ctx.assets.loadBinary(DATA_FILE), ctx.assets.loadBinary(AVATAR_FILE, { priority: 'low' }).then((b) => renderer.load(b))]);
        clips = model.clips; walk = model.stride;
        if (!disposed) crowd = test ? lineup(ctx, model, sp) : createCrowd(ctx, net, { cap: CAP, guests: 1, ...model, makeLook, benches: ctx.layers?.props?.data?.benches });
      } catch (err) { console.warn('[people]', err); }
    };
    let offState = null;
    if (ctx.state && ctx.state !== 'loading') start();
    else offState = events?.on?.('state', ({ from }) => { if (from === 'loading') start(); });
    const offQuality = events?.on?.('quality', (q) => renderer.setShadows(q.shadows));

    return {
      object3D: root,
      get crowd() { return crowd; },
      /**
       * Somebody who belongs to another layer (Noélie on the tower), or null: { x, y (feet), z, h (heading), s (scale), phase (of standing), step (phase of the
       * walk, or null: stands), time (s, for waving), wave (0..1), look0, look1 (looks.js) }. Read every frame.
       */
      set guest(g) { guest = g; },
      /** The people of a metro hall, arrays like those of the crowd, or null; drawn by the mesh of hallMesh(adapt) (render.js twin()). */
      set hall(c) { hall = c; },
      hallMesh: (adapt) => renderer.twin(adapt),
      /** what a crowd elsewhere needs to move them: { clips, stride, makeLook }, or null while they are not there yet */
      get kit() { return clips && renderer.stats.ready ? { clips, stride: walk, makeLook } : null; },
      get ready() { return !!crowd && renderer.stats.ready; },
      get stats() { return { ...renderer.stats, live: crowd?.live ?? 0, cpuMs, ...(crowd?.counts || {}) }; },
      update(dt) {
        if (!crowd) return;
        const t0 = performance.now();
        const view = renderer.computeView(ctx.camera);
        crowd.update(Math.min(dt, 0.1), ctx, view);
        if (!test) placeGuest(crowd, CAP, guest, clips);
        renderer.update(crowd, view, hall);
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

function placeGuest(c, i, g, clips) {
  c.active[i] = g ? 1 : 0;
  if (!g) return;
  c.x[i] = g.x; c.y[i] = g.y; c.z[i] = g.z; c.h[i] = g.h; c.s[i] = g.s;
  c.look0.set(g.look0, i * 4); c.look1.set(g.look1, i * 4);
  const a = g.step === null ? clips.idle : clips.walk, w = clips.wave;
  c.animA.set([a.row, a.frames, g.step ?? g.phase % 1, 0], i * 4);
  c.animB.set([w.row, w.frames, (g.time / w.seconds) % 1, g.wave], i * 4);
}

// ?peopleTest[=x,z,heading]: every avatar as photographed (front row) and in three random outfits behind, to judge them
// up close. &peopleClip=walk|walk2|stroll|idle|phone|chat|sit|sitTable, &peopleFreeze=<phase>, &peopleHeads (0.7 m apart)
function lineup(ctx, { clips, stride }, sp) {
  const cols = PEOPLE.length, rows = 4, n = cols * rows;
  const c = {
    n, live: n, active: new Uint8Array(n).fill(1), mode: new Uint8Array(n).fill(2), // same shape as the crowd (traffic / audio read it)
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), s: new Float32Array(n),
    animA: new Float32Array(n * 4), animB: new Float32Array(n * 4), look0: new Float32Array(n * 4), look1: new Float32Array(n * 4),
  };
  const P = sp.get('peopleTest'), F = sp.get('peopleFreeze'), looks = [];
  let k, walk;
  const [bx, bz, bh] = P && P.includes(',') ? P.split(',').map(Number) : [-560, 840, 0];
  const gap = sp.has('peopleHeads') ? 0.7 : 1.1, phase = new Float32Array(n), rate = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = i % cols, row = Math.floor(i / cols);
    let L, t = 0;
    do L = makeLook(i * 7919 + 977 * t++, { age: PEOPLE[a].cls.length === 2 ? 'child' : PEOPLE[a].old ? 'elderly' : 'adult' }); while (L.avatar !== a && t < 4000);
    if (!row) { L.look0 = [a, -1, -1, 0x26272b]; L.look1 = [i, 0, 0, 0]; L.scale = 1; }
    const u = (a - (cols - 1) / 2) * gap, v = row * 2.2; // to their right, behind them
    c.x[i] = bx + Math.cos(bh) * u - Math.sin(bh) * v; c.z[i] = bz + Math.sin(bh) * u + Math.cos(bh) * v;
    c.y[i] = ctx.heightfield.getHeight(c.x[i], c.z[i]) + 0.06; c.h[i] = bh; c.s[i] = L.scale;
    c.look0.set(L.look0, i * 4);
    phase[i] = F !== null ? Number(F) || 0 : (i * 0.137) % 1;
    looks.push(L);
  }
  c.play = (clip, bits = 0) => { // also from the console / screenshot tools: __game.ctx.layers.people.crowd.play('walk')
    walk = WALKS.indexOf(clip); k = clips[walk >= 0 ? 'walk' : clip];
    looks.forEach((L, i) => {
      if (walk >= 0) L.look1[1] = L.walk = walk;
      c.look1.set(L.look1, i * 4); c.look1[i * 4 + 2] |= bits | (clip === 'phone' ? BIT.PHONE : 0);
      rate[i] = walk >= 0 ? L.speed / (stride(L) * L.scale) : 1 / k.seconds;
    });
  };
  c.play(sp.get('peopleClip') || 'idle');
  c.update = (dt) => {
    for (let i = 0; i < n; i++) {
      if (F === null) phase[i] = (phase[i] + dt * rate[i]) % 1;
      c.animA.set([k.row, k.frames, phase[i], 0], i * 4); c.animB.set([k.row, k.frames, 0, 0], i * 4);
    }
  };
  return c;
}
