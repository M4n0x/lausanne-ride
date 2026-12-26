// Pause menu (shown while ctx.state === 'paused'; main.js toggles it with Esc) and the help overlay (KeyH).
// Owner: hud agent.
import { h, key } from './dom.js';
import { ATTRIBUTION, collectSources } from './credits.js';
import { compassFromHeading, formatDistance, progressLabel } from './format.js';

export const CONTROLS = [
  ['Riding', [
    [['W', '↑'], 'Pedal'],
    [['S', '↓'], 'Brake, then walk back'],
    [['A', '←'], 'Steer left'],
    [['D', '→'], 'Steer right'],
    [['Shift'], 'E-assist — hold for a push uphill'],
    [['Space'], 'Brake'],
    [['R'], 'Back to the last safe spot'],
  ]],
  ['Around town', [
    [['E'], 'Check in at a bike dock'],
    [['B'], 'Ring the bell: Noélie answers'],
    [['T'], 'Ask Noélie the way'],
    [['C'], 'Camera: chase, first person, cinematic'],
    [['Space'], 'Skip the intro flight'],
  ]],
  ['Interface', [
    [['M'], 'Map: small / large'],
    [['H'], 'This help'],
    [['N'], 'Sound on / off'],
    [['F'], 'Fullscreen'],
    [['Esc'], 'Pause menu'],
  ]],
];

function controlsGrid() {
  return h('div.ctl', CONTROLS.map(([title, rows]) => h('section.ctl-group',
    h('h3.ctl-title', title),
    h('dl.ctl-list', rows.map(([keys, what]) => [
      h('dt', keys.map((k, i) => [i ? h('span.ctl-or', '/') : null, key(k)])),
      h('dd', what),
    ])))));
}

export function createHelp() {
  const el = h('div.help', { role: 'dialog', 'aria-label': 'Controls', hidden: true },
    h('div.help-inner',
      h('header.help-head', h('h2.help-title', 'Controls'), h('div.help-close', key('H'), ' or ', key('Esc'), ' to close')),
      controlsGrid(),
      h('ol.help-how',
        h('li', h('b', '01'), h('span', 'Land at a bike dock, then ride anywhere — from Ouchy on the lake up to the cathedral.')),
        h('li', h('b', '02'), h('span', 'Squares on the map are docks. Roll in and press E to check in at each one.')),
        h('li', h('b', '03'), h('span', 'Circles are landmarks. Ride close to discover them. Hold Shift when the street gets steep.'))),
      h('footer.help-foot', '© swisstopo · © OpenStreetMap contributors · Overture Maps Foundation — full credits in the pause menu (Esc).')));
  let open = false;
  return {
    el,
    get open() { return open; },
    set(v) { open = !!v; el.hidden = !open; },
    toggle() { this.set(!open); },
  };
}

