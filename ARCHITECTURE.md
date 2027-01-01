# Lausanne Ride — architecture & contracts

Browser game: fly over Lausanne, land on a bike, ride anywhere from Ouchy and the lake up through
the Flon to the old town and the cathedral. Three.js, static site, desktop + keyboard first.
Built from open data: swisstopo (terrain, 3D buildings, aerial imagery), OpenStreetMap and
Overture Maps (streets, buildings, places). Bike docks are **generic** bike-share stations
(no PubliBike/Lime branding) at former station sites and main squares.

Many agents build this in parallel. **This file is the contract between them.** Read it fully
before you start. If a contract here blocks you, do not change it yourself — work around it
and describe the needed change in your final report.

---------------------------------------------------------------------------------------------
## 1. Ground rules for agents

- **Own only your files.** Your brief lists the paths you own. You may read anything; you may
  create/edit only your owned paths. Never edit: `src/main.js`, `src/core/**`,
  `src/world/layers.js`, `index.html`, `src/style.css`, `package.json`, `vite.config.js`,
  `ARCHITECTURE.md`, other agents' folders. Exceptions are stated in your brief.
- **No `npm install`, no git commits, no `git` state changes.** Dependencies already installed:
  `three`, `earcut`, `fflate` (runtime); `vite`, `playwright` (+chromium),
  `meshoptimizer`, `sharp` (dev). Python: use `.venv/bin/python` (numpy, scipy, shapely, pyproj,
  pillow, lxml, pyogrio (GDAL inside, reads FileGDB), mapbox-earcut, tifffile, imagecodecs,
  requests, overturemaps). You may `.venv/bin/pip install <pkg>` if truly needed (say so in report).
- **Someone else's module is broken?** Don't fix it. Test your layer in isolation with
  `?layers=<yours>` and mention the breakage in your report.
- **Be polite to public servers**: ≤ 6 concurrent requests, cache raw downloads under
  `data-raw/<yours>/` (gitignored, shared), identify with a User-Agent like `ca-monte-build/0.1`.
- **Verify visually.** Take screenshots with `tools/shot.mjs` and look at them (Read the PNG).
  Save evidence under `reports/<yours>/`. Your report must cite the screenshot paths.
- **Report**: what you built, files, data sizes (bytes on disk), load time of your layer
  (`__game.timings.layers.<name>`), draw calls/triangles, screenshots, known issues, requests.

## 2. Repo layout

```
index.html, src/main.js            bootstrap, state machine, loop (orchestrator)
src/start.js                       what loads first: the game, or the page for phones (src/ui/phone.js)
src/core/                          config, geo, assets, heightfield, events (orchestrator)
src/physics/collision.js           CollisionWorld (orchestrator; bike agent may fix internals)
src/physics/bike-physics.js        pure bike simulation (bike agent)
src/world/layers.js                layer + collider registry (orchestrator)
src/world/<layer>/index.js         rendering layer (one owner per layer)
src/world/<layer>/colliders.js     Node-safe collider registration (same owner)
src/world/imagery/service.js       aerial texture service used by terrain (imagery agent)
src/player/                        player: bike.js, input, model, camera rig
src/intro/flyover.js               intro flyover + landing (flyover agent)
src/ui/                            loading screen, HUD, menus (hud agent)
src/robot/                         autopilot + stuck detection (robot agent)
pipeline/<layer>/                  data processing scripts (Python or Node)
public/data/<layer>/               processed data served to the game (committed)
data-raw/                          raw downloads (gitignored, shared cache)
tools/                             shot.mjs (screenshots), benchmarks, robot runner
test/                              node:test unit tests  (npm test)
reports/<agent>/                   screenshots, logs, findings
```

