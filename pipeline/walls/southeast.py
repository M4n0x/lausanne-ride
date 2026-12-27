"""Walls in the south-east of the map, down to Ouchy, measured on the classified laser points of 2025 (w19). build.py joins them to its own lists (join()).

- `WALLS`: placed by hand. Each line runs along the edge of the ground on top as (x, z, ground at its foot, ground on top), the low side on the right.
- `southeast_faces.json`: walls the rules had found (a line read from the 2 m grid or kept clear of a way) that stood half a metre or more off their
  step over at least 4 m: cones and pits of ground beside them. Measured every metre along the old line: the cut across it with the largest step between
  the ground points on both sides, the same from metre to metre; where a terrace reaches out over its wall, the edge of the terrace. As
  {name: [kind, material, [[x, z, foot, top], ...]]}, `drop` with a parapet. They still go to the edge of a way they would stand on (`off_the_ways`)."""
import json
import os

from even import straight

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'southeast_faces.json')
MEASURED = json.load(open(FILE)) if os.path.exists(FILE) else {}
FACES = {name: straight(w[2]) for name, w in MEASURED.items()}      # (the raster of the points is no bend)

WALLS = {
    # Avenue d'Ouchy: the terrace of the tower over the street reaches out 1 to 3 m over its wall, in one straight line. The rules had
    # found six pieces, with bare slopes of 10 m between them
    # (and on along the tracks round its north-west side: without it 3 to 6 m of ground lay on the rails there, find 115)
    'ouchy-terrasse': [
        (-126.0, -204.0, 446.9, 455.0), (-122.0, -199.4, 446.9, 455.0), (-114.0, -189.0, 446.9, 455.0), (-106.0, -178.6, 446.9, 455.0), (-103.2, -175.1, 446.9, 455.0),
        (-102.0, -174.6, 446.9, 455.0), (-98.0, -174.0, 446.9, 455.0), (-94.0, -173.2, 446.9, 455.0), (-90.3, -172.4, 446.9, 455.0), (-81.6, -171.6, 446.9, 455.0), (-79.4, -170.3, 446.0, 455.0), (-78.2, -170.3, 445.2, 455.0)],
    # the deck over the pavement of the Avenue d'Ouchy (w19, report 103): edge, columns and the front under it are a model (src/world/hero-palud/rasude.js); here only the cut in the ground
    'ouchy-deck': [(-78.2, -170.3, 445.2, 455.0), (-74.1, -170.3, 442.3, 455.0), (-70.6, -186.6, 443.5, 455.0), (-62.9, -221.8, 446.4, 455.0), (-59.0, -239.4, 448.0, 455.0), (-57.1, -248.2, 449.0, 454.8), (-55.5, -255.6, 449.3, 454.6)],
    # Chemin du Treyblanc, between the railway's signal box and the car park over it (w19, report 106; laser 2025): the car park's end wall down to the yard of the signal box, and the wall that holds up the
    # strip along the street beside it. Both were missing: the ground fell from the car park to the yard in a ragged slope, and the strip lay 4 m too low
    'treyblanc-parking': [(43.95, -64.35, 450.9, 454.4), (42.9, -65.35, 450.5, 454.4), (39.55, -61.0, 446.5, 454.4), (29.35, -49.3, 446.4, 454.4), (30.4, -47.75, 446.4, 454.4)],
    'treyblanc-cour': [(35.15, -67.6, 446.5, 450.6), (37.85, -65.55, 446.5, 451.0), (38.5, -61.2, 446.5, 451.0), (38.75, -60.2, 446.5, 451.0)],
    # Avenue d'Ouchy 3 (w19, seen at report 104): the light court before the basement windows under the restaurant, floor 1.8 m under the terrace and the lawn, closed all round (laser 2025). It was a ragged pit 5 m deep
    'ouchy3-cour': [(-26.75, -237.7, 451.1, 452.9), (-26.65, -240.2, 451.1, 452.85), (-22.2, -239.4, 451.1, 452.8), (-20.0, -236.75, 451.1, 452.8), (-16.8, -235.3, 451.1, 452.85), (-16.8, -234.0, 451.1, 452.95), (-18.4, -233.25, 451.1, 452.95), (-26.75, -237.7, 451.1, 452.9)],
    # Avenue Juste-Olivier: between the wall of the yard over the tracks and the abutment of the bridge
    'juste-olivier': [(144.2, 48.8, 445.8, 454.6), (147.7, 48.35, 445.8, 454.0)],
    # Avenue des Alpes, south side: the street stands 3 to 4 m over the yards of the houses. The sidewalk was mapped on the wall and a metre
    # past it, so no rule set one there (roads/build_roads.py RESHAPE has the sidewalk behind it now)
    # Tour Edipresse (w19, report 124): the north side of the drive that passes under its lobby, between the walls found on both sides of the house. The forecourt fell into the drive as a green bank
    'edipresse-drive': [(63.2, -290.4, 458.4, 462.4), (69.2, -286.8, 458.4, 462.4), (75.13, -283.21, 458.3, 462.5)],
    # and the east end of the wall under its forecourt, where that comes down to the pavement (laser 2025: 462.5 over 462.0)
    'edipresse-parvis': [(80.15, -293.39, 461.95, 462.5), (77.7, -293.46, 461.8, 462.5), (75.28, -293.53, 461.6, 462.5)],
    'alpes-sud': [
        (528.70, 35.75, 458.7, 462.3), (530.93, 35.94, 458.7, 462.2), (532.41, 35.85, 458.7, 462.2), (533.61, 35.47, 458.7, 462.2), (535.55, 34.92, 458.6, 462.1), (538.53, 34.61, 458.6, 462.0), (545.38, 33.32, 458.7, 461.9), (550.35, 32.63, 458.7, 461.9), (551.60, 32.50, 458.7, 461.8), (553.05, 32.18, 458.7, 461.8), (554.25, 31.85, 458.7, 461.8), (558.14, 30.95, 458.7, 461.8), (570.95, 28.82, 458.7, 461.6), (574.85, 27.89, 458.7, 461.6), (577.78, 27.29, 458.7, 461.6), (580.00, 26.65, 457.8, 461.6), (582.80, 26.08, 458.7, 461.5), (583.87, 25.70, 458.9, 461.5), (590.23, 23.49, 460.1, 461.7), (591.28, 23.08, 460.2, 461.7)],
}
RAIL = {'ouchy-terrasse', 'treyblanc-cour', 'alpes-sud', 'ouchy3-cour'}
CONCRETE = {'ouchy-terrasse', 'treyblanc-parking', 'treyblanc-cour', 'ouchy-deck', 'juste-olivier', 'ouchy3-cour', 'edipresse-drive', 'edipresse-parvis'} | {name for name, w in MEASURED.items() if w[1]}


def join(spots, drops, exact, fine, levels):
    """Adds the walls to the lists of build.py."""
    for name, pts in {**WALLS, **FACES}.items():
        (drops if name in MEASURED and MEASURED[name][0] == 'drop' else spots).append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS) | set(FACES)
    fine |= set(WALLS) | set(FACES)
