// What one reads while taking the m2: the hint at the entrance, the line with its stops and the keys. Browser only.
import './ride.css';
import { h, key, keyName, setText, toggle } from '../../../ui/dom.js';
import { t, onLang } from '../../../lang/index.js';
import { STATIONS, BEYOND } from './stations-plan.js';

const nameOf = (i) => STATIONS[i].short ?? STATIONS[i].name;

export function createPanel() {
  const hintText = h('span', ''), hint = h('div.mr-hint', key('U'), h('span.mr-m2', 'm2'), hintText);
  const dir = h('b', ''), when = h('span.mr-when', ''), note = h('div.mr-note', { 'aria-live': 'polite' });
  const stops = STATIONS.map((_, i) => h('div.mr-stop', h('i'), h('span', nameOf(i)))), beyond = h('div.mr-stop.mr-beyond', h('i'), h('span', `… ${BEYOND.at(-1)}`));
  const mk = (caps) => { const text = h('span', ''), el = h('span.mr-k', caps, text); return { el, text }; };
  const K = { u: mk([key('U')]), lr: mk([key('←'), key('→')]), space: mk([key(keyName('Space'))]), c: mk([key('C')]), r: mk([key('R')]) };
  const panel = h('div.mr-panel', h('div.mr-head', h('span.mr-m2', 'm2'), dir, when), h('div.mr-line', stops, beyond), note, h('div.mr-keys', Object.values(K).map((k) => k.el)));
  const dark = h('div.mr-dark'), root = h('div.ui-root.mr', dark, hint, panel);
  document.body.appendChild(root);
  let at = null, shown = null;
  const say = (k, text, on = true) => { setText(k.text, text); toggle(k.el, 'is-off', !on); };
  const off = onLang(() => { if (at !== null) hintText.textContent = t('metro.take', { name: nameOf(at) }); K.space.el.firstChild.textContent = keyName('Space'); });
  return {
    /** i: the station one stands at, or null */
    hint(i) { if (i === at) return; at = i; if (i !== null) hintText.textContent = t('metro.take', { name: nameOf(i) }); toggle(hint, 'is-in', i !== null); },
    dark(v) { if (v !== shown) { shown = v; dark.style.opacity = v; } },
    show(on) { toggle(panel, 'is-in', on); },
    draw(j) {
      const riding = j.phase === 'ride' || j.phase === 'board', here = j.next;
      setText(dir, t('metro.towards', { name: j.k ? nameOf(0) : BEYOND.at(-1) }));
      setText(when, !riding ? (j.standing ? t('metro.here') : j.wait < 90 ? t('metro.in', { s: Math.max(1, Math.round(j.wait)) }) : '') : j.standing ? nameOf(here) : t('metro.next', { name: nameOf(here) }));
      stops.forEach((el, i) => { toggle(el, 'is-at', i === (riding ? here : j.at)); toggle(el, 'is-to', i === j.to); toggle(el, 'is-past', j.k ? i > here : i < here); });
      setText(note, j.to === STATIONS.length - 1 ? t('metro.edge') : '');
      const open = j.standing && j.door > 0.8 && here !== j.at;
      say(K.u, !riding ? t('metro.board') : open ? t('metro.off') : t('metro.offnext'), !riding ? j.canBoard : open || (here !== j.to && !(j.standing && here === j.at)));
      say(K.lr, t('metro.choose', { name: nameOf(j.to) })); say(K.space, t('metro.leap'), j.canLeap); say(K.c, t('metro.view')); say(K.r, t('metro.back'));
      for (const [k, on] of [[K.space, riding], [K.c, riding], [K.r, !riding]]) { k.el.hidden = !on; k.el.style.display = on ? '' : 'none'; }
    },
    dispose() { off(); root.remove(); },
  };
}
