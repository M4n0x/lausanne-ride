# Signs (Wave 7, city life)

Storefront signs on Lausanne's streets: shops, supermarkets, pharmacies, banks, post offices, cafés, restaurants,
hotels, cinemas. Real names (OpenStreetMap + Overture). Chains carry their real logo (`logos/*.svg`, one colour atlas);
the other shops have text in an OFL typeface from one signed-distance-field atlas.

**Logos.** `logos/<id>.svg` + `logos/sources.json` (where each file comes from, its licence, what was changed;
`logos/SOURCES.md` is the readable version). They are trademarks of their owners, shown only to depict the real shops
in a non-commercial project. `logo_styles.py` says which shop names get which logo, the fascia colour behind it, its size,
blade sign and window vinyl. To add one: put the SVG there, add the `sources.json` entry and a `logo_styles.py` line, run
`build.py`. A logo no shop uses fails `test/signs.test.js`. Bike-share docks stay generic.

```
.venv/bin/python pipeline/signs/fetch_pois.py     # once: Overpass -> data-raw/signs/pois.json (cached)
# fonts: data-raw/signs/fonts/*.ttf + OFL-*.txt (google/fonts, ofl/<family>; see public/data/signs/source.json)
.venv/bin/python pipeline/signs/build.py          # -> public/data/signs/*  (TRACE=<name> prints placement; --fast while
                                                  #    iterating: bigger atlas files, don't commit those)
GAME_URL=http://127.0.0.1:<port> node pipeline/signs/raycast.mjs --probe    # where the rendered walls are (only what is new; --all)
.venv/bin/python pipeline/signs/build.py          # again when the probe found new positions
node pipeline/buildings/shopfronts.mjs            # glass shopfronts under the signs
.venv/bin/python pipeline/signs/logo_views.py out.json 'Migros#1' 'Zara@8'   # rider-height views for tools/shot.mjs
```

Check views (dev server on :5283): `views.py` writes `tools/shot.mjs` views (street cameras or "look at sign X"),
`shoot.sh` takes them with the other city-life layers isolated and makes a contact sheet; `raycast.mjs` (with `?keep`, else the
game frees the geometry it measures, `src/core/release.js`) hits the
rendered buildings (used to anchor hotel names on walls the footprint file lacks).

## Steps
1. **POIs.** Overpass: named `shop`, `amenity` (food, drink, bank, pharmacy, post, cinema, theatre, nightclub…),
   `tourism` hotels, `office` (insurance / estate / travel), `craft`, `healthcare`, fitness. Skipped: upper floors
   (`level` ≥ 1 or < 0) except hotels; ATMs, schools, doctors… Overture `place` fills gaps (storefront categories,
   confidence ≥ 0.75, with an address, no address-like names, none that says it is closed, and no company entry with a street but no
   number: its pin is the middle of the street, `street_only`). Dedupe: same name / brand within 25 m (OSM first).
2. **Walls.** `public/data/buildings/footprints.bin.gz` rings → facades (runs of nearly collinear edges; seams between
   rings of one building dropped; parts against another building dropped). A facade is *street facing* when a road
   centreline (`roads.json`, no tunnels / corridors) lies within 20 m in front of it with nothing built in between.
3. **Assignment.** Each POI → the nearest street-facing facade within 12 m (30 m for polygons, hotels, supermarkets,
   cinemas); unnamed service ways / footways cost +3 m. POIs on one facade split it at the midpoints between them
   (≤ 9 m per shop, 14 m hotels / supermarkets, 34 m big stores); closer than 2 m: the more important one wins.
