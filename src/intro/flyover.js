// Opening aerial flyover of Lausanne that ends by landing the player on the bike. Owner: flyover agent.
// Contract (ARCHITECTURE §5.6):
//   (async) createFlyover(ctx, { landing: {x, z, heading} }) ->
//     { update(dt) -> true when finished, skip(), dispose(), focus: THREE.Vector3, seek(t), duration }
//
// Lake south of Ouchy → château d'Ouchy & harbour → Avenue d'Ouchy → Gare → Flon / Grand-Pont →
// orbit of the cathedral spire → swoop down behind the bike onto the chase-camera pose (from there the camera rig takes over).
// The path itself (spline, timing, clearance) lives in ./path.js (pure, unit-tested in Node).
// Skip: Space / Enter / Escape / click → 1 s ease to the landing pose. Listeners are removed when done.
import { buildFlyoverPath, crownsFromColliders, crownsFromTrees } from './path.js';
import { parseTrees, TREES_FILE } from '../world/trees/format.js';
import { t as words } from '../lang/index.js';

const SKIP_TIME = 1.0;
const FOCUS_LEAD = 3.0; // s: LOD/imagery focus runs ahead of the camera
const SKIP_KEYS = new Set(['Space', 'Enter', 'NumpadEnter', 'Escape']);

const smoother = (s) => s * s * s * (s * (s * 6 - 15) + 10);

