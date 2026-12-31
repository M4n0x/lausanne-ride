// Discoverable landmarks: the posts where their stories start, and floating name tags to steer by.
// Events: 'landmark:near' {landmark, discovered, total} when a story starts, 'post' {landmark | null}: at this one it can be heard again (key E).
import { createTracker } from './logic.js';
import { createPosts } from './posts.js';
import { inPicture } from './spot.js';
import { createSight } from '../sight.js';

const RANGE = 250; // m, label visibility when near the ground
// ?nohud (clean screenshots, visual QA): no place labels either, like the dock pins
const NOHUD = typeof location !== "undefined" && new URLSearchParams(location.search).has("nohud");
const RANGE_MAX = 800; // m, when looking from high up
const LABEL_PX = 30; // on-screen label height
const TEX_H = 64;
const OCCLUDE_BELOW = 60; // m above ground; higher up, tags show through everything
const SAFE = 12; // px, screen margin for tags (hud agent)
const TAG_BACK = [22, 45]; // m from a lit post: nearer, the tag of its sight steps back for the diamond
const CHECK_EVERY = 0.05; // s per occlusion check (2 raycasts each: 40 per second)

function drawLabel(THREE, name, found) {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const font = 'bold 30px "Helvetica Neue", Helvetica, Arial, sans-serif';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(name).width) + 62;
  canvas.height = TEX_H;
  g.fillStyle = '#f6f3ee';
  g.fillRect(0, 6, canvas.width, 52);
  // red square = still to discover, hollow once visited
  g.fillStyle = g.strokeStyle = '#e3262f';
  g.lineWidth = 4;
  if (found) g.strokeRect(18, 24, 14, 14);
  else g.fillRect(16, 22, 18, 18);
  g.fillStyle = '#111';
  g.font = font;
  g.textBaseline = 'middle';
  g.fillText(name, 46, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default {
  name: 'landmarks',
  async load(ctx) {
    const { THREE, camera, renderer } = ctx;
    const { landmarks } = await ctx.assets.loadJSON('landmarks/landmarks.json');
    ctx.landmarks = landmarks;

    let storage = null;
    try { storage = window.localStorage; } catch { /* blocked */ }
    const sights = new Map(), at = { x: 0, y: 0, z: 0 }, her = () => ctx.layers.noelie;
    /** What she talks about there is in the picture, and nothing of the city hides it. */
    const sees = (l) => {
      if (!inPicture(camera, l.look)) return false;
      if (!sights.has(l.id)) sights.set(l.id, createSight(ctx, { x: l.post[0], z: l.post[2], reach: 130 }));
      [at.x, at.y, at.z] = l.look;
      return sights.get(l.id)(camera.position, at, l.open);
    };
    const tracker = createTracker(landmarks, { storage, sees, emit: (t, p) => ctx.events.emit(t, p), free: () => !her()?.telling?.(), heard: (id) => her()?.heard?.(id) ?? true });

    const root = new THREE.Group();
    root.name = 'layer:landmarks';
    ctx.scene.add(root);

    const labels = landmarks.map((l) => {
      const found = tracker.discovered.has(l.id);
      const material = new THREE.SpriteMaterial({
        map: drawLabel(THREE, l.name, found),
        sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true,
        fog: false, toneMapped: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.center.set(0.5, 0);
      sprite.renderOrder = 1000;
      sprite.visible = false;
      root.add(sprite);
      return { l, sprite, found, dist: 0, hidden: true, fade: 0, checked: -1 };
    });

    const unsubscribe = ctx.events.on('landmark:near', ({ landmark }) => {
      const label = labels.find((e) => e.l === landmark);
      if (!label || label.found) return;
      label.found = true;
      label.sprite.material.map.dispose();
      label.sprite.material.map = drawLabel(THREE, landmark.name, true);
    });

    const posts = createPosts(ctx, landmarks, tracker.lit);
    root.add(posts.object3D);
    let again = null; // the post at which a story can be heard again
    const onKey = (e) => {
      const a = document.activeElement;
      if (e.code !== 'KeyE' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !again || ctx.state !== 'ride' || /^(INPUT|SELECT|TEXTAREA)$/.test(a?.tagName)) return;
      her()?.tell(again.id);
    };
    window.addEventListener('keydown', onKey);
    const v = new THREE.Vector3();
    const shown = []; // screen rects already taken this frame
    const order = [...labels];
    let budget = 0;

    // Is a building (or the hill) between the camera and the tag? [hud agent] Samples the 3D sight
    // line every ~4 m against building footprints at that height (collision.insideSolid with the
    // vertical band around the line) and the terrain, stopping short of the landmark's own walls.
    const blocked = (cam, l) => {
      const [x, y, z] = l.anchor;
      const dx = x - cam.x, dz = z - cam.z;
      const dist = Math.hypot(dx, dz);
      const end = dist - l.clear;
      if (end <= 3) return false;
      const n = Math.min(120, Math.ceil(end / 4));
      for (let i = 1; i <= n; i++) {
        const t = (3 + ((end - 3) * i) / n) / dist;
        const px = cam.x + dx * t, pz = cam.z + dz * t, py = cam.y + (y - cam.y) * t;
        if (ctx.heightfield.getHeight(px, pz) > py + 0.5) return true;
        const hit = ctx.collision.insideSolid(px, pz, py - 1);
        if (hit && (hit.kind === 'building' || hit.kind === 'wall')) return true;
      }
      return false;
    };

    return {
      discovered: tracker.discovered,
      /** The sight whose story waits because the rider, at its post, does not see it. */
      get blind() { return ctx.state === 'ride' ? tracker.blind : null; },
      get here() { return tracker.here; },
      lit: tracker.lit, sees,
      update(dt, ctx) {
        if (ctx.state === 'ride' && ctx.player?.position && !ctx.player.carried) {
          tracker.update(dt, ctx.player.position);
          const l = tracker.here, may = l && !tracker.lit(l) && her()?.settings?.voice && her().has(l.id) && !her().telling() ? l : null;
          if (may !== again) ctx.events.emit('post', { landmark: again = may });
        }
        const plain = NOHUD || ctx.state === 'flyover' || ctx.state === 'loading' || ctx.state === 'warmup';
        posts.update(dt, { hidden: plain });
        if (plain) { for (const e of labels) e.sprite.visible = false; return; }

        const cam = camera.position;
        const agl = cam.y - ctx.heightfield.getHeight(cam.x, cam.z);
        const range = Math.min(RANGE_MAX, RANGE + Math.max(0, agl - 40) * 2);
        const w = renderer.domElement.clientWidth || 1;
        const h = renderer.domElement.clientHeight || 1;
        const unit = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h; // sprite units per pixel

        for (const e of labels) e.dist = Math.hypot(e.l.anchor[0] - cam.x, e.l.anchor[2] - cam.z);
        order.sort((a, b) => a.dist - b.dist);

        const occlude = (ctx.state === 'ride' || ctx.state === 'debug') && agl < OCCLUDE_BELOW; // [hud agent] street-level free cams too
        budget = Math.min(CHECK_EVERY * 2, budget + dt);
        if (occlude && budget >= CHECK_EVERY) {
          budget -= CHECK_EVERY;
          // the in-range tag that has waited longest
          let next = null;
          for (const e of labels) if (e.dist < range * 1.8 && (!next || e.checked < next.checked)) next = e;
          if (next) {
            next.checked = ctx.time;
            next.hidden = blocked(cam, next.l);
          }
        }
        shown.length = 0;
        for (const e of order) {
          const { l, sprite, dist } = e;
          // fade out towards the range limit, and when standing right underneath
          const reach = l.anchor[1] - l.y >= 30 ? range * 1.8 : range; // cathedral and tower steer from further
          const near = Math.min(1, (reach - dist) / (reach * 0.35), (dist - 12) / 20);
          // not checked recently (just came into range or back from the air): stay hidden until it is
          if (occlude && ctx.time - e.checked > 2) e.hidden = true;
          const target = occlude && e.hidden ? 0 : 1;
          e.fade += (target - e.fade) * Math.min(1, dt * 6);
          const from = Math.hypot(l.post[0] - cam.x, l.post[2] - cam.z);
          const alpha = near * e.fade * (1 - posts.light(l) * (1 - Math.max(0, Math.min(1, (from - TAG_BACK[0]) / (TAG_BACK[1] - TAG_BACK[0])))));
          sprite.visible = alpha > 0.02;
          if (!sprite.visible) continue;
          sprite.position.set(...l.anchor);
          const { width, height } = sprite.material.map.image;
          const pw = (LABEL_PX * width) / height;
          sprite.scale.set(pw * unit, LABEL_PX * unit, 1);
          sprite.material.opacity = alpha; // [hud agent] opaque tags (was 0.92): no see-through over façades
          // nearest first: a tag that would cover a closer one moves up a row, or is dropped
          v.copy(sprite.position).project(camera);
          if (v.z > 1) { sprite.visible = false; continue; }
          const sx = (v.x * 0.5 + 0.5) * w, sy = (0.5 - v.y * 0.5) * h;
          // [hud agent] anchor itself off screen (e.g. looking up at the building from its foot): no tag
          if (sx < 0 || sx > w || sy < 0 || sy > h) { sprite.visible = false; continue; }
          // [hud agent] place the tag: rows upward from its anchor, clamped into the screen's safe
          // area; drop it if the final rect still covers a nearer tag or a HUD card (ctx.hud.safeRects()).
          const hudRects = ctx.hud?.safeRects?.() ?? [];
          const overlaps = (r, list) => list.some((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0);
          const shiftX = Math.max(0, SAFE - (sx - pw / 2)) - Math.max(0, sx + pw / 2 - (w - SAFE));
          let placed = null;
          for (let row = 0; row < 3 && !placed; row++) {
            const top = sy - (row + 1) * LABEL_PX;
            const shiftY = Math.max(0, SAFE - top);
            const r = { x0: sx + shiftX - pw / 2, y0: top + shiftY, x1: sx + shiftX + pw / 2, y1: top + shiftY + LABEL_PX, row, shiftY };
            if (r.y1 > h - SAFE) break;
            if (!overlaps(r, shown) && !overlaps(r, hudRects)) placed = r;
            else if (shiftY > 0) break; // already pinned to the top edge: moving up can't help
          }
          if (!placed) { sprite.visible = false; continue; }
          sprite.center.set(0.5 - shiftX / pw, -placed.row + placed.shiftY / LABEL_PX);
          shown.push({ x0: placed.x0 - 4, y0: placed.y0 - 2, x1: placed.x1 + 4, y1: placed.y1 + 2 });
        }
      },
      dispose() {
        unsubscribe();
        window.removeEventListener('keydown', onKey);
        posts.dispose();
        for (const { sprite } of labels) { sprite.material.map.dispose(); sprite.material.dispose(); }
        root.removeFromParent();
      },
    };
  },
};
