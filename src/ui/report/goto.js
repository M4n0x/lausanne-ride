// Go to: type a part of a street or place name, arrows choose, Enter goes there.
import { h } from '../dom.js';
import { findPlaces } from './places.js';

export function createGoto({ places, go, closed }) {
  const input = h('input.rp-find', { type: 'text', placeholder: 'Street, address, square, stop, landmark', 'aria-label': 'Go to', autocomplete: 'off', spellcheck: 'false' });
  const list = h('ol.rp-found'), el = h('div.rp-goto', { hidden: true }, h('label.rp-golabel', 'Go to', input), list);
  let open = false, found = [], at = 0;
  function show() {
    list.replaceChildren(...(found.length ? found.map((p, i) => h('li', h('button', { type: 'button', class: i === at ? 'is-on' : '', onclick: () => take(p) }, h('span', p.name), h('small', p.what))))
      : input.value.trim() ? [h('li.rp-none', 'Nothing with that name on the map')] : []));
  }
  function take(p) { close(); go(p); }
  function close() { if (!open) return; open = false; el.hidden = true; input.blur(); closed(); }
  input.addEventListener('input', () => { found = findPlaces(places(), input.value); at = 0; show(); });
  return {
    el, close,
    get open() { return open; },
    start() { open = true; el.hidden = false; input.value = ''; found = []; at = 0; show(); input.focus(); },
    onKey(e) {
      if (e.code === 'Escape') { e.preventDefault(); close(); } else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (found[at]) take(found[at]); } else if ((e.code === 'ArrowDown' || e.code === 'ArrowUp') && found.length) {
        e.preventDefault();
        at = (at + (e.code === 'ArrowDown' ? 1 : found.length - 1)) % found.length;
        show();
      }
    },
  };
}
