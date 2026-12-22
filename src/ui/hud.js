// HUD — owned by the hud agent.
// Contract (ARCHITECTURE §5.6): createHud(ctx) -> { update(dt, ctx) }   (+ extras below)
//
// Ride HUD: speed / altitude / grade / e-assist (bottom-left), street + heading (top-left), dock &
// landmark counters (top-right), minimap (bottom-right, KeyM), dock prompt, toasts, landmark cards,
// "Plouf!" splash. Flyover: poster captions + skip hint. Help overlay (KeyH), pause menu
// (ctx.state === 'paused'), fullscreen (KeyF).
// Listens: state, caption, toast, dock:enter, dock:leave, dock:checkin, landmark:near, player:splash.
// Emits:   quality { shadows, pixelRatio, preset } when changed in the menu.
// Extras:  hud.toast(text, ms), hud.caption({title, subtitle, ms}), hud.setVisible(bool), hud.stats()
// URL:     ?nohud hides everything except the pause menu / help (clean screenshots).
import './base.css';
import './hud.css';
import { h, setText, toggle, isTyping, key } from './dom.js';
import { speedKmh, gradeFromPitch, formatGrade, formatAltitude, compassFromHeading } from './format.js';
import { buildStreetIndex, createStreetTracker, placeLabel } from './street-index.js';
import { createMinimap } from './minimap.js';
import { createHelp, createPauseMenu } from './menu.js';

const TEXT_HZ = 10;
const MAP_HZ = 15;

