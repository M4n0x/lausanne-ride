# Loading screen until the graphics driver is done, recovery from a lost graphics context

Two patches against the commit "Wave 15: full visual and performance review":

- `loading.patch`: everything below.
- `rider-download.patch` (one line, independent): the rider's file comes first when the game starts on the bike.

## What it does

**The wait** (`src/core/first-frames.js`, new; `src/core/warm.js`, `src/main.js`). Linking a program is not the end of it: the
driver makes the final shader at the first draw, 10-240 ms each on a first visit. Now every kind of object is drawn once
unseen (three triangles into a 4 x 4 target), in small pieces with a fence after each, so the page stays free. What the
first picture shows comes first. Then real frames follow until three in a row take under 40 ms. After 4 s it ends anyway.

- On a first visit the late layers (boats, rails, trams, signs, ...) start loading during the wait, in the new state
  `warmup`; their shaders are made behind the loading screen too, as far as the 4 s allow. On a warm start nothing changes
  for them.
- What is left after the screen is made one shader at a time, while its object is still hidden; uploads wait for it.
- The label is "Warming up the graphics"; the bar moves with the first draws and with the time.
- The frames behind the screen use the camera and focus of the first real picture (before: a default view with `?skipIntro`).
- The clock of the flight and of the ride starts when the loading screen begins to lift.

**`window.__game.ready` now includes this wait.** `__game.timings.loaded` is the moment before it, `__game.firstFrames`
says how long it took. The tools and `?skipIntro`, `?cam` need no change.

**Shadow switch in the pause menu**: all materials are linked together and drawn unseen while the last picture stands still
and the menu says "Warming up the graphics".

**Lost graphics context** (`src/core/context-loss.js`, new): watched from the moment the renderer exists, so also while
loading. Nothing is drawn or baked any more; when the context is back the page reloads, at most twice within a minute
(counted in sessionStorage). After that, or if it does not come back within 6 s, there is a message on the existing error
screen.

**A program that does not link** is tried once more (only the shader that failed is compiled again) before it is reported.
three.js deletes the shaders at the first use; programs that were already drawn with cannot be tried again, and the message
says so.

Apart from `src/main.js`, `src/core/` and the tests, the patch touches a few lines each in `render/post.js` (a tiny target of
the scene's kind), `ui/` and `style.css` (label, menu, error screen), `world/audio/` (silent in `warmup`), and one hint line
each in `world/boats/wake.js`, `world/rail/index.js` and `world/trees/index.js`. New tool: `tools/context-loss.mjs`.

## What a player sees

| Case | Before | Now |
| --- | --- | --- |
| First visit | the screen lifts, then the picture stands still for 2-2.5 s | the loading screen stays about 4 s longer, then it runs; single short hitches in the first 3 s |
| Later visits | no freeze | the same, about 0.2 s later |
| Shadows on/off, first time | 11-12 s without any reaction | about 2 s with a message (5.6 s if nothing is cached), then 0.1 s |
| Driver stops while loading | black sky for good | the page reloads by itself |
| Driver stops while riding or flying | the page reloads | the same, at most twice a minute, then a message |

## Numbers

Apple GPU, 1728 x 1117 at 2x, two runs each. "First visit" = every shader made unique (`COLD=1` in `../bench/trace.mjs`),
because the system keeps compiled shaders between runs. Frames count from `ready`; ride 10 s, flight 25 s.

| | `ready` | longest freeze | frames over 50 ms |
| --- | --- | --- | --- |
| First visit, ride, before | 3.3 / 3.8 s | 2220 / 1925 ms | 17 / 17 |
| First visit, ride, now | 7.7 / 8.4 s | 150 / 133 ms | 5 / 6 |
| First visit, flight, before | 3.9 / 3.5 s | 2567 / 2567 ms | 19 / 16 |
| First visit, flight, now | 9.8 / 8.0 s | 217 / 150 ms | 7 / 7 |
| Warm start, ride, before | 2.3 / 2.7 s | 50 / 67 ms | 0 / 1 |
| Warm start, ride, now | 3.0 / 2.4 s | 50 / 33 ms | 0 / 0 |
| Warm start, flight, before | 2.2 / 2.8 s | 50 / 50 ms | 0 / 0 |
| Warm start, flight, now | 2.8 / 2.6 s | 50 / 50 ms | 0 / 0 |

Other programs were using the computer during most of these runs, which moves `ready` by up to 0.7 s. The wait itself,
measured inside the page, was 148-173 ms on a warm start and 3.6-3.8 s on a first visit.

The target "no freeze over 100 ms on a first visit" is **not fully met**: 130-220 ms remain. One shader is one block for the
driver, some take 100-240 ms, and not all late ones fit into the 4 s. On a first visit the first draws that run during the
downloads also slow the loading itself, by roughly 0.5 s.

## Downloads at 10 Mbit/s

Starting on the bike, the rider (0.9 MB) stood in the same low-priority queue as some 40 house textures and appeared after
23.1 s; with `rider-download.patch` after 16.1 s. The last download ends at the same time (26.4 / 26.3 s). In the opening
flight the priority stays low, and the rider is there a few seconds before the landing.
People (2.3 MB) appear after 20 s in both cases. Their file is a single block: to show the nearest ones sooner it would have
to be split (one body first, the others later). Bark is only 0.8 MB of the rest. The later end compared with the online
version seems to come from the additional megabytes, not from their order. Measured on a local HTTP/1.1 server, one run each; a server with
HTTP/2 shares the line differently.

## Checked

407 tests (10 new ones in `test/first-frames.test.js`), `tools/console-check.mjs` over six places (no errors, 0 programs linked while
drawing), `tools/shot.mjs` with `?skipIntro` and `?cam`, one `tools/bench-load.mjs` run, `tools/context-loss.mjs`: lost
while loading, flying and riding (each ends in a normal picture with a blue sky), never restored, and lost again after
every reload (a message, no errors in a loop).

Not checked: other browsers and graphics cards, a real crash of the GPU process (only `WEBGL_lose_context`), a real program
that fails to link (only a simulated one in the tests).
