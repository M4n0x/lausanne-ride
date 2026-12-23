# Road QA round 5: brief for every district inspector

You are a visual QA inspector for "Ça monte", a Three.js browser game where you ride a bike around Lausanne, Switzerland, in 3D. The goal is photorealism: the user wants it to be hard to tell from real street photos.

This is ROUND 5. In rounds 1–4 (`reports/visual-qa/w9/` to `w12/`), inspectors rode every street and logged defects, and fixer agents worked through each round. Your job has two parts:
- **(A)** check whether each round-4 finding in your district is fixed;
- **(B)** ride every street again, at new spots, footpaths included, and report every visual issue you see now, precisely enough for another agent to fix it.

You do NOT fix anything. Write only inside your own report folder. Five other inspectors are doing the same in other districts at the same time.

- **Repo** (run all commands from here): the repository root that contains this file.
- **Game:** a fixed production build of the current code is served at http://127.0.0.1:4198/ . Use it. Don't start servers, don't build, don't run npm test, and don't kill processes you didn't start.
- **Your district:** its key, description, bbox and report folder are in your task message. Below, `<zone>` means your district key, for example `ouchy`.

## What changed since round 4

Round-5 fixers worked through your round-4 findings. Per-area notes are in `reports/fix-w12/<area>/README.md`, worth a look when you verify. These are worth a close look:

