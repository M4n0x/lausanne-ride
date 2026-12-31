// Pause menu (shown while ctx.state === 'paused'; main.js toggles it with Esc) and the help overlay (KeyH).
// Owner: hud agent.
import { h, key, keyName, live, tr } from './dom.js';
import { t, onLang } from '../lang/index.js';
import { langSwitch } from './lang-switch.js';
import { ATTRIBUTION, collectSources } from './credits.js';
import { formatDistance, progressLabel } from './format.js';
import { storyList, stationList, listWords, canListen } from './stories.js';

export const CONTROLS = [
  ['ctl.riding', [
    [['W', '↑'], 'ctl.pedal'],
    [['S', '↓'], 'ctl.back'],
    [['A', '←'], 'ctl.left'],
    [['D', '→'], 'ctl.right'],
    [['Shift'], 'ctl.assist'],
    [['Space'], 'ctl.brake'],
    [['R'], 'ctl.respawn'],
  ]],
  ['ctl.town', [
    [['E'], 'ctl.again'],
    [['B'], 'ctl.bell'],
    [['T'], 'ctl.ask'],
    [['U'], 'ctl.metro'],
    [['C'], 'ctl.camera'],
    [['drag'], 'ctl.look'],
    [['Space'], 'ctl.skip'],
  ]],
  ['ctl.screen', [
    [['M'], 'ctl.map'],
    [['H'], 'ctl.help'],
    [['N'], 'ctl.sound'],
    [['F'], 'ctl.full'],
    [['Esc'], 'ctl.menu'],
  ]],
];

function controlsGrid() {
  return h('div.ctl', CONTROLS.map(([title, rows]) => h('section.ctl-group',
    h('h3.ctl-title', t(title)),
    h('dl.ctl-list', rows.map(([keys, what]) => [
      h('dt', keys.map((k, i) => [i ? h('span.ctl-or', '/') : null, key(keyName(k))])),
      h('dd', t(what)),
    ])))));
}

export function createHelp() {
  const el = h('div.help', { role: 'dialog', hidden: true });
  live(() => {
    el.setAttribute('aria-label', t('ctl.title'));
    el.replaceChildren(h('div.help-inner',
      h('header.help-head', h('h2.help-title', t('ctl.title')), h('div.help-close', key('H'), ` ${t('help.or')} `, key('Esc'), ` ${t('help.close')}`)),
      controlsGrid(),
      h('ol.help-how',
        h('li', h('b', '01'), h('span', t('help.1'))),
        h('li', h('b', '02'), h('span', t('help.2'))),
        h('li', h('b', '03'), h('span', t('help.3')))),
      h('footer.help-foot', `© swisstopo · © OpenStreetMap contributors · Overture Maps Foundation. ${t('help.credits')}`)));
  });
  let open = false;
  return {
    el,
    get open() { return open; },
    set(v) { open = !!v; el.hidden = !open; },
    toggle() { this.set(!open); },
  };
}

