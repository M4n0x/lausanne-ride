// What the models of the hero layers take away from the surveyed houses, as the game does it (ARCHITECTURE §5.6): for build.py, which hangs the signs of
// those places on the model's walls. node pipeline/signs/hidden.mjs -> { ids: [whole houses], parts: [{ id, ring, own }] }
// Parts that keep their real shops (keepShops) or take only doors and balconies (details) are left out; own: the names the model writes there itself (ownSigns).
// bare: open fronts (mouths of car parks) that carry no shop at all (noShops, w20).
import { heroes } from '../../tools/leftovers.mjs';
import { Heightfield } from '../../src/core/heightfield.js';

const { hidden, parts } = await heroes(await Heightfield.load());
process.stdout.write(JSON.stringify({ ids: [...hidden].map(Number), parts: parts.filter((p) => p?.ring?.length >= 6 && !p.keepShops && !p.details).map((p) => ({ id: Number(p.id), ring: [...p.ring], own: p.ownSigns ?? [] })), bare: parts.filter((p) => p?.noShops).map((p) => [...p.ring]) }), () => process.exit(0));
