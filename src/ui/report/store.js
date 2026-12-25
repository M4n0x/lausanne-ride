// Where reports live: on disk through tools/explore-server.mjs (/__reports), or in this browser where that is missing (the public site).
import { IMAGES, applyPatch, folderName, newReport } from './format.js';

const API = '/__reports', POLL = 4000; // ms: a change made on disk shows within five seconds

const base64 = (blob) => new Promise((resolve, reject) => {
  const f = new FileReader();
  f.onload = () => resolve(String(f.result).split(',')[1]);
  f.onerror = () => reject(f.error);
  f.readAsDataURL(blob);
});

async function call(method, path = '', data) {
  let res;
  try {
    res = await fetch(API + path, { method, cache: 'no-store', ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
  } catch { throw new Error('The report server does not answer. Start it again with: npm run explore'); }
  const json = /json/.test(res.headers.get('content-type') || '') ? await res.json() : null;
  if (!json) throw Object.assign(new Error('No report server here'), { missing: true });
  if (!res.ok) throw new Error(json.error || `Error ${res.status}`);
  return json;
}

function diskStore() {
  return {
    disk: true,
    load: () => call('GET'),
    create: async (report, blobs) => call('POST', '', { ...report, images: Object.fromEntries(await Promise.all(Object.entries(blobs).map(async ([k, b]) => [k, await base64(b)]))) }),
    change: (id, patch) => call('PATCH', `/${id}`, patch),
    remove: (id) => call('DELETE', `/${id}`),
    restore: (id) => call('POST', `/${id}/restore`, {}),
    imageUrl: async (id, name) => `${API}/${id}/${name}`,
  };
}

/** The same in IndexedDB: records { id, report, images: { name: Blob }, gone }. */
async function browserStore() {
  const db = await new Promise((resolve, reject) => {
    const q = indexedDB.open('ca-monte-reports', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('reports', { keyPath: 'id' });
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
  });
  const run = (mode, fn) => new Promise((resolve, reject) => {
    const t = db.transaction('reports', mode), q = fn(t.objectStore('reports'));
    t.oncomplete = () => resolve(q.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
  const all = () => run('readonly', (s) => s.getAll()), get = (id) => run('readonly', (s) => s.get(id)), put = (v) => run('readwrite', (s) => s.put(v));
  const urls = new Map();
  return {
    disk: false,
    load: async () => ({ build: '', reports: (await all()).filter((v) => !v.gone).map((v) => v.report) }),
    async create(input, images) {
      const id = Math.max(0, ...(await all()).map((v) => v.id)) + 1, report = newReport(input, { id });
      report.images = IMAGES.filter((n) => images[n]);
      await put({ id, report, images });
      return report;
    },
    async change(id, patch) { const v = await get(id); applyPatch(v.report, patch); await put(v); return v.report; },
    async remove(id) { const v = await get(id); await put({ ...v, gone: true }); return v.report; },
    async restore(id) { const v = await get(id); await put({ ...v, gone: false }); return v.report; },
    async imageUrl(id, name) {
      const k = `${id}/${name}`;
      if (!urls.has(k)) { const b = (await get(id))?.images[name]; if (b) urls.set(k, URL.createObjectURL(b)); }
      return urls.get(k) ?? '';
    },
    /** Every report in the folders tools/notes.mjs reads, as one zip. */
    async download() {
      const { zipSync, strToU8 } = await import('fflate'), files = {};
      for (const v of await all()) {
        if (v.gone) continue;
        files[`notes/${folderName(v.id)}/report.json`] = strToU8(JSON.stringify(v.report, null, 2) + '\n');
        for (const [n, b] of Object.entries(v.images)) files[`notes/${folderName(v.id)}/${n}`] = [new Uint8Array(await b.arrayBuffer()), { level: 0 }];
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([zipSync(files)], { type: 'application/zip' }));
      a.download = 'ca-monte-reports.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    },
  };
}

/** → { reports, build, disk, error, on(fn), refresh(), create, change, remove, restore, imageUrl, download? } */
export async function openReports() {
  let store = diskStore(), first = null;
  try { first = await call('GET'); } catch (e) { if (e.missing || location.hostname !== '127.0.0.1') store = await browserStore(); }
  const listeners = new Set();
  let seen = '';
  const api = {
    reports: [], build: first?.build ?? '', newest: first?.build ?? '', disk: store.disk, error: '',
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async refresh(data) {
      try {
        data ??= await store.load();
        const text = JSON.stringify(data);
        const back = api.error !== '';
        api.error = '';
        if (text === seen && !back) return;
        seen = text;
        api.reports = data.reports;
        api.build ||= data.build;
        api.newest = data.build;
      } catch (e) {
        if (api.error === e.message) return;
        api.error = e.message;
      }
      for (const fn of listeners) fn(api);
    },
    imageUrl: store.imageUrl,
    download: store.download,
  };
  for (const name of ['create', 'change', 'remove', 'restore']) api[name] = async (...a) => { const r = await store[name](...a); await api.refresh(); return r; };
  await api.refresh(first);
  if (store.disk) {
    setInterval(() => { if (!document.hidden) api.refresh(); }, POLL);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) api.refresh(); });
  }
  return api;
}