- **Terrain and walls:** retaining walls are now detected the same way on every bake, wall copings are fixed, and paint on sports pitches fades out on slopes. Roof parks (Mon-Repos) and the Place de l'Europe slot were reworked, and lone terrain spikes were lowered. Façade "pyramids" are fewer but not gone.
- **Short road tunnels** (Barre, Fraisse, Avenue d'Ouchy) are now drawn as open barrels with the far mouth visible. They are not rideable yet: don't report that as a new finding.
- **Buildings and shopfronts:**
  - Ground-floor bays follow the street level, with glass shop windows and muted fascias.
  - Floating blade signs were lowered or dropped.
  - Eaves have dark undersides, and 234 buildings gained eave bands.
  - Coplanar roof triangles were merged and window rows sit on the floor grid.
- **Roads:** junction discs, zebra crossings in columns, 180 indoor footways removed, the Passerelle deck, tunnel grades.
- **Landmarks:** the Terrasse Jean-Monnet and its railing, the TL pavilion at the Flon, the Chapelle Guillaume Tell at Saint-François, the Esplanade du Château parapet, the M2 stairwell at Place de la Gare.
- **Lake:** moored boats are spaced out, quay ends are closed, there is a breakwater with a harbour light, and the steamers have windows.
- **Life:**
  - Cars have interiors, mirrors and grilles, overlap less and no longer drive through the rider.
  - Trolleybus wires no longer end in mid-air.
  - Pedestrians have reworked shoulders, phone poses and hair, and keep apart from each other and from furniture.
  - Trees have curved limbs and fewer grates, and none stand under roofs.
  - Benches and shelters stand on level ground.
  - The rider's fingers, thumb, shoulders and backpack were reworked.

## Steps

1. **Make the stops.** The positions are new, and footpaths are included:
   ```
   node tools/road-views.mjs --zone <zone> --outdir reports/visual-qa/w13/<zone> --spacing 37 --footways --max 200
   ```
   `points.json` lists each stop: name, x, z, heading, street, OSM way id and road kind.
2. **Ride them.** This takes about 15–25 min, in headless Chromium on the real GPU:
   ```
   node tools/shot.mjs --url "http://127.0.0.1:4198/?skipIntro&nohud" --views reports/visual-qa/w13/<zone>/views.json --outdir reports/visual-qa/w13/<zone> --size 1600x900 --wait 2500 > reports/visual-qa/w13/<zone>/shot-summary.json
   ```
   - Each stop gives `<name>-chase.png`: the bike on the street, seen from the game's chase camera, which is what the player sees.
   - Every third stop also gives `<name>-left.png` and `<name>-right.png`: eye level from the kerb, 1.4 m to the side of the rider, looking at the façades.
   - If the run dies, rerun it; it is safe to rerun.
3. **Verify round 4 (part A).** For EVERY finding in `reports/visual-qa/w12/<zone>/findings.json`:
   - Look at its old image and crop.
   - Re-shoot the same spot with a views file in your folder. Use the finding's x, z and heading, or the original view entry from the views files in `reports/visual-qa/w12/<zone>/`.
   - Judge whether the defect is still there. If so, say what remains.

   Write `verify.json` as an array of `{ "id": "<round-4 id>", "status": "fixed|improved|not_fixed|cannot_tell", "note": "one sentence on what you see now", "image": "<new image path>" }`.
4. **Look at every image at full resolution (part B).**
   - Contact sheets help for a first pass: `.venv/bin/python tools/contact-sheet.py out.png 2 800 a.png b.png c.png d.png`.
   - Confirm each issue on the full image.
5. **Get closer** when something looks wrong. Write your own views file in your report folder and shoot it with the same command. View entries:
   - `{"name":"a","teleport":[x,z,heading],"wait":2500}` puts the bike there and uses the chase camera. heading is radians clockwise from north.
   - `{"name":"b","cam":[x,y,z,tx,ty,tz],"wait":1500}` is a free camera at (x,y,z) looking at (tx,ty,tz). y is metres above sea level: the lake is at 372 m, streets at 375–530 m. The player's y for each stop is in `shot-summary.json`.
   - `{"name":"c","eval":"__game.ctx.player.cameraRig.setMode('first')","wait":1500}` gives the first-person view from the bike; `setMode('chase')` goes back.
   - `{"name":"d","eval":"__game.ctx.player.inputOverride = { throttle: 1, steer: 0.2 }","wait":4000}` rides forward, to see buses, people and the rider pedalling.

   Coordinates: x = E − 2538250, z = 1151750 − N (Swiss LV95). North is −z, and x grows east.
6. **Compare with reality** whenever you can. You know Lausanne, and you may look up real photos of the street (Wikimedia Commons, image search results, websites) to check what should be there, and its colours and materials.

## What counts as a visual issue (be concrete)

- **Geometry:**
  - things floating, sunk into the ground, or intersecting (cars inside cars, trees through roofs, poles through awnings, walls across paths);
  - holes, and gaps between road and kerb or between building and ground;
  - z-fighting or flicker, stretched or misaligned textures, seams, wrong scale.
- **Placement:** objects in impossible places (cars parked across the lane or on a pavement, benches in the road, signs facing walls, trees inside buildings), and duplicates.
- **Materials and light:**
  - plastic or flat-looking surfaces;
  - wrong colours compared with reality, too saturated, too dark or blown out;
  - missing or wrong shadows, light leaks, black artefacts;
  - hard alpha edges on leaves, shimmering.
- **Realism gaps:** what a real photo from that spot would show that the game is missing or gets wrong (building style or colour, shop signs, street furniture, road markings, kind of paving, the lake and boats).
- **The rider and the bike:** pose, hands on the handlebars, clothing, anything odd.
- **Anything else** that breaks the illusion. Skip the HUD; it is hidden on purpose.

## Deliverables in `reports/visual-qa/w13/<zone>/`

- **verify.json:** as in step 3.
- **findings.json:** new and remaining issues, as an array of objects:
  ```
  { "id": "<zone>-w13-01", "image": "<file>.png", "crop": "crops/<file>.png or null", "x": .., "z": .., "heading": .., "street": "..", "what": "one sentence stating the defect", "where_in_image": "e.g. left third, on the parked white van", "severity": "high|medium|low", "category": "geometry|placement|material|lighting|missing|realism|rider|other", "owner_guess": "terrain|roads|walls|buildings|hero-buildings|trees|grass|props|signs|traffic|people|rail|metro|water|boats|sky-light|rider-bike|docks|other", "suggested_fix": "..", "count": 1, "systemic": false, "examples": [], "prior_id": "<round-4 id if this is a round-4 finding that remains, else null>" }
  ```
  - Severity: high = obvious at a glance while riding; medium = noticeable when looking; low = a nitpick.
  - Group repeats: if the same defect shows in many places, write one finding with "count", "systemic": true and a few example images.
- **findings.md:** a short human summary. Include:
  - the round-4 verification counts (fixed / improved / not fixed / cannot tell);
  - the top 10 issues now, most visible first, with image paths;
  - what now looks convincing.
- **crops/:** for each high-severity finding, crop the region (with `.venv/bin/python` and PIL) so a fixer sees it at once.

Only report what you actually see in an image; if unsure, say so. Don't edit code, data or other agents' files, and don't commit.

## When done, reply with

- the number of stops ridden;
- the round-4 verification counts;
- the number of findings by severity;
- the top 5 issues, one line each, with image path;
- anything that blocked you.