Raw data already downloaded (use these, don't re-download):
- `data-raw/osm/osm.json` — OpenStreetMap (Overpass `out body geom`, 39k elements): highways,
  railways, buildings, trees, landuse/leisure/natural, water, barriers, amenities, tourism,
  historic. bbox S,W,N,E = 46.495,6.605,46.533,6.662. Ways have `geometry: [{lat,lon}]`.
- `data-raw/overture/<type>.geojson` — Overture 2026-12-16: building, building_part, segment,
  connector, place, water, land_use, land_cover, infrastructure (WGS84).
- `data-raw/swissalti3d/alti_2_<E>_<N>.tif` — swissALTI3D 2021 2 m tiles (already baked, §4).
- swisstopo STAC: `https://data.geo.admin.ch/api/stac/v0.9/collections/<id>/items?bbox=...`
  e.g. `ch.swisstopo.swissbuildings3d_3_0` (items `..._2020_1243-14`, `..._2020_1243-32`, gdb.zip),
  `ch.swisstopo.swissimage-dop10` (0.1 m / 2 m GeoTIFF per km). WMTS:
  `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/2056/{z}/{x}/{y}.jpeg`.

## 3. Coordinates (`src/core/config.js`, `src/core/geo.js`)

- Local frame, metres: **x = E − 2 538 250** (east +), **z = 1 151 750 − N** (south +, north = −z),
  **y = metres above sea level** (absolute, LN02). LV95 = EPSG:2056.
- Core (playable, full detail) area: E 2 537 000–2 539 500, N 1 150 250–1 153 250
  → x ∈ [−1250, 1250], z ∈ [−1500, 1500]. Lake level **372.13 m** (flat in the DTM).
- Chunk grid (terrain / imagery / buildings / trees): 250 m chunks, `cx` 0..9 (west→east),
  `cz` 0..11 (north→south). `geo.chunkBounds(cx, cz)` → `{x0, z0, x1, z1}`.
- Heading: radians clockwise from north. dir = (sin h, 0, −cos h). Models facing −z: `rotation.y = −h`.
- Pipelines convert WGS84 with **pyproj** (EPSG:4326→2056) — exact. Runtime `geo.wgs84ToLocal`
  is the swisstopo approximation (≈1 m).
- Places: `CONFIG.places` (cathedral `{x:61, z:−911}`, Ouchy château `{x:−500, z:823}`, Gare,
  Flon/Place de l'Europe, Palud, Riponne, St-François, Grand-Pont, Château Saint-Maire, …).

## 4. Terrain heightfield (`src/core/heightfield.js`)

`public/data/terrain/height.bin` (u16 LE) + `meta.json`: 1250 × 1500 vertices, 2 m spacing,
vertex (i, j) at `x = x0 + 2i`, `z = z0 + 2j` (x0 = −1249, z0 = −1499; i west→east, j north→south),
height = 300 + u16 × 0.01. Bare earth (DTM): **no buildings, no bridges, no trees**; retaining walls
appear as very steep slopes. Lake surface = 372.13 (a few harbour cells are lower).

`Heightfield`: `getHeight(x,z)`, `getNormal(x,z,out)`, `slopeAt(x,z)`, `isLake(x,z)`, `heightAt(i,j)`,
`cols, rows, res, x0, z0, data (Float32Array)`.

**Triangulation contract** — the terrain mesh MUST split each cell along the NE–SW diagonal:
corners A=(i,j) NW, B=(i+1,j) NE, C=(i,j+1) SW, D=(i+1,j+1) SE → triangles **(A, C, B)** and
**(B, C, D)** (this index order has +y normals). `getHeight` interpolates on exactly these triangles,
so at full resolution the physics ground equals the rendered ground.

## 5. Runtime

### 5.1 Boot sequence (main.js)
loading screen → heightfield → `CollisionWorld` (+ map-edge walls) → **all layers' `load()` and all
`registerColliders()` in parallel** → fallbacks (debug terrain / default lights if those layers
are stubs) → spawn → player → HUD → flyover → first frames behind the loading screen until the driver has caught up
(core/first-frames.js, at most 4 s) → `__game.ready = true` → state `flyover` → `ride`.

Wave-4 boot (perf): `index.html` starts `terrain/meta.json` → height file before any module runs
(`window.__caPreload`); `src/core/preload.js` prefetches every layer's data into the `assets` request
cache in two phases (phase 1 = heights + small files; phase 2, once the heights are in = the big
files). `assets.loadBinary/loadJSON` dedupe by path (layer and colliders share one request). Module
imports for player/HUD/flyover start at boot. Shaders are compiled with `renderer.compileAsync`
before the first flyover frame. The horizon loads its ring mesh first (placeholder colour) and
streams ring imagery, building blocks, the far backdrop and last the land right round the map (trees, streets, shadows: `belt.js`, `shade.js`) after the first frame. Imagery: low-res
tiles come from 4 atlases (`imagery/low-atlas/`), the first frame uses crops of `overview.webp`,
high-res tiles are prefetched along the flyover path (4 in flight). **If you add a data file to a
layer, add it to the lists in `src/core/preload.js`.**

Wave-15 start-up (perf): nothing may freeze the first seconds. New code that runs after `ready` uses these helpers:
- `src/core/warm.js`: every object added to the scene is held back until all shader programs it needs are linked in
  parallel, then shown. Nothing to call, but a material that is already on screen must not change its defines (a map
  that appears, `needsUpdate`): start it with the neutral maps of `pbrMaps()` (`src/core/pbr.js`).
  `tools/console-check.mjs` lists programs that were linked while drawing. Nothing waits for ever (w19): an object the graphics chip
  never reports as ready is prepared after `HOLD_MAX` all the same, and shown after twice that. `test/first-frames.test.js` plays
  chips that lag 5 or 9 frames behind, or never answer.
- `src/core/frame-rate.js` (w19): at most 60 pictures a second, also on displays with 120 or 144 Hz (`?fps=120` for more); 30 while another
  window has the keyboard, 8 in the pause, where the world stands still. Animate by `dt`, never by the picture.
- Every variant of a shader costs start-up time on the first visit. No clipping planes (the lake's mirror bends its near plane instead,
  `nearPlaneAt()` in `src/world/water/reflection.js`), and a transparent two-sided material without depth writes is drawn in one pass
  (`onePass()` in `warm.js`; `material.userData.twoPasses = true` keeps two).
- `src/core/slice.js`: long building work in pieces, one queue for all layers (`await slice()`, `run(generator)`).
- `src/core/upload.js`: `await uploadTexture(…)` before a texture is assigned; big images go up in strips.
- `src/core/cells.js` + `src/core/cull.js`: a big static mesh stays one mesh, but its triangles are put in order by square cells (`orderByCells`, or
  `cellSteps` in slices), and every camera and shadow map draws only the cells its box or view can meet, in one multi-draw call. `release.js` does this by
  itself for the layers in its list, in the gaps between frames after `ready`; `cellSteps(mesh, size)` for your own mesh. Merged vertices, two
  draw ranges (`userData.sections`) and a reach (`userData.reach = { at, r }`) are allowed; an index shared by two meshes is not, and whoever
  replaces the index loses the cells. `installBoxCulling()` also tests a mesh's box, not only its sphere, and cuts shadow casters by the box of their map.
- The streets (w19) are built by two workers, `roads/street-worker.js`, that start with the module and load the ground and their data
  themselves; `roads/street-mesh.js` holds what they, the main thread (no worker) and the tests run alike. `buildRoads` and all it imports
  must therefore do without `window`, `document`, three.js and `ctx`, and must not change its input. A new data file of the streets goes into
  `streetFiles()`. The helper lays the second half of the ways, squares, stairs and bridges; the order of the triangles stays the same to the
  bit (`test/street-worker.test.js`). Bridges and stairs are 3 x 3 tiles, railings (`rails`) a group of their own, drawn within 300 m.
  What lies on the ground and is steeper than 56° is not drawn: no paving on banks and wall faces, the ground or the wall shows there. (Steps
  under 0.6 m in a street or path are paved.)
- `src/core/pbr-arrays.js`: PBR sets as two texture arrays (albedo + roughness, normal + AO). `pbrMaps()` / `loadPbrSet()` load only the pictures of the
  `slots` asked for.
- `src/core/release.js`: drops the JS copy of static vertex data once the GPU has it. A layer in its list must not read
  or change its attributes after building them.

### 5.2 `ctx` (passed to every layer / system)
```
THREE, renderer, scene, camera            // the one camera; whoever is "in control" moves it
config (CONFIG), geo, assets, events
heightfield, collision                    // Heightfield, CollisionWorld
params                                    // parsed URL params (layers, cam, spawn, robot, quality, debug)
quality { shadows, pixelRatio, preset }   // 'high' | 'low'
focus: THREE.Vector3                      // point of interest for LOD/streaming/shadows (player or flyover target)
time, state                               // 'loading'|'warmup'|'flyover'|'ride'|'paused'|'debug' (warmup: first visit only, late layers
                                          //   load while the driver makes its shaders behind the loading screen; nothing moves)
layers { name -> instance }
spawn {x,z,heading,label} | null          // set by docks layer during load (start dock: Ouchy, by the lake)
docks [] , roads (parsed roads.json) | null, sun (DirectionalLight) | null
player, hud
progress(name, fraction, label)           // report loading progress (0..1)
addUpdate(fn(dt, ctx)) -> unsubscribe
setState(name)
```

### 5.3 Layer contract (`src/world/<name>/index.js`)
```js
export default {
  name: 'trees',
  async load(ctx) {            // resolve once PRESENTABLE (coarse is fine); keep streaming detail in update()
    ...; return { update(dt, ctx) {}, dispose() {} };
  },
};
```
- Add your objects to `ctx.scene`. Name your root object `layer:<name>`.
- Never block the main thread > 50 ms in one go: chunk heavy work across frames or use a Worker.
- Shadows: `castShadow`/`receiveShadow` only where it matters; honour `ctx.quality.shadows`.
  The sun has 3 cascades (finest c0 ≈ ±28 m, c1 ≈ ±140 m, c2 ≈ ±700 m while riding; up to ±2.4 km from
  the air). Which casters go into which cascade is chosen with three.js layers (`src/world/sky/math.js`,
  re-exported by `src/world/sky/index.js`):
  - layer 0 (default): visible, and casts into **every** cascade. Use it for buildings, terrain and big trees.
  - `SHADOW_NEAR_LAYER` (7): **small instanced details** (balconies, awnings, cars, props, street
    furniture). Use `mesh.layers.set(SHADOW_NEAR_LAYER)` together with `castShadow = true`, **not** layer 0.
    The main camera still draws it, because the sky layer enables layer 7 on `ctx.camera`. It casts into
    the `NEAR_CASCADES` (2) finest cascades only, so it is never drawn into the kilometre-wide far map,
    where it would be sub-texel noise at full vertex cost. Side effects: the water reflection camera,
    cube cameras and default `Raycaster`s see layer 0 only, so they skip these objects too. Call
    `layers.enable(0)` as well if that matters (it then casts into every cascade again).
  - `SHADOW_LAYER` (5): shadow-only casters, never drawn by the main camera, for every cascade.
  - `SHADOW_PROXY_LAYER` (6): simplified shadow-only proxies. Once any object is on this layer, the far
    cascade renders layer 0 + 6 instead of layer 0 + 5.
  - Within those layers `src/world/sky/casters.js` (w19) keeps out of a map what cannot reach it while riding: `castUpTo` (a mesh only into the
    finer maps), `castFirst` (the first instances of an InstancedMesh into c0, more into the others), `orderCells` (many small things: in what order).
    Buildings that stand far apart belong into one BatchedMesh, a part each: every camera and every map then leaves out those it does not see.
  - c2 is drawn anew at most every 8th frame, unless its middle has moved by 5 % of its half: nothing that moves by itself may rely on it.
- Don't create lights (sky layer owns sun/hemisphere/fog/background/environment).
- Clouds are a layer of a real sky photo (w15, `src/world/clouds/`, `public/data/clouds/`): cover and brightness only,
  colour and haze come from the sky layer. The lake mirrors them.
- Sky light knows what it can see (w15, `src/world/sky/visibility.js`): every standard material multiplies its image-based
  light by a map of how much sky each point of the city sees (built on the GPU at start; read in `src/world/sky/chunks.js`).
  Nothing to do in your layer, but don't darken passages, arches or narrow streets by hand.
- Depth: the renderer uses `reversedDepthBuffer: true` (float depth where available), near plane
  0.25–40 m (adaptive), far 60 km. Don't write gl_FragDepth / set gl_Position.z by hand; no
  logarithmic depth. Coplanar decals: use polygonOffset or a small lift, not a depth hack.
  A material with polygonOffset may carry level faces only: upright and sloping ones, seen edge on, come through the walls before them (w30: panes on a roof
  drew white lines on the front of the museum). Where one material has both, lift its level faces by a few centimetres (`liftLevel` in `src/world/hero-lakeside/index.js`).
- Railings and fences one looks through (w30): one sheet per straight piece with `barsShader` of `src/core/bars.js`, which works out per pixel how much the bars
  cover. A box per bar is finer than a pixel from twenty metres on and makes waves.
- What hides behind houses must not be shaded (w17). A material with `discard` or alpha test shades everything it covers, seen or
  not: keep it on the few triangles that need it (the ground splits off the triangles beside tunnel mouths and metro stairs:
  `splitAtHoles` in `src/world/terrain/ground-shader.js`). And don't leave the order to three.js, which sorts opaque objects by
  the order in which their materials were made: the ground is drawn last of all opaque things (`renderOrder` 1.5, streets 1).

### 5.4 Collider contract (`src/world/<name>/colliders.js`)
```js
export async function registerColliders(world, { assets, heightfield, config }) { ... }
```
Node-safe: **no three.js, no DOM** — the headless robot loads it. Load compact data through
`assets.loadJSON/loadBinary` (paths relative to `public/data/`). API (`src/physics/collision.js`):
- `addPolygon(ring, {yMin, yMax, kind, id})` — closed footprint; walls on every edge + `insideSolid()`.
- `addWall(x0,z0,x1,z1, {yMin,yMax,kind,id})`, `addCircle(x,z,r,{yMin,yMax,kind,id})`.
- `addDeck(points[{x,z,y}], width, {kind,id,railings})` — elevated surface (bridge/pier).
- Queries: `groundAt(x,z,yRef)` → `{y, kind:'terrain'|'deck'|'water', onDeck, id}`,
  `collide(x,z,r,yFeet)` → push-out, `insideSolid(x,z,yFeet)`, `raycast(x,z,dx,dz,max,yFeet)`.
- Kinds: `building`, `wall`, `railing`, `tree`, `dock`, `prop`, `bounds`. Vertical extents matter:
  obstacles only block when `[yMin, yMax]` overlaps the rider (feet+0.15 … feet+1.8).
- Step-up limit `STEP_UP = 0.6` m.

### 5.5 Player contract (`src/player/bike.js`)
`createPlayer(ctx, spawn)` → `{ state, position: Vector3, object3D, input, inputOverride,
update(dt), setActive(bool), teleport(x, z, heading) }`.
`state` (pure data, also used by the robot): `x, y, z, heading, speed (m/s), vy, grounded,
steer, lean, pitch, pedalPhase, wheelAngle, surface, onDeck, lastHit, splashed`.
Wave-4 additions (also mirrored in `player.renderState`): `pushing` (rider walks the bike up ground
too steep to ride, ~1.3 m/s, 1.5 with boost), `braking`, `recovered` (count of solid/ground
recoveries), `yVisOffset` / `yPhysics` (render-only kerb smoothing; physics y stays exact).
`input`: `{ throttle −1..1, steer −1..1, brake, boost, hop }`; when `inputOverride` is an object the
keyboard is ignored and it is used instead (autopilot). `brake` is the robot's: riders brake with S / ↓ (`throttle < 0`). `hop` is true for one step.
How it rides (`test/riding.test.js`):
- Turning: `steerMax(v)` is the front wheel's angle for a key held down. The rider stays over the leaning bike with a level head (`OVER` in `rider/pose.js`).
- Braking: `src/player/kick.js` makes the view dip. Hard in a bend the back wheel slides (`state.skid`, `state.slide`), leaves a mark (`src/player/marks.js`) and brings the bike round. Only with S / ↓.
- Hop: half a metre (`state.high`, `hops`, `landings`, `landV`). It clears what is at most 0.65 m above the ground there: kerbs, benches, low walls, no railing. One can
  land on the polygons in `STAND` (`collision.js`: benches, planters). What is `hard` (roofs, fountains, boats, anything round and wide) stops who hops as it stops who
  rides, and so does a low wall with a deep drop behind it (`deepAhead`); into the lake one may jump. All low walls of the real city: `test/hop-city.test.js`.
Pure physics in `src/physics/bike-physics.js`: `createBikeState(spawn, world)`,
`stepBike(state, input, dt, world)` — fixed 1/120 s steps, deterministic, Node-safe.

Wave-2 additions: `src/player/bike-model.js` `createBikeModel(THREE)` → `{ object3D, update(state, dt) }`;
`src/player/camera-rig.js` `createCameraRig(ctx)` → `{ update(dt, state), setMode(m), cycle(), arrive(), look }`.
One rides through the rider's eyes (`first`) until one presses C; the choice is remembered (`src/player/view.js`, pure, `ctx.view`, key `ca-monte:view`, also for a
new ride; the cinema is not). The opening flight lands behind the rider all the same and glides into their eyes 3.4 s later. Check: `node tools/view-check.mjs`.
Looking around (`src/player/look.js`, pure, `test/look.test.js`): hold the mouse button and drag, in all three cameras; standing it stays, riding it
drifts back. `look.focus = { x, y, z }` is somebody worth a closer look: turned towards them, the view settles on them and comes closer (`look.gaze` 0..1).
Wave 15: the rider's body is a Rocketbox avatar (`src/player/rider/`, data `public/data/rider/`, made by
`pipeline/rider/`). It loads after `ready`; until then, and if it fails, the simple body of `bike-model.js` rides.
On the stem sits a small display in the style of an old digital watch (`src/player/display.js`, its case in `bike-model.js`): the speed of the HUD's panel, at most five new numbers a second, and E+ while the e-assist helps. It is there for the look of a real e-bike; the panel is the one to read, and Noélie's words may cover it.
First person looks ahead (9° down, 80°; 5° when walking the bike), from 28 cm behind and 22 cm below the eyes so that the bar and hands stay at the lower edge; turning
the head brings the camera to the real eyes. One then sees the mesh `rider-own` (forearms, hands, legs, sleeves closed at the elbow);
body, backpack and helmet only cast their shadow. In a turn the horizon takes 12 % of the lean and the bike under the rider a third of it:
a tilting horizon makes people sick, a tilting bar brings the outer sleeve up into the picture. Check: `node tools/first-person-check.mjs`.

