// The list of reports: to check, open, done. Go there, edit, delete with undo; what an agent has fixed: "Fixed" or "Still wrong".
import { h, key } from '../dom.js';
import { KINDS, STATUS_LABEL, kindLabel, lastWord, placeOf } from './format.js';

const GROUPS = [['To check', ['check']], ['Open', ['open', 'working']], ['Done', ['done', 'declined']]];

export function createList({ store, goThere, toast, changed }) {
  const body = h('div.rp-items'), count = h('span', ''), foot = h('footer');
  const el = h('aside.rp-list', { 'aria-label': 'Reports', hidden: true }, h('header', h('h2', 'Reports'), count, h('span.rp-close', key('L'))), body, foot);
  let open = false, picked = 0, editing = 0, doneOpen = false, removed = null, removedTimer = 0;
  const drafts = new Map(); // what is being typed survives a refresh of the list

  const act = async (fn) => { try { await fn(); } catch (e) { toast(`Not saved. ${e.message}`, 5000); } };
  const button = (label, onclick, cls = '') => h(`button${cls}`, { type: 'button', onclick: (e) => { e.stopPropagation(); e.currentTarget.blur(); onclick(); } }, label);
  const field = (id, name, value, attrs) => {
    const k = `${id}:${name}`, t = h('textarea', { rows: 2, ...attrs, oninput: () => drafts.set(k, t.value) });
    t.value = drafts.get(k) ?? value;
    t.dataset.field = k;
    return t;
  };
  const forget = (id) => { for (const k of [...drafts.keys()]) if (k.startsWith(`${id}:`)) drafts.delete(k); };

  function item(r) {
    const word = lastWord(r), on = picked === r.id, img = h('img', { alt: '', loading: 'lazy' });
    store.imageUrl(r.id, r.images.includes('drawn.jpg') ? 'drawn.jpg' : 'view.jpg').then((u) => { if (u && r.images.length) img.src = u; else img.remove(); });
    const li = h(`article.rp-item${on ? '.is-on' : ''}`, { dataset: { id: r.id, status: r.status }, onclick: () => { if (picked !== r.id) { picked = r.id; editing = 0; render(); } } },
      h('div.rp-head', h('b.rp-no', String(r.id)), h('div', h('div.rp-place', placeOf(r)), h('div.rp-meta', [STATUS_LABEL[r.status], kindLabel(r.kind), r.author !== 'user' && `by ${r.author}`].filter(Boolean).join(' · ')))));
    if (editing === r.id) {
      const text = field(r.id, 'text', r.text, { 'aria-label': 'Note' });
      const kind = h('select', { 'aria-label': 'Kind', onchange: () => drafts.set(`${r.id}:kind`, kind.value) }, h('option', { value: '' }, 'No kind'), KINDS.map(([id, label]) => h('option', { value: id }, label)));
      kind.value = drafts.get(`${r.id}:kind`) ?? r.kind;
      const save = () => act(async () => { await store.change(r.id, { text: text.value, kind: kind.value }); editing = 0; forget(r.id); render(); });
      li.append(h('div.rp-edit', { dataset: { enter: '1' } }, text, kind, h('div.rp-acts', button('Save', save, '.rp-main'), button('Cancel', () => { editing = 0; forget(r.id); render(); }))));
      li.save = save;
    } else {
      if (r.text) li.append(h('p.rp-text', r.text));
      if (word) li.append(h('p.rp-word', h('b', word.by === 'user' ? 'You: ' : 'Answer: '), word.text));
      if (on && r.images.length) li.append(img);
      if (r.status === 'check') {
        const remark = field(r.id, 'remark', '', { rows: 1, placeholder: 'Remark (optional)', 'aria-label': 'Remark' });
        const say = (status) => act(async () => { await store.change(r.id, { status, remark: remark.value }); forget(r.id); });
        li.append(remark, h('div.rp-acts', button('Fixed', () => say('done'), '.rp-main'), button('Still wrong', () => say('open')), button('Go there', () => goThere(r))));
      }
      if (on || r.status === 'check') {
        li.append(h('div.rp-acts', r.status !== 'check' && button('Go there', () => goThere(r), '.rp-main'), button('Edit', () => { picked = editing = r.id; render(); body.querySelector('.rp-edit textarea')?.focus(); }),
          r.status === 'done' || r.status === 'declined' ? button('Open again', () => act(() => store.change(r.id, { status: 'open' }))) : null, button('Delete', () => remove(r))));
      }
    }
    return li;
  }
  const remove = (r) => act(async () => {
    await store.remove(r.id);
    removed = r.id;
    clearTimeout(removedTimer);
    removedTimer = setTimeout(() => { removed = null; render(); }, 20000);
    render();
  });

  function render() {
    const { reports } = store, n = (s) => reports.filter((r) => s.includes(r.status)).length;
    count.textContent = `${n(['open', 'working'])} open, ${n(['check'])} to check`;
    if (open) {
      const active = document.activeElement?.dataset?.field, sel = active && [document.activeElement.selectionStart, document.activeElement.selectionEnd], top = body.scrollTop;
      body.replaceChildren(...GROUPS.flatMap(([title, states]) => {
        const rs = reports.filter((r) => states.includes(r.status)).sort((a, b) => b.id - a.id), folds = title === 'Done', hide = folds && !doneOpen;
        if (!rs.length) return [];
        return [h('h3', folds ? button(`${title} (${rs.length}) ${hide ? '▸' : '▾'}`, () => { doneOpen = !doneOpen; render(); changed(); }) : `${title} (${rs.length})`), ...(hide ? [] : rs.map(item))];
      }));
      if (!reports.length) body.append(h('p.rp-empty', 'Nothing reported yet. Press ', key('P'), ' where something looks wrong.'));
      body.scrollTop = top;
      const again = active && [...body.querySelectorAll('textarea')].find((t) => t.dataset.field === active);
      if (again) { again.focus({ preventScroll: true }); again.setSelectionRange(...sel); }
      foot.replaceChildren(...[
        removed && h('div.rp-undone', `Report ${removed} deleted.`, button('Undo', () => { const id = removed; removed = null; act(() => store.restore(id)); })),
        store.error && h('p.rp-error', store.error),
        !store.disk && h('p', 'Reports stay in this browser.'),
        !store.disk && reports.length && button('Download all reports', () => act(() => store.download()), '.rp-main'),
      ].filter(Boolean));
    }
    changed();
  }
  store.on(render);
  return {
    el, render,
    get open() { return open; },
    get withDone() { return open && doneOpen; },
    set(v) { open = v; el.hidden = !v; if (!v) editing = 0; if (el.contains(document.activeElement)) document.activeElement.blur(); render(); },
    pick(id) {
      picked = id; editing = 0;
      if (['done', 'declined'].includes(store.reports.find((r) => r.id === id)?.status)) doneOpen = true;
      this.set(true);
      body.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
    },
    /** Keys while a field of the list has the focus. */
    onKey(e) {
      if (e.code === 'Escape') { e.preventDefault(); if (editing) { forget(editing); editing = 0; } document.activeElement.blur(); render(); } else if (e.code === 'Enter' && !e.shiftKey && !e.isComposing && e.target.closest?.('[data-enter]')) { e.preventDefault(); e.target.closest('.rp-item').save?.(); }
    },
  };
}
