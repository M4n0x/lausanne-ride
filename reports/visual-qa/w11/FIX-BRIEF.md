# Round 4 fixes: shared rules for every fixer

Source: road QA round 3, by six Gemini inspectors, in `reports/visual-qa/w11/`.
- `ALL.md` and `by-owner.json`: findings grouped by owner.
- `<zone>/findings.json`, `<zone>/findings.md` and `<zone>/crops/`: the per-district reports.
- `<zone>/verify.json`: the status of each round-2 finding.

The results:
- Of 159 round-2 findings, 11 are fixed, 54 improved and 94 not fixed.
- There are 175 new or remaining findings, 84 of them high.

Footpaths were sampled for the first time, which exposed problems away from the streets.

Your message names your findings by id. Look up each one in `by-owner.json` or the zone's `findings.json` for the coordinates, image, crop and examples.

## Rules

- **Shared checkout.** Other fixers edit other layers at the same time. Edit only files in your area. If a fix belongs to another owner, write it in your report under "for <owner>" instead of editing their files.
- **Terrain bakes.** Before running `pipeline/terrain/condition_corridors.py`, or anything else that writes `public/data/terrain/`:
  - Take the lock: `mkdir /tmp/terrain-pipeline.lock`. If it exists, wait and retry.
  - Run the bake, then `rmdir` the lock. Never remove a lock you didn't create.
  - Stages 12, 13 and 14 never lower ground below lake + 0.5 m.
  - Re-bake after any change to `public/data/walls/walls.json.gz`.
- **Screenshots.** Don't use the vite dev server: it reloads while others edit `src/`. Build your own copy and serve it on your port:
  1. `npx vite build --outDir /tmp/fix4-<area> --emptyOutDir`
  2. `node tools/static-server.mjs --root /tmp/fix4-<area> --port <your port>` in the background, and kill it when you're done.
  3. Shoot with `node tools/shot.mjs --url "http://127.0.0.1:<port>/?skipIntro&nohud" --views <views.json> --outdir <dir> --size 1600x900 --wait 2500`.

  View entries use the inspectors' format: `{"name":"a","teleport":[x,z,heading],"wait":2500}` or `{"name":"b","cam":[x,y,z,tx,ty,tz],"wait":1500}`. Take a before and an after shot of every finding you work on, at the inspector's coordinates.
- **Ports.**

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
- **Tests.**
  - Run the tests for your area while you work, and `npm test` once at the end.
  - Tests must not read `data-raw/`: it is gitignored and missing in CI. Data a test needs must be committed elsewhere.
  - Timing asserts need slack when `process.env.CI` is set.
- **Budget.** Add no per-frame allocations. Keep draw calls and triangle counts roughly flat, and report the changes.
- **Hands off.** Don't commit, don't push, and don't kill processes you didn't start.
- **Order of work.** Work in order of visibility: systemic causes before spot fixes, high before medium. Fix lows only if they are trivial. Aim to finish within about 90 minutes, and be economical with tokens.

## Report

Write `reports/fix-w11/<area>/README.md` with:
- for each finding id: fixed, improved, not fixed or not reproduced, with before and after image paths and one sentence;
- the tests you ran and their results;
- budget changes;
- notes for other owners.

Then reply with a short summary: counts, and anything that blocked you.