4. **Height.** Fascia centre = street + 3.15 m (`base + plinth − 0.5` of the facade shader's shop fascia), at least
   2.75 m above the uphill end of the slot; bridges use the deck height. Where the buildings layer hangs awnings
   (`details.bin.gz`), signs go at least 0.28 m above the awning top so the canvas doesn't hide them; without room for
   that under the first-floor sills the name goes on the awning (chains: their fascia on the canopy front). One awning
   belongs to one shop.
   Where the street lies one or more storeys under the facade's ground floor, the sign goes in the storey on the street.
   Shortened names never end in "and", "de", "des"... Dark or brass letters on the shader's dark fascia get a light board.
5. **Styles**: `logo_styles.py` first (real logos), then the text table of `styles.py` for chains whose logo is missing,
   and neutral styles for the rest, hashed from the name: boards in 14 colour pairs, individual
   letters (painted or brushed metal, with a darker return for thickness), serif / sans / condensed / script, capitals
   set tight or spaced.
   Cafés and restaurants write their name on the awning valance when there is one; ~⅓ get a blade sign; every
   pharmacy gets the lit green cross; named hotels get their name on the main facade (hand-checked positions).
6. **Atlas.** Every glyph used, rendered at 4× and turned into a signed distance field (spread 7 px, 52 px/em),
   shelf-packed into one 2048² greyscale webp (lossless). Logos: one opaque tile per (logo, fascia colour) in
   `logos.webp` (138 px per metre, 10 px gutter in the fascia colour so mipmaps don't bleed); one-colour logos cut out
   of a wall or a window are glyphs of the SDF atlas (font `@<logo id>`).

**Schools** (w19): `build.py` puts the name of a school over its entrance; house, place and height come from `buildings/meta.json` (`schools`).

**Fronts under a terrace** (w19): a shop named in a bay of `pipeline/buildings/podiums.json` hangs in that bay, not on the house above the garden.

**Houses with a model** (`hidden.mjs`). The game leaves out every sign on a wall a model replaces. `build.py` asks the models which houses and which
parts of merged blocks that are, as the game does, and hangs the real names on the model's wall (flag 2: scanned by the probe, a smaller sign where there is
no flat spot). A model that writes names itself lists them (`ownSigns` in `hero-palud`): those get no second sign. After a change of a model: `build.py`,
`raycast.mjs --probe`, `build.py`. An edge of the outline without a drawn wall behind it (`seen_wall`) costs a shop 6 m: it goes to the next wall one sees.

## Venues (`venues.json`, `venues.mjs`)

The 56 best-known bars, cafés and restaurants, looked up one by one: `venues.json` says for each where it is (`osm`, `at`,
`door` on the right front), what its sign, front, awnings and terrace look like, and in `sources` where each fact comes
from; `general` lists what no source showed. `VENUES.md` is the same as a table. Photographs were only looked at.

- `places.json`: other places set by hand in the same format (shops and offices, a terrace on a roof); `terrace.free`: it stands on a slab that a model draws.
- `build.py` takes `door`, `sign` and `signs` (placed by hand: `at` = [x, z, heading°, metres over the ground]; `blade: "text"`: a projecting sign, `at` on the wall; `wall`: probed
  like the signs on the landmark houses, `exact`: on the wall measured there, `model` besides where a model draws that wall; `abs`: its height above the sea, where the ground steps at the wall). `fallback` is the plain lettering used while a
  logo without an open licence is missing in `logos/`. `trace_logo.py` turns a bitmap logo into outlines.
- `node pipeline/signs/venues.mjs` -> `public/data/venues/venues.json` (layer `src/world/venues`): tables, parasols, fronts. `terrace.things`: single pieces
  `[x, z, kind, heading, colour]` (bar counter, pool table, hut, pool …: `THINGS` in `format.js`); `terrace.seats`: single tables `[x, z, heading, kind, table, chairs]`;
  `terrace.parasols`: `[x, z, size, sq|ro, colour, heading°]`, the last number where an aerial photo shows how a square one is turned (Le Nabi, Arcadia), else it stands along its row.
  Under the Pont Bessières and in the arches of the Grand-Pont (`inRoom`, src/world/roads/rooms.js) everything stands on the floor there, not on the street over it.
  A table keeps clear of lanes, crossings, stairs, houses, trees and of the slabs, lamps and engine on the square of the museums (`standing()` of `src/world/props/museum-square.js`); it moves by at most 2.6 m, else it is left out and
  printed. `deck`: height of a terrace built on a slab. Run it before props (they keep off) and people (guests sit there).

## Output (`public/data/signs/`)
| file | content |
|---|---|
| `signs.bin.gz` | `CMS4`: signs (local frame) + elements (boxes, text runs) — format in `src/world/signs/format.js` |
| `signs.json` | colour palette (sRGB, metalness, roughness, lit), glyph metrics + atlas UVs |
| `atlas.webp` | SDF glyph atlas |
| `logos.webp` | colour logo atlas, sampled by the same material (no extra draw call) |
| `shopfronts.json` | hand-off to the facades owner: `{building, x0, z0, x1, z1, y, kind, name, brand?}` per sign slot |
| `source.json` | sources, fonts, licences, brand counts |
