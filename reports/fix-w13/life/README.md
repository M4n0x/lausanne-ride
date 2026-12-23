# Round 6 fixes: life (people and traffic)

The before build is `/tmp/fix6-life-before`, which is HEAD plus the other fixers' work in progress at the start. The after build is `/tmp/fix6-life`. Both were served on port 4309 and shot at 1600×900.
- Views: `views.json`, which has the inspectors' spots plus riding views using the `inputOverride` eval, and `views-stairs.json`, which has two close-ups of the Bel-Air flight.
- Images: `before/` and `after/`, with the same file names in each.

## Probes (in this folder)
- `sinkprobe.mjs x z [r]` (in-page): counts walkers whose feet are more than 15 cm or 40 cm below a drawn walkable surface. It casts a ray down from feet + 1.9 m against the roads, walls, hero, landmark, quay and metro meshes, skipping the water reflection proxy.
- `edgeprobe.mjs`: lists the walk edges around the Bel-Air flight.
- `tools/overlap2.mjs vx vz secs guard` (headless sim): the round-5 overlap counter.
  - It now also records the body section involved (car, bus front, bus rear) and the frame where each pair first overlaps.
  - `SIM=` picks the sim file, for comparing against HEAD.

## Items

| item | status | before / after | note |
|---|---|---|---|
| **flon-w12-24: walkers waist-deep in the stairs below Bel-Air** (systemic) | **fixed** | `before/belair-flight-55346682.png`, `before/belair-flight-side.png`, `before/belair-stairs-top.png` / `after/` same names | **Cause:** roads draws every stair tread level with the highest ground across the flight (`roads/build.js stairs()`), but walkers stood on the terrain under the path line, which sits lower on a cross-slope. **Fix:** walkers on a steps edge now stand on that same tread height. **Bel-Air (r = 80 m, about 600 walker samples):** walkers sunk more than 40 cm went from 2 to 0, and more than 15 cm from 7 to 3. The worst was 0.69 m at (−353, −868) on way 55346682; the deepest left is 0.25 m. **Network-wide** (from the heightfield): 466 sample points on steps edges sat more than 0.5 m under their tread. |
| flon-w12-24: steep grassy embankment by Place de l'Europe | not fixed | `before/europe-hedge.png` / `after/europe-hedge.png` | I couldn't find the walker's edge from that view in the time I had. The existing steep-edge filter (grade above 0.6) only looks along the path, not across it. |
| ouchy-w12-16: walking onto the Cap de Vaudaire sandbar (v11b) | not reproduced | `before/cap-vaudaire-tip.png` / `after/` | Walkers stay on the paved tip in both shots. The other parts of ouchy-w12-16 were handled in round 5. |
| **slopes-w12-03 (high): cars clipping through cars** | **improved, by 82 %** | `before/ouchy-ride-d.png`, `before/alpes-ride-d.png` / `after/` same names | See "Car–car guard" below. Over 3 × 120 s of headless sim, overlapping body pairs went from 103 to 19: station 36 → 11, Avenue des Alpes 24 → 2, Ouchy 43 → 6. Every remaining pair involves the swinging rear section of an articulated bus. |
| Parked-car placement test (regressed by other layers' data) | fixed | n/a | Roads data changed under 6 parked cars at about (−561, 637), and they failed the kerb rule. I re-ran `build_traffic.py`, `build_wires.py` and `validate.mjs`: 779 cars kept (was 782), 276 bays, 0 violations. `network.json` and `wires.json` had already been rewritten by someone else at 10:07, before I started. |
| flon-w12-26 (Grand-Pont estate turning, rear wheels sunk) | not worked on | `before/grandpont-estate.png` / `after/grandpont-estate.png` | Out of time. |
| flon-w12-15 (Montbenon car park on grass) | for roads/terrain | n/a | Unchanged from round 5. |

### Car–car guard: what was wrong
I traced the first frame of each remaining overlap. Almost none came from merging lanes. They were bodies **rotating** into a waiting car while their centres stayed apart: mostly an 11 m bus front section swinging through a junction turn. Two rules in `guardScan` let them through:
- The guard ignored any vehicle whose centre was behind the moving body's centre. A car beside the rear half of a bus front is in that position.
- Once two bodies touched, nothing stopped them from carrying on through each other.

### Car–car guard: the fix (`src/world/traffic/sim.js`)
- The guard now measures **SAT penetration depth** between the body now and the body at its next pose along the path (`depth()`, allocation-free).
- A step is blocked if:
  - it makes a new overlap, or the swept box hits a car ahead; or
  - it deepens an existing overlap.
- Of two cars stuck on each other for more than 3 s, the lower id goes, so they can't deadlock.
- Bus front sections now use the same path-based next pose as cars, so the outward swing of the front overhang is checked. Before, the box was only extended along the current heading.
- Traffic still flows: 132 of 150 cars moving, against 129 at HEAD. Step cost is the same as HEAD (2.93 vs 2.86 ms at load average 170; the CI-tolerant test passes).

## Tests
- `test/people.test.js`, new test "walkers on a stair flight stand on its level treads". It uses a synthetic cross-slope at Bel-Air.
  - Without the fix: 1530 of 1533 stair samples are below the tread, worst 0.53 m.
  - With the fix: 0. People tests: 10/10 pass.
- `test/traffic.test.js`, new test "car–car guard". It runs 3 sites × 60 s and counts car bodies and bus front sections (rear sections excluded): at most 3 overlapping pairs are allowed, and more than 50 % of cars must be moving. It passes. Traffic tests: 31/31 pass with `CI=1`.
  - Without `CI`, the two "< 1 ms per step" timing asserts failed while the load average was 170. HEAD fails them the same way.
- Full `CI=1 npm test`: 347 of 351 passed on the first run. Of the 4 failures:
  - `placement: shipped parked cars` is mine, and is now fixed by the re-validation above. Traffic is 31/31 after it.
  - The other 3 belong to other owners and their work in progress:
    - roads: `render geometry fits the budget`;
    - roads/walls: `through-tunnels run on the grade between their portals`;
    - walls: `no wall point on a rideable way surface`.

## Budget
- Draw calls and triangles: unchanged. Data: `parked.json` 15,047 bytes.
- No per-frame allocations:
  - People: `treadY` runs only for walkers on steps edges. It makes 10 heightfield samples, with no allocation.
  - Traffic: one extra preallocated box (`gP`), and the depth test is scalar only.

## For other owners
- **roads:** 16 of the 587 stair ways are not 2.2 m wide. People assume a half-width of at least 1.1 m on stairs, because the walk lanes in `people.bin` are narrowed off façades and lose the real width. A 1–1.5 m flight on a cross-slope can leave a walker a few centimetres above its treads. If roads wants exact widths, a stair-width byte in the people edge format would fix it (people owner, a later round).
- **traffic, a later round:** the last 19 overlap pairs are articulated-bus rear sections sweeping cars that wait at the start of short lanes, for example lanes 982/364 at J187 and 1054/1052 at J398. Fixing them needs a bus to check its rear sweep before it commits to a junction.
