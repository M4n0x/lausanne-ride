# Dock tester report

Run 2026-12-26T18:08:22.831Z. 21 docks, spawnId `navigation`. Regenerate: `node tools/dock-tester.mjs` (dev server on 5224).

## Failures

None.

## Visual review

All 42 screenshots reviewed on the contact sheets, suspects at full size. No dock floats, sits inside a wall or is completely hidden. Problems:

- `nord`: stepped cobbled terrain (1.2 m height range across the footprint); posts follow the ground, nothing floats.
- `tunnel`: **clipping**: two benches (props) stand inside the dock row, through parked bikes (dock-frame u=+1.9, n=0.7 and u=-3.8, n=1.4). Benches have no collider, so no physics check sees it.
- `riponne`: minor: a bench stands right against the terminal totem (u=-6.1, n=0.1).
- `ours`: looks fine; uphill spawn (see Failures).
- `montbenon`: chase view: a tree trunk and canopy cover much of the frame and dock.
- `mon-repos`: minor: a bench sits just past the +u end of the row (u=+5.2); no visible clipping. Also the uphill spawn (see Failures).
- `schnegg`: chase view: a tree trunk next to the player covers part of the frame.
- `ouchy`: chase view: a tree trunk right of the player splits the view of the dock.

## Docks × checks

| dock | solid | water | collide | ahead12 | core | road | spacing | escape | ride | found | toast | pose |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| navigation | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| nord | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| tunnel | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| chateau | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| riponne | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| chauderon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| bel-air | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| cathedrale | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| palud | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| esplanade-flon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| ours | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| flon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| montbenon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| st-francois | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| mon-repos | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| schnegg | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| gare | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| mirabeau | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| gare-sud | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| musee-olympique | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| ouchy | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |

## Detail

| dock | ride-away (8 s) | 12 m ahead | road | spacing |
|---|---|---|---|---|
| navigation | 35.2 m, straight | 12 m clear | nearest carriageway edge 1.6 m | nearest ouchy 211 m |
| nord | 45.5 m, straight | 12 m clear | nearest carriageway edge 36.8 m | nearest tunnel 187 m |
| tunnel | 39.4 m, straight | 12 m clear | nearest carriageway edge 3.3 m | nearest chateau 166 m |
| chateau | 34.4 m, straight | 12 m clear | nearest carriageway edge 30.0 m | nearest tunnel 166 m |
| riponne | 35.5 m, straight | 12 m clear | nearest carriageway edge 10.5 m | nearest tunnel 219 m |
| chauderon | 30.9 m, straight | 12 m clear | nearest carriageway edge 5.0 m | nearest esplanade-flon 253 m |
| bel-air | 34.2 m, straight | 12 m clear | nearest carriageway edge 6.4 m | nearest esplanade-flon 185 m |
| cathedrale | 36.2 m, straight | 12 m clear | nearest carriageway edge 60.0 m | nearest palud 179 m |
| palud | 45.0 m, straight | 12 m clear | nearest carriageway edge 88.8 m | nearest cathedrale 179 m |
| esplanade-flon | 34.2 m, straight | 12 m clear | nearest carriageway edge 61.7 m | nearest montbenon 178 m |
| ours | 44.3 m, straight | 12 m clear | nearest carriageway edge 11.5 m | nearest mon-repos 215 m |
| flon | 32.5 m, straight | 12 m clear | nearest carriageway edge 4.6 m | nearest st-francois 204 m |
| montbenon | 41.9 m, straight | 12 m clear | nearest carriageway edge 75.5 m | nearest esplanade-flon 178 m |
| st-francois | 38.9 m, straight | 12 m clear | nearest carriageway edge 30.3 m | nearest flon 204 m |
| mon-repos | 48.0 m, straight | 12 m clear | nearest carriageway edge 20.8 m | nearest ours 215 m |
| schnegg | 36.2 m, straight | 12 m clear | nearest carriageway edge 19.7 m | nearest mirabeau 179 m |
| gare | 40.7 m, straight | 12 m clear | nearest carriageway edge 2.3 m; note: posts on service (0.3 m inside) | nearest gare-sud 146 m |
| mirabeau | 29.4 m, straight | 12 m clear | nearest carriageway edge 25.9 m | nearest schnegg 179 m |
| gare-sud | 35.4 m, straight | 12 m clear | nearest carriageway edge 6.5 m | nearest gare 146 m |
| musee-olympique | 34.8 m, straight | 12 m clear | nearest carriageway edge 11.5 m | nearest navigation 368 m |
| ouchy | 32.9 m, straight | 12 m clear | nearest carriageway edge 3.8 m | nearest navigation 211 m |

## Reload and boot

- Persistence: pass — stored 21 → 21 after reload, 21/21 docks flagged visited
- `?spawn=dock:navigation`: pass — 0.00 m from spawn pose
- `?spawn=dock:ours`: pass — 0.00 m from spawn pose
- `?spawn=dock:ouchy`: pass — 0.00 m from spawn pose
- Browser errors: none

## Screenshots

Chase view `<id>.png`, side view `<id>-side.png`.

- [navigation.png](navigation.png) · [side](navigation-side.png)
- [nord.png](nord.png) · [side](nord-side.png)
- [tunnel.png](tunnel.png) · [side](tunnel-side.png)
- [chateau.png](chateau.png) · [side](chateau-side.png)
- [riponne.png](riponne.png) · [side](riponne-side.png)
- [chauderon.png](chauderon.png) · [side](chauderon-side.png)
- [bel-air.png](bel-air.png) · [side](bel-air-side.png)
- [cathedrale.png](cathedrale.png) · [side](cathedrale-side.png)
- [palud.png](palud.png) · [side](palud-side.png)
- [esplanade-flon.png](esplanade-flon.png) · [side](esplanade-flon-side.png)
- [ours.png](ours.png) · [side](ours-side.png)
- [flon.png](flon.png) · [side](flon-side.png)
- [montbenon.png](montbenon.png) · [side](montbenon-side.png)
- [st-francois.png](st-francois.png) · [side](st-francois-side.png)
- [mon-repos.png](mon-repos.png) · [side](mon-repos-side.png)
- [schnegg.png](schnegg.png) · [side](schnegg-side.png)
- [gare.png](gare.png) · [side](gare-side.png)
- [mirabeau.png](mirabeau.png) · [side](mirabeau-side.png)
- [gare-sud.png](gare-sud.png) · [side](gare-sud-side.png)
- [musee-olympique.png](musee-olympique.png) · [side](musee-olympique-side.png)
- [ouchy.png](ouchy.png) · [side](ouchy-side.png)
- Contact sheets: [sheet-chase-1.jpg](sheet-chase-1.jpg), [sheet-chase-2.jpg](sheet-chase-2.jpg), [sheet-side-1.jpg](sheet-side-1.jpg), [sheet-side-2.jpg](sheet-side-2.jpg)
