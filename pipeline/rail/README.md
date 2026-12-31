# pipeline/rail — Gare de Lausanne and the SBB line through the core

Owner: rail agent. Runtime: `src/world/rail/` (layer `rail`, colliders `rail`).

## Sources

- **OpenStreetMap** (ODbL) via Overpass, cached in `data-raw/rail/overpass.json` (query `data-raw/rail/q.txt`;
  `q2.txt` / `overpass_platforms.json` = the platform areas check: none are mapped at the Gare, so platforms
  are inferred, see below). Fetched once with a `ca-monte-build/0.1` User-Agent.
- **swissALTI3D** through the game heightfield `public/data/terrain/height.bin` (`hf.py` samples it exactly
  like the terrain mesh triangulates it).
- **SWISSIMAGE** tiles already in `public/data/imagery/high/` (`ortho.py`) for the plan check only.
- **Roads layer** `public/data/roads/roads.json` (read only) to leave gaps in the fence colliders where streets
  and paths meet the track field.

## Run

```
.venv/bin/python pipeline/rail/build.py            # ~1 min → public/data/rail/{rail.json.gz,colliders.json}
.venv/bin/python pipeline/rail/build.py --plan     # + reports/rail/plan.png (ortho underlay)
```

## Steps (build.py)

1. Standard-gauge `railway=rail` ways (no tunnels / building passages), clipped to the core with synthetic end
   nodes, centripetal Catmull-Rom at 1 m.
2. Bed level: DTM along each point's tangent (±28 m) closed over narrow dips (underpasses below rail bridges:
   the bare-earth DTM has no bridges), Gaussian along the track, averaged at shared nodes, bridges straight;
   then a floor so the ballast stays above the ground across its whole width. What stands 0.2 m and more over the
   middle of the bed is something else and lifts nothing. RDP-simplified (2.5 cm) for output. The bumps of the
   survey (heaps of ballast, planks, waggons) are taken out of the ground before that by
   `pipeline/terrain/rail_beds.py`, the last step of the bake (w30): they came up between the sleepers.
   At load `src/world/rail/track.js` lifts a shoulder that the ground overtops, but never on to the bed of a nearer
   track; where the ground still looks out between the sleepers it is gravel (`railBeds` in `pipeline/cover/install.mjs`).
3. Switches (nodes of degree ≥ 3), buffer stops, signals (OSM `railway=signal`, mast or gantry).
4. Platforms `platforms.json`: track pairs (`a`, `b` = OSM `ref`; `more` = ways without a number that carry one of its tracks on) and the x range (`x0`, `x1`); edges at 1.68 m from the
   axes, or farther from the track where `in` says so ([x of the edge at `a`, m]); a platform with a track on one side only has a width (`w`). Top = rail + 0.55 m (P55), or as surveyed
   (`top`: [x, height], all four platforms, laser of 2025; between the ends of the big roof, under which the laser does not get, straight): a surveyed top is used as it is, any other never lies under the
   ground (`src/world/rail/platforms.js`). `gmin` = the least distance of the two tracks for which there is a platform between them. The canopy is the union of the OSM `building=roof` parts (drawn by
   the buildings layer, used here to keep masts out).
   (w30) `open` in `rail.json.gz` = the cuts of the stairs and ramps that come up on a platform (`PLATFORM_STAIRS` in `pipeline/metro/wells.py`: run `pipeline/metro/build.py` first): the slab is drawn
   and carries around them (`platforms.js`, `structures.js`), and the ballast that runs on for 2.7 m under a platform ends at their walls (`room()` in `track.js`). Tests: `test/gare-stairs.test.js`, `test/gare-platform.test.js`.
   (w30) Their look (`structures.js` `SIDE`, `materials.js` kinds 1, 4, 5) is taken from photos of 2010 to 2019: from the edge 14 cm of pale coping, worn asphalt, a dark seam, from 0.66 to 1.03 m the white
   line with six ribs, asphalt; at the side 0.28 m of coping, under it a course of brown stone that stands out 15 cm (the old, lower edge), a pale footing.
   The track (w30): `sleepers.json` = the ways whose sleepers are of pale concrete in the aerial photo of 2023, all others are dark wood (`c` in `rail.json.gz`); colours of bed, wood and rails are medians
   of that photo along 26 km of track. The stones are a tile made at load (`src/world/rail/stones.js`: ten thousand broken blocks seen from above); near the camera the shader looks into it from the side
   and asks which stones the sun reaches. Test: `test/rail.test.js`, which also asks that no face of the layer is drawn inside out (the rails were until w30).
5. Catenary: supports every ~54 m along electrified tracks, grouped across parallel tracks → portals (≥ 3
   tracks) or single masts with cantilevers, none of them in a street, service way or path (`in_way`); wires per track with stagger, messenger, droppers.
6. Train routes: edge graph split at junctions, Dijkstra without reversals from the west edge to the Bern and
   Simplon lines through each platform track; stop = platform centre. Stabled sets on long east sidings.
   (w19) Along the terrace beside the arch of the Avenue d'Ouchy the mapped siding runs on the very edge, 8 m over the yard: there the ground is
   taken at the foot of its wall (`TERRACE` in `build.py`). The line itself is about 2 m too near to the wall.
7. Fences: outline of (track beds ± 3.3 m ∪ platforms), 12 m wall segments with the vertical extent
   [bed − 1, bed + 2.6] so road bridges above and underpasses below stay open; open over rail bridges and
   where a street/path meets the outline. Visual fences (chain-link) only away from platforms, and not where a model draws the real one (`FENCED`: Plateforme 10, `test/railside.test.js`).
   (w29) Along a platform with a `house` (platform 1: from x to x the station stands on its north side) the walls close that side and one walks and
   rides out of the halls, so the fence stands along its edge to the tracks. Test: `test/gare-platform.test.js`.
   (w30) The islands are reached by their stairs, ramps and lifts: a fence stands along both of their edges, 0.4 m inside, and straight across both of their ends.

## QA helpers

- `vite-nohmr.config.mjs` — dev server without HMR (other agents' edits reload the page otherwise):
  `npx vite --config pipeline/rail/vite-nohmr.config.mjs --port 5282 --strictPort`.
- `train_views.mjs` → `reports/rail/views-trains.json` (camera views beside each train type standing at a
  platform, frozen timetable via `ctx.params.railAt`), for `tools/shot.mjs --views`.
- `carview.html?type=re460&view=q|front|side|back|top|atlas` + `carshot.mjs <outdir> "type=…&view=…"` —
  one car type in isolation (geometry / livery check).
- `pairs.py` — photo | game sheets from `reports/rail/ref/` (see `reports/rail/README.md`).
- `deck_check.py [rail.json.gz]` — counts masts, portals, cantilevers and wire spans that run into a road or foot
  bridge deck (`public/data/roads/bridges.json`). The build keeps supports out of deck footprints and gives the
  wires a reduced system height (flag 3 supports, `sysLo`) where they pass under a deck; no steel within 2.6 m
  (footbridge) or 4.6 m (road) above a deck, and no lattice portal alongside a deck (single masts there).

URL debug params (rail layer): `?railNow` (load at boot), `?railT=s` (shift the timetable), `?railAt=s`
(freeze the timetable at s seconds of the hour).
