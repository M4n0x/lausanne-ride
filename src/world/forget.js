// A new ride: forget which stories were found and which docks were used. Language, sound, Noélie and quality stay.
import { STORAGE_KEY as STORIES } from './landmarks/logic.js';

export const DOCKS = 'camonte:docks:visited';

export function forgetRide(storage) {
  for (const k of [STORIES, DOCKS]) try { storage?.removeItem(k); } catch { /* blocked */ }
}
