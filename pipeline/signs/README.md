# Signs (Wave 7, city life)

Storefront signs on Lausanne's streets: shops, supermarkets, pharmacies, banks, post offices, cafés, restaurants,
hotels, cinemas. Real names (OpenStreetMap + Overture), our own drawing: text in the brand's colours with an OFL
typeface of a similar style, baked into one signed-distance-field atlas. No logo artwork is copied.

```
.venv/bin/python pipeline/signs/fetch_pois.py     # once: Overpass -> data-raw/signs/pois.json (cached)
# fonts: data-raw/signs/fonts/*.ttf + OFL-*.txt (google/fonts, ofl/<family>; see public/data/signs/source.json)
.venv/bin/python pipeline/signs/build.py          # ~15 s -> public/data/signs/*  (TRACE=<name> prints placement)
```

Check views (dev server on :5283): `views.py` writes `tools/shot.mjs` views (street cameras or "look at sign X"),
`shoot.sh` takes them with the other city-life layers isolated and makes a contact sheet; `raycast.mjs` hits the
rendered buildings (used to anchor hotel names on walls the footprint file lacks).

## Steps
1. **POIs.** Overpass: named `shop`, `amenity` (food, drink, bank, pharmacy, post, cinema, theatre, nightclub…),
   `tourism` hotels, `office` (insurance / estate / travel), `craft`, `healthcare`, fitness. Skipped: upper floors
   (`level` ≥ 1 or < 0) except hotels; ATMs, schools, doctors… Overture `place` fills gaps (storefront categories,
   confidence ≥ 0.75, with an address, no address-like names). Dedupe: same name / brand within 25 m (OSM first).
2. **Walls.** `public/data/buildings/footprints.bin.gz` rings → facades (runs of nearly collinear edges; seams between
   rings of one building dropped; parts against another building dropped). A facade is *street facing* when a road
   centreline (`roads.json`, no tunnels / corridors) lies within 20 m in front of it with nothing built in between.
3. **Assignment.** Each POI → the nearest street-facing facade within 12 m (30 m for polygons, hotels, supermarkets,
   cinemas); unnamed service ways / footways cost +3 m. POIs on one facade split it at the midpoints between them
   (≤ 9 m per shop, 14 m hotels / supermarkets, 34 m big stores); closer than 2 m: the more important one wins.
4. **Height.** Fascia centre = street + 3.15 m (`base + plinth − 0.5` of the facade shader's shop fascia), at least
   2.75 m above the uphill end of the slot; bridges use the deck height. Where the buildings layer hangs awnings
   (`details.bin.gz`), signs go 0.3 m above the awning top so the canvas doesn't hide them.
5. **Styles** (`styles.py`): brand table (Migros, Coop, Denner, Manor, Globus, pharmacies, BCV, UBS, La Poste,
   k kiosk, chains…) and neutral styles for the rest, hashed from the name: boards in 14 colour pairs, individual
   letters (painted or brushed metal, with a darker return for thickness), serif / sans / condensed / script.
   Cafés and restaurants write their name on the awning valance when there is one; ~⅓ get a blade sign; every
   pharmacy gets the lit green cross; named hotels get their name on the main facade (hand-checked positions).
6. **Atlas.** Every glyph used, rendered at 4× and turned into a signed distance field (spread 7 px, 52 px/em),
   shelf-packed into one 2048² greyscale webp (lossless).

## Output (`public/data/signs/`)
| file | content |
|---|---|
| `signs.bin.gz` | `CMS2`: signs (local frame) + elements (boxes, text runs) — format in `src/world/signs/format.js` |
| `signs.json` | colour palette (sRGB, metalness, roughness, lit), glyph metrics + atlas UVs |
| `atlas.webp` | SDF glyph atlas |
| `shopfronts.json` | hand-off to the facades owner: `{building, x0, z0, x1, z1, y, kind, name, brand?}` per sign slot |
| `source.json` | sources, fonts, licences, brand counts |
