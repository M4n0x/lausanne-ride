# Round 5 fixes: people

Shots were taken on static builds served on port 4309: `/tmp/fix5-people-before`, then `/tmp/fix5-people`, both at 1600×900. Views are at the inspectors' coordinates, in `reports/people/views-w12.json`. The close-up lineup (`?peopleTest&peopleHeads`, `reports/people/views-lineup.json`) is shot at 1280×720. Images are under `before/` and `after/` here. `lineup-pair.png` puts before (left) next to after (right).

| id | status | before / after | note |
|---|---|---|---|
| ouchy-w11-07 (high) | improved | `before/ouchy-w11-07.png`, `before/lineup-hf-a.png`, `before/lineup-hf-b.png` / `after/ouchy-w11-07.png`, `after/lineup-hf-a.png`, `after/lineup-hf-b.png`, `lineup-pair.png` | The shoulder is fixed in the mesh and the skinning. The deltoid cap on the torso now follows the upper arm (up to 55 % arm weight), so the shoulder rolls with the swing instead of the arm pivoting in a rigid torso. Torso and arm normals both bend toward one rounded shoulder, so the light flows across the seam with no crease. This builds on round 4's torso shoulder, which has a trapezius slope and a squarer section with the arm emerging inside it. |
| oldtown-w11-26 | improved | `before/oldtown-w11-26.png` / `after/oldtown-w11-26.png` | Same shoulder fix. |
| stfrancois-w11-18 | improved | `before/stfrancois-w11-18.png` / `after/stfrancois-w11-18.png` | The "arms forward around nothing" is the phone pose, and it now holds a phone. The phone is a dark glossy mesh in the right palm, shown only while the phone clip plays, at near LODs. The cropped-hair edge now fades into the shaded scalp, which removes the pale skullcap ring. The ragged tips of long, wavy and bob hair are about half as long, with fewer alpha-cut strands at the edge, which removes the jagged strips. |
| stfrancois-w11-09 (high) | fixed | `before/stfrancois-w11-09-side.png` / `after/stfrancois-w11-09.png` | With the round-4 deck in hero-stfrancois (`stfrancois-slab:poste:*`, +0.43 to +0.57 m), pedestrians stand on the terrace. Probe `reports/people/tq2.mjs`: six pedestrians' feet at deck + 0.02 m. People pick up decks up to 1.8 m above the terrain on ordinary walkways (round 4). |
| flon-w11-27 | improved | `before/flon-w11-27.png` / `after/flon-w11-27.png` | Benches and café chairs push walkers away even when empty (round 4). Bushes are not handled: only tree trunks are obstacles. |
| gare-w11-23 | improved | `before/gare-w11-23.png` / `after/gare-w11-23.png` | Stronger overlap push: 5, or 7 between companions walking together, up from 3.5, with up to 1.6 m/s of sidestep. Couples no longer cross through each other when their path turns. |

## Changes

- `src/world/people/body.js`:
  - `tube()` takes a per-vertex `skin` callback, used for the torso deltoid → arm weights.
  - `shoulderNormals()` added.
  - Phone mesh added (REGION.PHONE, GROUP.PHONE = bit 15).
  - Hair `jag` amplitudes reduced.
- `src/world/people/material.js`:
  - Phone shading.
  - Cropped-hair edge colour.
  - Softer alpha cut on the hair edge.
  - Cache key `people-v6`.
- `src/world/people/crowd.js`:
  - Sets the phone bit while the phone clip plays.
  - Stronger separation.
- `src/world/people/index.js`: the test lineup shows the phone for the phone clip.

## Tests

- `node --test test/people.test.js`: 9/9 pass, including the crowd-cost test at its 1.0 ms limit.
  - Earlier, at load average 140, the cost test measured 1.42 ms per frame and passed with `CI=1`.
- `npm test`: 327 pass, 3 fail, all in other areas:
  - terrain `corridor: sampled ways — steps`
  - roads `render geometry fits the budget`
  - walls `no wall point on a rideable way surface`

## Budget

- Triangles per person:
  - LOD0: 14,018 → 14,114 (+96, the phone)
  - LOD1: 3,412 → 3,460
  - LOD2: 1,600 (unchanged; no phone at LOD2)
- Draw calls: unchanged.
- No per-frame allocations.

## Notes for other owners

- **hero-stfrancois:** the Poste deck works for people. Thank you.
- **trees:** bushes and low conifer crowns still have no collision footprint, so walkers pass through them.

## Part 2: road QA round 4 (`reports/visual-qa/w12/`)

The round-5 build is served on port 4309 from `/tmp/fix5-people`. Views are in `reports/people/views-w12b.json`, and the after shots are in `after2/`. The probes are `reports/people/overlapprobe.mjs` (`PORT=4309`, now also counts seated or standing people who share a spot) and `reports/people/insideprobe.mjs`.

| id | status | after | note |
|---|---|---|---|
| oldtown-w12-06 (crowd data) | fixed | n/a | `pipeline/people/build.py` re-run against the final `roads.json` (Rumine way 744363601 is gone) and the final props. In-game probe around the Palais de Rumine: 4 of 2,973 samples were inside a building footprint, all one walker for about 4 s at (−11, −1063), by the entrance. |
| ouchy-w12-16 | improved | `after2/ouchy-w12-16.png`, `after2/bench-sitters.png` | No seat is given to two sitters: 0 seated or standing pairs within 0.45 m at Cap de Vaudaire. Walker overlap there is 0.12 %. Sitters now sit on the props layer's level bench: the anchor carries the terrain height at the bench centre and the sitter uses the bench's own instance height (`bench-sitters.png`: two people 1 m apart on the seat). The "two heads" in v29 is two sitters on one bench seen end-on. |
| flon-w12-24 | improved | `after2/flon-w12-24.png` | Walking lanes keep 0.4 m off furniture, as well as off façades: benches (as their footprint), racks, bins, shelters and docks. That narrowed 4,727 lanes, up from 2,708 for façades only. Empty seats push walkers harder (0.75 m, gain 6). Not fixed: the waist-deep stairs below Bel-Air, where the drawn stairs have no collision deck (for walls/terrain). |
| oldtown-w12-26 | improved | `after2/oldtown-w12-26.png` | While dodging the bike, a walker may stand 0.24 m from a wall instead of 0.36 m, so walkers in narrow passages flatten against the wall. They already stop 5 m ahead and keep 1.3 m from the bike. |
| gare-w12-22 | fixed (by measurement) | `after2/gare-w12-22.png` | Round-5 separation at Plateforme 10: 0 of 555 walker samples within 0.4 m of someone. |
| stfrancois-w12-19 | covered by round 5 | `after/stfrancois-w11-18.png` | Same view as w11-18: the phone pose now holds a phone, the cropped-hair edge has no pale ring, and the backpack is 0.7 cm closer and 0.5 cm thinner. |

### Data

- `people.bin.gz` is now 358,260 bytes.
- Anchors: 3,826 in total, of which 1,268 bench seats (634 benches after the props fixer's removals) and 452 café seats.

### Tests

- `npm test`: 335 pass, 0 fail.
- `node --test test/people.test.js`: 9/9 pass.

### Budget

- Triangles per person are unchanged since part 1: 14,114 / 3,460 / 1,600.
- In-game crowd CPU: 0.3 ms per frame with 537 live people (Ouchy).
