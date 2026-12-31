// HUD — owned by the hud agent.
// Contract (ARCHITECTURE §5.6): createHud(ctx) -> { update(dt, ctx) }   (+ extras below)
//
// Ride HUD: speed / altitude / grade / e-assist (bottom-left), street + heading (top-left),
// landmark counter (top-right), minimap (bottom-right, KeyM), dock prompt, toasts, landmark cards,
// "Plouf!" splash. Flyover: poster captions + skip hint. Help overlay (KeyH), pause menu
// (ctx.state === 'paused'), fullscreen (KeyF).
// Listens: state, caption, toast, dock:found, landmark:near, player:splash.
// Emits:   quality { shadows, pixelRatio, preset } when changed in the menu.
// Extras:  hud.toast(text, ms), hud.caption({title, subtitle, ms}), hud.setVisible(bool), hud.stats()
// URL:     ?nohud hides everything except the pause menu / help (clean screenshots).
import './base.css';
import './hud.css';
import { h, setText, toggle, isTyping, key, tr } from './dom.js';
import { t, blurb, onLang } from '../lang/index.js';
import { speedKmh, gradeFromPitch, formatGrade, formatAltitude, compassFromHeading } from './format.js';
import { buildStreetIndex, createStreetTracker, placeLabel } from './street-index.js';
import { createMinimap } from './minimap.js';
import { createHelp, createPauseMenu } from './menu.js';
import { tellsItself, firstMessage } from './stories.js';
import { forgetRide } from '../world/forget.js';

const TEXT_HZ = 10;
const MAP_HZ = 15;

