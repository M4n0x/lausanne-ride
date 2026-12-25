#!/usr/bin/env node
// What was reported in the game (npm run explore), for agents. One line per report.
//
//   node tools/notes.mjs list [--status open,check] [--near x,z,r] [--kind wall]
//   node tools/notes.mjs show 12
//   node tools/notes.mjs set 12 working|check|declined|open|done "what was done" [--by name]
//   node tools/notes.mjs add --by name --cam x,y,z,tx,ty,tz --text "what is wrong" [--kind wall] [--at x,y,z] [--view a.jpg] [--drawn b.jpg]
//
// Folder: --notes <dir>, else NOTES_DIR, else reports/notes of this copy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from './notes-store.mjs';
import { STATUSES, cleanAuthor, folderName, lastWord, placeOf } from '../src/ui/report/format.js';

const args = process.argv.slice(2), opt = {}, rest = [];
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i]; else rest.push(args[i]);
const [cmd = 'list', id, status, ...words] = rest;
const store = openStore(opt.notes || process.env.NOTES_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../reports/notes'));
const nums = (v, n, what) => { const a = String(v ?? '').split(',').map(Number); if (a.length !== n || !a.every(Number.isFinite)) throw new Error(`${what}: ${n} numbers with commas`); return a; };
const hitText = (h = {}) => Object.entries(h).map(([k, v]) => `${k}=${v && typeof v === 'object' ? JSON.stringify(v) : v}`).join(' ');
const line = (r) => `#${r.id} ${r.status}${r.kind ? ` [${r.kind}]` : ''} ${placeOf(r)} (${r.at.map((v) => v.toFixed(1)).join(', ')}) ${JSON.stringify(r.text)}${r.author === 'user' ? '' : ` by ${r.author}`}${lastWord(r) ? ` | ${lastWord(r).by}: ${lastWord(r).text}` : ''}`;

try {
  if (cmd === 'list') {
    const want = opt.status?.split(',');
    if (want?.some((s) => !STATUSES.includes(s))) throw new Error(`status: ${STATUSES.join(', ')}`);
    const near = opt.near ? nums(opt.near, 3, '--near x,z,r') : null;
    const list = store.list().filter((r) => (!want || want.includes(r.status)) && (!opt.kind || r.kind === opt.kind) && (!near || Math.hypot(r.at[0] - near[0], r.at[2] - near[1]) <= near[2]));
    console.log(list.length ? list.map(line).join('\n') : 'nothing');
  } else if (cmd === 'show') {
    const r = store.get(id);
    console.log([line(r), `created ${r.created} build ${r.build || '?'}`, `cam ${r.cam.join(',')}${r.fov ? ` fov ${r.fov}` : ''}`, `hit ${hitText(r.hit)}`,
      ...r.images.map((n) => path.join(store.dir, folderName(r.id), n)), ...r.log.map((l) => `${l.at} ${l.by}: ${l.status}${l.text ? ` "${l.text}"` : ''}`)].join('\n'));
  } else if (cmd === 'set') {
    if (!STATUSES.includes(status)) throw new Error(`status: ${STATUSES.join(', ')}`);
    console.log(line(store.change(id, { status, remark: words.join(' ') }, { by: cleanAuthor(opt.by ?? 'agent') })));
  } else if (cmd === 'add') {
    const cam = nums(opt.cam, 6, '--cam'), images = {};
    if (opt.view) images['view.jpg'] = fs.readFileSync(opt.view);
    if (opt.drawn) images['drawn.jpg'] = fs.readFileSync(opt.drawn);
    const by = cleanAuthor(opt.by);
    if (by === 'user') throw new Error('--by: your own name, not user');
    console.log(line(store.create({ cam, at: opt.at ? nums(opt.at, 3, '--at') : cam.slice(3), kind: opt.kind, text: opt.text }, images, { author: by })));
  } else throw new Error('list | show <id> | set <id> <status> "text" | add --by --cam --text');
} catch (e) { console.error(e.message); process.exitCode = 1; }