### 5.6 Other systems
- Flyover `src/intro/flyover.js`: `createFlyover(ctx, {landing})` → `{ update(dt) → true when done,
  skip(), dispose(), focus: Vector3 }`. Owns the camera until it returns true.
- Loading `src/ui/loading.js`: `createLoadingScreen(ctx)` → `{ setProgress(f, label), setStatus(t), start(before), hide() }`. `start()` shows "Ride" (or "Continue ride", see `ride.js`) and
  resolves with the click, Enter or Space: browsers keep the sound back until then. Until then `ctx.state` is `warmup`. Not with `?skipIntro`, and
  not under automation unless `?start` is given.
- HUD `src/ui/hud.js`: `createHud(ctx)` → `{ update(dt, ctx) }`.
- Autopilot `src/robot/autopilot.js`: `createAutopilot(ctx, player, {seed})` → `{ update(dt) }`.
- Events (`src/core/events.js`): `state {from,to}`, `layer:loaded`, `dock:found {dock}` (rode past a station for the first time),
  `landmark:near {landmark, discovered, total}` (a story starts), `post {landmark | null}` (at a post whose story can be heard again), `player:splash {x,z}`,
  `player:respawn {x,z,reason}`, `toast {text, ms}`, `caption {title, subtitle, ms}` (flyover titles), `bell`,
  `quality {shadows, pixelRatio, preset}` (emitted by the HUD menu when settings change).
- Game theme: land by the lake at Ouchy (372 m), ride anywhere, discover the 21 stories in any order: no goal, no score, no
  timer, no marked route. The climb to the Cathédrale (528 m) gave the tagline: "Ça monte". Docks ("stations") are discovered by riding past (25 m, `src/world/docks/logic.js`); the pause menu starts again from the discovered ones only. They are not counted. Check: `node tools/station-check.mjs`. UI copy is English; place names stay French.
- URL: `?nohud` hides all HUD UI (clean screenshots); `?noreverse` disables the reversed depth buffer.
- `ctx.flyover` = the running flyover instance (null after landing) — tools may call `seek(t)` if provided.
- Camera ceilings: `ctx.cameraCeilings` is an array of functions `(x, z) => number | null`, returning
  the underside height (m a.s.l.) of a roof or canopy over (x, z), or null when there is none. Layers
  with walk-under roofs push one in `load()` (`(ctx.cameraCeilings ??= []).push(fn)`) and remove it in
  `dispose()`. The camera rig keeps the chase camera at least 0.3 m under any ceiling it is beneath.
  First user: heroes (the covered Escaliers du Marché).
- Rooms: the map of the sky's light (`src/world/sky/visibility.js`) sees the town from above and finds no light under a roof. A layer
  with a hall one can ride into returns `rooms: [{ ring, light, top }]` from `load()`: four corners `[x, z]` (convex), how much light there is
  (0 … 1), height of the ceiling. Rider, people and all other standard materials get the light of a room in there, and the exposure
  meter is set for its walls (`src/world/sky/rooms.js`). First user: hero-gare (the halls of the station).
- Thin things the sun lights from both sides (bars, thin sheet, glass with dust): `defines.THIN = ''` on their material (`thinShadow` in `src/world/sky/chunks.js`), and
  `receiveShadow` on their mesh: a mesh without it is lit by the sun through every wall.
- What the aerial photo and the sky do to a roof (w31): `src/world/buildings/roof-light.js`, one piece of GLSL for the ordinary houses (`facade.js`) and those made by hand (`hero-palud/index.js`), with the same functions in JavaScript for `test/roof-light.test.js`. On a level roof
  the photo's patches are mostly shadows of the hour it was taken: a trace of them stays, without their blue; the light of the sky is weaker and warmer there than on a slope.
- Walls that stop a rider (w31): the colliders of the houses are rings round their outlines; `pipeline/buildings/holds.mjs` closes every other wall drawn in the height of a rider (`holds` in `public/data/buildings/roofways.json`, last step of the houses), those on the middle of a way as well,
  unless `passable()` finds no way past them any more or the way is a bridge. Posts of a canopy keep off the middle of a ramp under it (`beside_paths` in `build.py`).
