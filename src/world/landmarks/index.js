// Discoverable landmarks: visit detection + floating name tags to steer by.
import { createTracker } from './logic.js';

const RANGE = 250; // m, label visibility when near the ground
const RANGE_MAX = 800; // m, when looking from high up
const LABEL_PX = 30; // on-screen label height
const TEX_H = 64;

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
    const tracker = createTracker(landmarks, { storage, emit: (t, p) => ctx.events.emit(t, p) });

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
      return { l, sprite, found, dist: 0 };
    });

    const unsubscribe = ctx.events.on('landmark:near', ({ landmark }) => {
      const label = labels.find((e) => e.l === landmark);
      if (!label || label.found) return;
      label.found = true;
      label.sprite.material.map.dispose();
      label.sprite.material.map = drawLabel(THREE, landmark.name, true);
    });

    const v = new THREE.Vector3();
    const shown = []; // screen rects already taken this frame
    const order = [...labels];

    return {
      discovered: tracker.discovered,
      update(dt, ctx) {
        if (ctx.state === 'ride' && ctx.player?.position) {
          tracker.update(ctx.player.position.x, ctx.player.position.z, ctx.time);
        }
        root.visible = ctx.state !== 'flyover' && ctx.state !== 'loading';
        if (!root.visible) return;

        const cam = camera.position;
        const agl = cam.y - ctx.heightfield.getHeight(cam.x, cam.z);
        const range = Math.min(RANGE_MAX, RANGE + Math.max(0, agl - 40) * 2);
        const w = renderer.domElement.clientWidth || 1;
        const h = renderer.domElement.clientHeight || 1;
        const unit = (2 * Math.tan((camera.fov * Math.PI) / 360)) / h; // sprite units per pixel

        for (const e of labels) e.dist = Math.hypot(e.l.x - cam.x, e.l.z - cam.z);
        order.sort((a, b) => a.dist - b.dist);
        shown.length = 0;
        for (const e of order) {
          const { l, sprite, dist } = e;
          // fade out towards the range limit, and when standing right underneath
          const reach = l.labelHeight >= 70 ? range * 1.8 : range; // cathedral and tower steer from further
          const alpha = Math.min(1, (reach - dist) / (reach * 0.35), (dist - 12) / 20);
          sprite.visible = alpha > 0.02;
          if (!sprite.visible) continue;
          // Far away the tag floats above the roofs; up close it comes down so it stays on screen.
          const y = Math.min(l.y + l.labelHeight, Math.max(l.y + 8, cam.y + dist * 0.16));
          sprite.position.set(l.x, y, l.z);
          const { width, height } = sprite.material.map.image;
          const pw = (LABEL_PX * width) / height;
          sprite.scale.set(pw * unit, LABEL_PX * unit, 1);
          sprite.material.opacity = 0.92 * alpha;
          // nearest first: a tag that would cover a closer one moves up a row, or is dropped
          v.copy(sprite.position).project(camera);
          if (v.z > 1) { sprite.visible = false; continue; }
          const sx = (v.x * 0.5 + 0.5) * w, sy = (0.5 - v.y * 0.5) * h;
          const hits = (py) => shown.some((r) => Math.abs(r.x - sx) < (r.w + pw) / 2 && Math.abs(r.y - py) < LABEL_PX);
          let row = 0;
          while (row < 3 && hits(sy - row * LABEL_PX)) row++;
          if (row === 3) { sprite.visible = false; continue; }
          sprite.center.y = -row;
          shown.push({ x: sx, y: sy - row * LABEL_PX, w: pw });
        }
      },
      dispose() {
        unsubscribe();
        for (const { sprite } of labels) { sprite.material.map.dispose(); sprite.material.dispose(); }
        root.removeFromParent();
      },
    };
  },
};
