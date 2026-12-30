// The page for phones: a picture of the game, and the link to take along to a computer. No part of the game is loaded for it (src/start.js).
// The link goes out through the phone's own share sheet (mail, notes, a chat with oneself, AirDrop); where there is none, it is copied.
import './base.css';
import './phone.css';
import { h, live, tr } from './dom.js';
import { langSwitch } from './lang-switch.js';
import { t } from '../lang/index.js';

export function showPhonePage({ play }) {
  const url = document.querySelector('link[rel=canonical]')?.href ?? location.origin + location.pathname; // without what may stand behind it here
  const nav = navigator;
  const languages = langSwitch();
  const picture = h('img.ph-img', { src: './phone.webp', width: 1080, height: 1080 });
  const address = h('span.ph-url', url.replace(/^https?:\/\/|\/$/g, '')); // as one types it
  const said = h('span', { 'aria-live': 'polite' });
  let copied = false, timer = 0;

  async function copy() {
    try { await nav.clipboard.writeText(url); } catch { getSelection()?.selectAllChildren(address); return; } // not allowed here: marked, to copy by hand
    copied = true; words();
    clearTimeout(timer); timer = setTimeout(() => { copied = false; words(); }, 2500);
  }
  async function send() {
    try { await nav.share({ title: 'Lausanne Ride', url }); } catch (err) { if (err?.name !== 'AbortError') await copy(); } // AbortError: they closed the sheet
  }
  const canShare = typeof nav.share === 'function';
  const copyButton = h(canShare ? 'button.ph-second' : 'button.ph-first', { type: 'button', onclick: copy }, said);

  const el = h('main.ui-root.ph', null,
    h('div.ph-picture', picture,
      h('header.ph-head', h('span.ph-sub', 'Ça monte'), languages.el),
      h('h1.ph-title', 'Lausanne Ride')),
    h('div.ph-paper',
      h('h2', tr('phone.title')),
      h('p', tr('phone.text')),
      h('div.ph-buttons', canShare && h('button.ph-first', { type: 'button', onclick: send }, tr('phone.send')), copyButton),
      h('p.ph-type', tr('phone.type'), ' ', address),
      h('p.ph-try', h('button', { type: 'button', onclick: leave }, tr('phone.try')), h('span', tr('phone.try.note'))),
      h('footer.ph-attrib', '© swisstopo · © OpenStreetMap contributors')));

  function words() { said.textContent = t(copied ? 'phone.copied' : 'phone.copy'); }
  const stop = live(() => { words(); picture.alt = t('phone.alt'); });
  function leave() { stop(); languages.dispose(); clearTimeout(timer); el.remove(); play(); }

  document.body.appendChild(el);
  return el;
}