- Building replacement (Wave 8): a layer that draws its own model of a swissBUILDINGS3D building hides
  the generic one: `(ctx.hiddenBuildings ??= new Set()).add(id)` for each id, then
  `ctx.events.emit('buildings:hidden', { ids })`. Do it in `load()`, before or after the buildings layer
  is up: the buildings layer applies the set when it builds and again on the event. Its render geometry
  (walls, roof, details, balconies, awnings, shadow proxies) disappears; the colliders stay, so keep your
  model within ~0.3 m of the footprint or register your own colliders where it differs (arcades,
  porches, marquees). Ids are the footprint ids of `buildings/footprints.bin.gz` (`parseFootprints` in
  `src/world/buildings/colliders.js`). Hero layers: `hero-ouchy`, `hero-gare`, `hero-stfrancois`,
  `hero-palud`, `hero-flon`, `hero-lakeside` (Wave 9: Musée Olympique, Tour Haldimand, Église Anglaise),
  plus the original `heroes`.
  Wave 15: the cathedral (722, layer `heroes`) and the mudac / Photo Elysée cube (2778, `hero-lakeside`) are models too.
  Wave 19, all in `hero-palud`: Notre-Dame du Valentin, the Synagogue (1495) and the Palais de justice de Montbenon (918), with their
  terraces and stairs as decks, and `churches.js`: bell towers, bell storeys, the front of the Valentin chapel and crosses set on churches that keep
  their surveyed volume (only the too wide tower of Croix-d'Ouchy goes, by part ring); the ground under the terraces is kept down by `CAPS` in `pipeline/terrain/forecourts.py`.
  Also there: the Tribunal fédéral (`tribunal.js`; 989, 1018, 1029; portico cut out of the collider by `collider_patches.json`) and the Piscine de
  Mon-Repos (`piscine.js`; 977 and a part of 1012). The hall of the pool can be seen through panes (material `pane`; `PM.see`, off: it costs 0.1 to 0.3 ms a frame); its floor lies up to
  5 m under the street, so `CAPS` keeps the ground down inside its walls, and closed corners hide the banks. Shape test: `test/hero-tribunal-piscine.test.js`.
  Piscine et patinoire de Montchoisi (w24, `montchoisi.js`, numbers in `montchoisi-plan.js`; 2258): grandstand of 1942 under its cantilevered roof, entrance, changing rooms, sun deck.
  What no photo shows is named in the head of the file. Its two basins and 14 open-air pools of the map are drawn by `src/world/water/pools.js` (one mesh of water, one of edge stones,
  drawn within 900 m of a pool) with the fountains' `poolMaterial` (`deep`: depth per vertex, `lanes`: lines on the floor and ropes). Outlines, levels and which pools have
  water: `pipeline/water/pools.py` (it stops at a pool that is new on the map). Test: `test/montchoisi.test.js`.
  The row at the Place du Port in Ouchy is `hero-ouchy/port.js` (config entry with `model: 'port'`; parts and ids found by a point, `idAt`).
  `tools/leftovers.mjs` lists what the surveyed houses still draw before, in or over the new fronts, and walls that are missing or end in the
  air; `test/leftovers.test.js` keeps the numbers. A wall belongs to a part when the house up to 0.2 m behind it does (`triangleInRings`).
  Part of a merged block (swissBUILDINGS3D merges row houses, e.g. the Hôtel de Ville inside block 814):
  `(ctx.hiddenBuildingParts ??= []).push({ id, ring: [x0, z0, x1, z1, ...] })`, then the same event. The
  buildings layer drops that building's render triangles whose centroid falls inside the ring (walls,
  roof, details); the rest of the block stays.
  Public buildings of the centre (w19), same module, walls, roofs and railings from `kit.js`: Casino de Montbenon (931, `casino.js`: terrace and flights are decks,
  collider cut), Tour de l'Ale (561, `ale.js`), tower and wing of the Ancien évêché (part of 767, `eveche.js`), the two fronts of the Parlement (parts of 544 and
  2933, `parlement.js`; the esplanade front stands up to 3 m behind the surveyed outline, collider cut). Measured heights: `test/hero-publics.test.js`.
  The Capitole cinema with the bank and the end of Coop City (w19, `capitole.js`, writing in `capitole-text.js`): a part of the merged block 1169, everything under that roof goes (`cpHide`), and the
  front of the part behind it. Pavement under the canopies, entrance hall and recess are decks, cut out of the collider (`cpOpen` = the ring in `collider_patches.json`). Material `neon` glows as its
  vertex colour says and lights nothing. Test: `test/hero-capitole.test.js`.
  The Hôtel de la Paix (w19, `paix.js`): only the closed box under its terrace goes (`phHide`), for the open terrace over the restaurant and the ground floor that stands back; walls and roofs above stay
  surveyed. The pavement under it is cut out of the collider of block 1052 (`phOpen`). `OPEN_FRONTS` in `build_wires.py`: no trolley wire is tied there. Test: `test/hero-paix.test.js`.
  Well-known houses with new fronts on their surveyed volume (w19, `known.js`, `fronts.js`): Académie, Lausanne Palace, Royal Savoy, Maison Mercier, Opéra, Espace Arlaud, villa Mon-Repos, Rue Etraz 2 and 4 (`etraz.js`; its fronts stand before the surveyed walls, so it has own colliders and draws its shop names itself; `test/etraz.test.js`) …. Thin strips along the walls are hidden as parts of
  their block (with the shutters, doors, awnings and balconies on them), the new wall stands in the same plane, and the surveyed roof and collider stay. A new house is one entry in
  `KNOWN`; `pipeline/hero-palud/build.mjs` finds the block numbers. A part with `keepShops` leaves the real shops and their signs. `galerieSud` and `galerieNord`
  (`galerie-fronts.js`) are the two fronts over the entrances of `src/world/galerie`; the faces they share with its arches are in its `plan.js`. Test for all of them: `test/hero-known.test.js`.
  Rue du Petit-Chêne (w19, report 126, `petit-chene.js`: `petitBas`, `petitMitte`, `petitHaut` in `KNOWN`): the fronts of 20 houses between the station and Saint-François, in three
  models so that only the near part is drawn in full. The frame is the world itself. What is seen and what is guessed: `pipeline/hero-palud/petit-chene.md`. The bank at the top stays with `hero-stfrancois`.
  Its lamps and bollards: `pipeline/props/petit-chene.json`; shop signs and terraces: `pc-…` in `pipeline/signs/places.json`. Test: `test/petit-chene.test.js`.
  Car park Mon-Repos (w19, report 145, `parking-repos.js`, entry in `KNOWN`): the front to the avenue with the hall behind it (entrance, Shell station, garage), open to riders. The ground of the grid is the park on its roof and
  stays: the slope that stood in the hall is cut out of the picture (`HOLES`, `terrain/ground-shader.js`), its floor runs under the park (`addTunnel`). The roof path has no piers (`HOUSE_DECKS` in `build_roads.py`). Test: `test/parking-repos.test.js`.
  Mouths of eleven other car parks (w20, `car-parks-plan.js`: places, heights, what is measured and what is guessed; `car-parks.js`: drawing and colliders): Bellefontaine, Hôpitaux, Chauderon, Rôtillon, Centre (both ramps), Borde, Navigation, Valentin, Saint-François (with the filling station on its deck), Métropole. They lie under a terrace, a court or
  a square, so no surveyed house is theirs and they are not in `KNOWN` but in `PARKS`. Terrace walls and houses give way through `wallBodies` and `houseBodies` (`subways/openings.js`), the ground through `HOLES`, the paved squares over the
  Centre and in its west ramp through `inMouth` (`roads/build.js`). The shop windows and signs that stood in Valentin and Métropole go with the hidden parts `goneShops` (`details` with `noShops`: windows, doors and signs, even signs of a front drawn by hand; no wall). The mapped walls beside the west ramp are left out by `props/build.py` (`RAMP_SIDES`) and `props/guards.json`. Their gates are out of `pipeline/buildings/gates.json`, lawn and tree before them in `cover/drives.json` and `trees/planted.json`. Test: `test/car-parks.test.js`.
  Tour Edipresse (w19, report 124, `edipresse.js`, entry in `KNOWN`): the tower with both black pavilions and its forecourt replace their part of block 1421; the L-shaped house behind stays surveyed. The first floor
  stands out over the forecourt and a drive passes under the lobby: both are cut out of the collider in `pipeline/buildings/collider_patches.json` (`over`), the walls beside the drive are in `pipeline/walls/southeast.py`.
  From far its grid is pattern 18 of `facade-shader.js` (one quad for ten storeys), so that it does not flicker. Test: `test/edipresse.test.js`.
  Place de la Riponne 4 (w20, `arcade.js`, entry in `KNOWN`): the fronts to the square, to the Rue de la Madeleine and the west gable with their roof slopes replace that side of block 716; the south side with its terraces stays surveyed. The walk
  behind the arches is open: cut out of the collider of the block (`acOpen()` = ring in `pipeline/buildings/collider_patches.json`), an `own` passage in `pipeline/buildings/passages.json`, its mapped path kept in it (`KEEP` in `pipeline/roads/fronts.py`), its ceiling
  known to the camera (`acCeiling`). Three of the arches have a low wall and are no way in. Test: `test/arcade.test.js`.
  Ouchy, report 134 (w19): `rhodanie2.js` (round corner house with the Migros shop: positions on its front are metres `s` along `RH.line`, the walls to the avenue and over the wing are new, roofs and colliders of block 2576 stay) and
  `navigation16.js` (balcony house, replaces its part of block 2639 whole, and the front of the shops 3327). Their names hang from `pipeline/signs/places.json` with `exact`; the terrace wall is a collider. Test: `test/ouchy-corner.test.js`.
  Hôtel Alpha-Palmiers behind its street front (w20, report 153): `palmiers-plan.js` (outlines, levels, sources, what is assumed), `palmiers.js` (court of glass, gallery and garden, planted roofs,
  light wells). It replaces the surveyed boxes behind the front of `petit-chene.js`; the collider of the blocks 1130 and 3495 is cut. The hotel is dug into the hill: `PALMIERS` in `pipeline/terrain/survey_fixes.py`
  lowers the ground under it, `palmiers-rand` in `pipeline/walls/yards.json` (`hidden`) cuts it along the edge, `pipeline/cover/palmiers.json` lays the floors. Test: `test/palmiers.test.js`.
  Back of the Opéra (w20, report 151): `opera-dos.js`, called by `opera.js`; the skin of steel panels is pattern 21 (`STEEL`) of `facade-shader.js`: which panel is brushed, blasted or a mirror comes from its place in the
  row. The surveyed roofs of block 1234 stay but for the lid over the yard and the ceiling of a niche. Test: `test/opera-dos.test.js`.
  Music school (w20, report 152): `conservatoire.js` (heads, halls with their glass ridge, pavilion, roof terraces) and `conservatoire-front.js` (front to the forecourt) replace block 1124 whole; its collider stays, the feet of
  the pilasters are added (`ownSigns`: its names are part of the front, the signs step hangs none of them). Dressed stone all in one piece is pattern 14.3 (`DRESSED` in `facade.js`), with joints 14. Glass drawn after
  stone needs its own `B.pat` again. Test: `test/conservatoire.test.js` (its points are laser heights).
  Rue du Grand-Pont 1 (w20, report 156): `grandpont1.js`, a part with `cut: true`: the start of the footbridge runs in the open through block 974, so `SPACES` in `pipeline/buildings/deck_cuts.mjs` takes the walls and the roof that
  stood across it out of the surveyed mesh, `collider_patches.json` out of its collider. Test: `test/passerelle-grand-pont.test.js`.
  Church of the Croix-d'Ouchy (w19, report 135): `croix.js`, called by `churches.js`; replaces block and collider. Test: `test/croix.test.js`.
  Window glass (w19, `glass.js`): models draw flat panes with `B.use('glass')`; `panes()` finds where each begins and ends and the shader puts a dim room behind it and the sky in it. `HOMES` in `index.js`
  names the hotels and dwellings with curtains, `drape` of an opening (0 none, 2 long curtains) overrides it. In the far models upright panes are pattern 16 of `facade-shader.js`. Test: `test/hero-glass.test.js`.
  The drive of the Royal Savoy is warm asphalt: pieces of exactly the colour `WARM_ASPHALT` (`terrain/cover.js`) in `pipeline/cover/savoy.json`; ground and street shader both read it from the cover picture, and so are the flush stone lines in it (`WARM_ASPHALT.line`). In its box the ways are hardly pulled towards the camera: one asphalt, no seams. Porch, steps, pillars, island and garage railing: `savoy-porch.js`; `test/savoy-entrance.test.js` rides from the street to both arches.
  University hospital (w19): `chuv.js` (the slab with its balconies, plant floors, wings, main entrance) and `bugnon44.js` (the long building on the Rue du Bugnon with the
  helicopter decks) stand for one block of the survey, so both name it in `hide`; `maternite.js` replaces parts of its block, `nestle.js` and `instituts.js` only fronts (Hôpital Nestlé; laboratories, pathology, microbiology: one record per front); `enfants.js` is the children's hospital over the metro hall (terrace and porch are decks, collider cut). Large modern fronts are not modelled window by window: `facade.js` draws each band, row of windows or
  curtain wall as one quad with a `pat` code above 5.5, and `facade-shader.js` (in the stone material) draws joints, frames, blinds and glass from its uv. Tests: `test/hero-chuv.test.js`.
  Horloge de la Palud (w19, report 90): `horloge.js` (front of Place de la Palud 23, stage, figures) goes into the model of the Hôtel de Ville beside it, so it costs no draw call; `horloge-show.js` is the
  show and the one mesh with all that moves (hands on Lausanne time, three scenes), written only while something moves. It plays on the full hour from 9 to 19 and for a rider within 25 m who looks at it
  (again after 5 minutes); event `horloge` { cue, gain } plays its music (`audio/graph.js`). A hidden part with `noBlades` keeps its shops and flat signs but loses the signs that stand out from the wall.
  `build.mjs` finds the block number (`palud.json` `horloge`). Test: `test/horloge.test.js`.
  "Go to" finds buildings that are no landmark through `HOUSES` in `src/ui/report/places.js`.