export function createHud(ctx) {
  const { events } = ctx;
  const params = new URLSearchParams(location.search);
  let hidden = params.has('nohud');

  // ---------------------------------------------------------------- data (all optional)
  const discovered = new Set();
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

  const STREET = { radius: 25, keepRadius: 30 };
  let streets = null, tracker = null;
  function ensureStreets() {
    if (tracker || !ctx.roads) return;
    try { streets = buildStreetIndex(ctx.roads); tracker = createStreetTracker(streets, STREET); } catch (err) {
      console.warn('[hud] street index failed', err); streets = { candidates: () => [] }; tracker = { update: () => null };
    }
  }

  // ---------------------------------------------------------------- DOM
  const speedNum = h('span.sp-num', '0');
  const altVal = h('span.sp-val', '—');
  const gradeVal = h('span.sp-val', '0 %');
  const gradeCell = h('div.sp-cell.sp-grade', h('span.ui-eyebrow', tr('hud.grade')), gradeVal);
  const assist = h('div.sp-assist', h('span.sp-assist-mark', 'E+'), h('span.sp-assist-txt', h('span.ui-eyebrow', tr('hud.assist')), h('span.sp-assist-key', 'Shift')));
  const speed = h('div.hud-speed.panel',
    h('div.sp-top', speedNum, h('span.sp-unit', 'km/h')),
    h('div.sp-row', h('div.sp-cell', h('span.ui-eyebrow', tr('hud.altitude')), altVal), gradeCell, assist));

  const streetName = h('div.st-name', '');
  const heading = h('div.st-heading', '');
  const street = h('div.hud-street.panel', streetName, heading);

  const lmNum = h('span.ct-num', '0');
  const lmOf = h('span.ct-of', '/0');
  const lmCount = h('div.ct.ct-lm', h('span.ui-eyebrow', tr('stories')), h('div.ct-val', lmNum, lmOf));
  const counters = h('div.hud-counters', lmCount);

  function teleportToDock(d) {
    if (!d || d.visited !== true) return;
    const s = d.spawn || d;
    const g = window.__game;
    if (g?.teleport) g.teleport(s.x, s.z, s.heading ?? d.heading ?? 0);
    else { ctx.player?.teleport?.(s.x, s.z, s.heading ?? 0); ctx.setState('ride'); }
    tracker?.reset?.();
    dirtyText = true; mapAcc = 1;
    toast(d.name, 2200);
  }

  const minimap = createMinimap(ctx, {
    getDocks, getLandmarks,
    getGoal: () => ctx.layers?.noelie?.target?.() ?? null,
    isVisited: (d) => d.visited === true,
    isDiscovered: (l) => discovered.has(idOf(l)),
    canAct: () => ctx.state === 'ride',
    onTeleport: (d) => {
      teleportToDock(d);
      minimap.setLarge(false);
    },
  });
  minimap.el.classList.add('hud-map');

  const promptName = h('b', '');
  const prompt = h('div.hud-prompt', key('E'), h('span', tr('post.again'), ' ', promptName));
  const keysHint = h('div.hud-keyhint', key('H'), ' ', tr('hud.help'), h('i'), key('M'), ' ', tr('hud.map'), h('i'), key('Esc'), ' ', tr('hud.menu'));

  const ride = h('div.hud-ride', street, counters, speed, minimap.el, prompt, keysHint);

  const toasts = h('div.hud-toasts', { 'aria-live': 'polite' });
  const card = h('div.hud-card', { 'aria-live': 'polite' });
  const splash = h('div.hud-splash', h('span', 'Plouf!'));
  const capTitle = h('div.cap-title', '');
  const capSub = h('div.cap-sub', '');
  const caption = h('div.hud-caption', h('i.cap-bar'), capTitle, capSub);
  const skip = h('div.hud-skip', key(tr('key.space')), h('span', tr('fly.skip')));
  const intro = h('div.hud-intro', caption, skip);

  const help = createHelp();
  const menu = createPauseMenu(ctx, {
    getDocks,
    getStories: () => ({ landmarks: getLandmarks(), discovered: ctx.layers?.landmarks?.discovered ?? discovered }),
    onListen: (l) => { ctx.setState('ride'); ctx.layers.noelie.tell(l.id); }, // she talks while the ride goes on
    onNew: () => { try { forgetRide(window.localStorage); } catch { /* blocked */ } location.reload(); }, // the opening and everybody's memory start afresh
    stats: () => { const n = lmTotal ?? getLandmarks().length; return n ? t('menu.count', { n: lmFound, total: n }) : ''; },
    onTeleport: teleportToDock,
  });

  const root = h('div.ui-root.hud', { id: 'hud' }, ride, intro, toasts, card, splash, help.el, menu.el);
  document.body.appendChild(root);
  const applyHidden = () => toggle(root, 'is-nohud', hidden);
  applyHidden();

  // ---------------------------------------------------------------- transient messages
  function toast(text, ms = 3000) {
    if (!text) return;
    const el = h('div.toast', h('i'), h('span', String(text)));
    toasts.appendChild(el);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    requestAnimationFrame(() => el.classList.add('is-in'));
    setTimeout(() => { el.classList.remove('is-in'); el.classList.add('is-out'); setTimeout(() => el.remove(), 400); }, Math.max(800, ms));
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

  let cardTimer = 0, paintCard = () => {};
  function showLandmark(lm, n, total) {
    const silent = !tellsItself(ctx.layers?.noelie, lm.id); // else she tells it herself
    paintCard = () => card.replaceChildren(
      h('div.card-eyebrow', t('story'), n && total ? h('span', `${n} / ${total}`) : null),
      h('div.card-name', lm.name),
      silent && blurb(lm) ? h('div.card-blurb', blurb(lm)) : '');
    paintCard();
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
    events.on('post', (e) => { atPost = !!e?.landmark; if (atPost) setText(promptName, e.landmark.name); dirtyText = true; }),
    events.on('dock:found', () => { mapAcc = 1; }), // its square turns red at once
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
    onLang(() => { dirtyText = true; paintCard(); }),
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
    else d.documentElement.requestFullscreen?.().catch(() => toast(t('hud.nofull')));
  }

  // ---------------------------------------------------------------- state
  function onState(s) {
    root.dataset.state = s || '';
    menu.set(s === 'paused');
    if (s === 'paused') help.set(false);
    if (s !== 'ride') minimap.clearHover?.();
    if (s === 'ride') {
      if (ctx.ride?.begun) goalShown = true; // they know
      keysHintUntil = ctx.time + 12;
      if (!goalShown) { goalShown = true; welcomeAt = ctx.time + 1.2; }
    }
    if (s !== 'flyover') caption.classList.remove('is-in');
    dirtyText = true; mapAcc = 1;
  }
  let keysHintUntil = Infinity;
  let atPost = false;
  let goalShown = false, welcomeAt = Infinity;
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

    // counter — seeded from the layer's persisted state (ctx.layers.landmarks.discovered Set), so a
    // reload shows the stored progress before any event.
    const lmSet = ctx.layers?.landmarks?.discovered;
    if (lmSet && typeof lmSet.forEach === 'function') {
      lmSet.forEach((id) => discovered.add(String(id)));
      if (lmSet.size > lmFound) lmFound = lmSet.size;
    }
    const lms = getLandmarks();
    const lTot = lmTotal ?? (lms.length || null);
    toggle(lmCount, 'is-hidden', !lTot);
    if (lTot) { setText(lmNum, String(lmFound)); setText(lmOf, `/${lTot}`); }
    // a first ride waits for the bell: "ride anywhere" and the keys come when the bike may move
    if (ctx.player?.held?.()) { if (welcomeAt < Infinity) welcomeAt = ctx.time + 1.2; keysHintUntil = ctx.time + 12; }
    else if (ctx.time >= welcomeAt) { welcomeAt = Infinity; toast(firstMessage(getLandmarks().length, ctx.layers?.noelie), 6500); }
    const free = !ctx.layers?.noelie?.greeting?.(); // while she asks for the bell, no other key
    toggle(prompt, 'is-in', atPost && free);
    toggle(keysHint, 'is-in', ctx.time < keysHintUntil && !atPost && free);
    // that there is another view, once: after the first words and keys, and not in the middle of a story
    if (ctx.view && !ctx.view.known && ctx.state === 'ride' && !ctx.player.carried && ctx.time > keysHintUntil + 1 && free && !atPost && !ctx.layers?.noelie?.telling?.()) { ctx.view.told(); toast(t('cam.other'), 6500); }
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
      if (mapAcc >= 1 / MAP_HZ && s === 'ride' && (mapAcc >= 1 || minimap.dirty || minimap.stale(st))) { mapAcc = 0; minimap.draw(st); } // (once a second for what else changes on it)
      else if (minimap.dirty) minimap.draw(st);
    },
    toast,
    /** What the sign at the top left would say there, in the language of this moment */
    placeAt({ x, y, z }) { ensureStreets(); return placeLabel(x, z, y, { tracker: streets && createStreetTracker(streets, STREET), index: streets, landmarks: getLandmarks(), docks: getDocks() }).text; },
    caption: showCaption,
    /** Screen rects (CSS px, viewport) of visible HUD cards — world labels should avoid them. Cached 4 Hz. */
    safeRects() {
      const now = performance.now();
      if (now - rectsAt < 250) return rects;
      rectsAt = now;
      rects = [];
      if (hidden) return rects;
      for (const el of [street, lmCount, speed, minimap.el, card, toasts, prompt, keysHint, caption, skip]) {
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
      return { street: lastStreet ?? null, grade: Math.round(grade), docks: [getDocks().filter((d) => d.visited === true).length, getDocks().length],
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
