# Boats pipeline (owner: boats agent)

```
node pipeline/boats/osm.mjs                 # OSM piers/breakwaters/ferry stops → data-raw/boats/osm_harbour.json
.venv/bin/python pipeline/boats/detect.py   # boats seen in SWISSIMAGE → data-raw/boats/detected.json
node pipeline/boats/build.mjs               # → public/data/boats/boats.json (~36 KB)
node pipeline/boats/measure.mjs --url "http://127.0.0.1:5259/?skipIntro&nohud" --views '<json>' --outdir reports/boats/x
```

- **detect.py**: a boat mask (bright gelcoat or blue covers, on the water mask, minus OSM pontoons) from the
  0.25 m orthophoto. Dense rows (Port d'Ouchy pontoons L/K/I/H, the breakwater, the east quay, the CGN west
  quay) are split by `rows.py` (occupancy profile along the row → one boat per gap, PCA heading, length
  from the depth profile). Isolated boats (Vieux-Port, CGN basin, Bellerive) come from connected components.
  Overlays: `reports/boats/pipeline/detect-*.png`.
- Bow direction: the orthophoto cue (narrow end) is ambiguous at 0.25 m, so row boats moor **bow to the
  pontoon**; swinging moorings keep the detected heading and get a buoy.
- **Port de Vidy** lies outside the orthophoto: rows along OSM pontoons A–F, both sides, 3.4 m pitch, 88 % full.
- **Steamer**: measured on the orthophoto (bow −541.9/996.3, stern −558.1/1056.9) at landing stage 3.
- **Pontoons**: OSM pier lines (non-area) that lie on the water mask.
- **Variety / spacing** (`build.mjs`): hull palette (whites, navy, varnished wood, greys…), rig height
  (`mast`), teak decks / wood planking (`finish`), freeboard jitter at runtime; bows kept ≥ 0.55 m off a
  pontoon edge and ≥ 1 m off a quay face; oriented-rectangle overlap pass (narrow beam, shorten, else drop)
  so no two hulls touch; `gap` = bow-to-face distance the bow lines stretch to (vertex shader).
- **CGN landing stage 3** (`src/world/boats/landing.js`): stage deck on piles (OSM 108522505), fender piles
  + walers, bollards, bow/stern lines and springs, two gangways, hut with CGN fascia lettering, pole sign —
  merged into the steamer mesh (no extra draw call). Text is our own stroke font.
