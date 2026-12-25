# Galerie Saint-François

The glass-roofed arcade of 1907-09 between the Place Saint-François and the Rue de Bourg. `plan.js` (numbers, and which of them are measured, taken
from photos or invented), `mesh.js` (geometry), `index.js` (surfaces, texts, near and far), `colliders.js`. Test: `test/galerie.test.js`.

- The hole through the house: `pipeline/buildings/passages.json`, way 345573044 (`top`, `light`). Floor and steps: `pipeline/stairs/by_hand.json`, same id.
- After a change there: `pipeline/stairs/build.py`; `pipeline/buildings/build.py` and all that follows it in its README; signs, props, grass mask.
- Near (110 m): 3 draw calls, about 4,200 triangles. Up to 700 m: one of 182. The light inside is baked, nothing goes into the shadow pass.
- The fronts above both entrances: `src/world/hero-palud/galerie-fronts.js` (4,035 + 3,603 triangles near, 336 + 244 far). After a change of what they replace: `node pipeline/hero-palud/build.mjs`.
