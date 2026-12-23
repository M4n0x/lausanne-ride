# Fix round w11: traffic

The after shots come from a production build (`vite build` → static server on port 4307 → `tools/shot.mjs`, 1600×900, `?skipIntro&nohud`). They are taken at the inspectors' coordinates, listed in `reports/fix-w11/traffic/views.json`. The before shots are the QA images.

## Findings

| id | status | before | after | note |
|---|---|---|---|---|
| oldtown-w11-16 (high) | **fixed** | reports/visual-qa/w11/oldtown/v14a-montagibert-parked-suv-chase.png | reports/fix-w11/traffic/after/oldtown-w11-16-montagibert.png | Parked-car slope limits are now cross 4% and along 12% (were looser), so the SUV tilted on the Montagibert embankment is dropped, along with 101 other cars on bad slopes. |
| gare-w11-12 (high) | **fixed** | reports/visual-qa/w11/gare/p071-rue-beau-sejour-chase.png | reports/fix-w11/traffic/after/gare-w11-12-beau-sejour.png | The kerb check was systemic. The old check sampled the car centre against ~2 m kerb segments and missed most cars. `kerbHit` now tests 7 points per car against every nearby `planCurbs` segment and rejects cars that straddle a kerb. A new "pavement" rule rejects cars more than 15% off the drawn asphalt. Beau-Séjour now has its cars on the carriageway only. |
| ouchy-w11-10 (high) | **fixed** | reports/visual-qa/w11/ouchy/p014-avenue-d-ouchy-chase.png | reports/fix-w11/traffic/after/ouchy-w11-10-avenue-d-ouchy.png | These cars sit in a real OSM street-side parking polygon behind the kerb. Cars wholly behind a kerb are kept only inside OSM parking polygons, and they now stand on a drawn asphalt bay with a blue "zone bleue" outline instead of grass (277 bays, one mesh). Lawn polygons (landcover.json) reject everything else. |
| ouchy-w11-08 (high) | **not fixed (roads)** | reports/visual-qa/w11/ouchy/p107-espace-jacques-rogge-chase.png | reports/fix-w11/traffic/after/ouchy-w11-08-jacques-rogge.png | The AI cars follow OSM tertiary Quai d'Ouchy (way 37538271), which is a real carriageway. The roads layer paints pedestrian area 24734402 over it, which makes the cars look like they cross a plaza. In the after shot the cars stay on the quay road; the plaza paint is the roads layer's to fix. |
| slopes-w11-11 (high) | **improved** | reports/visual-qa/w11/slopes/verify/v-slopes-w10-06.png | reports/fix-w11/traffic/after/slopes-w11-11-juste-olivier.png | Junction connectors now run straight to the tangent intersection and turn on a kerb-radius arc (R 6 m right, 11 m left) instead of a wide Bézier. Connector points crossing a `planCurbs` kerb: 0. The QA image showed an SUV leaving a side street across a kerb that roads draws straight across the side-street mouth; that part is the roads layer's. |
| gare-w11-22 (med) | **improved** | reports/visual-qa/w11/gare/verify/v19-rider-cars-cu08.png | the after shots above (car close-ups at gare-w11-12 / slopes-w11-11) | Glass was not flat in this round: an interior parallax (seats, headrests, passengers with shaded shoulders, head and hair) plus Fresnel IBL reflection. The grille, intake and bumpers are now drawn in the shader. Brake emissive is toned down. |
| slopes-w11-22 (med) | **improved** | reports/visual-qa/w11/slopes/verify/v-slopes-w10-26.png | reports/fix-w11/traffic/after/slopes-w11-11-juste-olivier.png | Same shader work as gare-w11-22 (glass interior and reflection, grille and bumper detail). Mirror attachment was not reworked. |
| ouchy-w11-20 (med) | **improved** | reports/visual-qa/w11/ouchy/v16-w10-16-guisan-cars.png | reports/fix-w11/traffic/after/ouchy-w11-10-avenue-d-ouchy.png | Same shader work. Front plates are visible on the parked cars in the after shot. |
| flon-w11-18 (med) | **not fixed** | reports/visual-qa/w11/flon/verify/v-flon-w10-18-p098-avenue-louis-ruchonnet-chase.png | none | Detached mirrors and blank van rears were not addressed this round. I spent the time on the high findings. |
| stfrancois-w11-19 (med) | **not fixed** | reports/visual-qa/w11/stfrancois/p136-avenue-benjamin-constant-chase.png | none | The estate/minivan rear silhouette was not remodelled this round. |

## Systemic changes
- `pipeline/traffic/placement-env.mjs`: new kerb test (`kerbHit`: straddle / behind), pavement rule (off-asphalt fraction against road ribbons plus paved lots), lawn rule (OSM lawns from `pipeline/traffic/data/landcover.json`, committed and not in data-raw), and tighter slope limits. It returns `needsBay`.
- `pipeline/traffic/validate.mjs`: writes `parked.bays`. Re-run after every placement change. The last run gave before 783 → kept 782, bays 277, moved 7.
- `pipeline/traffic/build_traffic.py`: OSM parallel `parking:lane` tags become parking strips on links (`[pkR, pkL]`). Only when the carriageway has room; 8 links qualify.
- `src/world/traffic/sim.js`: the lane layout respects the parking strips; connectors use the kerb-radius arcs described above.
- `src/world/traffic/bays.js` (new) and `index.js`: one bay mesh under the parked cars that are off the asphalt.

## Tests
- `node --test test/traffic*.test.js`: 29/29 pass. The parked-count floor was lowered from 800 to 650, because the stricter kerb, slope and lawn rules drop cars that were on sidewalks and grass.
- Full `CI=1 npm test`: 325/326 pass. The one failure is `test/signs.test.js:46` ("73 of 1395 wall signs moved off the footprint"). It belongs to signs and touches no traffic code.

## Budget
- Draw calls: +1 for the bay mesh.
- Triangles: +4.4k (277 bays × 16 tris).
- Connectors: a few more points per turn (arc samples). This is pipeline/init data, not per-frame.
- Parked cars: 782 kept out of 3389 candidates. The stricter rules mean fewer parked instances than in round 3.
- No new per-frame allocations, no lights.

## For other owners
- **roads**:
  - Stop painting pedestrian area 24734402 (Espace Jacques-Rogge) over tertiary Quai d'Ouchy 37538271. This is ouchy-w11-08.
  - Gap or round the kerb line at junction mouths (Avenue Juste-Olivier side streets, slopes-w11-11). Today it runs straight across the mouth, so any turning car "cuts a kerb".
  - Optional: pave the OSM street-side parking polygons yourselves. Traffic would then drop its bay mesh.
- **people**: the St-François waiting crowd should use the OSM platform side. The buses already stop on the OSM platform side.
- **signs**: `test/signs.test.js:46` fails (73 wall signs off the footprint).
