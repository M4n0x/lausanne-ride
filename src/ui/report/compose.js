// The report itself: the picture stands still, a click sets the point, dragging draws, the note is typed right away. Enter saves, Esc cancels.
import { h, key, setText, toggle } from '../dom.js';
import { KINDS, MAX } from './format.js';

const RED = '#e3262f', KEEP = { kind: '', side: '' }; // the side the panel stands on stays for the next report

const jpeg = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/jpeg', 0.86));

/** Strokes and the point, on any canvas; all places are 0..1 of the picture. */
export function paint(g, W, H, strokes, mark) {
  const px = Math.max(2, W / 400);
  g.lineCap = g.lineJoin = 'round';
  const trace = (s) => {
    g.beginPath();
    s.pts.forEach(([u, v], i) => (i ? g.lineTo(u * W, v * H) : g.moveTo(u * W, v * H)));
    if (s.tool === 'arrow' && s.pts.length > 1) {
      const [a, b] = [s.pts[0], s.pts[s.pts.length - 1]].map(([u, v]) => [u * W, v * H]), t = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.min(px * 7, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5);
      for (const q of [2.6, -2.6]) { g.moveTo(b[0], b[1]); g.lineTo(b[0] + Math.cos(t + q) * l, b[1] + Math.sin(t + q) * l); }
    }
    g.stroke();
  };
  for (const s of strokes) for (const [w, c] of [[px * 2.4, 'rgba(255,255,255,.85)'], [px * 1.3, RED]]) { g.lineWidth = w; g.strokeStyle = c; trace(s); }
  const x = mark[0] * W, y = mark[1] * H, r = px * 4;
  for (const [w, c] of [[px * 1.8, 'rgba(255,255,255,.9)'], [px * 0.8, RED]]) {
    g.lineWidth = w; g.strokeStyle = c;
    g.beginPath(); g.arc(x, y, r, 0, 7);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * r * 0.55, y + b * r * 0.55); g.lineTo(x + a * r * 1.7, y + b * r * 1.7); }
    g.stroke();
  }
}

