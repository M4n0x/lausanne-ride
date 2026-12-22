# Dock tester report

Run 2026-12-22T17:23:27.216Z. 21 docks, spawnId `navigation`. Regenerate: `node tools/dock-tester.mjs` (dev server on 5224).

## Failures

- `ours` · ride: 22.5 m, steer -1 for 0.5 s; with e-assist 40.4 m (uphill start); spawn heading + π gives 50.2 m
- `mon-repos` · ride: 17.7 m, steer 1 for 2 s; with e-assist 33.6 m (uphill start); spawn heading + π gives 49.6 m
- HUD counter after reload: stored 21 → 21 after reload, 21/21 docks flagged visited, HUD counter “0/21”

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

| dock | solid | water | collide | ahead12 | core | road | spacing | escape | ride | enter | checkin | toast | pose |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| navigation | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| nord | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| tunnel | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| chateau | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| riponne | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| chauderon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| bel-air | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| cathedrale | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| palud | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| esplanade-flon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| ours | pass | pass | pass | pass | pass | pass | pass | pass | **FAIL** | pass | pass | pass | pass |
| flon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| montbenon | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| st-francois | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| mon-repos | pass | pass | pass | pass | pass | pass | pass | pass | **FAIL** | pass | pass | pass | pass |
| schnegg | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| gare | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| mirabeau | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| gare-sud | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| musee-olympique | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |
| ouchy | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass | pass |

## Detail

| dock | ride-away (8 s) | 12 m ahead | road | spacing |
|---|---|---|---|---|
| navigation | 30.4 m, steer -0.1 for 2 s (straight: 33.9 m, splash) | 12 m clear | nearest carriageway edge 1.6 m | nearest ouchy 213 m |
| nord | 42.9 m, straight | 12 m clear | nearest carriageway edge 38.4 m | nearest chateau 188 m |
| tunnel | 27.5 m, straight | 12 m clear | nearest carriageway edge 2.8 m | nearest chateau 161 m |
| chateau | 26.3 m, steer 0.1 for 8 s (straight: 24.4 m) | 12 m clear | nearest carriageway edge 15.4 m | nearest tunnel 161 m |
| riponne | 39.5 m, straight | 12 m clear | nearest carriageway edge 6.9 m | nearest tunnel 234 m |
| chauderon | 34.5 m, straight | 12 m clear | nearest carriageway edge 6.6 m | nearest esplanade-flon 253 m |
| bel-air | 32.7 m, straight | 12 m clear | nearest carriageway edge 1.3 m | nearest esplanade-flon 184 m |
| cathedrale | 27.7 m, straight | 12 m clear | nearest carriageway edge 52.0 m | nearest palud 177 m |
| palud | 25.0 m, steer -1 for 0.5 s (straight: 22.8 m) | 12 m clear | nearest carriageway edge 87.6 m | nearest cathedrale 177 m |
| esplanade-flon | 34.4 m, straight | 12 m clear | nearest carriageway edge 62.4 m | nearest montbenon 175 m |
| ours | 22.5 m, steer -1 for 0.5 s; with e-assist 40.4 m (uphill start); spawn heading + π gives 50.2 m | 12 m clear | nearest carriageway edge 19.5 m | nearest mon-repos 201 m |
| flon | 31.9 m, straight | 12 m clear | nearest carriageway edge 4.9 m | nearest st-francois 196 m |
| montbenon | 42.6 m, straight | 12 m clear | nearest carriageway edge 73.6 m | nearest esplanade-flon 175 m |
| st-francois | 38.6 m, straight | 12 m clear | nearest carriageway edge 29.8 m | nearest flon 196 m |
| mon-repos | 17.7 m, steer 1 for 2 s; with e-assist 33.6 m (uphill start); spawn heading + π gives 49.6 m | 12 m clear | nearest carriageway edge 21.6 m | nearest ours 201 m |
| schnegg | 35.8 m, straight | 12 m clear | nearest carriageway edge 20.2 m | nearest mirabeau 207 m |
| gare | 40.1 m, straight | 12 m clear | nearest carriageway edge 2.0 m | nearest gare-sud 171 m |
| mirabeau | 46.1 m, straight | 12 m clear | nearest carriageway edge 5.1 m | nearest schnegg 207 m |
| gare-sud | 33.3 m, straight | 12 m clear | nearest carriageway edge 23.5 m | nearest gare 171 m |
| musee-olympique | 34.6 m, straight | 12 m clear | nearest carriageway edge 9.4 m | nearest navigation 365 m |
| ouchy | 34.5 m, straight | 12 m clear | nearest carriageway edge 6.7 m | nearest navigation 213 m |

## Reload and boot

- Persistence: pass — stored 21 → 21 after reload, 21/21 docks flagged visited, HUD counter “0/21”
- `?spawn=dock:navigation`: pass — 0.45 m from spawn pose, current dock navigation
- `?spawn=dock:ours`: pass — 0.00 m from spawn pose, current dock ours
- `?spawn=dock:ouchy`: pass — 0.00 m from spawn pose, current dock ouchy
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