/** Ask the player's camera rig where it would put the camera (without disturbing the frame). */
function rigPose(ctx) {
  const { camera } = ctx;
  const rig = ctx.player?.cameraRig;
  const st = ctx.player?.renderState;
  if (!rig?.snap || !st) return null;
  rig.arrive?.(); // one sees the rider before one rides
  const p0 = camera.position.clone(), q0 = camera.quaternion.clone(), fov0 = camera.fov;
  try {
    rig.snap(st);
    camera.updateMatrixWorld();
    const dir = new ctx.THREE.Vector3();
    camera.getWorldDirection(dir);
    const p = camera.position;
    return { px: p.x, py: p.y, pz: p.z, lx: p.x + dir.x * 8, ly: p.y + dir.y * 8, lz: p.z + dir.z * 8 };
  } catch (err) {
    console.warn('[flyover] camera rig snap failed', err);
    return null;
  } finally {
    camera.position.copy(p0); camera.quaternion.copy(q0);
    if (camera.fov !== fov0) { camera.fov = fov0; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }
}

/** Tree crowns for the planner: from the tree colliders if they carry crown data, else from trees.bin. */
async function loadCrowns(ctx) {
  const fromColliders = crownsFromColliders(ctx.collision);
  if (fromColliders) return fromColliders;
  try {
    const buf = await ctx.assets?.loadBinary?.(TREES_FILE);
    return buf ? crownsFromTrees(parseTrees(buf), ctx.heightfield) : [];
  } catch (err) {
    console.warn('[flyover] no tree data, crowns ignored', err);
    return [];
  }
}

export async function createFlyover(ctx, { landing } = {}) {
  const { THREE, camera, events, heightfield } = ctx;
  const land = landing || ctx.spawn || ctx.config?.fallbackSpawn || { x: -50, z: -1085, heading: Math.PI };
  const st = ctx.player?.renderState || ctx.player?.state;
  const crowns = await loadCrowns(ctx);
  const path = buildFlyoverPath({
    heightfield, collision: ctx.collision, crowns, places: ctx.config?.places,
    landing: { ...land, y: Number.isFinite(st?.y) ? st.y : undefined },
    finalPose: rigPose(ctx),
  });

  const focus = new THREE.Vector3();
  const pose = {}, lead = {};
  const look = new THREE.Vector3();
  const finalPos = new THREE.Vector3(path.finalPose.px, path.finalPose.py, path.finalPose.pz);
  const finalLook = new THREE.Vector3(path.finalPose.lx, path.finalPose.ly, path.finalPose.lz);
  const finalQuat = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().lookAt(finalPos, finalLook, camera.up));
  const skipFrom = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };

  let t = 0;
  let skipT = -1;     // >= 0 while easing to the landing pose after a skip
  let done = false;
  let nextCaption = 0;
  let listening = false;

  function groundY(x, z) {
    const y = heightfield?.getHeight?.(x, z);
    return Number.isFinite(y) ? y : 400;
  }

  function updateFocus(time) {
    // ground point between the (future) camera and what it looks at → streaming runs ahead of the shot
    path.pose(Math.min(time + FOCUS_LEAD, path.duration), lead);
    const k = time > path.descentStart ? 1 : 0.5;
    const x = lead.px + (lead.lx - lead.px) * k, z = lead.pz + (lead.lz - lead.pz) * k;
    focus.set(x, groundY(x, z), z);
  }

  function applyPath(time) {
    path.pose(time, pose);
    camera.position.set(pose.px, pose.py, pose.pz);
    look.set(pose.lx, pose.ly, pose.lz);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    updateFocus(time);
  }

  function emitCaptions() {
    while (nextCaption < path.captions.length && t >= path.captions[nextCaption].t) {
      const c = path.captions[nextCaption++];
      events?.emit?.('caption', { title: c.title, subtitle: c.say ? words(c.say) : c.subtitle, ms: c.ms });
    }
  }

  function flushFinalCaption() {
    // the landing caption ('Ouchy' / dock name + how to pedal) always shows, also after a skip
    const i = path.captions.findIndex((c) => c.final);
    if (i >= nextCaption) {
      const c = path.captions[i];
      events?.emit?.('caption', { title: c.title, subtitle: c.say ? words(c.say) : c.subtitle, ms: c.ms });
      nextCaption = path.captions.length;
    }
  }

  function finish() {
    done = true;
    removeListeners();
    camera.position.copy(finalPos);
    camera.quaternion.copy(finalQuat);
    camera.updateMatrixWorld();
    focus.set(path.landing.x, path.landing.y, path.landing.z);
    const pl = ctx.player;
    pl?.cameraRig?.snap?.(pl.renderState);
    return true;
  }

  // ---- input (skip)
  const typing = () => {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  };
  function onKey(e) {
    if (e.repeat || !SKIP_KEYS.has(e.code) || typing() || ctx.state !== 'flyover') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    api.skip();
  }
  function onPointer(e) {
    if (e.button !== 0 || ctx.state !== 'flyover') return;
    if (e.target?.closest?.('button, a, input, select, label')) return; // HUD controls stay usable
    api.skip();
  }
  function addListeners() {
    if (listening || typeof window === 'undefined') return;
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    listening = true;
  }
  function removeListeners() {
    if (!listening) return;
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pointerdown', onPointer, true);
    listening = false;
  }
  addListeners();

  const api = {
    focus,
    duration: path.duration,
    hold: false, // tools: freeze the clock (screenshots after seek)
    path,
    get time() { return t; },
    get skipping() { return skipT >= 0; },

    update(dt) {
      if (done) return true;
      dt = Math.max(0, Math.min(dt || 0, 0.1));
      if (skipT >= 0) {
        skipT += dt;
        const s = Math.min(1, skipT / SKIP_TIME);
        const e = smoother(s);
        camera.position.lerpVectors(skipFrom.pos, finalPos, e);
        // a little lift so the straight line doesn't graze roofs on the way
        camera.position.y += Math.sin(Math.PI * s) * Math.min(25, skipFrom.pos.distanceTo(finalPos) * 0.15);
        camera.quaternion.slerpQuaternions(skipFrom.quat, finalQuat, e);
        camera.updateMatrixWorld();
        focus.set(path.landing.x, path.landing.y, path.landing.z);
        return s >= 1 ? finish() : false;
      }
      if (!api.hold) t += dt;
      if (t >= path.duration) { flushFinalCaption(); return finish(); }
      applyPath(t);
      emitCaptions();
      return false;
    },

    skip() {
      if (done || skipT >= 0) return;
      skipFrom.pos.copy(camera.position);
      skipFrom.quat.copy(camera.quaternion);
      skipT = 0;
      removeListeners();
      flushFinalCaption();
    },

    /** Tools: jump to time `time` (s) of the flyover and render that pose. Cancels a pending skip. */
    seek(time) {
      if (done) return;
      t = Math.max(0, Math.min(Number(time) || 0, path.duration));
      skipT = -1;
      addListeners();
      nextCaption = path.captions.findIndex((c) => c.t > t);
      if (nextCaption < 0) nextCaption = path.captions.length;
      if (t >= path.duration) {
        camera.position.copy(finalPos); camera.quaternion.copy(finalQuat); camera.updateMatrixWorld();
        focus.set(path.landing.x, path.landing.y, path.landing.z);
      } else applyPath(t);
    },

    dispose() {
      removeListeners();
      done = true;
    },
  };

  applyPath(0);
  return api;
}

export default createFlyover;
