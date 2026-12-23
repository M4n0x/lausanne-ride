# Round 5 fixes: shared rules for every fixer

Sources:
- **Open findings from round 3.**
  - `reports/visual-qa/w11/by-owner.json` and `<zone>/findings.json` have the coordinates, images, crops and examples.
  - The round-4 fixer reports are in `reports/fix-w11/<area>/README.md`. They say what was tried and what stayed open.
- **Road QA round 4.** Six Gemini inspectors are re-shooting the round-4 build now and will write to `reports/visual-qa/w12/`. When that lands, you will get a message with your new and still-open ids.

Your message names your findings by id. Look each one up in the files above.

## Rules

- **Shared checkout.** Other fixers edit other layers at the same time.
  - Edit only files in your area.
  - If a fix belongs to another owner, write it in your report under "for <owner>" instead of editing their files.
- **Terrain bakes.** Before running `pipeline/terrain/condition_corridors.py`, or anything else that writes `public/data/terrain/`:
  - Take the lock: `mkdir /tmp/terrain-pipeline.lock`. If it already exists, wait and retry.
  - After the bake, `rmdir` the lock. Never remove a lock you didn't create.
  - The full bake order is: `condition_corridors.py`, then `pipeline/water/build_quays.py`, then `pipeline/landmarks/build.py`.
  - Re-bake after any change to `public/data/walls/walls.json.gz`.
- **Removing things.** Before you drop a building, wall or deck, look at what it was hiding. In round 4, dropping footprint 1038 exposed a 19 m terrain cliff covered in pyramids.
  - After each change, shoot your fixed spot and two or three nearby views.
  - Report anything that got worse.
- **Screenshots.** Don't use the vite dev server: it reloads while others edit `src/`. Build your own copy and serve it on your port:
  1. `npx vite build --outDir /tmp/fix5-<area> --emptyOutDir`
  2. `node tools/static-server.mjs --root /tmp/fix5-<area> --port <your port>` in the background. Kill it when you're done.
  3. Shoot with `node tools/shot.mjs --url "http://127.0.0.1:<port>/?skipIntro&nohud" --views <views.json> --outdir <dir> --size 1600x900 --wait 2500`.

  View entries use the inspectors' format: `{"name":"a","teleport":[x,z,heading],"wait":2500}` or `{"name":"b","cam":[x,y,z,tx,ty,tz],"wait":1500}`. Take a before and an after shot of every finding you work on, at the inspector's coordinates.

  Write every file under `reports/fix-w12/<area>/`, never in the repo root.
- **Ports.** Use only your own port.

  | Area | Port |
  |---|---|
  | walls | 4301 |
  | terrain | 4302 |
  | buildings | 4303 |
  | shopfronts | 4304 |
  | roads | 4305 |
  | hero-flon | 4306 |
  | traffic | 4307 |
  | trees | 4308 |
  | people | 4309 |
  | rider | 4310 |
  | rail | 4311 |
  | grass | 4312 |
  | heroes | 4313 |
  | metro | 4314 |
  | MCBA | 4315 |
  | water | 4316 |
  | props | 4317 |

  Ports 4195 and 4197 belong to reviewers: never kill them, and never touch `/tmp/ca-qa6`.
- **Tests.**
  - Run the tests for your area while you work, and `npm test` once at the end.
  - Tests must not read `data-raw/`. It is gitignored and missing in CI, so data a test needs must be committed elsewhere.
  - Never move or rename `data-raw/`: others are using it. I run the CI-style check myself.
  - Timing asserts need slack when `process.env.CI` is set.
- **Budget.** Add no per-frame allocations. Keep draw calls and triangle counts roughly flat, and report the changes.
- **Hands off.** Don't commit, don't push, and don't kill processes you didn't start.
- **Order of work.**
  - Fix systemic causes before spot fixes, and high findings before medium. Fix lows only if they are trivial.
  - A cause that fixes 10 places beats a perfect fix in one.
  - Aim to finish within about 90 minutes, and be economical with tokens.

## Report

Write `reports/fix-w12/<area>/README.md` with:
- for each finding id: fixed, improved, not fixed or not reproduced, with before and after image paths and one sentence;
- the tests you ran and their results;
- budget changes;
- notes for other owners.

Then reply with a short summary: counts, and anything that blocked you.
