# Round 6 fixes: shared rules for every fixer

"Ça monte" is a Three.js browser game: ride a bike around Lausanne in 3D, built from open data. The goal is photorealism, and nowhere should a rider get stuck. Round 5 is committed (`9b54c5b`) and live.

## Sources

- **Robot cyclist (stuck spots):** `reports/robot/w12-final/stuck.json`, from `node tools/robot.mjs --quick --out <dir>`.
  - The clusters list `cat`, `owner`, `x`, `z`, `y`, `blocker` and `ways`. Only the ones marked `actionable` count.
  - Round-4 baseline: `reports/robot/w11-final/stuck.json`.
- **Open visual findings from road QA round 4:**
  - `reports/visual-qa/w12/by-owner.json`, plus `<zone>/findings.json` with images and crops.
  - What round 5 tried and left open: `reports/fix-w12/<area>/README.md`.
  - A finding is open if that README doesn't mark it fixed. Ids absent from every README were never worked on.
- **Road QA round 5** (Gemini) is re-shooting the round-5 build now and writes to `reports/visual-qa/w13/`. Ignore it unless I send you ids from it.

## Rules

- **Shared checkout.** Other fixers edit other layers at the same time.
  - Edit only the files your task message gives you.
  - If a fix belongs to someone else, write it in your report under "for <owner>" instead.
- **Terrain bakes.** Anything that writes `public/data/terrain/` needs the lock:
  - `mkdir /tmp/terrain-pipeline.lock`. If it exists, wait and retry. `rmdir` it after your bake, and never remove a lock you didn't create.
  - Full bake order: `.venv/bin/python pipeline/terrain/condition_corridors.py`, `.venv/bin/python pipeline/water/build_quays.py`, `.venv/bin/python pipeline/landmarks/build.py`.
  - Re-bake after any change to `public/data/walls/walls.json.gz`.
- **Removing things.** Before you drop or move a building, wall, deck or collider, look at what it was hiding. In round 4, dropping footprint 1038 exposed a 19 m terrain cliff.
  - Shoot your spot and two or three nearby views after each change.
  - Report anything that got worse.
- **Screenshots.** Don't use the vite dev server: it reloads while others edit `src/`. Build your own copy and serve it on your port:
  1. `npx vite build --outDir /tmp/fix6-<area> --emptyOutDir`
  2. `node tools/static-server.mjs --root /tmp/fix6-<area> --port <your port>` in the background. Kill it when you're done.
  3. `node tools/shot.mjs --url "http://127.0.0.1:<port>/?skipIntro&nohud" --views <views.json> --outdir <dir> --size 1600x900 --wait 2500`
  - View entries: `{"name":"a","teleport":[x,z,heading],"wait":2500}` (chase camera) or `{"name":"b","cam":[x,y,z,tx,ty,tz],"wait":1500}` (free camera).
  - Take a before and an after shot of every finding, at the inspector's coordinates.
- **Coordinates:**
  - x = E − 2538250, z = 1151750 − N; north is −z.
  - y is metres above sea level, and the lake is at 372.13.
  - Heading is radians clockwise from north.
  - Game hooks: `window.__game.teleport(x,z,h)` and `__game.ctx.player.state`, which holds x, y, z, heading and speed. `__game.ctx.player.inputOverride = {throttle, steer, brake}` rides.
- **Files.** Write every file under `reports/fix-w13/<area>/`, never in the repo root.
- **Ports.** Use only the port in your task message.
  - Ports 4195, 4197 and 4198 belong to reviewers. Never touch `/tmp/ca-r5` or kill a server you didn't start.
- **Tests.**
  - Run your area's tests while you work, and `npm test` once at the end.
  - Tests must not read `data-raw/`: it is gitignored and missing in CI. Never move or rename `data-raw/`, because others are using it.
  - Timing asserts need slack when `process.env.CI` is set.
- **Budget.** Add no per-frame allocations. Keep draw calls and triangles roughly flat, and report the changes. Loading must stay well under 20 s.
- **Hands off.** Don't commit, don't push, and don't kill processes you didn't start.
- **Order of work.**
  - Fix systemic causes before spot fixes, and high findings before medium.
  - A cause that fixes 10 places beats a perfect fix in one.
  - Aim to finish in about 90 minutes, and be economical with tokens.

## Report

Write `reports/fix-w13/<area>/README.md` with:
- for each item: fixed, improved, not fixed or not reproduced, with before and after image paths and one sentence;
- the tests you ran and their results;
- budget changes;
- notes for other owners.

Then reply with a short summary: counts, and anything that blocked you.
