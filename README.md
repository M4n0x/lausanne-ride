# Ça monte — Lausanne à vélo

Ride a bike around Lausanne in your browser. The game opens with a flyover from Lake Geneva, up over
Ouchy, the Gare and the Flon to the cathedral. Then it lands you on a bike by the lake at Ouchy, and
you can ride anywhere: along the quays, up Avenue d'Ouchy, under the Grand-Pont and up the Escaliers
du Marché to the old town and the Cathédrale, 156 m above the lake. *Ça monte*: it's uphill.

**Play: https://m4n0x.github.io/ca-monte/** (desktop browser with WebGL 2; best with a keyboard)

## Controls

| Key | Action |
|---|---|
| W / ↑ | pedal |
| S / ↓ | brake, then reverse |
| A / D, ← / → | steer |
| Shift | e-assist |
| Space | brake (during the flyover: skip the intro) |
| E | check in at a bike-share dock |
| C | camera: chase / first person / cinematic |
| B | bell |
| R | respawn at the last safe spot |
| M | big map |
| H | help |
| N | sound on/off |
| F | fullscreen |
| Esc | menu: ride from any dock, quality, credits |

Ground too steep to ride, such as stairs, is no dead end: keep pedalling and the rider gets off and
pushes the bike up.

## What's in it

- **Terrain:** swissALTI3D at 2 m, draped with SWISSIMAGE aerial photos, with procedural ground
  detail at street level.
- **City:** about 2,900 buildings, including the cathedral: swissBUILDINGS3D LOD2 plus OpenStreetMap. Streets, squares,
  stairs and 52 bridges come from OpenStreetMap and Overture, the Grand-Pont with its arches.
- **Setting:** Lake Geneva, with the Chablais Alps and the Dents du Midi across the water, and the
  Jura behind the city.
- **Street life:** trees, lamps, benches, fountains, 21 generic bike-share docks to check in at, and
  18 landmarks to discover.
- **Sound:** procedural, with no audio files.

The bike-share docks are generic. They aren't affiliated with any operator: Lausanne's former
PubliBike network has gone, and today's shared bikes are dockless. Dock sites come from former
station locations in OpenStreetMap history plus the main squares.

## How it was built

The game was built by a fleet of AI agents (Claude Code), each with one small job:
- **World:** the terrain, the buildings, the roads, the trees, the docks, the sky, the lake, the
  flyover, the HUD, and so on.
- **Testing:** a robot cyclist rides every street and path looking for places where a rider gets
  stuck, then fixer agents repair those spots. The robot covers 99.9 % of the 6,000 ways in
  about 15 s (`node tools/robot.mjs`).
- **Speed:** a small perf team works on load time, measured with a throttled benchmark
  (`node tools/bench-load.mjs`).

`ARCHITECTURE.md` is the contract the agents worked from. `reports/` holds their reports.

## Develop

```sh
npm install
npm run dev          # http://127.0.0.1:5173/  (?skipIntro, ?robot=1, ?spawn=dock:gare, ?debug)
npm test             # node:test, about 125 tests
npm run build        # static site in dist/ (deployed to GitHub Pages by .github/workflows/pages.yml)
```

The data in `public/data/` is pre-baked. The scripts in `pipeline/` regenerate it from the open
sources: Python 3 with numpy, scipy, shapely, pyproj, pillow and pyogrio; raw downloads go to the
git-ignored `data-raw/`. Each pipeline folder has a README.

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
- **Terrain Tiles on AWS** (Mapzen/Tilezen) for the distant mountains, built from SRTM (NASA),
  EU-DEM, ETOPO1, GMTED and other sources. EU-DEM was produced using Copernicus data and
  information funded by the European Union. See
  [the attribution list](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- **Sentinel-2 cloudless 2016** (https://s2maps.eu) by EOX IT Services GmbH, containing modified
  Copernicus Sentinel data 2016. CC BY 4.0.

Made with [three.js](https://threejs.org/) and [Vite](https://vite.dev/).
