# Boats pipeline (owner: boats agent)

```
node pipeline/boats/osm.mjs                 # OSM piers/breakwaters/ferry stops → data-raw/boats/osm_harbour.json
.venv/bin/python pipeline/boats/detect.py   # boats seen in SWISSIMAGE → data-raw/boats/detected.json
.venv/bin/python pipeline/boats/berths.py --photo <tiles>   # the rows of Ouchy off the 10 cm photo → pipeline/boats/berths.json (committed)
node pipeline/boats/build.mjs               # → public/data/boats/boats.json (~36 KB)
node pipeline/boats/measure.mjs --url "http://127.0.0.1:5259/?skipIntro&nohud" --views '<json>' --outdir reports/boats/x
```

- **berths.py** (w19): the pontoons L/K/I/H, the mole, the Place de la Navigation and the Jetée d'Osches boat by boat on SWISSIMAGE 10 cm (summer 2023): unrolled along the
  pontoon or the measured edge of the quay, sheared to the slant of the boats, cut where water shows between them. Place, length, beam, heading, blue cover; what lies on land is left out, and no
  hull reaches over a measured edge or a jetty. `len` in `boats.json` is shorter than on the photo by what bow and stern reach past it (`FOOT` in `format.js`). It replaces the rows of detect.py.
- **detect.py**: a boat mask (bright gelcoat or blue covers, on the water mask, minus OSM pontoons) from the
  0.25 m orthophoto. Dense rows (Port d'Ouchy pontoons L/K/I/H, the breakwater, the east quay, the CGN west
  quay) are split by `rows.py` (occupancy profile along the row → one boat per gap, PCA heading, length
  from the depth profile). Isolated boats (Vieux-Port, CGN basin, Bellerive) come from connected components.
  Overlays: `reports/boats/pipeline/detect-*.png`.
- Bow direction: the orthophoto cue (narrow end) is ambiguous at 0.25 m, so row boats moor **bow to the
  pontoon**; swinging moorings keep the detected heading and get a buoy.
- **Port de Vidy** lies outside the orthophoto: rows along OSM pontoons A–F, both sides, 3.4 m pitch, 88 % full.
- **Steamer**: measured on the orthophoto (bow −541.9/996.3, stern −558.1/1056.9) at landing stage 3. Width over the paddle boxes 13.8 m,
  and the places of wheelhouse, funnel, sun roof and open decks from the same photo; heights, vents, masts and the paddle side from photos of 2015-2024 (`steamer.js`).
- **Pontoons**: OSM pier lines (non-area) that lie on the water mask, except the piers of `pipeline/shore/traced.json` (drawn by `src/world/shore`).
- **Vieux-Port**: the 15 boats there were measured one by one (`boats` / `boxes` in the same file) and replace the detector's.
- **Variety / spacing** (`build.mjs`): hull palette (whites, navy, varnished wood, greys…), rig height
  (`mast`), teak decks / wood planking (`finish`), freeboard jitter at runtime; oriented-rectangle overlap pass (narrow beam, shorten, else drop)
  so no two hulls touch; `gap` = bow-to-face distance the bow lines stretch to (vertex shader).
- **CGN landing stage 3** (`src/world/boats/landing.js`): stage deck on piles (OSM 108522505), fender piles
  + walers, bollards, bow/stern lines and springs, two gangways, hut with CGN fascia lettering, pole sign —
  merged into the steamer mesh (no extra draw call). Text is our own stroke font.
