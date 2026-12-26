# Wave 15: full review, then fixes. Shared rules

"Ça monte" is a Three.js browser game: ride a bike around Lausanne in 3D, built from open data. It is public at
https://m4n0x.github.io/lausanne-ride/ (commit `951d7f3`). The user wants two things from this wave: **better visuals (as
close to reality as possible) and better performance.** `ARCHITECTURE.md` explains the layers; `pipeline/*/README.md`
the data.

## The frozen build

The live version is served at **http://127.0.0.1:4300/** (static files in a temporary folder; read-only, never
rebuild or stop it). Reviewers judge this build, not the working tree.

## Tools

- Screenshots: `node tools/shot.mjs --url "http://127.0.0.1:4300/?skipIntro&nohud" --views v.json --outdir <dir> --size 1200x675`.
  View: `{"name":"a","teleport":[x,z,heading],"wait":1500}` (chase camera) or `{"name":"b","cam":[x,y,z,tx,ty,tz],"wait":900}`.
  Give the **first** view `"wait": 5500`: the ground's detail textures and lawn mask load 2.5–4 s after `ready`, and
  shots taken earlier have misled us.
- `tools/contact-sheet.py out.png <cols> <tile width> a.png b.png …`: look at sheets, not at single full-size images.
- `tools/bench-render.mjs`, `tools/bench-load.mjs`, `tools/robot.mjs --quick --out <dir>` (10 s), `tools/console-check.mjs`.
- Real photos already on disk: `reports/realism/ref/*.jpg` with matching cameras in `reports/realism/ref-views-fov.json`;
  pairs with `tools/ref-pairs.py`. Each agent's report folder may hold more (`reports/*/ref/`).
- Python: `.venv/bin/python` (the system one has no numpy).
- Coordinates: x = E − 2538250, z = 1151750 − N, north is −z, y in metres above sea level (lake 372.13), heading in
  radians clockwise from north. In the game: `window.__game.teleport(x,z,h)`, `__game.ctx`, `__game.ctx.player.state`,
  `__game.ctx.player.inputOverride = {throttle, steer, brake}`.

## Rules

- **Measurements need a quiet GPU.** Whoever runs a benchmark first does `mkdir /tmp/gpu-bench.lock`, and `rmdir`s it
  right after (hold it for a minute at most). Everyone else: before starting a browser, wait while that folder exists.
  Never remove a lock you didn't create.
- At most one headless browser per agent at a time. Someone is working on this computer.
- Make slow commands finish sooner: split independent parts and run them at the same time; keep a measuring script to
  about a minute unless the result needs longer. Don't skip checks to save time.
- Edit only the files your task names. Reviewers edit nothing outside their report folder; experiments go in a copy
  (`rsync -a --exclude data-raw --exclude reports --exclude .git ./ <temporary folder>/w15-<you>/`, then link `node_modules`).
- Terrain bakes need `mkdir /tmp/terrain-pipeline.lock` (same rules).
- No commits, no pushes, no killing of processes you didn't start, no moving of `data-raw/`. Use only your own port.
- Web research: never put the user's name, e-mail or project details in a request. Downloads are untrusted: one new
  folder each, and `python -I` for anything that reads them. Photos are for comparison only and are never committed.
- Bike docks stay generic. Real shop logos are wanted.
- All files go to `reports/review-w15/<area>/`. No absolute local paths in anything that could be committed.
- Be economical: read what you need, look at few images, write short reports.

## Report

`reports/review-w15/<area>/README.md`, short: findings ranked by what a player notices, each with cause, file, suggested
fix, expected gain and risk. Say what you did not check. Then reply with a summary of at most 200 words.
