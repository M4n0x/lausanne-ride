// FR DE EN: the language of the whole game, on the loading screen and in the pause menu.
import { h, live } from './dom.js';
import { LANGUAGES, lang, setLang, t } from '../lang/index.js';

export function langSwitch() {
  const buttons = LANGUAGES.map(([id, name]) => h('button', { type: 'button', lang: id, title: name, 'aria-label': name, 'data-lang': id, onclick: () => setLang(id) }, id.toUpperCase()));
  const el = h('div.lang', { role: 'group' }, buttons);
  const off = live(() => {
    el.setAttribute('aria-label', t('lang'));
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.lang === lang()));
  });
  return { el, dispose: off };
}
