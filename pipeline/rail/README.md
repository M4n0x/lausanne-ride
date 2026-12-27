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
   then a floor so the ballast stays above the ground (lower side only, narrow bumps opened away so a
   platform's blurred edge in the 2 m DTM does not lift the rails). RDP-simplified (2.5 cm) for output.
   At load `src/world/rail/track.js` lifts a shoulder that the ground overtops, but never on to the bed of a nearer
   track; where the ground still looks out between the sleepers it is gravel (`railBeds` in `pipeline/cover/install.mjs`).
3. Switches (nodes of degree ≥ 3), buffer stops, signals (OSM `railway=signal`, mast or gantry).
4. Platforms `platforms.json`: track pairs (`a`, `b` = OSM `ref`) and the x range; edges at 1.68 m from the
   axes, top = rail + 0.55 m (P55); the canopy is the union of the OSM `building=roof` parts (drawn by the
   buildings layer, used here to keep masts out).
5. Catenary: supports every ~54 m along electrified tracks, grouped across parallel tracks → portals (≥ 3
   tracks) or single masts with cantilevers, none of them in a street, service way or path (`in_way`); wires per track with stagger, messenger, droppers.
6. Train routes: edge graph split at junctions, Dijkstra without reversals from the west edge to the Bern and
   Simplon lines through each platform track; stop = platform centre. Stabled sets on long east sidings.
   (w19) Along the terrace beside the arch of the Avenue d'Ouchy the mapped siding runs on the very edge, 8 m over the yard: there the ground is
   taken at the foot of its wall (`TERRACE` in `build.py`). The line itself is about 2 m too near to the wall.
7. Fences: outline of (track beds ± 3.3 m ∪ platforms), 12 m wall segments with the vertical extent
   [bed − 1, bed + 2.6] so road bridges above and underpasses below stay open; open over rail bridges and
   where a street/path meets the outline. Visual fences (chain-link) only away from platforms.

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
