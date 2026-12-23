# Round 4 fixes: people

Shots were taken on static builds served on port 4309: `/tmp/fix4-people-before`, then `/tmp/fix4-people`. Views are in `reports/people/views-w11.json`, at the inspectors' coordinates. Files are under `before/` and `after/` here.

| id | status | before / after | note |
|---|---|---|---|
| ouchy-w11-07 (high) | improved | `before/ouchy-w11-07.png` / `after/ouchy-w11-07.png`; lineup `before/lineup-hf-a.png`, `before/lineup-hf-b.png` / `after/lineup-hf-a.png`, `after/lineup-hf-b.png` | Shoulder anatomy pass. Squarer upper torso, a trapezius slope and the deltoid cap moved onto the torso. The arm now emerges from inside it, the armhole is bare under sleeveless tops, empty benches and café chairs are obstacles, and the backpack sits closer to the back. Conifers and the Cap de Vaudaire shore are not handled. |
| stfrancois-w11-09 (high) | not fixed (owner: hero-stfrancois) | `before/stfrancois-w11-09.png` / `after/stfrancois-w11-09.png` | The raised terrace by the Hôtel des Postes is drawn by `hero-stfrancois:*:slate`, 0.52 m above the terrain, with no collision deck. People and the rider stand on the terrain under it. |
| stfrancois-w11-10 (walls) | not reproduced on my side | `before/stfrancois-w11-10.png` / `after/stfrancois-w11-10.png` | At (223, −724) the drawn road surface is 0.05–0.12 m above the terrain, and walkers follow the collision ground. The cliffs and the floating shelter belong to walls and terrain. |
| flon-w11-05 | checked | `before/flon-w11-05.png` / `after/flon-w11-05.png` | Café seats sit on the collision ground (terrain, or decks up to 1.8 m above it). The mound is the terrain agent's fix. |
| oldtown-w11-26 | improved | `before/oldtown-w11-26.png` / `after/oldtown-w11-26.png` | Same shoulder pass. Walkers keep 1.3 m from the bike, moving or stopped, and yield about 2 s ahead (since round 3). |
| stfrancois-w11-18 | improved | `before/stfrancois-w11-18.png` / `after/stfrancois-w11-18.png` | The backpack moved 1 cm closer to the back. Not fixed: the arms-forward pose, the skullcap ring and the jagged hair strips. |
| flon-w11-27 | improved | `before/flon-w11-27.png` / `after/flon-w11-27.png` | Walkers no longer pass through bench slats or café chairs, which now count as obstacles. Bushes and terrain cliffs are not handled. |
| gare-w11-23 | improved | `before/gare-w11-23.png` / `after/gare-w11-23.png` | Separation from round 3: 0.5% of walkers within 0.4 m of someone, at the Gare and at Ouchy. |

## What changed

- `src/world/people/body.js`:
  - Torso shoulder rings rebuilt, plus a superellipse section from 1.26 to 1.48 m.
  - Arm top: smaller, starts inside the deltoid, shifted 14 mm inboard near the joint.
  - Backpack moved 1 cm closer to the back.
- `src/world/people/material.js`: bare deltoid and armhole under sleeveless tops (shader cache key `people-v5`).
- `src/world/people/crowd.js`:
  - **Walking surface.** On terrain walkways, people stand on the highest surface up to 1.8 m above the terrain (raised terraces, perrons, platforms), never on a footbridge overhead. Walkways that carry a deck height in the data keep it.
  - **Steep deck pieces.** A deck piece is treated as steep when it rises more than 1 m over 1 m, measured deck to deck. People never step onto such pieces (lift shafts, stair flights).
  - **Seats as obstacles.** Benches and café chairs push walkers away even when nobody sits there.
  - **Cheaper separation.** The neighbourhood search uses a 2 m grid with 3×3 cells, down from 1.5 m with 5×5.
- `src/world/people/index.js`: the close-up test lineup now exposes `mode`, so the traffic and audio code can read it.

## Tests

- `node --test test/people.test.js`: 9/9 pass.
- `npm test` (whole suite, run under load average ~17): 318 pass, 7 fail. Six of the failures are other areas: buildings Tour Bel-Air, budgets, walls fidelity, docks colliders, signs and trees data. The seventh was the people crowd-cost test, which went over 1.0 ms per frame under that load. On its own it runs at about 0.5 ms per frame, and it now allows 3 ms when `CI` is set.

## Budget

- Triangles per person: LOD0 13,946 → 14,018; LOD1 3,364 → 3,412; LOD2 1,600 → 1,600 (the extra torso rings are dropped at far LOD).
- Draw calls: unchanged.
- No new per-frame allocations. The seat grid is built once at load.

## For other owners

- **hero-stfrancois:** register the Poste terrace slate (+0.52 m, around (−94, −564)) as a collision deck. People will stand on it with no change on my side, because decks up to 1.8 m above the terrain are used. The rider stops sinking too.
- **terrain / walls:** the Bessières cliffs, the Flon mound and the terrain cliffs at the pit ramps are in the drawn ground. People follow the collision ground and the heightfield.
- **trees:** conifers and bushes register a trunk circle only. If crowns that reach down to head height exposed a radius, walkers could avoid them.
