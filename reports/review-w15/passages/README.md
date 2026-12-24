# Paths through drawn building walls

| `node tools/ghost-walls.mjs` (6241 ways) | shipped `a72c0c8` | now |
|---|---|---|
| ghost walls: drawn, the bike rides through | 63 | **2** |
| invisible walls: solid, nothing drawn | 16 | **10** |
| drawn and solid (doors, garages, dead ends) | 45 | 58 |

The brief's 166 crossings come from another count (every wall triangle, also buildings hidden at run time); do not compare the two.
55 openings: 32 open, 10 cut free to the sky, 7 recesses, 5 walls removed, 1 tunnel mouth. Pictures: `before-after.png`.

## Checks
All on a clean `a72c0c8` + `passages.patch` + `rebuild.sh`, except the frame cost, measured on my working copy.
- `npm test`: 427 of 428. The failure is the known one, way 46532123. The crowd test passes.
- Robot, quick: 49 spots; the old code rebuilt on the same ground has 53. Nothing stuck, docks 21/21. Four spots are not in the old list: two at
  way 61178430 and one at 1266059880 (retaining wall, bridge pier; no footprint changed within 25 m), and 360123305, see "Open".
- `console-check` at 11 places: no errors. `test/passages.test.js` fails on the shipped data, as it should.
- `buildings.bin.gz` +18 KB (+0.4 %). `openings.json` (21 KB) is for pipeline and tests, the game does not load it.
- Frame cost, two runs each: triangles within 2 % except at the lake, where the old build itself varies by 9 %. GPU times
  overlap but are noisy (up to 50 % between runs of one build), so only a large slowdown is ruled out.

## Rules (`pipeline/buildings/passages.py`)
Every rideable way is followed 1.2 m above its surface. Where it meets a drawn wall:
- **open**: it goes on behind the wall. Opening as wide as the way + 0.5 m each side, with side walls and ceiling.
- **notch**: the same through a low structure, cut free to the sky.
- **door**: it ends within 1 m behind the wall or only grazes the façade. The wall stays and is solid.
- **recess**: the tunnel behind cannot be ridden. Lined niche with a dark back wall.
- **clear**: the survey shows no wall there. **skip**: the way is on another level.

Drawn hole and collider hole are the same polygon. Windows, balconies, shop fronts, signs, awnings, canopy posts and grass stay out.

## Decided by hand
35 entries in `passages.json`, each with its reason. The main ones:
- Rotillon (893), upper gallery: no layer draws it, so the wall on the ground is solid.
- Passage des Jumelles (742): recess, its 9 m of stairs are not drawn.
- Le Lacustre (2753), tower 686: the ways run through a restaurant and a lobby, so doors.
- Roof decks 591, 1618, 1441: the ground in front is up to 2.5 m too low, so doors.
- Escaliers du Marché: beam and post of the house next door removed.
- Seven `add` patches in `collider_patches.json` removed: they closed openings or stood alone.
- `exclude-ways.json`: 7 ways that are open now taken out, 11 that end at a wall put in.

## Guessed
Headroom (2.9 m on foot, 3.5 m for cars, less under a low roof), look of the linings, depth of the recesses (1.2 or 2 m). No photo was checked.

## Open
- **Montbenon tunnel (23407008)**: the mouth is open in the façade but you cannot ride in. The terrain climbs 19 m within 2 m of
  the headwall, so the view ends at a dark back wall. A thin line of ground still shows in the mouth, as before.
  Needs a terrain hole. After a rebuild the back wall then goes by itself.
- Ivy side walls (walls layer) stick out beside that mouth, and inside the stairs through house 843.
- Tunnels 126785734, 1349519256, 1068978963 need a barrel (`pipeline/walls`). Until then they are recesses.
- Terrain too low at 772, 591, 1441, 1618, 1756, 2106, 1634, 666, 653 (Escaliers de Bel-Air, about 3 m) and 1012, where the roof path
  360123305 keeps a 0.65 m step.
- 2 ghost walls: a 5 cm wedge at the Passerelle du Grand-Pont, and the Rotillon gallery. 10 invisible ones: terraces of 569 (5), Rotillon (3),
  sunken entrances of 1124 (2). All are named in the test.
- Arcade 679: closed and lined, but its ceilings meet in steps.

## Rebuild
From the repo root, about 3 minutes:

    git apply reports/review-w15/passages/passages.patch
    zsh reports/review-w15/passages/rebuild.sh
    npm test

`rebuild.sh` holds every command in order. Do not set `BLD_CACHE`: an old cache gives old heights. The buildings run twice because shops
and awnings follow the signs and the other way round. `validate.mjs` must come after trees and props, or parked cars stand in them.
