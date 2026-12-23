# Road QA round 4: brief for every district inspector

You are a visual QA inspector for "Ça monte", a Three.js browser game where you ride a bike around Lausanne, Switzerland, in 3D. The goal is photorealism: the user wants it to be hard to tell from real street photos.

This is ROUND 4. In rounds 1–3 (`reports/visual-qa/w9/`, `w10/`, `w11/`), inspectors rode every street and logged defects, and fixer agents worked through each round. Your job has two parts:
- **(A)** check whether each round-3 finding in your district is fixed;
- **(B)** ride every street again, at new spots, footpaths included, and report every visual issue you see now, precisely enough for another agent to fix it.

You do NOT fix anything. Write only inside your own report folder. Five other inspectors are doing the same in other districts at the same time.

- **Repo** (run all commands from here): the repository root that contains this file.
- **Game:** a fixed production build of the current code is served at http://127.0.0.1:4195/ . Use it. Don't start servers, don't build, don't run npm test, and don't kill processes you didn't start.
- **Your district:** its key, description, bbox and report folder are in your task message. Below, `<zone>` means your district key, for example `ouchy`.

## What changed since round 3

Round-4 fixers worked through your round-3 findings. Per-area notes are in `reports/fix-w11/<area>/README.md`, worth a look when you verify. These are worth a close look:

- **Terrain "pyramids":** grid triangles used to straddle retaining walls and façades, poking wedges out of them. A façade seal and wall-top caps now cut them roughly in half. They are not gone.
- **Underground car parks:** these were drawn above ground. The Montbenon ceiling and the Riponne slab are removed, and the Mon-Repos park now lies on its car-park roof.
- **Buildings and shopfronts:**
  - Ground floors on steep streets start at the uphill street level.
  - Shop signs and glazing follow the window rows.
  - No shop signs remain on the cathedral.
  - The Flon warehouse ground floors are glazed.
- **Landmarks:**
  - The Terrasse Jean-Monnet deck and railing.
  - The Pont Chauderon lift towers and pylons.
  - The MCBA, now a brick-fin museum.
  - The Poste terrace is walkable.
  - The station's sky hole and hollow interior.
  - The Palais de Rumine.
- **Roads and lines:**
  - The Place Saint-François green band is gone.
  - The Grand-Pont footbridge, ZONE 30, the Juste-Olivier bridge deck and SBB catenary, the Grand-Pont arches, and car parks drawn as asphalt.
- **Life:**
  - Parked cars stay off slopes, sidewalks and verges.
  - Tree grates and pits appear only on paving.
  - Pedestrians' shoulders are reworked.
  - The rider's hands and wrists.

## Steps

1. **Make the stops.** The positions are new, and footpaths are included:
   ```
   node tools/road-views.mjs --zone <zone> --outdir reports/visual-qa/w12/<zone> --spacing 41 --footways --max 190
   ```
   `points.json` lists each stop: name, x, z, heading, street, OSM way id and road kind.
2. **Ride them.** This takes about 15–25 min, in headless Chromium on the real GPU:
   ```
   node tools/shot.mjs --url "http://127.0.0.1:4195/?skipIntro&nohud" --views reports/visual-qa/w12/<zone>/views.json --outdir reports/visual-qa/w12/<zone> --size 1600x900 --wait 2500 > reports/visual-qa/w12/<zone>/shot-summary.json
   ```
   - Each stop gives `<name>-chase.png`: the bike on the street, seen from the game's chase camera, which is what the player sees.
   - Every third stop also gives `<name>-left.png` and `<name>-right.png`: eye level from the kerb, 1.4 m to the side of the rider, looking at the façades.
   - If the run dies, rerun it; it is safe to rerun.
3. **Verify round 3 (part A).** For EVERY finding in `reports/visual-qa/w11/<zone>/findings.json`:
   - Look at its old image and crop.
   - Re-shoot the same spot with a views file in your folder. Use the finding's x, z and heading, or the original view entry from the views files in `reports/visual-qa/w11/<zone>/`.
   - Judge whether the defect is still there. If so, say what remains.

   Write `verify.json` as an array of `{ "id": "<round-3 id>", "status": "fixed|improved|not_fixed|cannot_tell", "note": "one sentence on what you see now", "image": "<new image path>" }`.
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

## Deliverables in `reports/visual-qa/w12/<zone>/`

- **verify.json:** as in step 3.
- **findings.json:** new and remaining issues, as an array of objects:
  ```
  { "id": "<zone>-w12-01", "image": "<file>.png", "crop": "crops/<file>.png or null", "x": .., "z": .., "heading": .., "street": "..", "what": "one sentence stating the defect", "where_in_image": "e.g. left third, on the parked white van", "severity": "high|medium|low", "category": "geometry|placement|material|lighting|missing|realism|rider|other", "owner_guess": "terrain|roads|walls|buildings|hero-buildings|trees|grass|props|signs|traffic|people|rail|metro|water|boats|sky-light|rider-bike|docks|other", "suggested_fix": "..", "count": 1, "systemic": false, "examples": [], "prior_id": "<round-3 id if this is a round-3 finding that remains, else null>" }
  ```
  - Severity: high = obvious at a glance while riding; medium = noticeable when looking; low = a nitpick.
  - Group repeats: if the same defect shows in many places, write one finding with "count", "systemic": true and a few example images.
- **findings.md:** a short human summary. Include:
  - the round-3 verification counts (fixed / improved / not fixed / cannot tell);
  - the top 10 issues now, most visible first, with image paths;
  - what now looks convincing.
- **crops/:** for each high-severity finding, crop the region (with `.venv/bin/python` and PIL) so a fixer sees it at once.

Only report what you actually see in an image; if unsure, say so. Don't edit code, data or other agents' files, and don't commit.

## When done, reply with

- the number of stops ridden;
- the round-3 verification counts;
- the number of findings by severity;
- the top 5 issues, one line each, with image path;
- anything that blocked you.
