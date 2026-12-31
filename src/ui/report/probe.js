// What is at a point of the picture: a ray against everything drawn, then the names and numbers the data files have for that place.
import { wayAt } from '../fly/street.js';
import { parseProps } from '../../world/props/format.js';
import { unpackWalls, WALLS_FILE } from '../../world/walls/format.js';
import { quarterAt } from '../street-index.js';

const NOT = new Set(['layer:sky', 'layer:clouds', 'layer:boundary', 'layer:landmarks', 'layer:audio', 'layer:grass', 'player']);
const FAR = 'layer:horizon';

export function createProbe(ctx) {
  const { THREE, scene, camera, heightfield: hf, collision } = ctx;
  const caster = new THREE.Raycaster();
  caster.layers.enableAll(); caster.layers.disable(5); caster.layers.disable(6); // 5, 6: shadow stand-ins, never seen
  const ndc = new THREE.Vector2(), v = new THREE.Vector3();
  let data = null;
  const loadData = () => (data ??= loadFiles(ctx));

  function ground(ray) { // terrain and lake, marched
    const o = ray.origin, d = ray.direction;
    let a = 0;
    for (let s = 0.5; s < 6000; s += Math.max(0.4, s * 0.01)) {
      const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s;
      if (y < Math.max(hf.getHeight(x, z), hf.lakeLevel)) {
        let lo = a, hi = s;
        for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (o.y + d.y * m < Math.max(hf.getHeight(o.x + d.x * m, o.z + d.z * m), hf.lakeLevel)) hi = m; else lo = m; }
        return hi;
      }
      a = s;
    }
    return Infinity;
  }

  function cast(roots) {
    const hits = [];
    for (const root of roots) root.traverseVisible((o) => {
      if (!o.isMesh || !o.geometry || !(o.material?.visible ?? true) || /shadow|caster|proxy/.test(o.name)) return;
      const n = hits.length;
      try { o.raycast(caster, hits); } catch { hits.length = n; } // geometry of its own kind
      for (let k = hits.length - 1; k >= n; k--) if (!(hits[k].distance > 0.05)) hits.splice(k, 1);
    });
    return hits.reduce((a, h) => (!a || h.distance < a.distance ? h : a), null);
  }

  function person(ray, limit) { // people are posed on the graphics card: here each is a post, 1.75 m high
    const c = ctx.layers.people?.crowd, o = ray.origin, k = ray.direction, flat = k.x * k.x + k.z * k.z;
    let best = null;
    for (let i = 0; i < (c?.n ?? 0); i++) {
      if (!c.active[i] || flat < 1e-6) continue;
      const d = ((c.x[i] - o.x) * k.x + (c.z[i] - o.z) * k.z) / flat, y = o.y + k.y * d - c.y[i];
      if (d > 0.3 && d < limit + 0.3 && y > 0 && y < 1.8 && Math.hypot(o.x + k.x * d - c.x[i], o.z + k.z * d - c.z[i]) < 0.28 && !(best?.d < d)) best = { d, i };
    }
    return best;
  }

  /** (u, w): the point in the picture, 0..1 from the top left. → { at: [x, y, z], hit } */
  function at(u, w, view = camera) {
    view.updateMatrixWorld();
    caster.setFromCamera(ndc.set(u * 2 - 1, 1 - w * 2), view);
    caster.near = 0; caster.far = 60000;
    const { ray } = caster, all = scene.children.filter((c) => !NOT.has(c.name));
    let h = cast(all.filter((c) => c.name !== FAR)), d = h?.distance ?? Infinity;
    const g = collision?.tunnelAt?.(ray.origin.x, ray.origin.z, ray.origin.y, {}) || ray.origin.y < hf.getHeight(ray.origin.x, ray.origin.z) - 0.5 ? Infinity : ground(ray);
    const hit = {}, someone = person(ray, Math.min(d, g));
    if (g < d - 0.3) { d = g; h = null; hit.layer = 'terrain'; }
    if (d === Infinity) { h = cast(all.filter((c) => c.name === FAR)); d = h?.distance ?? Infinity; }
    if (h && !someone) {
      let root = h.object;
      while (root.parent && root.parent !== scene) root = root.parent;
      hit.layer = root.name.replace(/^layer:/, '') || h.object.name;
      if (h.object.name) hit.object = h.object.name;
      const n = h.instanceId ?? h.batchId;
      if (n !== undefined) hit.instance = n;
    }
    if (someone) { d = someone.d; Object.assign(hit, { layer: 'people', instance: someone.i }); }
    if (d === Infinity) { hit.layer = 'sky'; d = 200; }
    hit.distance = d;
    v.copy(ray.origin).addScaledVector(ray.direction, d);
    describe(hit, v, ray.direction);
    return { at: v.toArray(), hit };
  }

  function describe(hit, p, dir) {
    const { x, y, z } = p, G = {};
    if (hit.layer === 'sky' || hit.layer === 'horizon') return;
    const ground = hf.getHeight(x, z), way = ctx.roads?.ways ? wayAt(ctx.roads.ways, x, y, z, ground) : null;
    if (way) Object.assign(hit, way); else hit.place = quarterAt(x, z);
    hit.above = y - ground;                                                         // m over the bare ground
    const l = Math.hypot(dir.x, dir.z) || 1;
    for (const k of [0.4, 1.2, -0.4, 0]) {                                          // a little into the wall that was hit
      const b = collision?.insideSolid?.(x + (dir.x / l) * k, z + (dir.z / l) * k, Math.max(y - 1, ground - 1));
      if (b?.kind === 'building') { hit.building = b.id; break; }
    }
    if (hit.building === undefined && /^(buildings|signs|hero)/.test(hit.layer)) {    // roofs hang over, passages are open
      const b = collision?.insideSolid?.(x, z);
      if (b?.kind === 'building') hit.building = b.id;
    }
    const c = collision?.collide?.(x, z, 0.7, y - 0.5, {});
    if (c?.hit && c.kind !== 'building') hit.solid = `${c.kind} ${c.id ?? ''}`.trim();
    const deck = collision?.groundAt?.(x, z, y + 0.6, G);
    if (deck?.onDeck && y > deck.y - 3) hit.deck = `${deck.deckKind} ${deck.id ?? ''}`.trim();
    else if (collision?.groundAt?.(x, z, Infinity, G).onDeck) hit.under = `${G.deckKind} ${G.id ?? ''}`.trim();
    if (ready) Object.assign(hit, nearData(ready, x, y, z, hit.layer));
  }

  let ready = null;
  return { at, warm: () => loadData().then((d) => { ready = d; }).catch((e) => console.warn('[report] data', e.message)), get metro() { return loadData().then((d) => d.metro); } };
}

