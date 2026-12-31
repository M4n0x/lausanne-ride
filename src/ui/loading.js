// Loading screen — Full-Bleed Living Frame. Owned by the hud agent.
// Contract (ARCHITECTURE §5.6): createLoadingScreen(ctx) -> { setProgress(f 0..1, label), setStatus(text), start(), hide() }
// First paint shows a pre-baked t=0 capture (data/opening.webp) under floating Swiss typography and an
// elevation profile: Ouchy (372 m, lake) → Cathédrale (528 m).
// start(before) crossfades the still backdrop out so the live WebGL scene breathes behind "Ride" (needed to unlock Web Audio).
// hide() dissolves the floating UI smoothly as the flyover or ride begins.
import './base.css';
import './loading.css';
import { progressLabel } from './format.js';
import { h, key, keyName, live } from './dom.js';
import { langSwitch } from './lang-switch.js';
import { t } from '../lang/index.js';

// Stylised profile of the climb Ouchy → Gare → Saint-François → Palud → Cathédrale (km, m a.s.l.).
const PROFILE = [
  [0, 372], [0.15, 374], [0.3, 381], [0.45, 392], [0.6, 401], [0.75, 412], [0.9, 424], [1.05, 433],
  [1.2, 441], [1.35, 449], [1.5, 452], [1.65, 459], [1.8, 468], [1.95, 474], [2.1, 476], [2.2, 471],
  [2.3, 473], [2.38, 488], [2.46, 503], [2.54, 514], [2.62, 522], [2.72, 526], [2.85, 528],
];
const Y_MIN = 364, Y_MAX = 536;
const KM = PROFILE[PROFILE.length - 1][0];
const px = (km) => (km / KM) * 1000;
const py = (m) => 96 - ((m - Y_MIN) / (Y_MAX - Y_MIN)) * 84;
const heightAt = (f) => {
  const km = f * KM;
  for (let i = 1; i < PROFILE.length; i++) {
    const [k1, m1] = PROFILE[i];
    if (km <= k1) {
      const [k0, m0] = PROFILE[i - 1];
      return m0 + ((km - k0) / (k1 - k0 || 1)) * (m1 - m0);
    }
  }
  return PROFILE[PROFILE.length - 1][1];
};

const TIPS = [
  [['W', '↑'], 'tip.pedal'],
  [['A', 'D'], 'tip.steer'],
  [['S', '↓'], 'tip.brake'],
  [['Space'], 'tip.jump'],
  [['Shift'], 'tip.assist'],
  [['drag'], 'tip.look'],
  [['H'], 'tip.all'],
];

