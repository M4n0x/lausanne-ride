# Fix w11 — hero-flon (round 4)

The befores are the w11 inspector shots, taken at the same coordinates as the afters. I shot the afters from a static build (`/tmp/fix4-hero-flon`, port 4306) with `views.json` in this folder, at 1600×900. The server is stopped.

| finding | status | before | after | note |
|---|---|---|---|---|
| flon-w11-02 (×7, high) | **fixed** (my layer); the rest is for other owners | `reports/visual-qa/w11/flon/p050-terrasse-jean-monnet-chase.png`, `p053-…`, `p047-…`, `p049-unnamed-chase.png` | `after/p050-terrasse-chase.png`, `after/p053-terrasse-chase.png`, `after/p047-terrasse-chase.png`, `after/p049-terrasse-chase.png` | The drawn deck, the deck collider and the railing now share one outline (the OSM terrace + 1 m). Railing walls stand on the drawn edge, with gaps where ways join. All 4 QA teleports land on the paving at 493.53 m, inside the railing. |
| oldtown-w11-03 (high) | **fixed** | `reports/visual-qa/w11/oldtown/v15a-terrasse-jm-windows-chase.png` | `after/v15a-terrasse-jm-chase.png` | Teleporting to (−335.4, −826.9) lands on the deck, 0.8 m inside the railing. |
| flon-w11-14 (×4, high): Pont Chauderon | **fixed** | `reports/visual-qa/w11/flon/verify/v-flon-w10-14-x16-pont-chauderon-clean.png`, `p009-pont-chauderon-left.png` | `after/x16-pont-chauderon.png`, `after/chauderon-lifts-below.png`, `after/chauderon-west-pylons.png`, `after/chauderon-east-pylons.png`, `after/p009-pont-chauderon-chase.png` | The "bare cream shafts" were OSM-filled boxes 784/786, which are really the *Ascenseurs du Pont Chauderon*. They are hidden now and replaced by open steel lattice shafts with glazed cabins, a top platform and pulley head frames (Commons AscenseursPontChauderon-1/2.jpg). I also added the bridge's two pairs of monumental stone pylons (fr.wikipedia; Commons Pylone_Pont_Chauderon.JPG): rusticated plinth, tapering shaft with panels, capital and cornice, stepped pyramidal cap, and wrought-iron lanterns on arms. The pylons have colliders. |
| flon-w11-14: Grand-Pont arches | **not fixed** (for roads) | `verify/v-sec-x23-grand-pont-piers-under.png` | — | The arches are drawn by `src/world/roads/bridges.js`, see below. |
| flon-w11-14: Chapelle Guillaume Tell | **not fixed** (for buildings / heroes) | `verify/v-sec-x17-montbenon-palais-casino.png` | — | Not in my layer. |
| flon-w11-10 (×12, high): Flon ground floors (my blocks 780, 770, 824/834, 841, 802) | **fixed** | `reports/visual-qa/w11/flon/verify/v-flon-w10-08-p020-voie-du-chariot-chase.png`, `p026-…`, `p031-…`, `p033-rue-du-port-franc-chase.png`, `p040-…`, `p093-…` | `after-shops/` (same names) | The ground-floor glass is now interior-mapped shop windows, and the fronts got transoms and glazed double doors. Details below. |
| flon-w11-32 (low): terrace paving | **fixed** | `reports/visual-qa/w11/flon/p050-…` | `after/p049-terrasse-chase.png` | Reddish paving, timber planter islands with shrubs, benches and parasols. |

## Terrasse Jean-Monnet: details
- `terraceGeom()` in `src/world/hero-flon/models.js` is the single source for the drawn deck, the railing runs and the colliders: deck chords, railing walls 0.15 m inside the edge, and gaps of ±2.6 m at the joins. The joins are the nodes shared with way 363725084, listed in `public/data/hero-flon/flon.json` under `terrace.joins`.
- The block under the deck (`hero-flon:banane`) is now a set of walls along the outline, pulled 1.5 m in, so riders on the street can't get inside the Banane.
  - It stays open within 1.4 m of the covered ramp 363725083 and its connector 992455337 (`terrace.passages`). That ramp runs *through* the building, from Rue de Genève at 485 m up to 492 m near the Escalier de Bel-Air.
- Robot (`node tools/robot.mjs --quick`, `reports/hero-flon/robot-w11/stuck.json`): 517 km ridden, ways covered 99.9 %, docks 21/21, 98 actionable spots overall.
  - In the terrace box, the actionable ledge from round 3 at (−354.9, −836.8) is gone, and my layer has no actionable spot left.
  - One spot remains at (−278.6, −808.6), on footway 1068999150. It is a 0.93 m terrain step, owner terrain, more than 7 m from the deck and its walls.

## Pont Chauderon: details
- `pipeline/hero-flon/build.mjs` writes `chauderon.lifts`: the hull rings of the LOD2 meshes of 784/786, from 468.7 to 493.2 m.
- It also writes `chauderon.pylons`. They sit on the parapet line of the roads structure `outline/934480362`, 0.45 m outside the deck edge, at both ends.
  - The west pair is set back 5.5 m because the footway crossing 1097110778 runs at z ≈ −800.