- Retaining walls (Wave 9, layer `walls`): `pipeline/walls/` builds `walls/walls.json.gz` (the game loads the packed copy, `walls.pack.json.gz`) from OSM
  barrier=retaining_wall ways, the steps in the ground themselves (w15, `cliffs.py`: most walls are in no map),
  banks and drops beside ways (with a parapet; along measured streets the step the 0.5 m survey shows behind the pavement,
  w18) and road tunnel portals; terrain stage 12
  (`pipeline/terrain/condition_corridors.py`) steps the ground under each wall, and `cut.js` cuts the height grid
  along its face, for `getHeight()` and the mesh alike; near a wall's end it leaves ground alone that runs on past it (`runsOn`, w18).
  Cells at house fronts whose hidden corner stands between two levels have corner heights of their own (`walls/fronts.json.gz`, `fronts.js`, made by
  `pipeline/terrain/fronts.py`, w19): no teeth of ground over doors, no trench at a wall's foot.
  What each is made of (cut blocks, concrete, or squared rubble in courses like most old walls of the city): `pipeline/walls/stone.py`, walls that meet are of one stone and
  one tone (w20). Its look with weather, joints, drains, small plants and ivy: `src/world/walls/material.js`; the rubble is drawn by `pipeline/walls/textures.py`.
  A wall is drawn from its outside only; its back and ends reach down to the ground they stand on (`backFoot`, w17).
  A wall that drops more than 1 m beside a path or a square has a parapet (`drop`) or a railing on its coping (`r`, drawn by the props
  layer, w19). Beside walls and fronts the ground follows the half-metre survey (`pipeline/terrain/refit.py`, w19).
  Order and rules: `pipeline/walls/README.md`. Walls never stand on a way: a way crossing a wall line gets a
  gap. Colliders: `src/world/walls/colliders.js` (drop walls block both ways; bank walls let a rider on
  the high side roll off).
- Roundabouts (w20): `pipeline/roads/roundabouts.json` holds the ten islands off the aerial photo (circle or outline, painted, paved or with a model, their own lamp); `street.py`
  makes the street end at them, `render.json` `rings` gives their kerb in one piece, `pipeline/cover/roundabouts.json` their lawns, flowers and grasses, `src/world/props/ring-models.js`
  what stands in the middle, `pipeline/terrain/roundabout_ground.py` keeps the ground at the kerb level with the street.
- Small roundabouts (w19): five junctions of the map (`highway=mini_roundabout`) have a low dome in the middle instead of an island, `domes` in the same table. `roads/build.js` cuts the
  asphalt out there and draws the dome with the pavements (≤ 1,500 triangles for all), `src/physics/domes.js` is its height for the rider, the wheels of the cars and the test. The traffic
  takes them from `network.json` `rounds`: lanes end on the outer circle, `roundWay` (`traffic/sim.js`) leads round the dome against the clock, `mayGoRound` lets in who has room (who is on
  the ring goes first). Lamps, poles, signs, parked cars and people's ways keep out. The sign with the three arrows (kind 9 in `props/text.js`, "give way" over it on the same pole) stands at
  every way into every roundabout, `ways_in` in `pipeline/props/build.py`. Test: `test/ronds.test.js`.
- The station's south side along the Rue du Simplon (w19): `src/world/simplon/`, no data file. `plan.js` holds the entrance under the viaduct (canopy, signs), the arches beside it,
  fences, containers and the kiosk of the square, placed on the laser of 2025; shaders of the stone arch (`archMaterials`). Its walls are `pipeline/walls/simplon.json`, its ground the
  `hand` corners of `path_levels.json` and `pipeline/cover/simplon.json`; what was pulled down is `down` in `pipeline/buildings/laser_hand.json`. When a part of the site is finished: change it there.
- The stone arch of the Avenue d'Ouchy under the railway (w19): `src/world/underpass/`, no data file. `plan.js` is the measured plan (frame along the
  south front); the roads layer takes the street in it from `ground.js` and its heights from `under(hf)`; `index.js` draws the stone within 420 m
  (2 draw calls); the ground shader leaves out the hill between its walls (`HOLES`: only what the drawing covers again), and
  streets that end in or behind its walls take the street's height there (`REACH`, wider than the opening). The railway above stays on the heightfield.
- The vault under the north end of the Pont Bessières (w19): `src/world/roads/vault.js` is its plan; `bridges.js` draws it, `roads/colliders.js` adds the floor (a tunnel
  with `own` walls) and `loadWallRooms` (subways/openings.js) opens the wall before it. What stands under it has its height in `venues.json` (`inVault`).
- The Grand-Pont (w19): `src/world/roads/grandpont.js` holds its measured piers, arches and the three rooms of the bar Les Arches, draws them (called by
  `bridges.js`) and gives the floors to `roads/colliders.js`; `around()` leads riders past the pier in the middle of the Rue Centrale. The ground in the rooms comes
  from the `hand` corners of `pipeline/terrain/path_levels.json`, the hill behind them is held by `dutoit` in `pipeline/walls/build.py`. `src/world/roads/rooms.js`
  (`inRoom`, `roomFloor`) knows both places with tables under a bridge.
- The Place de l'Europe (w19): layer `src/world/europe/`. `bridge-plan.js` holds the measured numbers of the Passerelle Lucy-Dutoit (truss, tubes,
  stair, lift hall), `passerelle.js` draws them near and far and names the colliders of tubes and stair. The roads still own the deck one rides on
  and its railings, but draw nothing of the ways that `OWN` names and put no posts under them. `terminus-plan.js` holds the terminus of tram 5 (frame: a = metres
  west along the tracks, b = across), `terminus.js` draws it and names its solids; its platforms are decks. Rails, slab and wires stay with `metro/`, which takes
  the masts there and the place where a tram stops (`NOSE`) from the plan; `inTerminus` keeps older street furniture away.
  `square-plan.js` and `square.js`: the paving round it (`drape` lays it on the terrain's own triangles), two beds behind stake fences, benches; `shut` takes the
  lines of the people's net that would lead into a bed or the shelter out of use (`people/crowd.js`), `beforeBeds` shortens a mapped path for the test riders.
- Tunnels with a round vault and fronts of stone (w20): `src/world/roads/arched.js` draws the fronts of the Tunnel de la Barre and of the underpass of the Avenue William-Fraisse
  (called by `build.js`, solid through `colliders.js`); `pipeline/walls/vaults.py` holds the same numbers for the step that cuts the hill, with the walls beside them. A portal of
  the walls layer with `f` (`face`) is only cut and solid there, its front is drawn by `arched.js`; `a` (`arch`) is the rise of the vault, for the portal and its barrel.
- Subways for people on foot (w19): `pipeline/subways/` (hand data from the laser points, ends from stairs, walls and metro cuts) → `subways/subways.json`,
  `src/world/subways/`: `layout.js` (lines, walls, lamps), `mesh.js` (light baked into the colours, 2 draw calls each, only within 90 m, no shadow pass),
  `cut.js` + `openings.js` (drawn houses and walls are cut open where they stand in one, while they load), `colliders.js`: tunnels with `own` floors, in
  which only walls with `own` count (`physics/collision.js inOwn`), because houses and walls over them reach down through them.
- Riding the m2 (w24): `src/world/metro/ride/`, fetched by `metro/near.js` within 70 m of a way down, not before. `journey.js` is the whole journey as a pure state machine
  (off, down, platform, board, ride, alight, up) on the trains of `metro/sim.js`: one boards the train that is also seen from the street. Only the clock of the line is ever put
  forward, and only while the screen is dark or no train is in sight. `stations-plan.js`: the ten stations (Ouchy to CHUV), what is known and what is guessed of each, where one
  comes up. `line.js` smooths the track and lays out halls and tunnels; `tunnel.js`, `station.js` build them (light baked into the colours, `kit.js`).
  In the halls it lays track 1 parallel to the platforms (on the map it strays by up to 0.4 m there).
  - What is drawn: everything below is on camera layer 12. Underground the camera sees only that layer, in the open and near a mouth the town as well. `mouths.js` puts the two
    together at each mouth (town, then plates that wipe what the hill has there, then the rooms). At the bridge at Bessières the mouths stand in the openings of its piers, whose
    dark back wall has a hole there (`roads/bridges.js` `BS.tunnel`); from a platform a mouth is only a glare behind the glass.
  - The view is the street's own: `cameraRig.carry()` looks out of the rider's eyes in every mode, and the mode comes back afterwards. `twins.js`: rider and bike in the light down there,
    copies on the same bones; shape, textures and how much of the rider is seen follow the originals before every picture.
  - The train (`src/world/metro/m2/`): `shape.js` all its measures, `body.js` the car from outside, `livery.js` its paint, lamps and what one sees through its windows from afar (seats, poles,
    people, drawn per pixel without geometry). `ride/carriage.js`: the real saloon, `ride/fleet.js`: bodies, saloons and glass of all trains near the eyes, the ridden one among them;
    within 70 m a train gets the real saloon, and flag 8 leaves its painted windows and doors out. `ride/aboard.js`: who sits and stands in it. Sizes, doors, windows and seats of both agree:
    `test/metro-train.test.js`. `shape.js` and `ride/stations-plan.js` must keep the same doors.
  - Views on board (key C, `ride/views.js`, pure): own eyes, from the saloon, from before the train. From outside, the part of the ridden train that is in the open is drawn by the town, in its
    light (`ln.own`, `rest()` in `metro/trains.js`), the part underground by `fleet.js`.
  - Hooks outside: `player.carried` (`player/bike.js`: something carries rider and bike, `state` waits at the entrance, so that is the place remembered); `ln.shift`, `ln.hidden`,
    `ln.own` (`metro/trains.js`); `cameraRig.carry(dt, state, from)`: other eyes than the rider's; `through` (`metro/material.js`: the town's own dark plates in the mouths are left out); `carried.hush` and `audio.graph()` for the sounds (`ride/sound.js`).
  - The stations: `station.js` (light, end walls, stairs) puts together `platform.js` (what is the same everywhere: glass screen, band with the plan of the line, tubes, seats) and
    `halls.js` (the ten halls; its head says what photos show and what is guessed). Light is baked per plate; `uGates` (`surface.js`) keeps halls that are higher than the ground out of the
    picture from outside. `test/metro-halls.test.js`: what makes each hall that station, the way of the trains and the rider's place stay free.
  - People down there: `passengers.js` (pure) moves them, `people.hall` / `people.hallMesh()` draw them with the renderer of the street crowd, in the list of its shadow pass: that crowd
    casts no shadows while one is below. Who gets on takes a place in the train (`aboard.js`) and rides along; who gets off had one.
  - The heights of the line underground come from published figures and the laser (`pipeline/metro/profile_m2.py`; `test/metro-profile.test.js`).
  - In a real browser: `node tools/metro-ride.mjs --base <url> --from 5 --to 8 --shots <folder>`; the sounds as clips: `node tools/metro-sounds.mjs --base <url> --out <folder>`.