export function createPauseMenu(ctx, { getDocks, getStories, onTeleport, onListen, onNew, stats }) {
  const items = [
    { id: 'resume', label: tr('menu.resume') },
    { id: 'stories', label: tr('stories') },
    { id: 'noelie', label: 'Noélie' },
    { id: 'controls', label: tr('ctl.title') },
    { id: 'quality', label: tr('menu.quality') },
    { id: 'teleport', label: tr('menu.docks') },
    { id: 'new', label: tr('menu.new') },
    { id: 'credits', label: tr('menu.credits') },
  ];
  const nav = h('nav.pm-nav');
  const buttons = new Map();
  items.forEach((it, i) => {
    const b = h('button.pm-item', { type: 'button', 'data-menu': it.id, onclick: () => select(it.id) },
      h('span.pm-num', String(i + 1).padStart(2, '0')), h('span.pm-label', it.label));
    buttons.set(it.id, b);
    nav.appendChild(b);
  });
  const foot = h('div.pm-foot'), languages = langSwitch();
  const side = h('aside.pm-side',
    h('div.pm-eyebrow', tr('menu.paused')),
    h('h2.pm-title', ctx.config?.title || 'Lausanne Ride'),
    nav, languages.el, foot);
  const panel = h('section.pm-panel', { hidden: true });
  const el = h('div.pm', { role: 'dialog', hidden: true }, h('div.pm-dim'), side, panel);
  live(() => el.setAttribute('aria-label', t('ctl.menu')));
  let current = null;
  function paintFoot() {
    const s = stats();
    foot.replaceChildren(...(s ? [h('div.pm-stats', s)] : []), h('div.pm-keys', key('Esc'), ` ${t('menu.resume')}`)); // a null would be written out
  }
  onLang(() => { paintFoot(); if (current) { const id = current; current = null; select(id); } });

  function resume() { if (ctx.state === 'paused') ctx.setState('ride'); }

  function select(id) {
    if (id === 'resume') { resume(); return; }
    current = current === id ? null : id;
    for (const [k, b] of buttons) b.classList.toggle('is-active', k === current);
    panel.replaceChildren();
    panel.hidden = !current;
    if (!current) return;
    if (id === 'controls') panel.append(h('h3.pm-ptitle', t('ctl.title')), controlsGrid());
    if (id === 'stories') panel.append(...storiesPanel());
    if (id === 'noelie') panel.append(...noeliePanel());
    if (id === 'quality') panel.append(...qualityPanel());
    if (id === 'teleport') panel.append(...stationsPanel());
    if (id === 'new') panel.append(...newPanel());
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
    const { quality } = ctx;
    const warming = h('p.q-note', { role: 'status' }), [start, end] = t('q.lightest').split('{code}');
    const wait = (done) => { // every material gets another shader: the picture stands still for a moment
      if (!done) return;
      warming.textContent = progressLabel('warmup');
      done.then(() => { warming.textContent = ''; });
    };
    return [
      h('h3.pm-ptitle', t('menu.quality')),
      seg(t('q.shadows'), t('q.shadows.note'), [[true, t('on')], [false, t('off')]],
        () => !!quality.shadows, (v) => { if (v !== !!quality.shadows) wait(setShadows(ctx, v)); }),
      seg(t('q.res'), t('q.res.note'), [['full', t('q.sharp')], ['fast', t('q.fast')]],
        () => (quality.pixelRatio >= Math.min(2, window.devicePixelRatio || 1) && quality.preset !== 'low' && !quality.fastRes ? 'full' : 'fast'),
        (v) => wait(setFast(ctx, v === 'fast'))),
      warming,
      h('p.q-note', `${t(quality.preset === 'low' ? 'q.low' : 'q.high')} ${start}`, h('code', '?q=low'), end),
    ];
  }

  // ---------------------------------------------------------------- the stories
  function storiesPanel() {
    const { landmarks, discovered } = getStories();
    const { found, open } = storyList(landmarks, discovered, ctx.player?.state ?? { x: 0, z: 0 });
    const words = listWords({ found, open }, ctx.layers.noelie);
    const told = found.map((l) => h('li', canListen(ctx.layers.noelie, l.id)
      ? h('button.tp-item.sl-item', { type: 'button', 'data-story': l.id, onclick: () => onListen(l) }, h('i.mm-lg-lm.is-found'), h('span.sl-name', l.name), h('span.sl-listen', t('st.listen')))
      : h('div.tp-item.sl-item', h('i.mm-lg-lm.is-found'), h('span.sl-name', l.name))));
    const rest = open.map(({ landmark: l, distance, direction }) => h('li',
      h('div.tp-item.sl-item', h('i.mm-lg-lm'), h('span.sl-name', l.name), h('span.tp-meta', `${formatDistance(distance)} ${direction}`))));
    return [
      h('h3.pm-ptitle', t('stories')),
      h('p.pm-lead', words.lead),
      told.length ? [h('h4.cr-h', words.found), h('ul.tp-list.sl-found', told)] : null,
      rest.length ? [h('h4.cr-h', t('st.open')), h('ul.tp-list.sl-open', rest)] : null,
    ].flat().filter(Boolean);
  }

  // ---------------------------------------------------------------- the guide on the radio
  function noeliePanel() {
    const n = ctx.layers.noelie;
    return [
      h('h3.pm-ptitle', 'Noélie'),
      h('p.pm-lead', t('her.lead')),
      seg(t('her.voice'), null, [[true, t('on')], [false, t('off')]], () => n.settings.voice, (voice) => n.set({ voice })),
      seg(t('her.subtitles'), null, [[true, t('on')], [false, t('off')]], () => n.settings.subtitles, (subtitles) => n.set({ subtitles })),
    ];
  }

  // ---------------------------------------------------------------- the stations: start again from the discovered ones
  function stationsPanel() {
    const { found, open } = stationList(getDocks(), ctx.player?.state ?? { x: 0, z: 0 });
    const name = (d) => h('span.sl-name', d.name || d.id);
    return [
      h('h3.pm-ptitle', t('menu.docks')),
      h('p.pm-lead', t(open.length ? 'docks.lead' : 'docks.all')),
      h('h4.cr-h', t('docks.open')),
      h('ul.tp-list.sl-found', found.map((o) => h('li', h('button.tp-item.sl-item', { type: 'button', 'data-dock': o.dock.id, onclick: () => onTeleport(o.dock) }, h('i.mm-lg-dock.is-found'), name(o.dock), h('span.sl-listen', t('docks.go')))))),
      open.length ? [h('h4.cr-h', t('st.open')), h('ul.tp-list.sl-open', open.map((o) => h('li', h('div.tp-item.sl-item', h('i.mm-lg-dock'), name(o.dock), h('span.tp-meta', `${formatDistance(o.distance)} ${o.direction}`)))))] : null,
    ].flat().filter(Boolean);
  }

  // ---------------------------------------------------------------- a new ride
  function newPanel() {
    return [
      h('h3.pm-ptitle', t('menu.new')),
      h('p.pm-lead', t('new.lead', { n: getStories().landmarks.length })),
      h('button.pm-go', { type: 'button', onclick: onNew }, t('new.go')),
    ];
  }

  // ---------------------------------------------------------------- credits
  function creditsPanel() {
    const sources = h('div.cr-sources', h('p.cr-wait', t('cr.wait')));
    collectSources(ctx).then((list) => {
      sources.replaceChildren();
      if (!list.length) return;
      sources.append(h('h4.cr-h', t('cr.layers')),
        h('dl.cr-layers', list.map(({ layer, lines }) => [h('dt', progressLabel(layer)), h('dd', lines.map((l) => h('div', l)))])));
    });
    return [
      h('h3.pm-ptitle', t('menu.credits')),
      h('p.pm-lead', t('cr.lead')),
      h('ul.cr-attr', ATTRIBUTION.map((a) => h('li', h('b', a.who ?? t(`cr.${a.id}.who`)), h('span', t(`cr.${a.id}`)), h('a', { href: a.url, target: '_blank', rel: 'noopener' }, a.url.replace(/^https?:\/\/(www\.)?/, ''))))),
      sources,
      h('p.cr-small', t('cr.small')),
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
        paintFoot();
        buttons.get('teleport').hidden = !getDocks().length;
        buttons.get('stories').hidden = !getStories().landmarks.length;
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
  otherShaders(scene);
  ctx.events.emit('quality', { ...quality });
  return ctx.relink?.();
}
function otherShaders(scene) {
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; });
}

/**
 * Fast: two thirds of the picture's side, laid over the pictures before (render/temporal.js). The low preset, and a graphics chip without the
 * post chain, get a smaller picture instead. main.js sets the size (its pixel budget) on 'quality'. → a promise while the shaders change
 */
export function setFast(ctx, on) {
  const { scene, quality, post } = ctx, ratio = window.devicePixelRatio || 1;
  const laid = quality.preset !== 'low' && post?.enabled, other = laid && post.setSmall(on);
  quality.fastRes = !!on;
  quality.pixelRatio = on && !laid ? Math.max(0.75, Math.min(1, ratio * 0.75)) : Math.min(ratio, 2);
  if (other) otherShaders(scene);
  ctx.events.emit('quality', { ...quality });
  return other ? ctx.relink?.() : undefined;
}
