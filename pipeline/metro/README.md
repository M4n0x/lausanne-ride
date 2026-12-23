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
     `tram_stop` nodes on it.
   - Heights: open ground = DTM (min over ±1.2 m, median-filtered); bridges = linear between their ends,
     except the Bessières deck (500.2–500.6 m, under the road deck at 509.5) and the deck over the Avenue
     Edouard-Dapples (422.3 → 421.2 m, from the parallel footbridge's deck); approaches ramp up at ≤ 10 %.
     Tunnels: linear between anchors, kept up to 7 m under the surface (hidden anyway).
   - `entrances[]`: hand-checked list `ENTRANCES` in build.py (OSM `subway_entrance` / lift / building ids in `osm`,
     Commons photos listed in `reports/metro/README.md` and `reports/fix-w14/metro/README.md`). `kind`: door,
     edicule, lift, station (Grancy), shelter (Ours), totem; `heading` = outward; `hide` = generic building ids
     the metro layer replaces; `totem` = [right, out] of the white sign column.
   - `stairwells[]`: open cuts `STAIRWELLS`: axis a -> b, width w, `prof` [[m, floor y]], `rim` [[m, ground left,
     ground right]], `cover` (from here on under a roof), `under` (ground dips below that roof: cut there too),
     `ends`, `doors`, `canopy`. Drawn by `src/world/metro/entrances.js`, cut out of the ground in
     `src/world/terrain/ground-shader.js` (20 hole slots; 8 road tunnels, 6 stairs + 1 `under`, 2 `holes`).
   - `holes[]`: track mouths whose terrain cell climbs inside the opening (Délices, Grancy). `top` stays below the
     ground behind the headwall, or the cut opens a hole in it (tested). `loadGroundHoles` sets all cuts at boot.
   - Délices: track heights there come from the untouched DTM (data-raw/terrain/height.orig.bin), not from the
     conditioned terrain: the two stages used to feed each other and dug a pit through the station slab.
   - `gaps[]`: where a bridge (roads.json) crosses open track: the fence colliders are cut there.
3. Checks: `pipeline/metro/ortho.py x z size out.png` (SWISSIMAGE crop + centrelines),
   `node pipeline/metro/bench.mjs [port]` (calls / triangles / update ms in the game),
   `pipeline/metro/pairs.py` (photo | game pairs), `pipeline/metro/sheet.py` (contact sheets).

Tram 5 (Lausanne-Flon – Renens-Gare, planned as "t1") entered passenger service on 13 December 2026
(Canton de Vaud / Ville de Lausanne press releases; transphoto.org: unit 1001 in service 14.12.2026), so it
is included: Stadler Tramlink, 45 m, 2.65 m, ultramarine cab ends, light-grey body, every 10 min.
