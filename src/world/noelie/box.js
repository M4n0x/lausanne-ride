// What the dialog shows at this moment. Pure.
//   line = id of the line being said, caption = its words ('' when subtitles are off), starting = it is about to be heard,
//   asking = she waits for the rider's bell, question = her words then ('' when subtitles are off),
//   lost = she is telling the rider to look up, and they have never done that with the mouse,
//   target = the sight of the pointer, named = the rider asked for it.
//   → tile: 'bell' (and which key rings it) | 'story' (open book) | 'way' (arrow and distance) | null; up: the red bar says how to look up
import { STORIES } from './brain.js';

const WAY = /^(hint|way)-/;
/** Before and after the key B, in the language she speaks. */
export const PRESS = { en: ['Press', 'to ring your bell'], fr: ['Appuyez sur', 'pour sonner'], de: ['Drücken Sie', 'zum Klingeln'] };

export function boxState({ line, caption, starting = false, asking = false, question = '', lost = false, look = false, target, named, landmarks }) {
  if (asking) return { tile: 'bell', name: '', words: question };
  const words = caption || '';
  if (look) return { tile: 'way', name: '', words, look: true };
  if (words && STORIES.has(line)) return { tile: 'story', name: landmarks.find((l) => l.id === line)?.name ?? '', words, ...(lost && line === 'cathedrale' ? { up: true } : {}) };
  if (!target || (starting && WAY.test(line))) return { tile: null, name: '', words }; // arrow and words come together
  return { tile: 'way', name: named && words && WAY.test(line) ? target.name : '', words };
}
