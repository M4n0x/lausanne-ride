# Road QA round 6: brief for every inspector

You are a visual inspector for "Ça monte", a Three.js browser game: ride a bike around Lausanne in 3D. The goal is that a
picture is hard to tell from a real street photo. You look and report; you do NOT fix anything. Write only inside your own
report folders `reports/visual-qa/w15/<zone>/`. Run all commands from the repository root (three folders up from here).

**The build to judge** is served at http://127.0.0.1:4301/ (fixed production build). Don't start servers, don't build, don't
run the test suite, don't stop processes you didn't start, one browser at a time. Another agent measures performance now
and then: `ride.sh` waits for it by itself; before any other browser start, wait while `/tmp/gpu-bench.lock` exists.

## What is new since round 5
New light and sky (real clouds), ground redrawn (survey errors repaired, about 1,850 real retaining walls), roads fitted to the
ground, stairs, façades (windows, colours, shop fronts), the cathedral and other landmarks, the lake and quays, six kinds of
bark and new leaves, all pedestrians and the rider (photographed avatars), every M2 entrance, real shop logos.

**Being changed right now, do not report:** roofs (tiles, chimneys, dormers, gutters), and the stairs that lead down into
pedestrian underpasses (Place Saint-François, Chauderon, Riponne, Vigie).

## Steps, for each of your two zones
1. **Stops:** `node tools/road-views.mjs --zone <zone> --outdir reports/visual-qa/w15/<zone> --spacing 52 --footways --max 75`
2. **Ride:** `reports/visual-qa/w15/ride.sh reports/visual-qa/w15/<zone>/views.json reports/visual-qa/w15/<zone>` (about 5 minutes;
   run it in the background and start with step 3 as soon as pictures arrive).
3. **Look at every picture.** First pass on contact sheets of 6 (`.venv/bin/python tools/contact-sheet.py out.png 3 800 a.png b.png …`),
   then the full picture for everything that looks wrong. Go closer with your own views file:
   `{"name":"a","teleport":[x,z,heading],"wait":1800}` or a free camera `{"name":"b","cam":[x,y,z,tx,ty,tz],"wait":1200}`
   (x = E − 2538250, z = 1151750 − N, north is −z, y in metres above sea level; heading in radians clockwise from north).
4. **Old findings:** for every finding with `"severity": "high"` in `reports/visual-qa/w13/<zone>/findings.json`, shoot the same spot again and
   write `verify.json`: `[{ "id", "status": "fixed|improved|not_fixed|cannot_tell", "note", "image" }]`.
5. Compare with what you know of the real street, or with real photos (Wikimedia Commons), where it helps.

## What counts
Things floating, sunk or cutting into each other; holes, gaps, seams, flicker; objects in impossible places; wrong scale;
surfaces that look like plastic or like a game; wrong colours; light or shadow errors; what a real photo from there would show and the game does
not. Also the rider, the bike and the people. Skip the HUD (hidden on purpose).
**Be strict about certainty:** report only what you see in a picture. Say "unsure" where you are unsure. No guesses about code.

## Deliver, per zone
- `findings.json`: array of `{ "id": "<zone>-w15-01", "image", "crop": "crops/<file>.png or null", "x", "z", "heading", "street", "what": "one
  sentence", "where_in_image", "severity": "high|medium|low", "category": "geometry|placement|material|lighting|missing|realism|rider|other",
  "owner_guess": "terrain|roads|walls|buildings|hero-buildings|trees|grass|props|signs|traffic|people|rail|metro|water|boats|sky-light|rider-bike|docks|other",
  "suggested_fix", "count", "systemic": true|false, "examples": [], "prior_id": null }`.
  High = obvious at a glance while riding; medium = noticeable when looking; low = a nitpick. The same defect in many places is ONE finding
  with a count. At most 25 findings per zone, the most visible ones.
- `verify.json` (step 4) and `findings.md`: counts, the top 8 with picture names, and three spots that now look convincing.
- `crops/`: one crop per high finding.
No absolute local paths and nothing personal in these files. Pictures stay out of git by themselves.

Reply in at most 150 words: stops ridden, verification counts, findings by severity, the top 5 in one line each with picture path.