// ------------------------------------------------------------------ data files
async function loadFiles(ctx) {
  const get = (f) => ctx.assets.loadJSON(f).catch(() => null);
  const [walls, props, metro, shops, rail] = await Promise.all([WALLS_FILE, 'props/props.json', 'metro/metro.json', 'signs/shopfronts.json', 'rail/rail.json.gz'].map(get));
  return { walls: unpackWalls(walls)?.walls ?? [], props: props ? parseProps(props) : null, metro: metro?.entrances ?? [], stairs: metro?.stairwells ?? [], shops: shops?.shopfronts ?? [], rail: rail?.tracks ?? [] };
}

const toSeg = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * f, z - az - dz * f);
};

/** The nearest record of each kind, when it is close: numbers are places in the lists of the data file. */
function nearData(d, x, y, z, layer) {
  const out = {};
  const nearest = (list, dist, max) => { let b = null; list.forEach((o, i) => { const e = dist(o); if (e <= max && (!b || e < b.e)) b = { e, i, o }; }); return b; };
  const line = (p, step) => { let e = Infinity; for (let i = 0; i + step + 1 < p.length; i += step) e = Math.min(e, toSeg(x, z, p[i], p[i + 1], p[i + step], p[i + step + 1])); return e; };
  const wall = nearest(d.walls, (w) => line(w.p, 4), layer === 'walls' ? 3 : 0.8);
  if (wall) out.wall = { index: wall.i, id: wall.o.id ?? 0, kind: String(wall.o.k ?? '') };
  const prop = d.props && nearProp(d.props, x, z, layer === 'props' ? 2.5 : 1);
  if (prop) out.prop = prop;
  const shop = nearest(d.shops, (s) => toSeg(x, z, s.x0, s.z0, s.x1, s.z1), layer === 'signs' ? 3 : 1);
  if (shop && y < shop.o.y + 8) out.shop = { index: shop.i, name: shop.o.name ?? '', building: shop.o.building };
  const door = nearest([...d.metro], (e) => Math.hypot(e.x - x, e.z - z), 25);
  if (door) out.metro = door.o.name;
  const stair = nearest(d.stairs, (s) => toSeg(x, z, ...s.a, ...s.b) - s.w / 2, 3);
  if (stair) out.metroStairs = stair.i;
  const track = nearest(d.rail, (t) => line(t.p.map((v) => v / 10), 2), 3);
  if (track && /rail|roads|terrain/.test(layer)) out.track = track.o.id;
  return out;
}

function nearProp(props, x, z, max) {
  let best = null;
  for (const [kind, list] of Object.entries(props)) {
    if (!Array.isArray(list) || !(list[0]?.x !== undefined)) continue;
    list.forEach((o, i) => { const e = Math.hypot(o.x - x, o.z - z) - (o.r ?? 0); if (e <= max && (!best || e < best.e)) best = { e, kind, i, name: o.name }; });
  }
  return best && { kind: best.kind, index: best.i, ...(best.name ? { name: best.name } : {}) };
}
