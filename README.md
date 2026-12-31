# Lausanne Ride — Ça monte

Ride a bike around Lausanne in your browser. The game opens with a flyover from Lake Geneva, up over
Ouchy, the Gare and the Flon to the cathedral. Then it lands you on a bike by the lake at Ouchy, and
you can ride anywhere: along the quays, up Avenue d'Ouchy, under the Grand-Pont and up the Escaliers
du Marché to the old town and the Cathédrale, 156 m above the lake. *Ça monte*: it's uphill.

**Play: https://m4n0x.github.io/lausanne-ride/** (desktop browser with WebGL 2; best with a keyboard. A phone shows a page with the link to take along to a computer)

## Controls

| Key | Action |
|---|---|
| W / ↑ | pedal |
| S / ↓ | brake, then reverse; hard in a bend the back wheel slides |
| A / D, ← / → | steer |
| Shift | e-assist |
| Space | jump: over kerbs, steps, benches and low walls (during the flyover: skip the intro) |
| E | at a story post, hear its story again |
| C | camera: first person / behind the bike / cinematic (your choice is remembered) |
| Hold the mouse button and drag | look around, also up at the towers |
| B | bell (your first ride starts with it) |
| R | respawn at the last safe spot |
| U | at an entrance of the m2: take the metro with your bike; then board, and get off at the next stop |
| M | big map |
| H | help |
| N | sound on/off |
| F | fullscreen |
| Esc | menu: stories, stations, new ride, quality, credits |

Ground too steep to ride, such as stairs, is no dead end: keep pedalling and the rider gets off and
pushes the bike up.

## What's in it

The goal is a city you could mistake for the real one on a clear early-summer evening. Everything
comes from open data or is drawn by us.

- **Terrain and light:** swissALTI3D at 2 m, brought up to date with the laser points of 2025, draped with SWISSIMAGE aerial photos, with CC0 ground
  materials at street level. A physical sky with haze and with clouds from a real sky photo, the low sun of the golden hour with
  shadows in three cascades, sky light that knows how much sky each street sees, ambient occlusion,
  bloom and filmic tone mapping.
- **City:** about 2,800 buildings from swissBUILDINGS3D, with roof colours from the aerial photos and chimneys and dormers from the laser survey.
  Façades follow each building's construction period from the federal building register: old-town
  houses with shutters, Belle Époque stone, interwar render, post-war concrete, modern glass, with
  shopfronts and interiors behind the glass. About 500 fronts have the colour, storeys, shutters and awnings that
  open street photos show. Hand-built models of the landmarks: the cathedral with
  its towers, buttresses and the Portail Montfalcon, the covered Escaliers du Marché, the Fontaine de la Justice, the Hôtel de
  Ville, the Palais de Rumine, Château Saint-Maire, Église Saint-Laurent, Saint-François, the Gare,
  the Flon warehouses with the Fnac, Tour Bel-Air, the Interface Flon, the Château d'Ouchy, the Beau-Rivage Palace,
  the Hôtel d'Angleterre and Place du Port, the Musée Olympique, Tour Haldimand, the Église
  Anglaise and the mudac / Photo Elysée cube at Plateforme 10. Since then about 40 more, measured in the laser points
  of 2025 and drawn after free photos: the station of 1916 with its halls, its platforms and the ways under the tracks, the art museum (MCBA)
  and the square of Plateforme 10 with its arches and the open turntable, two of the houses above it, the Tribunal fédéral, the Palais de justice, the Parliament, the Académie, the
  Tour de l'Ale, the Basilique Notre-Dame and other churches, the synagogue, the Opéra, the Capitole with its neon sign,
  the Casino de Montbenon with its garden and the water mirror on the esplanade, the police headquarters, the eye hospital, the old hospital at the Rue Mercerie, the Cinéma Moderne, the Lausanne Palace, the Savoy, the Hôtel de la Paix, the pool of Mon-Repos, the Piscine de Montchoisi with its grandstand of 1942, the CHUV with its
  neighbours, the Pavillon thaïlandais in the Parc du Denantou, and the glass-roofed Galerie Saint-François, which you can ride through.
- **Places as they are today:** the Place de la Riponne with the wooden stage and the painted ground it has had since 2025, the
  Olympic countdown clock in Ouchy, which counts for real, the low wall along the Quai de Belgique with its steps down to the lake, the chess
  boards, the swimming docks and the famous bench with its view, the station's south entrance on the Rue du Simplon,
  the gravel works by the lake with their crane, the terminus of the new tram on the Place de l'Europe under the Passerelle
  Lucy-Dutoit, the planters and the play hexagon on the Place du Tunnel, the arcades at the Riponne, and 48 school buildings that look like schools.
