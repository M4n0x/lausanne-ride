# Fix w12 — hero-flon (round 5)

The befores are the w12 inspector shots. I shot the afters from a static build (`/tmp/fix5-hero-flon`, port 4306) with `views.json` in this folder, at 1600×900; they are in `after/`. The server is stopped.

| finding | status | before | after | note |
|---|---|---|---|---|
| flon-w12-03 / oldtown-w12-02: shell through the deck (p048 / p125, −339.1, −859.8) | **fixed** | `reports/visual-qa/w12/flon/p048-terrasse-jean-monnet-chase.png`, `reports/visual-qa/w12/oldtown/p125-terrasse-jean-monnet-chase.png`, `reports/visual-qa/w12/flon/extra/x-w12-terrasse-monolith.png` | `after/p048-terrasse-jean-monnet-chase.png`, `after/x-w12-terrasse-monolith.png`, `after/shell-from-street.png`, `after/ramp-under-deck.png` | The LOD2 shell of 800 (up to 495.7 m) is hidden as a part of 800 and rebuilt as a plain wall from the ramp floor (476.9 m) up to just under the paving. |
| flon-w12-03: ~8 m railing gap (p047) | **fixed** | `reports/visual-qa/w12/flon/p047-terrasse-jean-monnet-chase.png` | `after/p047-terrasse-jean-monnet-chase.png` | The railing is closed all round, see below. |
| flon-w12-03: trench by the road (p043), ramp slicing windows (p054-left) | **not fixed** (for terrain / roads) | `verify/v-flon-w11-02-d-v-flon-w10-04-p043-…`, `p054-rue-du-grand-pont-left.png` | `after/p054-rue-du-grand-pont-left.png` | Not drawn by hero-flon. In the after shot the terrace side at p054 shows only my fascia and railing. |
| flon-w12-04: Interface Flon lift tower opaque | **improved** | `reports/visual-qa/w12/flon/extra/x-w12-europe-tram-hedge.png` | `after/europe-tower-close.png`, `after/x-w12-europe-tram-hedge.png` | The tower glass is interior-mapped: an open shaft with slab edges every 3.3 m, guide rails and a lit cabin, seen through the red or clear glass. It still reads as strongly red from a distance. |
| flon-w12-04: blank sign back | **fixed** | same | `after/europe-sign-back.png` | The back of the "métro" sign now carries the sign face too. |
| flon-w12-04: blurry green pavilion roof | **fixed** | same, `p053-unnamed-chase.png` | `after/europe-top.png`, `after/x-w12-europe-tram-hedge.png` | That pavilion is the TL agency on Place de l'Europe, footprint 919 (Commons Agence_TL_Flon.jpg). It was generic, with a blurry orthophoto roof. It is now a hero model: glazed walls with an interior-mapped shop behind them, black mullions and fascia, and a planted roof in strips of green and white. |
| flon-w12-04: hedge on the tracks, crater | **not mine** | — | — | For grass and terrain, as the coordinator said. |

## Details
- **The shell.** The 800 data changed since round 4: the buildings agent rebaked `buildings.bin.gz`, and 800 now has the shell's top among its up-facing triangles.
  - The pipeline (`pipeline/hero-flon/build.mjs`) now keeps only paving triangles below 494 m, so the deck stays at 493.53 m instead of jumping to 495.8.
  - It writes `terrace.shell`: the convex hull of 800's triangles above 493.7 m, buffered 0.4 m along the edge normals. With that buffer every shell triangle's centroid is inside, which I checked against the LOD2.
- **The railing.** In round 4 the railing had gaps at every node where another way joins the terrace outline.
  - The pipeline now keeps a join only if the joining way's next node is within 1.5 m of the paving height (heightfield). None qualifies: the stairs and the covered ramp all arrive from 4.5–13 m below. `terrace.joins` is now `[]`.
  - The Escalier de Bel-Air head is listed as `terrace.heads` for the tests only. The railing closes it, because the stairs drawn by roads end at the street.
  - The railing colliders are open within 1.4 m of the covered ramp 363725083. Its exit passes under the deck edge with only 1.6 m of headroom, and riders on it would otherwise hit the railing above their heads. The visual railing is unchanged.
- **Collider check.**
  - Teleports to p047, p048/p049, p050, p053 and v15a land on the deck at 493.53 m.
  - Robot (`reports/hero-flon/robot-w12/stuck.json`): 515 km ridden, ways covered 99.9 %, 86 actionable spots overall, none from hero-flon in the terrace or Europe box.
  - One spot in the Europe box at (−273.2, −721.9) on way 871158718 is the roads railing `chain/864114865` at the lift landing.
- **Nearby views.** `after/ramp-under-deck.png` shows the covered ramp under the deck with the rebuilt wall, closed, with no sky showing through. `after/shell-from-street.png` and `after/p054-…` show nothing newly exposed.
- **Interface tower.** It uses the round-4 shop shader, with a new kind, `shaft` (`layout.js` SHOP). The tint comes from the vertex colour of each glass panel.

## Tests
- `node --test test/hero-flon.test.js`: **11/11 pass**.
  - New test: Terrasse Jean-Monnet. It checks that the shell exists above the deck, is hidden as a part of 800, and that no rebuilt vertex rises more than 1.3 m above the paving; also that the joins are empty.
  - The Interface test now includes the pavilion ring (919), and the ids list includes 919. The Bel-Air test expects two hidden parts (742 and 800).
- `npm test`: 333 pass, 2 fail, both outside my area: `crowd: … apart from each other` (people) and `wires: poles stand off the carriageways…` (traffic).

## Budget
- Draw calls unchanged: 8 near + 8 far + the shadow proxy.
- Triangles on the real terrain: near 216.4k (was 214.8k), far 15.4k (was 15.1k). The pavilion adds about 1.3k, the shell wall 22.
- `flon.json`: 12.5 KB, up from 6.3 KB, because 800's new LOD2 has 102 paving triangles instead of 18. `roofs.webp` is unchanged.
- Build steps: 44 / 15 / 17 / 13 / 10 ms. No per-frame work.

## For other owners
- **terrain:** the trench along Rue du Grand-Pont / Route Hélène-Monastier beside the terrace (p043); the crater beside the tram tracks on Place de l'Europe (flon-w12-04).
- **roads:** the ramp slicing the lower shop windows at p054-left. Also the robot wall-on-way at (−273.2, −721.9): the railing `chain/864114865` at the Interface lift landing crosses way 871158718.
- **grass:** the hedge across the line-5 tracks at (−269, −754).
- **buildings:** footprint 919 is now hidden by hero-flon (TL pavilion), and its footprint collider stays. Since the shell of 800 entered the new LOD2, hero-flon hides that part of 800 and rebuilds it below the deck, so please keep the 800 id stable.
