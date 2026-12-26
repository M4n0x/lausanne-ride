// The stories (one per landmark) and the stations as the pause menu lists them, and the words around them.
// Pure: test/stories.test.js, test/stations.test.js.
import { compassFromHeading } from './format.js';
import { t } from '../lang/index.js';
import { foot } from '../world/landmarks/spot.js';

const way = (at, me) => { const dx = at.x - me.x, dz = at.z - me.z; return { distance: Math.hypot(dx, dz), direction: compassFromHeading(Math.atan2(dx, -dz)).cardinal }; };
const near = (a, b) => a.distance - b.distance;

/** → { found, open }: both [{ dock, distance, direction }] nearest first; one starts again from the found ones */
export function stationList(docks, me) {
  const all = docks.map((dock) => ({ dock, ...way(dock, me) })).sort(near);
  return { found: all.filter((o) => o.dock.visited), open: all.filter((o) => !o.dock.visited) };
}

/** → { found: [landmark] in the order of discovery, open: [{ landmark, distance, direction }] nearest first } */
export function storyList(landmarks, discovered, me) {
  const byId = new Map(landmarks.map((l) => [l.id, l]));
  const open = landmarks.filter((l) => !discovered.has(l.id)).map((landmark) => ({ landmark, ...way(foot(landmark), me) })).sort(near);
  return { found: [...discovered].map((id) => byId.get(id)).filter(Boolean), open };
}

/** Can Noélie (ctx.layers.noelie) tell this one now? Not when she is off, or without a recording. */
export const canListen = (noelie, id) => !!(noelie?.settings?.voice && noelie.has(id));

/** She is about to tell it, so its card needs no text. Not while she is still busy with something else. */
export const tellsItself = (noelie, id) => canListen(noelie, id) && !noelie.stats().playing;

/** The words of the list: "listen again" only where that is possible. */
export function listWords({ found, open }, noelie) {
  const total = found.length + open.length, listen = found.some((l) => canListen(noelie, l.id));
  return {
    lead: open.length ? t('st.lead', { n: found.length, total }) : [t('st.all', { total }), listen && t('st.again')].filter(Boolean).join(' '),
    found: t(listen ? 'st.found.listen' : 'st.found'),
  };
}

export function firstMessage(total, noelie) {
  return total ? t(noelie?.settings?.voice ? 'first.her' : 'first.alone', { n: total }) : t('first');
}