- **Streets:** roads, squares and stairs from OpenStreetMap, at the height the laser survey gives them.
  The kerbs and pavements of all 80 km of streets are measured in the laser points of 2025, the paint on them (bus and
  cycle lanes, crossings, arrows, stop lines) in those, on the aerial photo and on street photos of autumn 2024, mark by mark. 91 bridges and footbridges, among them the Grand-Pont's stone arches,
  the Pont Chauderon and the Pont Bessières.
  About 4,000 retaining walls and tunnel portals, 73 km of them, hold the banks along the steep streets, most of them
  found in the terrain survey because no map has them. Some 500 flights of stairs and 12 subways for people on foot join the
  streets above and below. Eight tunnels are open to ride through, among them the
  passage that takes the Escaliers du Marché under the Rue Pierre-Viret, some 55 passages lead through the
  houses, and sports grounds have their real surfaces and lines.
  Street furniture: tl stops and shelters, traffic lights that cycle, blue street-name plates, road
  signs, post boxes, hydrants and more.
- **Transport:** tl buses and trolleybuses on their real lines with real destinations ("2 Désert"),
  stopping at the real stops under their overhead wires. You can take the m2 with your bike: ten stations from Ouchy to the CHUV,
  each with a hall of its own after photos of the real one, and the ride through the tunnels, seen from your place, the saloon or outside. The M1 where it runs in the
  open, tram line 5 on its concrete bed, and SBB trains at the Gare. Eleven kinds of cars with drivers, indicators and wheels that steer;
  4,900 more stand in their measured parking places, beside 1,000 scooters and motorbikes. Where a street is too narrow for two, they take turns. You can ride into a dozen car parks, and under
  the roof of the filling station at Saint-François.
- **Shops:** about 3,350 signs from OpenStreetMap and Overture places: Migros, Coop, pharmacies,
  banks, cafés, hotels, the Pathé. About 140 well-known brands show their real logo, to help you find
  your way; the logos are trademarks of their owners and only depict the real shops (sources and
  licences: `pipeline/signs/logos/SOURCES.md`). The other signs are drawn by us. About 70 well-known cafés, bars and
  restaurants have their own colours, terraces and parasols (`pipeline/signs/VENUES.md`).
- **People:** up to 600 pedestrians around you walk the pavements, sit on benches and terraces, wait at
  stops, and step aside for your bike. They and the rider are avatars from Microsoft's Rocketbox library,
  with photographed faces and clothes and motion-captured walks.
- **Nature:** 29,000 trees placed and sized from swisstopo's LiDAR, lawns and hedges, and Lake Geneva
  with waves, reflections and moored boats, under the Chablais Alps and the Dents du Midi.
- **Sound:** hear waves by the quays, French conversation at café tables, footsteps beside walkers and
  tyres as cars pass. Wind and freewheeling follow the bike, and a wall answers with a knock. Background
  voices recede when Noélie speaks, and the tyres rumble less on cobbles.
  The game mixes generated audio clips with procedural sounds such as fountains and church bells.
- **Game:** ride anywhere and discover 21 stories in any order, told by Noélie, the guide on the radio. Each has a post with a glowing
  ring and a red diamond: ride in, and she tells you about what you see. Once told, the post goes quiet.
  Look up at the cathedral tower: she stands there and waves.
  Ride past any of the 22 generic bike-share stations and you can start again from there.
- **Languages:** French, German and English, texts and voice. Switch on the loading screen or in the pause menu.

The bike-share docks are generic. They aren't affiliated with any operator: Lausanne's former
PubliBike network has gone, and today's shared bikes are dockless. Dock sites come from former
station locations in OpenStreetMap history plus the main squares.

## How it was built

The game was built by a fleet of AI agents (Claude Code), each with one small job:
- **World:** the terrain, the buildings, the façades, the roads, the trees, the docks, the sky, the
  lake, the buses, the metro, the trains, the shop signs, the people, the flyover, the HUD, and so on.
- **Testing:** a robot cyclist rides every street and path looking for places where a rider gets
  stuck, then fixer agents repair those spots. It rides 800 km and covers 100 % of the 6,000 ways
  in about 20 s (`node tools/robot.mjs`). A dock tester checks every bike dock in a real browser
  (`node tools/dock-tester.mjs`).
- **Speed:** a small perf team keeps loading fast, measured with a throttled benchmark
  (`node tools/bench-load.mjs`): the first frame of the flyover shows after 5.9 s at 25 Mbit/s and 10.5 s at
  10 Mbit/s. The very first visit takes about 4 s longer, because every shader is made behind the loading screen
  instead of freezing the picture later. A frame then takes 11 to 14 ms (Apple M5 Pro, 1728 × 1117 window at
  pixel ratio 2).
