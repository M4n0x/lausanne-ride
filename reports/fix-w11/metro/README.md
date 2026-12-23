# Round 4 (w11) — metro

Shots: `before/`, `after/` (static build on port 4314, `views.json`).

## flon-w11-13 — not changed (the tram is real), with notes for others
- The vehicle on the plaza is **tram line 5** (not the M1/M2). It runs at street level up to its terminus,
  "Flon", on the Place de l'Europe. OSM backs this up:
  - The tram ways 1265864957 and 1265864958 carry no `tunnel` or `layer` tags.
  - The `tram_stop` nodes 13641005712 and 13641005713 ("Flon") have no level tag. The tram has been in passenger service since 13/14 Dec 2026.
- The M1 (level −1) and M2 (level −2) stops at Flon are underground. Both lines are flagged tunnel there and never drawn at Flon.
- What I fixed in round 3: the trains were inside-out, showing open tops with floating roof boxes. That is fixed in `vehicles.js` (flon-08).
- Before: `before/flon-w11-13.png`; after: `after/flon-w11-13.png` (no tram at that moment; tracks unchanged).

## gare-w11-09 — improved (my part); the slab is not metro
- **One M2 entrance.** There is now one glazed portal per station: the group with the most OSM entrance nodes (3 of 4) gets it.
  The other door (node 8220208766) only gets a totem out on the pavement.
- **No overlapping sign.** The projecting red "m" blade that overlapped the sign band is removed.
- The **single-pillar beige umbrella slab** is in `layer:buildings`. Hiding each layer in turn shows that only hiding the buildings layer
  removes it; it is probably a swissBUILDINGS3D canopy roof. The **dark rectangular "asphalt patch"** is that slab's shadow.
- Before: `before/gare-w11-09.png`, `before/gare-w11-09-nometro.png` (metro hidden, slab still there), `before/v03-m2-direct-cu17.png`.
- After: `after/gare-w11-09.png`, `after/v03-m2-direct-cu17.png`.

## Tests
- `node --test test/metro.test.js`: 7/7 pass.
- `npm test`: 327/328. The one failure is outside metro: "data: enough trees, compact, on the ground, out of the lake" (trees).

## Budget
- Unchanged draw calls.
- Static triangles: slightly fewer (one portal and the blade box removed, one totem added).

## For other owners
- **buildings:** the beige slab on one dark pillar in the north-west Place de la Gare (about −420…−400, −370…−355) is yours. Its shadow is the "asphalt patch".
  Either give it real bus-shelter detail (several slim columns, glass roof, tl signage) or drop it.
- **signs:** the "k kiosk" sign on a bare pole with no kiosk at about (−395, −372).
- **props:** the low stone-block wall across the plaza in front of the M2 entrance.
- **terrain / roads (Place de l'Europe):** the plaza beside the tram terminus has rocky pits and torn paving around the tracks; see `after/flon-w11-13.png`.
- **trees:** a dark green vegetation clump stands on the tram tracks at about (−270, −765).
