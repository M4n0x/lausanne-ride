# Round 6: tunnels (Barre, Fraisse, Ouchy rideable)

## Result

**Fixed.** All 6 mouths can now be ridden at full throttle. The bike rides through at road level and comes out the far mouth.
- 5 of 6 runs exit within the 20 s in-browser probe.
- Fraisse north climbs a 12 % grade at 11 km/h without assist. It reaches 43 of 53 m at 20 s and is never blocked. Headless, it exits.
- Before: the bike stopped 0.5–3 m before every mouth. Shots: `reports/integration-w12/tunnel-probe/*.png`.
- After: `probe/*.png` (end of each 20 s run) and the log below.

| mouth | progress at 20 s (m, barrel length) | y inside |
|---|---|---|
| barre-east | 115 (54.7) | 516.9–517.0 |
| barre-west | 91 (54.7) | 516.9–517.0 |
| fraisse-north | 43 (53.4), climbing | 436.2 → 441.3 on the grade |
| fraisse-south | 168 (53.4) | 442.5 → 436.5 on the grade |
| ouchy-north | 69 (37.6); then stops at building:1711 well past the mouth | 442.7 → 441.1 |
| ouchy-south | 57 (37.6) | 441.1 → 442.7 |

Scripts:
- `probe-long.mjs`: `probe-tunnel.mjs` with 20 s runs.
- `sim.mjs`: the same six runs headless with the real physics.
- `sim-top.mjs`: every street over a tunnel, both directions.
- `shots-inside.mjs`, `shots-top.mjs`.

## Design

### Tunnel floor: `src/physics/collision.js`
- `addTunnel(points, width)` stores deck segments with `tun: true` and a ceiling. It also adds side walls from 0.5 m below the floor up to the ceiling.
- `groundAt`: a tunnel floor counts when the feet (`yRef`) are less than `TUNNEL_REACH` = 2.6 m above it. In that case it replaces the terrain, which is the hill the heightfield still models. Higher up, the terrain wins as before.
  - It returns `deckKind 'tunnel'`, `onDeck` and `ceil`.
  - `yRef = Infinity` still returns the top surface, so spawns, teleports and `createBikeState` land on the hill as before.
- Camera helpers:
  - `tunnelAt(x, z, y, out)`: a volume test, from 1 m below the floor up to the ceiling.
  - `ceilingAt` and `floorAt` build on it.

### Walls colliders: `src/world/walls/colliders.js`, barrel and portal handling only
- **Barrels** become `addTunnel` floors.
  - The floor runs 2.9 m past each barrel end along its grade (`TUN_EXT`). The barrel ends sit at the portal faces, and the ground shader already discards the terrain ramp that far out of each mouth (`uHoleC` 2.9 m).
  - Without that extension, Barre west still stopped 3 m out on the terrain ramp in front of the face.
  - The side walls start at the face.
- **Portals with `thru`** become 3 pieces: the headwall left and right of the opening at full height, plus a lintel from `y0 + open height` to the top.
  - The wings and other portals are unchanged.
- No data change: `walls.json.gz` and `pipeline/walls/build.py` are untouched, so no terrain re-bake was needed.

### Cameras: `src/player/camera-rig.js`, `src/player/chase-camera.js`
- Inside a tunnel volume, the ground is the floor, not the hill. This applies to `groundY` and to the terrain sight-line test in `clearTerrain`.
- The tunnel ceiling joins the existing camera-ceiling cap (`ceilingAt` → `boomCap` / `applyCeiling`). The chase camera stays below `ceiling − 0.3`.
- The chase camera sits about 2.2 m above the floor, with 4–5 m ceilings. The first-person eye stays at the rider's head (`inside/log.json`).
- Shots: `inside/<mouth>-{entry,mid}-{chase,first}.png` show the lit barrel, the far-mouth daylight and solid walls, with traffic driving through.

### Robot: `src/robot/graph.js`
- A tunnel way is routed when every point of it is inside a tunnel volume, at the height of its `ys`. This gives exactly the 3 through-tunnels.
- Its `ys` is the route height, as for bridges, so teleports land inside.