- **Reality check:** 31 photos of the same viewpoints, laid side by side with game frames
  (`tools/ref-pairs.py`).
- **Visual QA on the road:** a swarm of Gemini inspectors rides every street of six districts,
  stopping every 45 m (`tools/road-views.mjs` makes the stops), and logs each visual defect with a
  crop and an owner (`tools/qa-merge.mjs` merges them). The first pass found 177 issues; the fixer
  agents worked through them. Codex reviewed the rider, above all the hands on the bars; its patches
  were applied.
- **Clean console:** `node tools/console-check.mjs <url> --visit start,gare,europe,cathedral` loads
  the game, teleports through the city and lists any failed request or console error.
- **No holes:** `node tools/hole-scan.mjs --url <url> --out <dir>` paints the sky magenta and looks along every
  street and path from a rider's head, 50,000 pictures; a magenta pixel below the horizon is a hole in the city.
  With `--inside` it finds openings in walls, through which one sees out behind a building;
  `tools/see-through.mjs` does the same for the cathedral's model without a browser.
  `tools/wall-mounts.mjs` checks that every street-name plate and lantern hangs on a wall.
- **No flicker:** `node tools/speckle-scan.mjs --url <url> --out <dir>` draws every view twice, 3 mm apart. A real detail
  hardly changes; a pattern finer than the screen, or two surfaces in the same place, changes completely.

`ARCHITECTURE.md` is the contract the agents worked from. `reports/` holds their reports.

## Develop

```sh
npm install
npm run dev          # http://127.0.0.1:5173/  (?skipIntro, ?robot=1, ?spawn=dock:gare, ?fps=120, ?debug)
npm run explore      # http://127.0.0.1:4400/?report: ride and fly, mark what looks wrong
npm test             # node:test, about 1,950 tests
npm run build        # static site in dist/ (deployed to GitHub Pages by .github/workflows/pages.yml)
```

The data in `public/data/` is pre-baked. The scripts in `pipeline/` regenerate it from the open
sources: Python 3 with numpy, scipy, shapely, pyproj, pillow and pyogrio; raw downloads go to the
git-ignored `data-raw/`. Each pipeline folder has a README.

### Explore and report

`npm run explore` opens the game with a way to say "this is wrong": **P** stops the picture (click the spot, drag to draw, type a
note, Enter), **V** switches between riding and flying, **G** goes to a street or place, **L** lists what was reported.
Reports are folders in `reports/notes/` on your computer; `node tools/notes.mjs list` prints them, and marks them as fixed
so that they come up under "To check" in the game. It is a tool for building the town: the public site does not have it.

## Data sources and licences

- **swisstopo:** swissALTI3D, SWISSIMAGE and swissBUILDINGS3D. © swisstopo, free geodata of the
  Swiss Confederation (OGD).
- **OpenStreetMap:** streets, paths, squares, trees, street furniture and landmarks.
  © OpenStreetMap contributors, available under the
  [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/). The data derived
  from OpenStreetMap in `public/data/` (roads, props, trees, docks, landmarks) is available under
  the ODbL too.
- **Overture Maps Foundation:** places, buildings and transportation, used for matching and
  filling gaps. CDLA-Permissive-2.0, or ODbL where derived from OpenStreetMap.
- **swisstopo swissSURFACE3D** (LiDAR, 2025) for the ground, the walls and roofs we measured, tree positions and heights, and
  the grass and hedges.
- **Federal Statistical Office:** Federal Register of Buildings and Dwellings (GWR/RegBL), for
  construction periods. Open data; source: FSO.
- **Microsoft Rocketbox Avatar Library:** the rider, Noélie and the pedestrians. © Microsoft Corporation, MIT
  License (`LICENSE-rocketbox.txt` in `public/data/people/`, `public/data/rider/` and `public/data/noelie/`).
- **CC0 textures** from [ambientCG](https://ambientcg.com) and [Poly Haven](https://polyhaven.com); each
  set's source is listed in `public/data/materials/<set>/source.json`.
- **Fonts on shop signs:** SIL Open Font License 1.1 (Libre Baskerville, Oswald, Inter and others; see
  `public/data/signs/source.json`).
- **Terrain Tiles on AWS** (Mapzen/Tilezen) for the distant mountains, built from SRTM (NASA),
  EU-DEM, ETOPO1, GMTED and other sources. EU-DEM was produced using Copernicus data and
  information funded by the European Union. See
  [the attribution list](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- **Sentinel-2 cloudless 2016** (https://s2maps.eu) by EOX IT Services GmbH, containing modified
  Copernicus Sentinel data 2016. CC BY 4.0.

Made with [three.js](https://threejs.org/) and [Vite](https://vite.dev/).