export function createHud(ctx) {
  const { events } = ctx;
  const params = new URLSearchParams(location.search);
  let hidden = params.has('nohud');

  // ---------------------------------------------------------------- data (all optional)
  const visited = new Set();
  const discovered = new Set();
  let dockTotal = null, dockVisited = 0;
  let lmTotal = null, lmFound = 0;
  let landmarks = null;
  const getDocks = () => (Array.isArray(ctx.docks) ? ctx.docks.filter((d) => Number.isFinite(d?.x) && Number.isFinite(d?.z)) : []);
  const getLandmarks = () => {
    const l = ctx.landmarks ?? ctx.layers?.landmarks?.landmarks ?? landmarks;
    return Array.isArray(l) ? l.filter((d) => Number.isFinite(d?.x) && Number.isFinite(d?.z)) : [];
  };
  if (!ctx.landmarks && !ctx.layers?.landmarks?.landmarks) {
    ctx.assets?.loadJSON?.('landmarks/landmarks.json')
      .then((j) => { landmarks = Array.isArray(j?.landmarks) ? j.landmarks : null; })
      .catch(() => { /* not built yet: hide landmark UI */ });
  }
  const idOf = (o) => String(o?.id ?? o?.name ?? '');

  let streets = null, tracker = null;
  function ensureStreets() {
    if (tracker || !ctx.roads) return;
    try { streets = buildStreetIndex(ctx.roads); tracker = createStreetTracker(streets, { radius: 25, keepRadius: 30 }); } catch (err) {
      console.warn('[hud] street index failed', err); streets = { candidates: () => [] }; tracker = { update: () => null };
    }
  }

  // ---------------------------------------------------------------- DOM
  const speedNum = h('span.sp-num', '0');
  const altVal = h('span.sp-val', '—');
  const gradeVal = h('span.sp-val', '0 %');
  const gradeCell = h('div.sp-cell.sp-grade', h('span.ui-eyebrow', 'Grade'), gradeVal);
  const assist = h('div.sp-assist', h('span.sp-assist-mark', 'E+'), h('span.sp-assist-txt', h('span.ui-eyebrow', 'Assist'), h('span.sp-assist-key', 'Shift')));
  const speed = h('div.hud-speed.panel',
    h('div.sp-top', speedNum, h('span.sp-unit', 'km/h')),
    h('div.sp-row', h('div.sp-cell', h('span.ui-eyebrow', 'Altitude'), altVal), gradeCell, assist));

  const streetName = h('div.st-name', '');
  const heading = h('div.st-heading', '');
  const street = h('div.hud-street.panel', streetName, heading);

  const dockNum = h('span.ct-num', '0');
  const dockOf = h('span.ct-of', '/0');
  const dockCount = h('div.ct.ct-docks', h('span.ui-eyebrow', 'Docks'), h('div.ct-val', dockNum, dockOf));
  const lmNum = h('span.ct-num', '0');
  const lmOf = h('span.ct-of', '/0');
  const lmCount = h('div.ct.ct-lm', h('span.ui-eyebrow', 'Landmarks'), h('div.ct-val', lmNum, lmOf));
  const counters = h('div.hud-counters', dockCount, lmCount);

  const minimap = createMinimap(ctx, {
    getDocks, getLandmarks,
    isVisited: (d) => visited.has(idOf(d)) || d.visited === true,
    isDiscovered: (l) => discovered.has(idOf(l)),
  });
  minimap.el.classList.add('hud-map');

  const promptName = h('b', '');
  const prompt = h('div.hud-prompt', key('E'), h('span', 'Check in at ', promptName));
  const keysHint = h('div.hud-keyhint', key('H'), ' Help', h('i'), key('M'), ' Map', h('i'), key('Esc'), ' Menu');

  const ride = h('div.hud-ride', street, counters, speed, minimap.el, prompt, keysHint);

  const toasts = h('div.hud-toasts', { 'aria-live': 'polite' });
  const card = h('div.hud-card', { 'aria-live': 'polite' });
  const splash = h('div.hud-splash', h('span', 'Plouf!'));
  const capTitle = h('div.cap-title', '');
  const capSub = h('div.cap-sub', '');
  const caption = h('div.hud-caption', h('i.cap-bar'), capTitle, capSub);
  const skip = h('div.hud-skip', key('Space'), h('span', 'Skip intro'));
  const intro = h('div.hud-intro', caption, skip);

  const help = createHelp();
  const menu = createPauseMenu(ctx, {
    getDocks,
    stats: () => {
      const parts = [];
      if (dockTotal) parts.push(`Docks ${dockVisited}/${dockTotal}`);
      if (lmTotal) parts.push(`Landmarks ${lmFound}/${lmTotal}`);
      return parts.join('  ·  ');
    },
    onTeleport: (d) => {
      const s = d.spawn || d;
      const g = window.__game;
      if (g?.teleport) g.teleport(s.x, s.z, s.heading ?? d.heading ?? 0);
      else { ctx.player?.teleport?.(s.x, s.z, s.heading ?? 0); ctx.setState('ride'); }
      tracker?.reset?.();
      toast(`${d.name || 'Dock'}`, 2200);
    },
  });

  const root = h('div.ui-root.hud', { id: 'hud' }, ride, intro, toasts, card, splash, help.el, menu.el);
  document.body.appendChild(root);
  const applyHidden = () => toggle(root, 'is-nohud', hidden);
  applyHidden();

  // ---------------------------------------------------------------- transient messages
  function toast(text, ms = 3000) {
    if (!text) return;
    const t = h('div.toast', h('i'), h('span', String(text)));
    toasts.appendChild(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    requestAnimationFrame(() => t.classList.add('is-in'));
    setTimeout(() => { t.classList.remove('is-in'); t.classList.add('is-out'); setTimeout(() => t.remove(), 400); }, Math.max(800, ms));
  }

  let capTimer = 0;
  function showCaption({ title, subtitle, ms = 4500 } = {}) {
    if (!title && !subtitle) { caption.classList.remove('is-in'); return; }
    setText(capTitle, title || '');
    setText(capSub, subtitle || '');
    caption.classList.remove('is-in');
    void caption.offsetWidth; // restart the reveal
    caption.classList.add('is-in');
    clearTimeout(capTimer);
    capTimer = setTimeout(() => caption.classList.remove('is-in'), Math.max(1200, ms));
  }

  let cardTimer = 0;
  function showLandmark(lm, n, total) {
    card.replaceChildren(
      h('div.card-eyebrow', 'Landmark', n && total ? h('span', `${n} / ${total}`) : null),
      h('div.card-name', lm.name || 'Landmark'),
      lm.blurb ? h('div.card-blurb', lm.blurb) : null);
    card.classList.remove('is-in');
    void card.offsetWidth;
    card.classList.add('is-in');
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => card.classList.remove('is-in'), 6500);
  }

  let splashTimer = 0;
  function showSplash() {
    splash.classList.remove('is-in');
    void splash.offsetWidth;
    splash.classList.add('is-in');
    clearTimeout(splashTimer);
    splashTimer = setTimeout(() => splash.classList.remove('is-in'), 1700);
  }

  // ---------------------------------------------------------------- events
  const offs = [
    events.on('toast', (e) => toast(e?.text, e?.ms)),
    events.on('caption', (e) => showCaption(e)),
    events.on('player:splash', () => showSplash()),
    events.on('dock:enter', (e) => { setText(promptName, e?.dock?.name || 'this dock'); prompt.classList.add('is-in'); }),
    events.on('dock:leave', () => prompt.classList.remove('is-in')),
    events.on('dock:checkin', (e) => {
      if (e?.dock) visited.add(idOf(e.dock));
      if (Number.isFinite(e?.visited)) dockVisited = e.visited; else dockVisited = visited.size;
      if (Number.isFinite(e?.total)) dockTotal = e.total;
      prompt.classList.remove('is-in');
      bump(dockCount);
      dirtyText = true;
    }),
    events.on('landmark:near', (e) => {
      const lm = e?.landmark;
      if (!lm) return;
      const id = idOf(lm);
      const fresh = !discovered.has(id);
      discovered.add(id);
      if (Number.isFinite(e.discovered)) lmFound = e.discovered; else lmFound = discovered.size;
      if (Number.isFinite(e.total)) lmTotal = e.total;
      if (fresh) { showLandmark(lm, lmFound, lmTotal); bump(lmCount); }
      dirtyText = true;
    }),
    events.on('state', (e) => onState(e?.to)),
  ];
  function bump(el) { el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); }

  // ---------------------------------------------------------------- keys (§5.7: M, H, F; Esc is main's)
  const onKey = (e) => {
    if (isTyping() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') {
      // Close our overlays first; stop main.js from toggling pause in that case.
      if (help.open) { help.set(false); e.stopPropagation(); return; }
      if (menu.open && menu.sub) { menu.back(); e.stopPropagation(); return; }
      return;
    }
    if (ctx.state === 'paused' || e.repeat) return;
    if (e.code === 'KeyH') { help.toggle(); }
    else if (e.code === 'KeyM') { minimap.toggle(); mapAcc = 1; }
    else if (e.code === 'KeyF') { toggleFullscreen(); }
  };
  document.addEventListener('keydown', onKey);
  function toggleFullscreen() {
    const d = document;
    if (d.fullscreenElement) d.exitFullscreen?.().catch(() => {});
    else d.documentElement.requestFullscreen?.().catch(() => toast('Fullscreen not available here'));
  }

  // ---------------------------------------------------------------- state
  function onState(s) {
    root.dataset.state = s || '';
    menu.set(s === 'paused');
    if (s === 'paused') help.set(false);
    if (s === 'ride') {
      keysHintUntil = ctx.time + 12;
      if (!goalShown) {
        goalShown = true;
        setTimeout(() => toast('Ride up to the Cathédrale — 156 m above the lake', 6500), 1200);
      }
    }
    if (s !== 'flyover') caption.classList.remove('is-in');
    dirtyText = true; mapAcc = 1;
  }
  let keysHintUntil = Infinity;
  let goalShown = false;
  let rects = [], rectsAt = -1e9;
  let textAcc = 1, mapAcc = 1, dirtyText = true;
  onState(ctx.state);

  // ---------------------------------------------------------------- per-frame
  let grade = 0;
  let lastStreet = undefined;

  function updateText(st) {
    setText(speedNum, String(speedKmh(st.speed)));
    setText(altVal, formatAltitude(st.y));
    const g = formatGrade(grade);
    setText(gradeVal, g.text);
    toggle(gradeCell, 'is-steep', g.value >= 8);
    toggle(gradeCell, 'is-down', g.value <= -6);
    const held = !!ctx.player?.input?.boost;
    toggle(assist, 'is-held', held);
    toggle(assist, 'is-on', !!st.boosting);

    ensureStreets();
    // Never "off the street" inside the map: way ≤ 25 m → square / near landmark / near dock ≤ 150 m → quarter.
    const place = placeLabel(st.x, st.z, st.y, { tracker, index: streets, landmarks: getLandmarks(), docks: getDocks() });
    const name = place.text || null;
    if (name !== lastStreet) {
      lastStreet = name;
      setText(streetName, name || '');
    }
    toggle(street, 'is-off', place.kind === 'quarter' || place.kind === 'landmark' || place.kind === 'dock');
    const c = compassFromHeading(st.heading);
    setText(heading, `${c.cardinal}  ${c.deg}°`);

    // counters — seeded from the layers' persisted state (docks: d.visited flags; landmarks:
    // ctx.layers.landmarks.discovered Set), so a reload shows the stored progress before any event.
    const docks = getDocks();
    const persisted = docks.reduce((n, d) => n + (d.visited === true ? 1 : 0), 0);
    if (persisted > dockVisited) dockVisited = persisted;
    const lmSet = ctx.layers?.landmarks?.discovered;
    if (lmSet && typeof lmSet.forEach === 'function') {
      lmSet.forEach((id) => discovered.add(String(id)));
      if (lmSet.size > lmFound) lmFound = lmSet.size;
    }
    const dTot = dockTotal ?? (docks.length || null);
    toggle(dockCount, 'is-hidden', !dTot);
    if (dTot) { setText(dockNum, String(dockVisited)); setText(dockOf, `/${dTot}`); }
    const lms = getLandmarks();
    const lTot = lmTotal ?? (lms.length || null);
    toggle(lmCount, 'is-hidden', !lTot);
    if (lTot) { setText(lmNum, String(lmFound)); setText(lmOf, `/${lTot}`); }
    toggle(keysHint, 'is-in', ctx.time < keysHintUntil && !prompt.classList.contains('is-in'));
  }

  const hud = {
    update(dt, c = ctx) {
      const st = c.player?.renderState || c.player?.state;
      const s = c.state;
      const showRide = !hidden && (s === 'ride' || s === 'paused') && !!st;
      toggle(ride, 'is-in', showRide);
      toggle(intro, 'is-in', !hidden && s === 'flyover');
      if (!st) return;
      // grade: smooth the pitch-derived value (≈ 0.35 s)
      const target = gradeFromPitch(c.player.state.pitch);
      grade += (target - grade) * (1 - Math.exp(-(dt || 0) / 0.35));
      if (!showRide) return;
      textAcc += dt || 0; mapAcc += dt || 0;
      if (textAcc >= 1 / TEXT_HZ || dirtyText) { textAcc = 0; dirtyText = false; updateText(st); }
      if (mapAcc >= 1 / MAP_HZ && s === 'ride') { mapAcc = 0; minimap.draw(st); }
      else if (minimap.dirty) minimap.draw(st);
    },
    toast,
    caption: showCaption,
    /** Screen rects (CSS px, viewport) of visible HUD cards — world labels should avoid them. Cached 4 Hz. */
    safeRects() {
      const now = performance.now();
      if (now - rectsAt < 250) return rects;
      rectsAt = now;
      rects = [];
      if (hidden) return rects;
      for (const el of [street, dockCount, lmCount, speed, minimap.el, card, toasts, prompt, keysHint, caption, skip]) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) continue;
        if (el === card && !card.classList.contains('is-in')) continue;
        rects.push({ x0: r.left - 6, y0: r.top - 6, x1: r.right + 6, y1: r.bottom + 6 });
      }
      return rects;
    },
    setVisible(v) { hidden = !v; applyHidden(); },
    stats() {
      return { street: lastStreet ?? null, grade: Math.round(grade), docks: [dockVisited, dockTotal ?? getDocks().length],
        landmarks: [lmFound, lmTotal ?? getLandmarks().length], mapLarge: minimap.large, streetIndex: streets?.size ?? 0 };
    },
    minimap, help, menu,
    dispose() {
      offs.forEach((f) => f?.());
      document.removeEventListener('keydown', onKey);
      minimap.dispose();
      root.remove();
    },
  };
  return hud;
}
