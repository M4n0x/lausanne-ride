// Reports on disk: one folder per report, <notes>/0012/{report.json, view.jpg, drawn.jpg}. Used by explore-server.mjs and notes.mjs.
// A report appears whole (its folder is written aside, then renamed); report.json is replaced the same way. Deleted ones wait in
// <notes>/.trash, so that a delete can be undone and a number is never used twice.
import fs from 'node:fs';
import path from 'node:path';
import { IMAGES, MAX, applyPatch, folderName, newReport, parseId } from '../src/ui/report/format.js';

const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }); };
const ids = (dir) => { try { return fs.readdirSync(dir).filter((n) => /^\d{4,6}$/.test(n)).map(Number); } catch { return []; } };

export function openStore(dir) {
  dir = path.resolve(dir);
  const trash = path.join(dir, '.trash'), cache = new Map(); // id -> { stamp, report }
  let serial = 0;
  const folder = (id) => path.join(dir, folderName(parseId(id) ?? fail(400, 'a report has a number')));
  const read = (id) => {
    const f = path.join(folder(id), 'report.json');
    let st;
    try { st = fs.statSync(f); } catch { fail(404, `no report ${parseId(id)}`); }
    const stamp = `${st.mtimeMs}:${st.size}:${st.ino}`, c = cache.get(Number(id));
    if (c?.stamp === stamp) return structuredClone(c.report);
    const report = JSON.parse(fs.readFileSync(f, 'utf8'));
    cache.set(Number(id), { stamp, report });
    return structuredClone(report);
  };
  const write = (file, data) => {
    const tmp = `${file}.${process.pid}.${++serial}.tmp`;
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, file);
  };
  /** One writer at a time, also between the server and notes.mjs. */
  const locked = (fn) => {
    fs.mkdirSync(dir, { recursive: true });
    const lock = path.join(dir, '.lock'), t0 = Date.now();
    for (;;) {
      try { fs.mkdirSync(lock); break; } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        const age = Date.now() - (fs.statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now());
        if (age > 5000) { fs.rmSync(lock, { recursive: true, force: true }); continue; } // its owner died
        if (Date.now() - t0 > 6000) fail(503, 'the notes are busy');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
      }
    }
    try { return fn(); } finally { fs.rmSync(lock, { recursive: true, force: true }); }
  };

  return {
    dir,
    get: read,
    list() {
      return ids(dir).sort((a, b) => a - b).flatMap((id) => { try { return [read(id)]; } catch { return []; } });
    },
    /** images: { 'view.jpg': Buffer, 'drawn.jpg': Buffer } */
    create(input, images = {}, { author = 'user', build = '' } = {}) {
      for (const [name, buf] of Object.entries(images)) {
        if (!IMAGES.includes(name)) fail(400, 'unknown picture');
        if (buf.length > MAX.image) fail(413, 'the picture is too large');
        if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) fail(400, 'pictures are JPEG files');
      }
      newReport(input, { id: 1, author, build }); // refuse before anything is written
      return locked(() => {
        const id = Math.max(0, ...ids(dir), ...ids(trash)) + 1;
        const r = newReport(input, { id, author, build });
        const tmp = path.join(dir, `.new-${process.pid}-${++serial}`);
        fs.mkdirSync(tmp);
        try {
          for (const name of IMAGES) if (images[name]) { fs.writeFileSync(path.join(tmp, name), images[name]); r.images.push(name); }
          fs.writeFileSync(path.join(tmp, 'report.json'), JSON.stringify(r, null, 2) + '\n');
          fs.renameSync(tmp, folder(id));
        } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
        return r;
      });
    },
    change(id, patch, { by = 'user' } = {}) {
      return locked(() => {
        const r = applyPatch(read(id), patch, { by });
        write(path.join(folder(id), 'report.json'), JSON.stringify(r, null, 2) + '\n');
        return r;
      });
    },
    remove(id) {
      return locked(() => {
        const r = read(id);
        fs.mkdirSync(trash, { recursive: true });
        fs.renameSync(folder(id), path.join(trash, folderName(r.id)));
        return r;
      });
    },
    restore(id) {
      return locked(() => {
        const to = folder(id), from = path.join(trash, path.basename(to));
        if (!fs.existsSync(from)) fail(404, `report ${parseId(id)} is not in the bin`);
        if (fs.existsSync(to)) fail(409, `report ${parseId(id)} is there already`);
        fs.renameSync(from, to);
        return read(id);
      });
    },
    image(id, name) {
      if (!IMAGES.includes(name)) fail(404, 'no such picture');
      try { return fs.readFileSync(path.join(folder(id), name)); } catch (e) { if (e.status) throw e; return fail(404, 'no such picture'); }
    },
  };
}