- Stairs in the open (w19): `pipeline/stairs/` measures every flight in the laser → `stairs/stairs.json`. Each is an opening in the ground:
  `Heightfield.pits` (`src/world/stairs/pits.js`) answers `getHeight()` there with the line through the middle of the treads, `terrain/geometry.js` leaves
  the opening out of the mesh, and paving is parted round it. Treads, sides, walls across the ends and rails (`src/world/stairs/mesh.js`) go
  into the lists of the roads layer, the treads as a group of their own without its polygon offset. Colliders: layer entry `stairs`. A flight not
  measured (under a roof, under trees) is still drawn by `roads/build.js` over the ground.
- Ground surfaces (Wave 9): the ground shader draws steep cells (> ~45°) as ivy and scrub with rock showing through
  (w15; walls are meshes, never a texture on the ground),
  takes lawns, beds, gravel, soil, asphalt and paving as measured outlines (`terrain/cover.bin.gz`, w19: `pipeline/cover/README.md`;
  `src/world/terrain/cover.js` paints them round the camera into two pictures, which the grass blades read too; the height a blade stands at comes
  from `src/world/grass/ground.js`, a small window of the ground with the cells cut by walls, never from the plain 2 m grid), and draws OSM pitches/tracks from
  `terrain/pitches.json` (clay, tartan, turf, hard court, with line markings). Since w20 each pitch has the colours measured on the aerial photo
  (`pipeline/ground/pitch_colours.py`, by hand) and the shader reads them from a small texture (`pitchTexels`). What stands on them, tennis nets, hoops,
  goals, ball fences, a skate ramp, is listed in `pipeline/props/sport.json` (`src/world/props/sport.js`, `sport-models.js`, `test/sport.test.js`).
  The gate of the Parc de Mon-Repos and the fountain behind it are models of their own: `pipeline/props/gates.json`, `src/world/props/gates.js`, `gate-models.js`, `test/park-gate.test.js`.
  The Place du Tunnel as it has been since June 2024 likewise: plan `src/world/props/tunnel.js`, models `tunnel-models.js`, places `pipeline/props/tunnel.json`, ground
  `pipeline/cover/tunnel.json`, ways `pipeline/roads/tunnel_2024.json`, `test/place-tunnel.test.js`.
  The fountains of the city (w28): `pipeline/props/fountains.json`, `src/world/props/fountains.js`, `fountain-models.js`, `test/fountains.test.js`; those that lie in the ground open it through `fountainPools()`
  (`shore/layout.js`, `stairs/pits.js`). The garden before the Casino de Montbenon (w29): `src/world/props/casino-garden.js`, `garden-models.js`, its plants in `grass/hedge.js`, `test/casino-garden.test.js`.

- Language: one for the whole game, `src/lang/index.js`. `t(key)` gives a text at this moment, `tr(key)` (`ui/dom.js`) a text node that follows every switch
  (only for what is built once), `setLang` / `onLang`. Texts: `src/lang/{en,fr,de}.js`, same keys; a new text goes into all three (`test/lang.test.js` finds what is
  missing, unused or still English). Names of places stay French. First choice: `?lang=`, then the last one made (localStorage `ca-monte:lang`), then the browser's.
  FR DE EN on the loading screen and in the pause menu: `src/ui/lang-switch.js`. Every screen in the real game: `node tools/lang-check.mjs --base <url> --lang fr`.
  Only in English: the report tool (`?report`) and what the console says.
- Story posts (layer `landmarks`): every sight has one post, at the place from which one sees what Noélie talks about. `spot.js` (pure): the ring one sees (`ZONE`
  3.5 m) is the ring that counts, there is no other circle. `logic.js` (pure, `test/landmarks.test.js`): a story starts by itself when the rider is in the ring, on its
  level, and `sees` its sight: in the picture (`inPicture`) and not hidden by a house, a wall, the hill or a tree's crown (`src/world/sight.js`, shared with the
  figure on the tower). In the ring without seeing it for 0.9 s: `blind`, and the dialog shows an arrow with "Look this way". `posts.js` draws them: 3 draw calls for
  all 21. `lit(l)` = still to be heard: a glowing band, the ring, and a diamond that stays above the rider's head and keeps its size on the screen; it fades once the
  story is told, and E tells it again. No lights with `?nohud`, in the opening flight and while loading. The posts are solid (`colliders.js`). Positions are set by hand
  in `pipeline/landmarks/posts.json`; `build.py` puts them into the data. After a change there, or to houses and trees near one, all 21 in the real game:
  `node tools/story-posts.mjs --base <url> [--part 0/3] [--shots <dir>]` (seen from everywhere in the ring, silent without seeing, ring drawn, starts by itself).
- Noélie, the guide on the radio (layer `noelie`): `brain.js` decides what she says and when (pure, `test/noelie.test.js`), `voice.js` plays the
  recordings (plain `<audio>`, one at a time, streamed on demand), `index.js` connects events, key T, subtitles and settings. Data:
  `public/data/noelie/<lang>.json` (seconds and captions) and `<lang>/<id>.mp3`, made by `export_game.py` of the voice project; a line that is missing is
  never said. A story's id is the id of its landmark; a landmark without a story stays silent. Off for the robot, `?cam`, `?orbit` and automation
  (`navigator.webdriver`) unless `?noelie` is given; `?noelie=off|fr|de|en`. She speaks the language of the game. Emits `voice {on}`.
  A story starts at its post (below), at once: small talk makes way, another story does not, then the ring waits (`telling()`). `heard(id)` = told, or it can't be.
  A last sentence that sends the rider on to another sight (`SENDS_TO` in `brain.js`: Parc de Milan → Montriond) is left out when that story was told before.
  Found = in `ctx.layers.landmarks.discovered` (saved). Now and then she hints at a sight not found yet that the rider is about to pass (`HINT` in
  `brain.js`), and key T points to the nearest one; once all are found, to the cathedral. `brain.pointer` is that sight: `way.js` gives distance and
  angle, `box.js` decides what the dialog shows (a tile on the right: red = arrow and distance, ink with a book = a story, ink with a bell = ring), the mini-map rings the same sight.
  At the start she asks for the bell: from that sentence on (`brain.asking`) her question stays with a red bar that names the key (`PRESS` in `box.js`, in her language), and
  the HUD keeps the dock prompt back until `greeting()` is false. A first ride (nothing found) begins with the bell: while `brain.holding`, the bike stays
  (`ctx.player.held()`, asked by `player/bike.js`; `player.wants` = they pedal all the same, then the bar jumps, or her words before she has asked), and the HUD
  keeps "ride anywhere" back. The bell frees the bike at once, but only once she has asked for it: a ring before that is just a ring. When she can't be heard
  (`T.unheard`), the bar comes without her. Nobody is held who rides
  already, whose voice is off, in `?report` or with `inputOverride`. Then she offers the sight next door, once.
  Layer API: `target()` → landmark or null, `greeting()` = she is still saying hello, `has(id)` = recorded, `tell(id)` = tell a story again, `telling()`, `heard(id)`. The list of stories in the pause menu:
  `src/ui/stories.js` (pure, `test/stories.test.js`). In the real game, with sound: `node tools/noelie-ride.mjs --base <url> --lang fr`.
  She also stands on the cathedral tower (`tower.js`, pure, `test/tower.test.js`): in the opening of the lower gallery (`GALLERY` in `heroes/cathedral.js`)
  that the rider can see best, tested against the simple model of the church; waving now and then, and all the time during her story there. She has her own
  dedicated high-detail character model (`model.js`, `pose.js`, `material.js`, `data.js`, `worker.js`, `public/data/noelie/noelie.bin.gz`, built by `pipeline/noelie/`, tested by `test/noelie-model.test.js`):
  Rocketbox `Female_Adult_01` in a casual red summer dress and woven straw chapeau, loaded lazily on proximity with 2048 px PBR textures (1024 px on low quality), a 60-bone real-time pose solver (looking down at Sam with eyeball gaze, blinking, contrapposto idle, zero-skate gallery walk, and natural bent-elbow wave), and automatic `people.guest` fallback if loading fails.
- While she talks (`voice {on}`), passers-by are quieter (`cityEngine.js`) and the tyres softer on rough ground (`behindHer` in `audio/mapping.js`); street, hum and
  wind stay: measured, she is 14 to 27 LU above them. A hit (`state.hits`, `lastHit`) makes a knock (`knock` there, `sounds.crash`).
- A ride goes on (`src/world/ride.js`, pure, `test/ride.test.js`; `ctx.ride`): localStorage `ca-monte:ride` keeps the last safe spot of the bike (`state.safe`), about once a
  second from the first metres or the first bell that counts, and which greetings Noélie has used. `ride.begun` (also with only a story found): no opening flight, the start button says
  "Continue ride" with stories and place below it, the bike stands at `ride.at` if one can still stand there (`stands()`; y = under or on the bridge), else at the start, and she says one
  of `WELCOME` in `brain.js` instead of her greeting. The paper lifts when the street has its pictures, people and trees (`settled()` in `main.js`, at most 4 s after the click).
  `?spawn`, `?cam`, `?orbit`, `?robot` and `?report` neither move the rider there nor write anything. In the real game: `node tools/continue-check.mjs --base <url> --lang fr`.