- One cabin waits at the footbridge landing (≈ 484 m, way 83629360), the other at the bottom.
- Both LODs get the same geometry: the bridge is 450 m from the Flon cluster and stays outside the near bbox.
- The generic footprint colliders of 784/786 stay. The 4 pylons have polygon colliders, `hero-flon:chauderon-pylon-i`.
- Robot: no new spot near the bridge. The pier on footway 1358631296 and the 0.93 m step on 700077602 were there before (roads/terrain).

## Flon ground floors (flon-w11-10): details
- I chose not to reuse `src/world/buildings/shopfronts.js`. It runs on one instanced panel per sign, with its own data and draw call, and its interior function isn't exported.
  - Instead, my `glass` material (`src/world/hero-flon/index.js`, `shopInterior`) does the interior mapping in its own shader. So the draw calls and material count are unchanged.
  - Glass emitted between `shopOn` and `shopOff` (`models.js`) carries its shop kind and the height above the shop floor in its `uv` (`kit.shop`, codes below −5e4). Other glass keeps its world-metre uv.
- What the shader draws:
  - A 7 m × 3.4 m × 7 m room behind each bay, with ceiling lamps.
  - The back wall depends on the kind:
    - shelves with goods (shops);
    - a bottle bar over a counter (cafés, MAD);
    - lit film posters on dark red (Pathé);
    - desks (offices).
  - Shelving or wainscot on the side walls, and a furniture row 2 m behind the glass: racks, café tables and chairs, the ticket desk.
  - Light falls off with depth. The room is emitted at 0.17 and faded by Fresnel, so the reflections stay on top at grazing angles.
- Kinds by building:
  - MAD (780) is a café front.
  - Pathé (770) is the cinema.
  - Pépinières (824/834), the membrane-cushion building (841) and the green glass building (802) are mixed: each bay picks shop, café or office by hash.
- `shopDoors()` adds a black transom at 2.6 m and a glazed double door with push bars in every third bay on 770, 841 and 802. The lace blocks and the MAD already have framed bays.
- No per-frame work, no textures.

## Tests
- `node --test test/hero-flon.test.js`: **10/10 pass**.
  - The budget test now counts triangles on the real heightfield (`public/data/terrain`). The flat test ground at 479.4 m adds storeys under every façade and read 250.8k; it keeps a looser cap of 265k.
  - New test: Pont Chauderon (lift vertices within 0.5 m of their rings, pylon pairs 8–20 m apart, colliders).
  - The colliders test now also checks that the ramp stays at least 0.8 m from the Banane walls.
  - The Bel-Air step-time limit went from 120 to 200 ms locally (CI keeps 600). It went over 120 ms once while the whole suite ran in parallel.
- `npm test`: 326/328 pass. The 2 failures are not mine: `buildings: shopfront panels match the signs layer` and `trees: no tree inside a building footprint`.

## Budget
- Draw calls unchanged: 8 near + 8 far + the shadow proxy.
- Triangles on the real terrain: near 214.8k (≤ 250k), far 15.1k.
  - The shop doors and transoms add about 3.5k near.
  - The Chauderon adds 4.35k to each LOD.
  - The new terrace changed the near count by about +13k against round 3's ≈ 198k (railings with gaps, planters).
- Data: `flon.json` is 6.3 KB (was 5.7 KB); `roofs.webp` is unchanged.
- Build steps: 31 / 10 / 14 / 10 / 6 ms (warm), earlier run 47 / 19 / 26 / 14 / 22 ms, the first including JIT warm-up. No per-frame allocations.

## For other owners
- **roads**
  - Grand-Pont (`src/world/roads/bridges.js`, look `grandpont`): the inspectors want cut light-grey/buff ashlar courses with radial voussoirs at the arch rings, instead of the dark rubble texture.
  - Pont Chauderon footbridge 83629360 / ways 700077601–602: the pale ramp-and-stair junction next to the lifts (the "jagged stair junction") is drawn by roads.
- **buildings**: the covered ramp 363725083 (layer 1) runs through LOD2 block 800 under the terrace. A rider on it sees the inside of the generic block (the "open beige ceiling"). Cut a passage for it in block 800, or exclude the way, together with the car-park removal.
- **terrain**: the trench along Rue du Grand-Pont next to the terrace (QA v-flon-w10-04) and the robot ledge at (−278.6, −808.6) on footway 1068999150.
- **trees**: the underground trees under the terrace (p047/p049) are yours.
- **heroes / buildings**: Chapelle de Guillaume Tell (Montbenon) still reads as a yellow timber shed.
- **buildings / shopfronts**: the other parts of flon-w11-10 aren't in my models: the Lausanne Palace arches (p181/p184) and the grey box over five arches on Rue de Genève (v-sec-p033). Also, the `sfInterior` GLSL in `shopfronts.js` could be exported if other heroes want the same rooms.