/** hooks: { probe(u, v), save(draft) → promise, closed(saved) } */
export function createCompose(ctx, { probe, save, closed, freeze }) {
  const canvas = h('canvas.rp-draw'), g = canvas.getContext('2d');
  const note = h('textarea.rp-note', { rows: 3, maxlength: MAX.text, placeholder: 'What is wrong? (optional)', 'aria-label': 'Note' });
  const where = h('div.rp-where', ''), msg = h('div.rp-msg', { role: 'status' });
  const chips = new Map(KINDS.map(([id, label]) => [id, h('button.rp-chip', { type: 'button', 'aria-pressed': 'false', onclick: () => { kind = kind === id ? '' : id; show(); note.focus(); } }, label)]));
  const tools = new Map([['pen', 'Pen'], ['arrow', 'Arrow']].map(([id, label]) => [id, h('button', { type: 'button', onclick: () => { tool = id; show(); note.focus(); } }, label)]));
  const undoB = h('button.rp-undo', { type: 'button', onclick: () => { undo(); note.focus(); } }, 'Undo');
  const saveB = h('button.rp-save', { type: 'button', onclick: () => submit() }, 'Save ', key('Enter'));
  const panel = h('section.rp-form', { role: 'dialog', 'aria-label': 'Report' },
    h('header', h('h2', 'Report'), h('button.rp-side', { type: 'button', title: 'Move this panel to the other side', 'aria-label': 'Move this panel to the other side', onclick: () => { KEEP.side = KEEP.side ? '' : 'left'; show(); note.focus(); } }, '⇄')),
    h('p.rp-lead', 'Click the exact spot. Drag to draw.'),
    where, note,
    h('div.rp-tools', h('div.rp-seg', [...tools.values()]), undoB),
    h('div.rp-chips', { role: 'group', 'aria-label': 'Kind' }, [...chips.values()]),
    msg,
    h('footer', saveB, h('button.rp-cancel', { type: 'button', onclick: () => close(false) }, 'Cancel ', key('Esc'))));
  const el = h('div.rp-compose', { hidden: true }, canvas, panel);

  let open = false, busy = false, shot = null, strokes = [], mark = [0.5, 0.5], tool = 'pen', kind = '', drawing = null, hit = null, last = [], timer = 0;

  function show() {
    toggle(panel, 'is-left', KEEP.side === 'left');
    for (const [id, b] of chips) { b.classList.toggle('is-on', id === kind); b.setAttribute('aria-pressed', String(id === kind)); }
    for (const [id, b] of tools) b.classList.toggle('is-on', id === tool);
    undoB.disabled = !last.length;
    const W = Math.round(window.innerWidth * Math.min(2, devicePixelRatio || 1)), H = Math.round(window.innerHeight * Math.min(2, devicePixelRatio || 1));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    g.clearRect(0, 0, W, H);
    paint(g, W, H, drawing ? [...strokes, drawing] : strokes, mark);
  }
  const spot = (e) => [Math.max(0, Math.min(1, e.clientX / window.innerWidth)), Math.max(0, Math.min(1, e.clientY / window.innerHeight))];
  function ask() { // the ray takes some milliseconds: after the click has been drawn
    clearTimeout(timer);
    timer = setTimeout(() => { hit = probe(...mark); setText(where, describe(hit.hit)); }, 30);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || busy) return;
    e.preventDefault(); // the note keeps the focus
    canvas.setPointerCapture(e.pointerId);
    drawing = { tool, pts: [spot(e)], x: e.clientX, y: e.clientY, far: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    drawing.far = Math.max(drawing.far, Math.hypot(e.clientX - drawing.x, e.clientY - drawing.y));
    if (drawing.far < 5) return;
    if (drawing.tool === 'arrow') drawing.pts[1] = spot(e); else for (const c of e.getCoalescedEvents?.() ?? [e]) drawing.pts.push(spot(c));
    show();
  });
  const lift = (e) => {
    if (!drawing) return;
    const d = drawing;
    drawing = null;
    if (d.far < 5) { last.push({ mark }); mark = d.pts[0]; ask(); } else {
      const { x, y, far, ...s } = d;
      strokes.push(s); last.push({ stroke: true });
    }
    show();
    if (e.type !== 'pointercancel') note.focus({ preventScroll: true });
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  function undo() {
    const l = last.pop();
    if (!l) return;
    if (l.stroke) strokes.pop(); else { mark = l.mark; ask(); }
    show();
  }

  async function submit() {
    if (busy) return;
    busy = true; saveB.disabled = true; setText(msg, 'Saving…');
    try {
      clearTimeout(timer);
      hit = probe(...mark);
      const drawn = document.createElement('canvas');
      drawn.width = shot.canvas.width; drawn.height = shot.canvas.height;
      const c = drawn.getContext('2d');
      c.drawImage(shot.canvas, 0, 0);
      paint(c, drawn.width, drawn.height, strokes, mark);
      const images = { 'view.jpg': await jpeg(shot.canvas), 'drawn.jpg': await jpeg(drawn) };
      const saved = await save({ kind, text: note.value, at: hit.at, hit: hit.hit, cam: shot.cam, fov: shot.fov, mark }, images);
      busy = false; // before close(): it does not close while saving
      close(saved);
    } catch (e) { setText(msg, `Not saved. ${e.message}`); } finally { busy = false; saveB.disabled = false; note.focus(); }
  }
  function close(saved) {
    if (!open || busy) return;
    open = false; el.hidden = true; shot = null;
    clearTimeout(timer);
    note.blur();
    closed(saved);
  }

  return {
    el,
    get open() { return open; },
    start() {
      shot = freeze();
      open = true; el.hidden = false;
      strokes = []; last = []; mark = [0.5, 0.5]; kind = KEEP.kind; note.value = ''; hit = null; drawing = null;
      setText(msg, ''); setText(where, '');
      show(); ask();
      note.focus();
    },
    redraw() { if (open) show(); },
    onKey(e) {
      if (e.code === 'Escape') { e.preventDefault(); close(false); } else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.shiftKey && !e.isComposing && (e.target === note || !panel.contains(e.target))) { e.preventDefault(); submit(); } else if (e.code === 'KeyZ' && (e.metaKey || e.ctrlKey) && !e.shiftKey && last.length && !note.value) { e.preventDefault(); undo(); }
    },
  };
}

/** One line for the user: street and what kind of thing it is. */
const THING = { terrain: 'ground', roads: 'street', buildings: 'building', walls: 'wall', trees: 'tree', props: 'street furniture', signs: 'shop sign', traffic: 'traffic', people: 'people', rail: 'railway', metro: 'metro', water: 'water', boats: 'boats', docks: 'bike dock', sky: 'sky', horizon: 'far landscape' };
export function describe(hit) {
  const what = THING[hit.layer] ?? (hit.layer?.startsWith('hero') ? 'building' : hit.layer), where = hit.street || hit.place;
  return [where, what].filter(Boolean).join(' · ');
}