- New ride (pause menu): `src/world/forget.js` forgets the place, the stories found and the docks discovered, then the page reloads; settings stay.
- Map station teleport (`src/ui/minimap.js`, `src/ui/map-layout.js`, pure, `test/minimap.test.js`): clicking the small minimap or pressing M opens the large map; discovered stations (red squares) sit above landmark labels (labels avoid station squares) and act as buttons that teleport straight to that station and collapse the map, with hover/focus tooltips for both discovered and undiscovered stations. Checked in the real game by `tools/station-check.mjs`.
- The picture under the loading screen is the first frame of the live scene (`public/data/opening.webp`): take it again when the lakefront has changed, `node tools/opening-shot.mjs --url <built page>`.
- What a shared link shows (head of `index.html`, `public/share.jpg`, the icons; `test/share.test.js`): `node tools/share-shot.mjs --url <built page>` (also the picture of the page for phones). Apps keep a picture by its address, so a new one needs a new file name. The addresses in the head are whole ones: they change with the site's address.
- Phones (`src/ui/phone.js`, `test/phone.test.js`): the game is ridden with a keyboard and loads about 50 MB, so a phone gets a page of 0.2 MB with the link to take along to a computer.
  The script in the head of `index.html` decides (`window.__caPhone`) and `src/start.js` loads one or the other: nothing of the game may be imported by `start.js` or `phone.js` directly.
  In a real browser: `node tools/phone-check.mjs --base <url>`.
- Start screen, mouse, knock, tower, coming back and new ride in the real game: `node tools/welcome-check.mjs --base <url> --lang fr`.

### 5.7 Keys (KeyboardEvent.code — one owner per key)
| key | action | owner |
|---|---|---|
| W/↑, S/↓, A/D/←/→ | pedal, brake/reverse, steer | bike |
| Shift | e-assist | bike |
| Space | hop (during the flyover: skip intro) | bike / flyover |
| Enter | skip intro | flyover |
| R | respawn at last safe spot | bike |
| C | cycle camera (first-person / chase / cinematic) | bike-model (camera rig) |
| E | at a post whose story was told: hear it again | landmarks |
| B | bell | audio (listens) |
| M | minimap size toggle | hud |
| H | help overlay | hud |
| N | sound on/off | audio |
| F | fullscreen | hud |
| Esc | pause menu | main toggles state 'paused'; hud draws the menu |
| T | point to the nearest story | noelie |
| U | at an entrance of the m2: go down; on the platform: board; on the train: get off at the next stop | metro (`metro/ride/`) |
| P, V, G, L | only with `?report`: report, fly / ride, go to, list | report (listens first, so what is typed there never reaches the game) |
Ignore key events when an `<input>`/`<select>` has focus or when `ctx.state` is `paused` (except Esc).
Down in the m2 the ride listens first: ←/→ or A/D choose where to get off, Space skips to the next stop, R goes back up from the platform, C on board changes the view (own eyes, saloon, outside); W, S, E, T, Shift do nothing there.

### 5.8 Explore and report (`?report`, w19)
`npm run explore` builds when needed and serves the game on http://127.0.0.1:4400/?report with a small API (`tools/explore-server.mjs`).
What the user marks lands in `reports/notes/<id>/`: `report.json`, `view.jpg`, `drawn.jpg` (gitignored, stays on this computer).
- Format and status rules: `src/ui/report/format.js`, shared by the game, the server and the tool. `at` = the point, `cam` = the camera (as `?cam=`),
  `hit` = layer, object, street, `way` with `s` / `t`, `off` (m beyond the kerb), building, wall, prop, shop: numbers are places in the lists of the data files.
- Agents: `node tools/notes.mjs list --status open [--near x,z,r]`, `show 12`, `set 12 working|check|declined "what was done" --by <name>`,
  `add --by <name> --cam x,y,z,tx,ty,tz --text "…"`. `check` = fixed in the build that is served; only the user sets `done`.
- `src/ui/report/` is loaded by main.js only with `?report`, and only in `npm run dev` and `npm run explore` (`vite build --mode explore`): the public build
  leaves it out (`test/public-build.test.js`). That mode skips the intro and keeps the JS copies of the geometry (as `?keep`): the ray that
  names what was hit needs them. Frame loop: `report.update(dt)` before the layers; nothing is drawn while `report.frozen`.
- Where the API is missing (`npm run dev`) reports stay in the browser (IndexedDB) and can be downloaded in the same format.

## 6. Shared data formats (other agents consume these — keep them stable)

### `public/data/roads/roads.json` (roads agent)
```json
{ "version": 1,
  "ways": [ { "id": 123, "name": "Avenue d'Ouchy", "kind": "primary", "width": 9.0,
              "bridge": false, "tunnel": false, "layer": 0, "steps": false, "oneway": false,
              "surface": "asphalt", "nodes": [osmNodeId, ...], "pts": [x0, z0, x1, z1, ...],
              "ys": [y0, y1, ...] /* only for bridges: deck heights */ } ] }
```
`kind` = OSM highway value. `nodes` lets consumers build a routing graph (shared node ids = junctions).
Extra optional fields (see pipeline/roads/README.md): `area` (pedestrian squares as polygons), `indoor`,
`footway` (`sidewalk`/`crossing`/`traffic_island`), `marked`, `lanes`, `stepCount`, `laneMarkings`.
Measured streets (nearly all; pipeline/roads/SURVEY.md) also have `e`: `[s dm, left cm, right cm, left pavement cm, right pavement cm, …]`, from the
line to the kerbs (0 no pavement, -1 a kerb without one); `width` is then only their median. `lc`: `[[lanes against the way], [lanes along it]]`,
cm right of the line, and `bus`: `[1, 0]` where the outermost of them is a bus lane. Read them through `sectionOf(way)` in
src/world/roads/edges.js (kerb and pavement at any metre), never `width / 2`: a street is seldom symmetrical.
Bollards, blocks and gates across a street (w21): `pipeline/traffic/data/barriers.json` lists the nodes; no link leads past one, a rest of street behind it without another way in carries no cars.

`public/data/traffic/network.json`: a link's thirteenth value holds the curves of its lanes, `[[one per lane along], [one per lane against]]`, each `[s dm, cm to the right, …]`
in the direction of travel (0: straight on). Take the lanes from `buildLanes` in src/world/traffic/sim.js, never from the offsets alone.
They lead past the painted parking bays; where that leaves too little for two lanes these lie on one another and cars take turns (`el.against`).
Where two lanes of a narrow street lie on one another a car asks for the street before it turns in (`ask`, `claim`). It keeps asking while the junction before it is taken, mostly by those who come out of that very street (w20):
it had lost its turn each time.
How many cars drive (`src/world/traffic/sim.js`): at most `maxCars`, and no more than the lanes within 330 m of the rider hold (`ROOM`, main roads count most): 150 in the centre, about 20 in a
quiet quarter by the edge of the map (w20).

`public/data/traffic/parked.json`: the first `inBays` cars stand in painted bays of the street survey (`bay` of `parseParked`): other rules hold for them (`BAY` in src/world/traffic/placement.js).
Also `public/data/roads/bridges.json` (deck geometry). The roads layer sets `ctx.roads` to the parsed roads.json.

`public/data/roads/render.json`: hints for drawing. `corners` (rounded kerbs), `carried` (pavements that run on
across a side street, `[way, side, from, to]` m), `islands` (refuges), `mouths` (tunnels) and `lips` (where a street leaves
a bridge the ground rises to the deck). Whoever stands something on the road takes its height from `mouthField(heightfield, mouths, lips)` in
src/world/roads/build.js, as the roads and the traffic do.

`render.json` `pavements` (w19): what pavements, corners, islands and paths are made of and how pale, `{ ways: { id: [left, right] }, foot: { id: … }, corners, islands }`; a side is
`<P slabs, S setts, G gravel, none asphalt><tone a-u><up to m>…`. Read it with `src/world/roads/pavement.js`; in the mesh it is a vertex tag below 0.
`tones.bin.gz`: how pale the asphalt of every street, drive and car park is, one byte for each 2 m cell (100 = the median of the carriageways); `src/world/roads/tones.js`
gives it to the street shader as a picture of the map. `render.json` `yards`: { way: [[from, to] m] } where a path crosses a yard of one surface and is not drawn.

### `public/data/traffic/motos.json` (traffic, w19)
`{ version, rows: [[x cm, z cm, heading°, kind × 16 + colour, …], …] }`: parked scooters and motorbikes in the order they stand. Read it with `parseMotos()` in src/world/traffic/motos.js
(pose, colliders `moto`, versions by distance); models in moto-models.js. The places are measured: `pipeline/traffic/data/moto_rows.json`, placed by `pipeline/traffic/motos.mjs`.

### `public/data/docks/docks.json` (docks agent)
```json
{ "version": 1, "spawnId": "cathedrale",
  "docks": [ { "id": "cathedrale", "name": "Cathédrale", "x": 0, "z": 0, "y": 0, "heading": 0,
               "capacity": 10, "source": "osm-history:node/123",
               "spawn": { "x": 0, "z": 0, "heading": 0 } } ] }
```
The posts stand in a row along `heading`, 0.9 m apart, the bikes to its right. A station on painted bays of a street says what differs: `step` (m between posts), `slant` (radians its bikes are turned from square to the row, + towards `heading`), `totem` ([along, across] m of the terminal in the frame of the row), `painted` (true: it stands on the white bays of the street survey, no plate is drawn under it).

### `public/data/landmarks/landmarks.json` (landmarks agent)
```json
{ "version": 1, "landmarks": [ { "id": "cathedrale", "name": "Cathédrale de Lausanne",
  "x": 61, "z": -911, "y": 528, "blurb": "Gothic cathedral, consecrated 1275.",
  "post": [100, 524.84, -912], "look": [74.8, 531, -927.3], "open": 16 } ] }
```
`post` = foot of the story post on the ground, `look` = what one looks at from there, `open` = m around `look` that are the thing itself (they do not hide it).

## 7. Dev workflow

