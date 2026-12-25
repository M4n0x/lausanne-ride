// What a report looks like (reports/notes/<id>/report.json). Pure JS: used by the game, tools/explore-server.mjs and tools/notes.mjs.

export const KINDS = [
  ['road-width', 'Road width'], ['marking', 'Marking'], ['pavement', 'Pavement'], ['ground', 'Ground'], ['wall', 'Wall'], ['building', 'Building'],
  ['sign', 'Sign'], ['bridge', 'Bridge'], ['metro', 'Metro'], ['trees', 'Trees'], ['traffic', 'People and traffic'], ['speed', 'Speed'], ['other', 'Other'],
];
export const KIND_IDS = KINDS.map(([id]) => id);
export const kindLabel = (id) => KINDS.find(([k]) => k === id)?.[1] ?? '';

export const STATUSES = ['open', 'working', 'check', 'done', 'declined']; // check: fixed, the user should look
export const USER_STATUSES = ['open', 'done'];                            // what the user may set in the game; the rest is for tools/notes.mjs
export const STATUS_LABEL = { open: 'Open', working: 'Being fixed', check: 'To check', done: 'Done', declined: 'Not changed' };
export const IMAGES = ['view.jpg', 'drawn.jpg'];
export const MAX = { text: 4000, image: 4 * 1024 * 1024, width: 1600 };

export const folderName = (id) => String(id).padStart(4, '0');
/** '12' or 12 → 12; anything that is not a plain number: null. */
export function parseId(v) {
  const s = String(v);
  return /^\d{1,6}$/.test(s) && Number(s) > 0 ? Number(s) : null;
}

const bad = (msg) => { throw Object.assign(new Error(msg), { status: 400 }); };
const round = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
export function cleanText(v, max = MAX.text) {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') bad('text must be a string');
  if (v.length > max) bad(`text is longer than ${max} characters`);
  // eslint-disable-next-line no-control-regex
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
}
export function cleanKind(v) {
  if (v === undefined || v === null || v === '') return '';
  if (!KIND_IDS.includes(v)) bad(`unknown kind; one of ${KIND_IDS.join(', ')}`);
  return v;
}
function numbers(v, n, what) {
  if (!Array.isArray(v) || v.length !== n || v.some((x) => typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 1e6)) bad(`${what} must be ${n} numbers`);
  return v.map((x) => round(x));
}
/** What was hit: small, plain values, two levels deep. */
function cleanHit(v, depth = 0) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out = {};
  for (const [k, x] of Object.entries(v).slice(0, 30)) {
    if (!/^[A-Za-z][A-Za-z0-9]{0,23}$/.test(k)) continue;
    if (typeof x === 'number' && Number.isFinite(x)) out[k] = round(x, 2);
    else if (typeof x === 'boolean') out[k] = x;
    else if (typeof x === 'string') out[k] = cleanText(x.slice(0, 200));
    else if (x && typeof x === 'object' && !Array.isArray(x) && depth < 2) out[k] = cleanHit(x, depth + 1);
  }
  return out;
}
export const cleanAuthor = (v) => (typeof v === 'string' && /^[a-z0-9][a-z0-9 ._-]{0,30}$/i.test(v) ? v : bad('author: letters, digits, . _ - (at most 31)'));

/** A new report from what the game (or notes.mjs add) sends; throws an error with status 400 when it is not one. */
export function newReport(input, { id, now = new Date(), author = 'user', build = '' }) {
  if (!input || typeof input !== 'object') bad('no report');
  const created = now.toISOString().replace(/\.\d+Z$/, 'Z');
  const r = {
    id, status: 'open', author, created, build: String(input.build || build || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 40),
    kind: cleanKind(input.kind), text: cleanText(input.text),
    at: numbers(input.at, 3, 'at'), cam: numbers(input.cam, 6, 'cam'),
  };
  if (input.fov !== undefined) r.fov = Math.min(150, Math.max(5, numbers([input.fov], 1, 'fov')[0]));
  if (input.mark !== undefined) r.mark = numbers(input.mark, 2, 'mark'); // the point in the picture, 0..1 from the top left
  r.hit = cleanHit(input.hit);
  r.images = [];
  r.log = [{ at: created, by: author, status: 'open', text: '' }];
  return r;
}

/** Change a report in place. patch: { status, remark, text, kind }; `by` 'user' may only open and close. */
export function applyPatch(r, patch, { by = 'user', now = new Date() } = {}) {
  if (!patch || typeof patch !== 'object') bad('no change');
  const { status } = patch, remark = cleanText(patch.remark);
  if (status !== undefined) {
    if (!STATUSES.includes(status)) bad(`unknown status; one of ${STATUSES.join(', ')}`);
    if (by === 'user' && !USER_STATUSES.includes(status)) bad(`the game sets only ${USER_STATUSES.join(' and ')}`);
    if (status === 'declined' && !remark) bad('declined needs a reason');
  }
  const text = patch.text !== undefined ? cleanText(patch.text) : r.text, kind = patch.kind !== undefined ? cleanKind(patch.kind) : r.kind;
  r.text = text; r.kind = kind;
  if (status !== undefined || remark) {
    r.status = status ?? r.status;
    r.log.push({ at: now.toISOString().replace(/\.\d+Z$/, 'Z'), by, status: r.status, text: remark });
  }
  return r;
}

/** The last thing somebody said about it. */
export const lastWord = (r) => [...(r.log ?? [])].reverse().find((l) => l.text) ?? null;
/** Where it is, in words. */
export const placeOf = (r) => r.hit?.street || r.hit?.place || `${Math.round(r.at?.[0] ?? 0)}, ${Math.round(r.at?.[2] ?? 0)}`;