export function createPauseMenu(ctx, { getDocks, onTeleport, stats }) {
  const items = [
    { id: 'resume', label: 'Resume' },
    { id: 'controls', label: 'Controls' },
    { id: 'noelie', label: 'Noélie' },
    { id: 'quality', label: 'Quality' },
    { id: 'teleport', label: 'Ride from a dock' },
    { id: 'credits', label: 'Credits' },
  ];
  const nav = h('nav.pm-nav');
  const buttons = new Map();
  items.forEach((it, i) => {
    const b = h('button.pm-item', { type: 'button', 'data-menu': it.id, onclick: () => select(it.id) },
      h('span.pm-num', String(i + 1).padStart(2, '0')), h('span.pm-label', it.label));
    buttons.set(it.id, b);
    nav.appendChild(b);
  });
  const foot = h('div.pm-foot');
  const side = h('aside.pm-side',
    h('div.pm-eyebrow', 'Paused'),
    h('h2.pm-title', ctx.config?.title || 'Ça monte'),
    nav, foot);
  const panel = h('section.pm-panel', { hidden: true });
  const el = h('div.pm', { role: 'dialog', 'aria-label': 'Pause menu', hidden: true }, h('div.pm-dim'), side, panel);
  let current = null;

  function resume() { if (ctx.state === 'paused') ctx.setState('ride'); }

  function select(id) {
    if (id === 'resume') { resume(); return; }
    current = current === id ? null : id;
    for (const [k, b] of buttons) b.classList.toggle('is-active', k === current);
    panel.replaceChildren();
    panel.hidden = !current;
    if (!current) return;
    if (id === 'controls') panel.append(h('h3.pm-ptitle', 'Controls'), controlsGrid());
    if (id === 'noelie') panel.append(...noeliePanel());
    if (id === 'quality') panel.append(...qualityPanel());
    if (id === 'teleport') panel.append(...teleportPanel());
    if (id === 'credits') panel.append(...creditsPanel());
  }

  // ---------------------------------------------------------------- quality
  function seg(label, note, options, get, set) {
    const row = h('div.q-row', h('div.q-label', label, note ? h('small', note) : null));
    const group = h('div.q-seg', { role: 'radiogroup', 'aria-label': label });
    const render = () => {
      group.replaceChildren(...options.map(([v, text]) => h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(get() === v), class: get() === v ? 'is-on' : '',
        onclick: () => { set(v); render(); },
      }, text)));
    };
    render();
    row.appendChild(group);
    return row;
  }
  function qualityPanel() {
    const { renderer, quality } = ctx;
    const warming = h('p.q-note', { role: 'status' });
    return [
      h('h3.pm-ptitle', 'Quality'),
      seg('Shadows', 'Sun shadows from buildings, trees and you', [[true, 'On'], [false, 'Off']],
        () => !!quality.shadows, (v) => { // every material gets another shader: the picture stands still for a moment
          if (v === !!quality.shadows) return;
          warming.textContent = progressLabel('warmup');
          Promise.resolve(setShadows(ctx, v)).then(() => { warming.textContent = ''; });
        }),
      seg('Resolution', 'Lower is smoother on laptops', [['full', 'Sharp'], ['fast', 'Fast']],
        () => (quality.pixelRatio >= Math.min(2, window.devicePixelRatio || 1) && quality.preset !== 'low' && !quality.fastRes ? 'full' : 'fast'),
        (v) => {
          quality.fastRes = v === 'fast';
          const pr = v === 'full' ? Math.min(window.devicePixelRatio || 1, 2) : Math.max(0.75, Math.min(1, (window.devicePixelRatio || 1) * 0.75));
          quality.pixelRatio = pr;
          renderer.setPixelRatio(pr);
          renderer.setSize(window.innerWidth, window.innerHeight);
          ctx.events.emit('quality', { ...quality });
        }),
      warming,
      h('p.q-note', `Preset: ${quality.preset === 'low' ? 'low' : 'high'}. Start with `, h('code', '?q=low'), ' for the lightest version.'),
    ];
  }

  // ---------------------------------------------------------------- the guide on the radio
  function noeliePanel() {
    const n = ctx.layers.noelie;
    return [
      h('h3.pm-ptitle', 'Noélie'),
      h('p.pm-lead', 'Your guide, on the radio from the cathedral’s tower. Ring with B and she answers, press T to ask her the way.'),
      seg('Language', null, [['fr', 'Français'], ['de', 'Deutsch'], ['en', 'English']], () => n.settings.lang, (lang) => n.set({ lang })),
      seg('Voice', null, [[true, 'On'], [false, 'Off']], () => n.settings.voice, (voice) => n.set({ voice })),
      seg('Subtitles', null, [[true, 'On'], [false, 'Off']], () => n.settings.subtitles, (subtitles) => n.set({ subtitles })),
    ];
  }

  // ---------------------------------------------------------------- teleport
  function teleportPanel() {
    const docks = getDocks();
    const p = ctx.player?.state;
    const list = docks.map((d) => {
      const dx = d.x - (p?.x ?? 0), dz = d.z - (p?.z ?? 0);
      const dist = Math.hypot(dx, dz);
      const dir = compassFromHeading(Math.atan2(dx, -dz)).cardinal;
      return { d, dist, dir };
    }).sort((a, b) => a.dist - b.dist);
    return [
      h('h3.pm-ptitle', 'Ride from a dock'),
      h('p.pm-lead', 'Pick a dock and start riding from there.'),
      h('ol.tp-list', list.map(({ d, dist, dir }) => h('li', h('button.tp-item', {
        type: 'button', 'data-dock': d.id,
        onclick: () => onTeleport(d),
      }, h('span.tp-name', d.name || d.id), h('span.tp-meta', p ? `${formatDistance(dist)} ${dir}` : ''))))),
    ];
  }

  // ---------------------------------------------------------------- credits
  function creditsPanel() {
    const sources = h('div.cr-sources', h('p.cr-wait', 'Collecting data sources…'));
    collectSources(ctx).then((list) => {
      sources.replaceChildren();
      if (!list.length) return;
      sources.append(h('h4.cr-h', 'Data used, layer by layer'),
        h('dl.cr-layers', list.map(({ layer, lines }) => [h('dt', layer), h('dd', lines.map((l) => h('div', l)))])));
    });
    return [
      h('h3.pm-ptitle', 'Credits'),
      h('p.pm-lead', 'Lausanne rebuilt from open data. Thank you to everyone who maps and measures it.'),
      h('ul.cr-attr', ATTRIBUTION.map((a) => h('li', h('b', a.who), h('span', a.what), h('a', { href: a.url, target: '_blank', rel: 'noopener' }, a.url.replace(/^https?:\/\/(www\.)?/, ''))))),
      sources,
      h('p.cr-small', 'Bike docks are generic stations at former bike-share sites and main squares; no operator is represented. Rendered with three.js.'),
    ];
  }

  // ---------------------------------------------------------------- keyboard inside the menu
  el.addEventListener('keydown', (e) => {
    if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
    const all = [...el.querySelectorAll('button')];
    const i = all.indexOf(document.activeElement);
    const n = all.length;
    const next = all[(i + (e.code === 'ArrowDown' ? 1 : n - 1) + (i < 0 ? 1 : 0)) % n];
    next?.focus();
    e.preventDefault();
    e.stopPropagation();
  });

  let shown = false;
  return {
    el,
    get open() { return shown; },
    get sub() { return current; },
    back() { if (current) select(current); buttons.get('resume').focus(); },
    select,
    set(v) {
      if (v === shown) return;
      shown = v;
      el.hidden = !v;
      if (v) {
        const s = stats();
        foot.replaceChildren(...(s ? [h('div.pm-stats', s)] : []), h('div.pm-keys', key('Esc'), ' Resume')); // a null would be written out
        buttons.get('teleport').hidden = !getDocks().length;
        buttons.get('noelie').hidden = !ctx.layers.noelie?.settings;
        if (current) select(current); // always reopen on the main list (select() toggles the panel off)
        requestAnimationFrame(() => buttons.get('resume').focus());
      } else {
        document.activeElement?.blur?.();
      }
    },
  };
}

/** Live shadow toggle: renderer + every material (shader variants change). → resolves when they are linked */
export function setShadows(ctx, on) {
  const { renderer, scene, quality } = ctx;
  quality.shadows = !!on;
  renderer.shadowMap.enabled = !!on;
  renderer.shadowMap.needsUpdate = true;
  scene.traverse((o) => {
    const m = o.material;
    if (!m) return;
    if (Array.isArray(m)) m.forEach((x) => { x.needsUpdate = true; });
    else m.needsUpdate = true;
  });
  ctx.events.emit('quality', { ...quality });
  return ctx.relink?.();
}