- Dev server (one per agent, on your assigned port):
  `VITE_CACHE_DIR=node_modules/.vite-<port> npx vite --port <port> --strictPort > /tmp/vite-<port>.log 2>&1 &`
  The watcher ignores `reports`, `pipeline`, `data-raw`, `tools`, `test` — reload by
  re-running the screenshot tool (each run loads a fresh page).
- URL params: `?layers=terrain,roads` (only these layers; others replaced by fallbacks),
  `?cam=x,y,z,tx,ty,tz` (static camera), `?skipIntro`, `?spawn=x,z,heading` / `?spawn=dock:<id>`,
  `?robot=<seed>`, `?q=low`, `?debug`, `?orbit`, `?report` (5.8).
- Screenshots: `node tools/shot.mjs --url "<url>" --out reports/<you>/x.png` or
  `--views views.json --outdir reports/<you>/` (views: `{name, cam:[...]}` or `{name, teleport:[x,z,h], wait}`).
  Prints JSON with timings, errors, draw calls, triangles. Headless Chromium uses the real GPU
  (ANGLE Metal, Apple M5 Pro) by default — fast; `--swiftshader` forces software GL.
- Page hooks: `window.__game` → `{ ready, state, timings, errors, ctx, setCamera(...), teleport(...),
  skipIntro(), renderOnce() }`. `setCamera` takes the camera away from the player (state → 'debug');
  `teleport(x, z, heading)` puts the player there and resumes riding (state → 'ride'). Shot JSON has
  per-view `calls`/`triangles`/player position. `.gz` data is auto-gunzipped only if still compressed.
- Tests: `npm test` (node:test, `test/**/*.test.js`). Keep tests fast (< 10 s each file).

Useful camera poses (x,y,z → target):
- City from the lake: `-300,1100,2300 → 0,430,-600`
- Cathedral close: `250,600,-700 → 61,520,-911`
- Ouchy waterfront: `-450,420,1050 → -500,375,820`
- Flon / Grand-Pont: `-150,520,-600 → -260,480,-740`
- Street level (Palud): `-60,500,-800 → -50,496,-850` (adjust y to ground + 1.7)

## 8. Budgets (initial; the perf team will tighten)

Goal: **loading < 20 s** to `__game.ready` on a normal connection (≈ 25 Mbit/s).
| layer | download | draw calls | triangles |
|---|---|---|---|
| terrain (+imagery low-res) | heightfield 3.75 MB + ≤ 6 MB textures | ≤ 120 | ≤ 1.5 M |
| buildings | ≤ 8 MB | ≤ 150 | ≤ 1.5 M |
| roads + bridges | ≤ 2 MB | ≤ 60 | ≤ 0.6 M |
| trees / props / docks | ≤ 1 MB each | ≤ 20 each (instancing) | ≤ 0.5 M |
Hi-res imagery and other detail stream after `ready`.
GitHub Pages compresses JSON/JS/text but **not** `.bin`/images: prefer compact binary or
pre-gzipped `.gz` (loaded via `assets.loadBinary('x.bin.gz')`, auto-gunzip).

## 9. Art direction: photoreal (Wave 5)

Goal: at normal viewing distances, a frame should be hard to tell from a photo of Lausanne on a clear
evening in early summer, at the golden hour (the owner's choice, without haze or camera effects on top). The sun stands
low in the west (277° azimuth, 13° elevation: `SKY` in `src/world/sky/index.js`), with long shadows,
warm light, a blue sky with a few real clouds, and haze over the lake with the Alps across the water.
Judge every change against real photos of the same spot, not against the previous build.
- **Physically based.** Use MeshStandardMaterial/MeshPhysicalMaterial, or custom shaders with the same
  lighting model. Use real-world albedo:
  - plaster 0.45–0.7, molasse sandstone about 0.3, asphalt 0.06–0.12, grass 0.12–0.2
  - water dark, with its look coming from reflection

  Nothing unlit or emissive, except lamps, and the story posts while their story is still to be heard (the owner's choice: they must catch the eye).
- **Lighting:** the sun plus sky image-based lighting (a PMREM of the physical sky) and ambient occlusion
  (post-processing). Shadows are crisp near the camera and soft far away. Exposure and tone mapping
  are owned by the sky and post agents.
- **Textures:** CC0 PBR sets in `public/data/materials/<set>/`, loaded with `src/core/pbr.js` (see the
  header there). The orthophoto is the truth from above, for the ground and the roofs. Break tiling with
  macro variation, hashed offsets and blending. Record every downloaded asset's source and licence in
  the set's `source.json`. Use CC0 only, or our own work.
- **Patterns stay near their origin** (w17). A direction taken from screen derivatives is good to 3 parts in 10,000. Tiles, blades
  or joints laid along it and measured from the middle of the map jump by up to 40 cm from one pixel to the next: grain that glitters
  while one rides. Measure from a corner near by (`ORIGIN` in `buildings/roofs.js`, the clump in `gGrass`), take the step to the next
  pixel from `vViewPosition`, never pack a length into a large number (`hero-flon/kit.js`), and give a relief no jumps.
  `tools/speckle-scan.mjs` finds what glitters.
- **Colour:** natural and slightly desaturated. Lausanne's molasse is grey-green sandstone; plaster is
  off-white, cream or ochre; roofs are terracotta, brown tile or dark slate; summer greens are olive,
  not neon.
- **Real scale:**
  - lanes 3.0–3.5 m, curbs 0.12–0.15 m
  - windows about 1.2 × 1.6 m, floors 3.0–3.3 m
  - tree sizes from LiDAR where available
- **No toy look.** No visible faceting on round objects up close (smooth normals, enough segments,
  LODs further away), no outlines, no flat primary colours, nothing perfectly clean or perfectly
  repeated: add wear, dirt, stains and colour variation.
- **Motion:** wind in trees and grass, waves, drifting clouds, traffic.
- **Cars and buses on their way are solid** for the bike: `traffic` puts the bodies within 30 m of the rider into `collision.moving` every
  picture; the bike (`collideMoving`, its middle and both wheels) and its camera (`raycastMoving` for buses and vans, push-out for all) ask
  for them. Nothing is ever taken out of the picture because it stands in the way. Check: `tools/car-check.mjs`.
- **Budgets:**
  - 60 fps at 1080p on the dev machine (Apple M5 Pro), with dynamic resolution
  - at most 250 draw calls in the worst view
  - first flyover frame within 4 s at 25 Mbit/s (now 2.7 s); everything loaded within 20 s
  - new downloads load after `ready` unless they are needed for the first frame
- **Power** (what a frame costs on a tile GPU such as Apple's, measured in December 2026): two thirds go into the pixels, one million triangles cost about
  1 ms, the CPU sleeps three quarters of the time. So, in shaders that fill the picture (ground, streets, façades, `render/shaders.js`):
  - pack what is always read together into one texture: the ground reads each of its arrays four times a pixel (two layers, two variants)
  - no array with a computed index in a shader (it lives in memory, not in registers); tables that never change are uniforms
  - no `discard` in a material that covers much: it switches off the hidden-surface removal
  - no texture read in the vertex shader of a post pass that needs the picture just drawn: the next frame then waits for this one
  - "fast" in the menu (`setFast`, `ctx.post.small`, start with `?ts=0.667`) draws the scene at two thirds of the size and lays it over the pictures
    before (`render/temporal.js`): whatever moves on its own and is seen close up tells how far it went (`render/moves.js`), or it gets soft there.
    Its shader code is behind `#ifdef SMALL`; "sharp" has none of it
  - compare two builds in two browsers, one after the other, frame by frame in turn; the second page in one browser always looks 10 % faster
- **UI** stays as it is: Swiss poster typography, black on off-white (#f6f3ee), one red accent (#e3262f).

Original look and name: do not imitate any existing bike game's art or UI.

**Reality check.** Compare against real photos of the same viewpoints, not against the previous build.
`reports/realism/ref/` holds 31 Commons photos (git-ignored; authors and licences in
`reports/realism/research.md`). `reports/realism/ref-views-fov.json` has the matching `tools/shot.mjs`
views. `.venv/bin/python tools/ref-pairs.py <shot dir> <out.png> [names]` lays the photo and the game frame
side by side. The Wave 5 baseline is in `reports/realism/pairs/`.

## 10. Attribution (must appear in-game, credits panel)
© swisstopo (swissALTI3D, swissBUILDINGS3D, SWISSIMAGE) · © OpenStreetMap contributors (ODbL) ·
Overture Maps Foundation (CDLA-Permissive-2.0 / ODbL where derived from OSM).

## 11. City life (Wave 7)

Lausanne as people see it from the street: its transport, its shops, its people. New layers (each
registered in `layers.js`, one owner each): `metro` (M2 and M1: open-air track, stations, trains),
`rail` (the Gare: tracks, platforms, catenary, SBB trains), `signs` (shop, hotel, bank and pharmacy
signs from OSM and Overture places), `people` (pedestrians). Existing owners extend theirs: traffic
(tl buses on their real lines), roads (Swiss road markings), props (Swiss street furniture).
- **Real names, real shop logos.** Shop names, brands, line numbers and liveries are real (they come
  from OSM and photos). Since Wave 14 the known brands carry their real logo on the shop signs: one
  vector file each in `pipeline/signs/logos/`, with its source and licence in `sources.json`. Files
  without an open licence stay out of the repository (`.gitignore` there); only the finished sign
  atlas ships. Everything else (vehicle liveries, other shops' lettering) is drawn by us. Bike-share
  docks stay generic. Fonts in `public/` must be OFL or similar, with the licence recorded.
- **Reference photos first.** Find photos of the real thing (Wikimedia Commons; Panoramax for colour
  only) before modelling it. Keep them in `reports/<you>/ref/` (git-ignored) and compare side by side.
- **Moving things are cheap.** Vehicles and people move on the CPU with instanced or batched meshes and
  a shared material. Fetch data after `ready` (pattern: `src/world/boats/index.js`, the `start()` hook).
  Near-only shadows: once the sky layer exports `SHADOW_NEAR_LAYER`, cast only into the near cascade.
- **Keep the bike off the tracks:** open track beds are fenced (colliders). Pedestrians aren't
  colliders: they step aside for the bike.