## Street over each tunnel: still rideable at surface level
- Headless (`sim-top.mjs`): Rue de la Barre, Place du Nord and Placette du Tunnel over Barre, both directions, 6 of 6 ok. The bike stays on the terrain and never drops into the tunnel.
- In browser (`top/*.png`, `shots-top.mjs`): rides across the Barre streets, the Fraisse hill and the Ouchy railway embankment all stay on the surface (y − terrain = 0).
- Over the hill, the floor only takes over at the mouths, where the terrain is already cut away by the shader: the first and last ~5 m. Elsewhere the cover is ≥ 2.6 m above the floor.

## Robot (`robot/stuck.json` vs `reports/robot/w12-final/stuck.json`)
The checkout also carries other fixers' in-flight data changes, so not every difference is mine.

| | w12-final | now |
|---|---|---|
| actionable | 91 | 75 |
| clusters | 224 | 177 |
| ledge / wall-on-way (actionable) | 60 / 25 | 48 / 20 |
| tunnel ways skipped | 113 | 110 (the 3 through-tunnels are routed) |
| routes done / failed:blocked | 5865 / 14 | 5875 / 12 |
| stalls | 359 | 299 |

- **Gone:** the actionable portal ledge at the Barre west mouth (Place du Tunnel, 122, −1263.9, `wall:walls:portal`).
- **New, non-actionable:** 3 single hits where sidewalk footways end against a headwall or the barrel wall beside the opening:
  - 1421314418 and 1034154455 at Fraisse south;
  - 1255197341 at Barre west.
- **Fall-through** at (21.3, −1015.3), footway 110450763, on a bridge deck: the same spot was a deck-gap in w12-final, and there is no tunnel near it.

## Tests
- `test/bike-physics.test.js`, `test/bike-physics-robust.test.js`, `test/robot.test.js`, `test/walls.test.js`: 33 / 33 pass.
- New `test/tunnel.test.js`, 4 tests:
  - floor vs hill;
  - riding through both ways, walls, hill top;
  - real barrels → floors, with portals open at road level;
  - the graph routes only the barrel tunnels.
- `npm test`: 343 tests, 335 pass and 8 fail. None of the 8 is in my area:
  - **5 pass when re-run on their own:** they failed on timing or budget while the robot was running in parallel. Traffic sim, render budget, Bel-Air, crowd, buildings budget.
  - **3 come from other owners' in-flight data,** and none of them uses the tunnel code:
    - `roads.test.js` "through-tunnels run on the grade": the assertion "Barre ribbons drawn" fails on roads' modified `roads.json` / `render.json`.
    - `roads.test.js` "render geometry fits the budget" failed in the full run.
    - `traffic-placement` "shipped parked cars pass every rule" reports 6 kerb violations around (−562, 640).

## Budget
- Render: no change (no geometry, no draw calls).
- Colliders: walls 5547 → 5771 in the robot world, though other fixers' data also changed. The tunnel part is 12 extra portal pieces, about 30 barrel side walls and 15 deck segments.
- Per frame: no allocations. The camera rig now calls `collision.ceilingAt` at 9 points and `floorAt` at 6 points per frame; each is a grid-cell lookup.

## For other owners
- **walls (`index.js` / `build.py`), props/rail:**
  - At Ouchy the cover is thin: the hill is at about ceiling height, 446.6–446.8 against 446.5–447.2. In `inside/ouchy-north-entry-chase.png` and `ouchy-south-mid-chase.png`, the railway fence's chain-link, a box and some grey coping slabs (railway or wall pieces on the hill) hang down through the barrel ceiling.
  - Either clip those to above the ceiling or drop the Ouchy ceiling a little.
- **roads:** the sidewalk footways that run into the headwall beside the opening (above) could stop at the mouth or continue on the tunnel road.
- **tools/robot.mjs** (not mine): its README text still says "not tunnels". The 3 through-tunnels are now routed.
- **bridges/robot classification:** tunnel floors report `onDeck`, so a blocker inside a tunnel would be classified as owner `bridges` (`src/robot/problems.js`). None occurred.
