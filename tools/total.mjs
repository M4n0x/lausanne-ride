// How many stories the game has, for the checks in the real game.
import { readFileSync } from 'node:fs';
export const TOTAL = JSON.parse(readFileSync(new URL('../public/data/landmarks/landmarks.json', import.meta.url))).landmarks.length;
