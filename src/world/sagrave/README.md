# sagrave

The gravel works of the Sagrave at the Quai des Chalands, the boats on land round the port (report 109) and what stands on the park and ride of Ouchy (report 110).

- `plan.js`: the measured plan in the yard's own frame (u along the quay, v towards the lake): bay walls, gates, fences, bins, tower, crane rails, cranes, lorries, boats.
- `heaps.js`: the gravel as a 1 m grid of heights; written by `pipeline/sagrave/heaps.py` from the laser of 2025, do not edit.
- `mesh.js`: the geometry, three parts by distance (`whole` 2400 m, `boats` 420 m, `fine` 260 m), three materials, about 27,000 triangles in all.
- `parking.js`: lamp masts and P+R signs of the park and ride, the dark mouth of the Parking du Port d'Ouchy.
- `colliders.js`: walls, fences, gates, boats, masts. The yard is shut all round.
- `index.js` hides the survey's "house" that stood for the bins (its walls still stop the rider).

The level ground of the yard is the entry `sagrave` in `pipeline/terrain/survey_fixes.py`; the walls beside the ramp and along the promenade are `lot-ouchy-…` in `pipeline/walls/yards.json`;
hedges are in `pipeline/cover/rhodanie.json`, bays in `pipeline/roads/lots.json`.

Measured: places and heights of everything above. Assumed: outlets and slides of the bins, details and colours of the cranes, steps of the tower, the fence along the quay (thin in the laser),
where the P+R signs stand. Boats are those of the photo of 2023; lorries stand as on the day of the laser flight.