const LIFT_DELAY = 120; // ms before the live camera starts moving as the overlay dissolves
const reduced = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function createLoadingScreen(ctx) {
  const title = ctx?.config?.title || 'Lausanne Ride';
  const subtitle = ctx?.config?.subtitle || 'Ça monte';
  const line = PROFILE.map(([k, m]) => `${px(k).toFixed(1)},${py(m).toFixed(1)}`).join(' ');
  const area = `0,100 ${line} 1000,100`;

  const el = document.createElement('div');
  el.id = 'loading';
  el.className = 'ui-root ld';
  el.innerHTML = `
    <div class="ld-backdrop" aria-hidden="true">
      <img class="ld-bg" src="./data/opening.webp" alt="" decoding="async" fetchpriority="high" />
    </div>
    <div class="ld-scrim" aria-hidden="true"></div>
    <div class="ld-inner">
      <header class="ld-head">
        <div class="ld-loc">
          <span class="ld-sub">${subtitle}</span>
          <span class="ld-coords">46°31′ N&ensp;6°38′ E</span>
        </div>
      </header>
      <div class="ld-stage">
        <div class="ld-hero">
          <h1 class="ld-title">${title}</h1>
          <div class="ld-action">
            <div class="ld-status"><span class="ld-pct">0</span><span class="ld-pct-unit">%</span></div>
            <div class="ld-label" aria-live="polite"></div>
          </div>
        </div>
        <div class="ld-profile" role="progressbar" aria-valuemin="0" aria-valuemax="100">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><clipPath id="ld-clip"><rect class="ld-clip" x="0" y="0" width="0" height="100"/></clipPath></defs>
            <polygon class="ld-area" points="${area}"/>
            <polyline class="ld-line" points="${line}" vector-effect="non-scaling-stroke"/>
            <polygon class="ld-area-on" points="${area}" clip-path="url(#ld-clip)"/>
            <polyline class="ld-line-on" points="${line}" clip-path="url(#ld-clip)" vector-effect="non-scaling-stroke"/>
          </svg>
          <div class="ld-marker"><i></i><span class="ld-alt">372 m</span></div>
        </div>
        <div class="ld-ends">
          <div class="ld-end ld-end-a"><b>Ouchy</b><span class="ld-lake"></span></div>
          <div class="ld-end ld-end-b"><b>Cathédrale</b><span>528 m</span></div>
        </div>
        <ul class="ld-tips"></ul>
        <footer class="ld-attrib">© swisstopo (swissALTI3D, swissBUILDINGS3D, SWISSIMAGE) · © OpenStreetMap contributors (ODbL) · Overture Maps Foundation</footer>
      </div>
    </div>`;
  document.body.appendChild(el);

  const q = (s) => el.querySelector(s);
  const clip = q('.ld-clip');
  const marker = q('.ld-marker');
  const alt = q('.ld-alt');
  const pct = q('.ld-pct');
  const label = q('.ld-label');
  const bar = q('.ld-profile');
  const bg = q('.ld-bg');
  bg.addEventListener('error', () => { bg.style.display = 'none'; });
  const languages = langSwitch();
  q('.ld-head').append(languages.el);
  languages.el.addEventListener('click', (e) => { if (e.detail) e.target.blur?.(); }); // chosen with the mouse: Enter and Space are for "Ride"
  let status = () => t('ld.start');
  const say = (fn) => { status = fn; label.textContent = fn(); };
  const stop = live(() => {
    bar.setAttribute('aria-label', t('ld.loading', { title }));
    q('.ld-lake').textContent = `372 m · ${t('ld.lake')}`;
    q('.ld-tips').replaceChildren(...TIPS.map(([keys, what]) => h('li', keys.map((k) => key(keyName(k))), h('span', t(what)))));
    label.textContent = status();
  });

  let target = 0;
  let shown = 0;
  let raf = 0;
  let done = false;
  let ready = false;
  let phase2 = false;
  let base = 1;
  const HF_SHARE = 0.15;

  function render() {
    clip.setAttribute('width', (shown * 1000).toFixed(1));
    const m = heightAt(shown);
    marker.style.left = `${(shown * 100).toFixed(2)}%`;
    marker.style.top = `${py(m).toFixed(2)}%`;
    alt.textContent = `${Math.round(m)} m`;
    marker.classList.toggle('is-right', shown > 0.88);
    const p = Math.floor(shown * 100);
    pct.textContent = String(p);
    bar.setAttribute('aria-valuenow', String(p));
  }

  // Ease the displayed value toward the target; never moves backwards.
  function tick() {
    raf = 0;
    const d = target - shown;
    if (d <= 0.0005) { shown = Math.max(shown, target); render(); return; }
    shown += Math.max(0.002, d * 0.12);
    if (shown > target) shown = target;
    render();
    raf = requestAnimationFrame(tick);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  render();

  return {
    el,
    setProgress(f, text) {
      if (done || ready) return;
      let v = Math.max(0, Math.min(1, Number(f) || 0));
      // main.js averages all registered tasks, and registers the layers only after the heightfield
      // (whose 1.0 would otherwise read as 100 %). Phase 1 = heightfield (first 15 %); phase 2 starts
      // at the first 'layer:*' registration and is rescaled from its own baseline (= 1/N).
      if (!phase2 && /^layer:/.test(text || '')) phase2 = true;
      if (!phase2) v *= HF_SHARE;
      else {
        base = Math.min(base, v);
        v = HF_SHARE + (1 - HF_SHARE) * (base < 1 ? Math.max(0, (v - base) / (1 - base)) : 1);
      }
      if (v > target) target = v;
      if (text) say(() => progressLabel(text));
      kick();
    },
    setStatus(text) { if (text) say(() => text); },
    /** Everything is loaded: crossfade still → live WebGL behind the overlay and wait for click/key. */
    start(before = null) {
      ready = true;
      target = 1; shown = 1; render();
      cancelAnimationFrame(raf);
      say(() => t('ld.ready')); // read out, hidden behind the button
      return new Promise((go) => {
        const leave = () => {
          window.removeEventListener('keydown', onKey);
          unsay();
          button.disabled = true;
          if (before) button.textContent = t('ld.start');
          go();
        };
        const button = h('button.ld-go', { type: 'button', onclick: leave });
        const was = before ? h('div.ld-was', '') : null;
        const unsay = live(() => {
          button.textContent = t(before ? 'ld.goon' : 'ld.go');
          if (was) was.textContent = [before.total && t('ld.was', { n: before.found, total: before.total }), before.place()].filter(Boolean).join(' · ');
        });
        // Enter and Space work wherever the focus is, except on a button (it answers for itself)
        const onKey = (e) => {
          if (e.repeat || !['Enter', 'NumpadEnter', 'Space'].includes(e.code) || e.target?.closest?.('button')) return;
          e.preventDefault(); leave();
        };
        window.addEventListener('keydown', onKey);
        label.after(button, ...(was ? [was] : []));
        if (before) el.classList.add('is-keep-bg');
        el.classList.add('is-ready');
      });
    },
    /** → ms until the live flight/ride starts moving as the overlay dissolves */
    hide() {
      if (done) return 0;
      done = true;
      target = 1; shown = 1; render();
      say(() => t('ld.ready'));
      cancelAnimationFrame(raf);
      el.classList.add('is-done');
      const remove = () => { stop(); languages.dispose(); el.remove(); };
      el.addEventListener('animationend', (e) => { if (e.animationName === 'ld-lift') remove(); });
      setTimeout(remove, 1400); // safety net (background tab: no animation events)
      return reduced() ? 0 : LIFT_DELAY;
    },
  };
}
