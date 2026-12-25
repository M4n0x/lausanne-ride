// Roads: builds the streets off the main thread (3 s of the loading time, w19). It starts with the page and gets the ground and the
// data itself (the browser's cache has them once for all), so it need not wait for the main thread. Two of them share the work: the
// helper sends its half of the ways, then the squares, stairs and bridges, to the other one's port. Owner: roads agent.
// In:  { root: URL of the data, ways, port, helper }   Out: what streetMeshes returns, or { error }; the helper: nothing
import { assets, setDataRoot } from '../../core/assets.js';
import { Heightfield } from '../../core/heightfield.js';
import { streetMeshes, streetHelp, streetFiles, buffersOf } from './street-mesh.js';

self.onmessage = async ({ data: { root, ways, port, helper } }) => {
  const send = (to, o) => to.postMessage(o, [...buffersOf(o)]);
  let share = null;
  if (port && !helper) {
    const wait = {}, on = (k) => new Promise((yes, no) => { wait[k] = { yes, no }; });
    share = { ways: on('ways'), rest: on('rest') };
    for (const p of Object.values(share)) p.catch(() => {});
    port.onmessage = ({ data }) => { if (data.error) for (const w of Object.values(wait)) w.no(new Error(data.error)); else wait[data.part].yes(data.made); };
  }
  try {
    setDataRoot(root);
    const [files, hf] = await Promise.all([streetFiles(assets), Heightfield.load()]);
    if (helper) { send(port, { part: 'rest', made: await streetHelp(files, hf, { ways, give: (made) => send(port, { part: 'ways', made }) }) }); return; }
    const out = await streetMeshes(files, hf, { ways, share }).catch((err) => { if (!share) throw err; console.warn('[roads] street helper', err); return streetMeshes(files, hf, { ways }); });
    send(self, out);
  } catch (err) { (helper ? port : self).postMessage({ error: String(err?.stack || err) }); }
};
