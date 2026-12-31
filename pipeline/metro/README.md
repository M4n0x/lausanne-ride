# Metro pipeline (m2, m1, tram line 5)

Owner: metro agent. Output: `public/data/metro/metro.json` (~87 KB; loaded after `ready` by the layer and,
in the browser, by the colliders; the robot loads it at boot).

1. Raw data: `data-raw/metro/overpass.json` from Overpass (`data-raw/metro/overpass-query.txt`): the route
   relations of the m1 (79742 / 7664061), m2 (79743 / 4250695) and tram 5 with member geometry, railway
   ways, station / stop / `subway_entrance` nodes. Overpass timestamp is stored in `metro.json.source`.
2. `.venv/bin/python pipeline/metro/build.py` → `metro.json`:
   - `lines[]`: `{id, name, kind: m2|m1|tram, headway s, dwell s, vmax m/s, tracks: [dir0, dir1]}`;
     track = `{pts: [x, z, y, ...], flags: [...], s, stops: [{name, s}]}`, resampled every 4 m where
     visible (25 m in tunnels). Flags: 1 open air, 2 bridge, 4 covered, 8 inside the core.
     The tram 5 relations carry no ways yet: one way per direction (1265864958 / 1265864957) + the
     `tram_stop` nodes on it. `masts` = [m along the track, m to the right of it]: the nearest place clear of every carriageway.
   - tram line only (w19): `bed` = [[x, z, north, south, kind], ...] every 4 m along the middle between its tracks: how far the carriageway on each side
     is (0 none), kind 0 a bed of its own, 1 a street of concrete from kerb to kerb, 2 asphalt crosses the tracks; `cross` = m along the bed where a painted
     crossing of the survey leads over it; `platforms` = middle of the platforms, where the trams stop (`STOP_AT`; the props keep clear of bed and platforms).
   - Heights: open ground = DTM (min over ±1.2 m, median-filtered); bridges = linear between their ends,
     except the Bessières deck (500.2–500.6 m, under the road deck at 509.5) and the deck over the Avenue
     Edouard-Dapples (422.3 → 421.2 m, from the parallel footbridge's deck); approaches ramp up at ≤ 10 %.
     Tunnels and stations of the m2: the line as built, `profile_m2.py` (published slopes and heights, floors measured in the laser points; its head says what is
     guessed), since one can ride along; `test/metro-profile.test.js` holds slopes, depths and platforms. Tunnels of the m1 and the tram: linear between anchors,
     kept up to 7 m under the surface (hidden anyway).
   - `entrances[]`: hand-checked list `ENTRANCES` in build.py (OSM `subway_entrance` / lift / building ids in `osm`,
     Commons photos listed in `reports/metro/README.md` and `reports/fix-w14/metro/README.md`). `kind`: door,
     edicule, lift, station (houses of their own: Grancy, Jordils, the hall of CHUV), shelter (Ours), totem; `heading` = outward; `hide` = generic building ids
     the metro layer replaces (`hide_at` in build.py finds them by a point inside the house); `totem` = [right, out] of the white sign column. The sill (`y`) is the pavement 1 m in front
     of the middle of the door (w19); where a wall's grid cell still leaks through there, the ground 2 to 3 m out. A test
     holds every door within 0.15 m of it. Sign bands on glass are drawn once more for the side one sees through the glass.
     `roof` = height of the roof's top (a lift) or [height at x, z, rise per metre east, per metre south]; `low` = Bessières' lower canopy,
     `awning` = the glass canopy of Ours; for a station `side`, `deck`, `thick`, `over` (eaves) and `solid` (a rider cannot enter).
   - Entrances against the survey (w19): outlines and heights are read off the laser points of 2025, `test/metro-entrances.test.js` holds
     the measured rings, roofs and floors. Délices has no kiosk: two open cuts, 52 m long, stairs from the north and a ramp from the south, the
     door to the platform between them, a glass roof (`glaze`) over the middle. Jordils: a white house over the lift, a ramp of 65 m west of it,
     a stair along its east side and one at the north-east. The hall of CHUV lies under the street above it, only its glass front shows. The yard before it
     (579.05 m) is held by walls of `pipeline/walls/corners.py` (`chuv-…`), the broad steps are in `pipeline/stairs/by_hand.json`.
     `style: tower` (w19) = the public lift beside the obelisk of the Pont Bessières, no lift of the metro: `foot` = street at its lower door,
     `edge` = railing, stone post and glass round the pit beside it. The laser went through its glass: its place is where the survey has neither
     street nor pavement, and where the aerial photo of 2023 has its roof (0.5 m).
     `kind: below` (w19) = the lower way into Bessières for the platform towards Ouchy (`src/world/metro/bessieres.js`): stairs of two flights from the Rue
     Saint-Martin (492.55 m) to a hall under the pavement of the bridge head (496.45 m), measured in the laser points of 2025; what stands there from a free
     photo of 2025. The depth of the hall (3 m) and all behind its door are guesses. The steel stair by OSM 340412366 (499.3 to 501.05 m, x 221-225, z -730) is
     inside the station's front, closed to the street by a railing; the points rising from 500 to 511 m beside it are the face of the hill, not treads.
     Not in the survey, so from photos only: the northern lift house of Bessières, the lower door of Bessières.
   - `stairwells[]`: open cuts `STAIRWELLS` (`wells.py`, all fields explained there): axis a -> b, width w, `prof` [[m, floor y]], `rim` [[m, ground left,
     ground right]], `cover` (from here on under a roof), `under` (ground dips below that roof: cut there too),
     `ends`, `doors`, `canopy`. In a house (Place de l'Europe, w19) the level `y` and the height `cut` up to which the ground goes are given,
     the house is opened by `WALLS_BY_HAND` in `pipeline/buildings/build.py`, `enter` is where one comes in from the side. Drawn by `src/world/metro/entrances.js`, cut out of the ground in
     `src/world/terrain/ground-shader.js` (128 holes on the map, 24 per ground material; only the triangles beside a hole are drawn with the material that cuts).
   - Underpass stairs (w15), `UNDERPASSES` in `wells.py`: the same cuts without metro sign, lit band or doors; a dark
     passage at the foot. Everything that must keep off them reads `wells.py`: roads (squares cut, `ways` not drawn,
     `RESHAPE` for two mapped centre lines that ran through a pit), props, trees, grass, people, walls (`--wells`),
     canopy posts (`pipeline/buildings/well_posts.mjs`) and the ground round them (`pipeline/terrain/level_wells.py`).
     Where the floor starts at an open end, a riser closes the few centimetres to the ground beside it (`meshWell`): one saw
     the sky there.
     After a change in `wells.py`: level_wells, walls `--wells`, roads, metro, well_posts, props, trees, grass, people.
     Position, width and slope: SWISSIMAGE 10 cm (2023), swissALTI3D 0.5 m (2021); steps and handrails: OSM.
     Bellerive (under Avenue de Rhodanie) is 2 m deep here instead of 4.4 m: its floor lies below the lake, and the game's
     water runs on under all land at lake level.
     Vigie est: axis, length and vault from the laser of 2025 (w19).
     Guesses: Vigie ouest (no survey shows its pit: depth 3.6 m, opening 4.6 m), the dark passages behind every foot
     (not built), heights of the solid parapets (0.8-1 m), the skylight's glass, Kiosque: which side the passage leaves.
   - Stairs and ramps to the platforms of the Gare (w30), `PLATFORM_STAIRS` in `wells.py` → `platformStairs[]` with `platform`, `gh` (height of the parapets left and right), `bar` (steel rail
     over them), `wall` (their thickness); the ground under each platform goes in one piece, `platformHoles[]` (a square of the ground has few holes to give). They stand in the slabs of the platforms:
     `pipeline/rail/build.py` cuts those open (`open`), the ballast beside them ends at their walls (`src/world/rail/track.js`), roads, props and people keep off (`OPEN`).
     Places, lengths and 28 steps: OSM; walls 0.3 m thick and 0.88 m high, rails, where each cut closes: photos of 2004 to 2021. Order after a change: metro, rail, hero-gare, subways, people.
     The three stairs that go down inside the station's halls (`HALL_STAIRS`, field `hall`) stand in the same list; the floor over them belongs to the model of the station (`FREE` in `hall-plan.js`).
   - `holes[]`: track mouths whose terrain cell climbs inside the opening (Délices, Grancy). `top` stays below the
     ground behind the headwall, or the cut opens a hole in it (tested); where the ground there is lower (Grancy, under
     the station) `back` is the ceiling behind the headwall. `loadGroundHoles` sets all cuts at boot.
   - from Grancy to south of that bridge: the height of the bed is a table (`BED` in build.py), the laser points of 2025 between the rails. The track had
     followed the ground and the ground the track, up to 4 m down.
   - Délices, up to the bridge over the Avenue Edouard-Dapples: track heights there come from the untouched DTM (data-raw/terrain/height.orig.bin), not from the
     conditioned terrain: the two stages used to feed each other and dug a pit through the station slab.
   - `gaps[]`: where a bridge (roads.json) crosses open track: the fence colliders are cut there. With a fourth value 1:
     a level crossing of the m1 (fence open, road slabs with flush rails, `m1Track`).
   - m1 heights: the bed takes the ground on its uphill side (±1.6 m), median of five points, at most 6.5 % steep. The
     DTM cells mix it with the bank below, which gave 3 m steps and rails under the asphalt. `m1Track` holds the low side
     with a wall down to the ground.
3. Checks: `pipeline/metro/ortho.py x z size out.png` (SWISSIMAGE crop + centrelines),
   `node pipeline/metro/bench.mjs [port]` (calls / triangles / update ms in the game),
   `pipeline/metro/pairs.py` (photo | game pairs), `pipeline/metro/sheet.py` (contact sheets).

Tram 5 (Lausanne-Flon – Renens-Gare, planned as "t1") entered passenger service on 13 December 2026
(Canton de Vaud / Ville de Lausanne press releases; transphoto.org: unit 1001 in service 14.12.2026), so it
is included: Stadler Tramlink, 45 m, 2.65 m, ultramarine cab ends, light-grey body, every 10 min.

### Bed and stops of the tram (w19)

`src/world/metro/bed.js` draws the bed, `stops-plan.js` holds the stops in numbers (Node-safe: model, colliders and test read it), `stops.js` the models,
`stops-atlas.js` the pictures. Source: photographs of the first days in service on Wikimedia Commons (`Tram_Lausanne-20261217-12…27`,
`Tram_Lausanne-Renens_tests-01…15`); for comparison only, not in the repository.

| place | known from | guessed |
|---|---|---|
| bed: washed concrete, cross joints, pale edge stones | photos 13, 15 (Port-Franc), 19, 20 (EPSIC), tests-08…12 (a little west of the crossing at x -1110) | the same between those places |
| concrete from kerb to kerb, x -574 to -282 | photos 12, 13, 15, the map's `surface` | |
| asphalt over the tracks at x -594 to -576, -683 to -675, -891 to -875, -1124 to -1101 | the map: a carriageway crosses there | that it is asphalt there |
| gravel beside the slab at EPSIC | photo 19 | its width further west |
| Port-Franc: platforms 43.8 m, x -530.5 to -571.5 (the map has 30 m) | photo 15 solved from rails, kerbs and the cinema's corner, photo 13 for the scale | things on them to 1-2 m |
| EPSIC: platforms with slopes 45.4 m | the map, photos 19, 20 | places of masts and furniture to 3 m, the slopes' length |
| masts of the stops, lamps at EPSIC | photos 13, 15, 19, 20: always on the outer sides | |
