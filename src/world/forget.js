// A new ride: forget the place, which stories were found and which docks were used. Language, sound, Noélie and quality stay.
import { STORAGE_KEY as STORIES } from './landmarks/logic.js';
import { RIDE } from './ride.js';

export const DOCKS = 'camonte:docks:visited';

export function forgetRide(storage) {
  for (const k of [STORIES, DOCKS, RIDE]) try { storage?.removeItem(k); } catch { /* blocked */ }
}
