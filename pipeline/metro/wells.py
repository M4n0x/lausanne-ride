"""Open stairs and ramps cut into the ground: the hand-checked list behind metro.json `stairwells`. Pure data, so the
terrain, streets, props, trees and grass can read the same footprints without waiting for metro.json.

Straight from a (top) to b (foot), w = between the outer faces of the parapets.
  prof     floor as [m along, metres under the ground at a]  ('b' = level with the ground at b)
  steps    treads of each sloping piece of `prof` (default: one per 16.5 cm)
  cover    m along from which it goes on under the ground / a ceiling
  head     clear height under that ceiling (default 2.7)
  ends     [at a, at b]: open | door | wall | passage (the dark mouth of an underpass) |
           tube (the subway behind it is built: pipeline/subways) | join (meets another cut)
  doors    glazed side doors, pass: dark side mouths: [m along, side (+1 right of a->b), width, 1 = open: the subway is built]
  gaps     where a side has no wall because another cut joins there: [side, from, to]
  guard    glass (default) | wall (solid parapet, `gh` m high; [left, right] where they differ) | rail (white steel railing) |
           pane (sheets of glass between posts of steel, a handrail 1.05 m over the floor: no parapet, the wall ends in the floor)
  bar      a steel rail so high over the wall (guard='wall');  wall: how thick the parapets are (default 0.2)
  rails    escalator balustrades / centre handrails, m right of the axis; esc = escalator lanes [from, to]
  lane     m right of the axis where a rider goes down (default 0)
  canopy   portico over it (Riponne): [from, to] m along, width, height;  roof: light vault [from, to], height
  hedge    planted strip on the slab behind the head wall, m deep;  skylight: glass pyramid beside the cut
  glaze    sheet of glass over the cut on its parapets, [from, to] m along (Délices)
  level    the 2 m survey blurs the pit into a hollow: the ground within `level` m of the cut is filled to the level
           around it (pipeline/terrain/level_wells.py)
  hall     it goes down inside a hall of the station: the name of its opening in that floor (HALL_STAIRS; the floor over it is drawn by src/world/hero-gare)
  y, cut   in a house, where the ground map lies too high: level of the floor at a (and of `rim`), height up to which the
           ground is cut away;  enter: [m along, m right], where one comes in when that is not over the end a;  lines
"""
import math

# w19: every m2 cut measured in the laser points of 2025 (floor, clear width, ends), positions checked on the photo of 2023.
M2_WELLS = [
    dict(name='Lausanne-Gare', a=[-351.18, -369.11], b=[-340.23, -366.77], w=4.2, prof=[[.1, .05], [9, 4.35]], cover=7.75, level=2,
         ends=['open', 'door'], totem=[-0.6, 2.9], osm=[862089270, 315754583, 3218862496]),
    # Place de l'Europe (w19, report 19): escalators and a stair down to the m1 and the m2 in the low wing of the car park Saint-François.
    # One comes in from the side, through its oblique front (build.py WALLS_BY_HAND 973 opens that); under the wing the terrain
    # is metres too high, so the level of the pavement (laser 2025) and the height to cut the ground up to (`cut`) are given
    dict(name='Lausanne-Flon', a=[-254.83, -656.8], b=[-251.9, -670.69], w=3.9, prof=[[.3, 0], [4.4, 0], [12.4, 4.6]], cover=9.4, y=479.15, cut=487,
         ends=['join', 'passage'], guard=False, gaps=[[1, 0, 4.05]], rails=[-.7, .35], esc=[[-1.75, -.7], [-.7, .35]], lane=1.05, enter=[2.0, 4.6],
         lines=['m1', 'm2'], totem=[7.8, 3.3], osm=[864196556, 864196557, 864196555, 706343955]),
    # two flights under the portico
    dict(name='Riponne - Maurice Béjart', a=[-100.39, -981.39], b=[-105.11, -972.13], w=4.6, prof=[[.1, .1], [3.6, 2.3], [5.4, 2.5], [9.4, 4.3]], cover=8.6,
         ends=['open', 'door'], canopy=[[-0.5, 10.4], 5.7, 3.1], hide_at=[[-102.7, -977.2]], open=True, totem=[-2.5, 3.8],
         osm=[165268177, 126797959, 1768232157]),
    # wide open pit between the lifts: up to Rue de la Madeleine in the east, 1.8 m, doors in the west
    dict(name='Riponne - Maurice Béjart', a=[-75.6, -960.87], b=[-80.96, -962.13], w=5.4, prof=[[.3, 0], [4.4, 1.8]], level=1.5,
         ends=['open', 'door'], osm=[343286177, 130073014, 1433736856]),
    # the long ramp from the south, the platform's doors, and the stair in the north
    dict(name='Jordils', a=[-530.75, 508.38], b=[-516.99, 445.77], w=3.7, prof=[[0, 0], [3, .35], [39, 1.9], [42, 1.9], [51.7, 1.47], [56.2, -.83], [58, -.83], [63.2, 'b']], level=2,
         ends=['open', 'open'], doors=[[40.4, 1, 1.8], [48.5, 1, 1.8]], totem=[62.9, -2.3],
         osm=[1376875715, 1376875720, 1337996406, 1086371197, 12748863731, 12748863732]),
    # along the east wall of the lift's house down to the sunken court (two flights), whose west side has the doors
    dict(name='Jordils', a=[-512.73, 498.51], b=[-510.99, 489.88], w=2.3, prof=[[.2, 0], [2.8, 1.75], [5.0, 1.8], [7.7, 'b']], ends=['open', 'open'],
         totem=[-0.8, 2.6], osm=[940419723, 1337996407, 688002503]),
    dict(name='Jordils', a=[-509.74, 482.17], b=[-511.6, 481.8], w=4.6, prof=[[0, 0]], ends=['open', 'door'], osm=[3218893378, 940419722]),
    # Avenue de la Harpe: two flights to the platform's door
    dict(name='Jordils', a=[-503.81, 450.87], b=[-506.28, 463.13], w=3.7, prof=[[0, .12], [3.5, 2.3], [5.5, 2.35], [9.5, 4.6]], ends=['open', 'wall'], level=2,
         doors=[[11.3, 1, 1.8]], totem=[2.2, -2.6], osm=[1376875719, 1337996410, 12376293247]),
    # both sides of the square: stairs from the north, a ramp from the south, the platform's door under a sheet of glass between them
    dict(name='Délices', a=[-459.87, 188.15], b=[-471.67, 240.13], w=3.2, prof=[[0, 0], [2.6, 1.5], [4.2, 1.8], [9.3, 4.1], [14, 4.27], [19.5, 4.27], [52.6, 'b']], level=2,
         ends=['open', 'open'], doors=[[18.8, -1, 2.2]], glaze=[8.8, 18.0], totem=[-0.4, -2.4], ways=[340172453, 1086372822], osm=[340172453, 1086372822, 3218883261]),
    dict(name='Délices', a=[-445.73, 188.78], b=[-456.67, 240.13], w=2.5, prof=[[0, 0], [1.7, 1.3], [3.3, 1.65], [7.5, 3.35], [17.5, 3.85], [20.6, 3.85], [52.4, 'b']], level=2,
         ends=['open', 'open'], doors=[[20.0, 1, 2.2]], glaze=[7.2, 19.5], totem=[-0.4, 2.2], ways=[1086906102], osm=[1086906102, 3218868160]),
    # Ours: a stair at either end of the hall, down under its roof
    dict(name='Ours', a=[505.82, -777.26], b=[507.47, -782.4], w=2.0, prof=[[.1, .2], [4.4, 2.6]], ends=['open', 'wall'], level=1.5,
         doors=[[4.85, 1, 0.9]], osm=[9954230621]),
    dict(name='Ours', a=[528.77, -769.89], b=[530.42, -775.04], w=1.9, prof=[[.1, .2], [4.4, 2.6]], ends=['open', 'wall'], level=1.5,
         doors=[[4.85, -1, 0.9]], osm=[9954230617]),
]


def _cut(name, a, along, length, **k):
    t = math.hypot(*along)
    return dict(name=name, underpass=True, a=[round(a[0], 2), round(a[1], 2)],
                b=[round(a[0] + along[0] / t * length, 2), round(a[1] + along[1] / t * length, 2)], **k)


# Pedestrian underpasses (w15). Position, width and slope from SWISSIMAGE 10 cm (2023) and swissALTI3D 0.5 m (2021), step
# counts and handrails from OpenStreetMap; what is a guess: pipeline/metro/README.md. `ways` = the stairs they replace.
# Jumelles: a U round a skylight, three cuts in one frame (e to the right leg, s down it).
_E, _S, _J = (.985, .17), (-.17, .985), (-479.46, -975.25)


def _j(e, s):
    return _J[0] + _E[0] * e + _S[0] * s, _J[1] + _E[1] * e + _S[1] * s


UNDERPASSES = [
    # Place Saint-François, Tunnel Ouest: a wide stair, the escalator along its north wall, a hedge over the mouth
    _cut('Saint-François ouest', (-89.88, -624.83), (-.905, .426), 10.4, w=6.2, prof=[[0, 0], [2.0, 0], [7.4, 3.2]], cover=7.9, head=2.4,
         ends=['open', 'tube'], guard='wall', gh=1.0, rails=[1.42, 2.75], esc=[[1.42, 2.75]], lane=-.8, hedge=1.5, level=4, ways=[8020205]),
    # ... and its lower mouth on the Petit-Chêne: a level cut along the facade, into the slope of the street. As rebuilt after 2023, from the laser of 2025 (report 140): the floor
    # runs in level with the street, no sill, 5 m between the walls, and falls 0.44 m to the roof, which begins 6.6 m in; the ground before it: path_levels.json
    _cut('Saint-François ouest, Petit-Chêne', (-144.46, -580.14), (.3665, -.9304), 14.6, w=5.2, prof=[[0, 0], [2.6, .2], [5.6, .44]], cover=6.6, head=2.45, hedge=2.5,
         ends=['open', 'tube'], guard='rail', level=2, ways=[5118828]),
    # Tunnel Est: north side (two flights either side of a balustrade), south side (two escalators), both walled round
    _cut('Saint-François est, nord', (-11.27, -552.5), (0, -1), 9.7, w=3.75, prof=[[0, 0], [1.9, 0], [7.6, 4.0]], steps=[24], cover=7.2,
         ends=['open', 'tube'], guard='wall', gh=1.0, rails=[0], lane=.9, level=2.5, ways=[24607569], osm=[338141308]),
    _cut('Saint-François est, sud', (-13.67, -599.0), (0, 1), 9.7, w=4.0, prof=[[0, 0], [2.2, 0], [8.2, 4.3]], cover=7.35,
         ends=['open', 'tube'], guard='wall', gh=1.0, rails=[-1.6, 0, 1.6], esc=[[-1.6, 0], [0, 1.6]], lane=-.85, level=2.5,
         ways=[44176030], osm=[86932031]),
    # along the Kiosque: two flights face each other, the passage leaves between them, under the pavilion
    _cut('Saint-François est, kiosque', (-4.17, -600.55), (.762, .647), 11.2, w=2.42, prof=[[.4, 0], [4.4, 2.75], [6.8, 2.75], [10.8, 'b']],
         steps=[16, 16], ends=['open', 'open'], gaps=[[1, 4.6, 6.6]], **{'pass': [[5.6, 1, 2.0, 1]]}, guard='wall', gh=1.0, level=3.5, ways=[338140490, 338140489], osm=[417331402]),
    _cut('Chauderon', (-619.18, -1051.48), (.9395, .3426), 14.5, w=4.6, prof=[[0, 0], [2.9, 1.65], [6.6, 1.65], [12.3, 4.95]], steps=[10, 20],
         cover=11.3, ends=['open', 'tube'], guard='rail', level=3.5, ways=[25507656]),
    _cut('Jumelles', _j(.2, 0), (-_S[0], -_S[1]), 5.3, group='jumelles', w=3.2, prof=[[0, 0], [2.2, 1.1]], steps=[6], ends=['open', 'wall'],
         gaps=[[1, 2.2, 5.1]], guard='rail', level=3.5, ways=[23413104]),
    _cut('Jumelles', _j(1.6, -3.65), _E, 2.95, group='jumelles', part=True, w=3.3, prof=[[0, 1.1], [.3, 1.1], [2.7, 2.3]], steps=[8],
         ends=['join', 'join'], guard='rail', level=3.5),
    _cut('Jumelles', _j(5.95, -5.3), _S, 13.6, group='jumelles', part=True, w=3.2, prof=[[0, 2.3], [3.7, 2.3], [8.6, 4.6]], steps=[14], cover=11.2,
         ends=['wall', 'tube'], gaps=[[1, .2, 3.1]], guard='rail', level=3.5,
         skylight=[*(round(v, 2) for v in _j(3.05, .6)), 2.2, 3.4, 1.3]),
    _cut('Riponne nord', (-48.28, -1021.25), (.436, -.9), 6.9, w=2.15, prof=[[.1, 0], [4.7, 2.9]], steps=[17], cover=4.7,
         ends=['open', 'passage'], guard='wall', gh=.8, level=2.5, ways=[61456949]),
    _cut('Vigie ouest', (-768.1, -811.7), (.98, -.196), 7.4, w=2.4, prof=[[.3, 0], [6.3, 3.6]], cover=4.6,
         ends=['open', 'tube'], guard='rail', ways=[1088119043]),
    _cut('Vigie est', (-729.99, -823.94), (-.769, .6393), 11.4, w=2.9, prof=[[.4, 0], [4.3, 2.6], [6.3, 2.6], [9.0, 4.3]], cover=9.3,
         ends=['open', 'tube'], guard='rail', roof=[[-1.0, 11.3], 2.8], level=6, ways=[1119973983]),
    # under Avenue de Rhodanie (position, direction, width from the 2025 surface survey). In truth its floor is 4.4 m down, 2.3 m
    # below the lake; the game's water lies under all land at lake level, so it stops above that
    _cut('Bellerive', (-817.6, 664.5), (.849, .528), 8.4, w=2.6, prof=[[.3, 0], [3.9, 2.0]], cover=5.4, head=2.25,
         ends=['open', 'passage'], guard='rail', level=3, ways=[956063203]),
]
STAIRWELLS = M2_WELLS + UNDERPASSES

# The Gare (w30): from its two underpasses up to the platforms, open cuts in the slabs of the platforms. Feet, tops and steps of the flights: OpenStreetMap; walls 0.3 m thick and 0.88 m
# high, a steel rail 0.2 m over them, how far each cut is open: photos of 2004 to 2021 (the stairs as long as the flight, or up to the column of the hall that stands in their end wall: 0.4 m of steel, the wall before it hides its foot). The
# floors below: pipeline/subways/subways.json. Station axes: u to the east, v to the south; `y` = the asphalt of the platform.
_GO, _GC, _GS = (-470.4, -349.578), .976378, .216067


def _gare(u, v):
    return _GO[0] + _GC * u - _GS * v, _GO[1] + _GS * u + _GC * v


def _quay(platform, part, top, foot, end, y, floor, to, w=3.3, **k):
    """top, foot: [u, v] of a flight (steps=[n]) or a ramp; end: u where the cut closes; to: u where the well ends and the passage begins"""
    run, s = math.dist(top, foot), abs(foot[0] - top[0]) / math.dist(top, foot)
    a, b = _gare(*top), _gare(*foot)
    return _cut(f'Gare, {platform} {part}', a, (b[0] - a[0], b[1] - a[1]), round(abs(to - top[0]) / s, 2), platform=platform, w=w, wall=.3, y=y, head=2.4, cover=round(abs(end - top[0]) / s, 2),
                prof=[[0, 0], [round(run, 2), round(y - floor, 3)]], ends=['open', 'tube'], guard='wall', **{'gh': .88, 'bar': .2, **k})


PLATFORM_STAIRS = [
    # along the wall of the building: that side has no parapet
    _quay('1', 'ouest', (34.5, 23.225), (43.9, 23.225), 43.9, 447.6, 443.8, 44.5, w=2.95, steps=[24], gh=[0, .88]),
    _quay('3-4', 'ouest', (36.2, 44.9), (45.7, 45.05), 45.8, 447.75, 443.68, 46.4, steps=[28]),
    _quay('3-4', 'rampe', (85.0, 45.15), (54.3, 45.15), 64.5, 447.75, 443.68, 54.0),
    _quay('3-4', 'centre ouest', (170.5, 45.1), (180.0, 45.1), 179.2, 447.73, 443.743, 180.5, steps=[28]),
    _quay('3-4', 'centre est', (203.9, 45.0), (194.4, 45.0), 195.3, 447.69, 443.743, 193.9, steps=[28]),
    _quay('5-6', 'ouest', (37.6, 60.1), (47.1, 60.4), 47.1, 447.74, 443.6, 47.7, steps=[28]),
    _quay('5-6', 'rampe', (85.1, 60.4), (54.3, 60.4), 64.5, 447.74, 443.6, 54.0),
    _quay('5-6', 'centre ouest', (170.8, 60.45), (180.3, 60.45), 180.3, 447.72, 443.67, 180.5, steps=[28]),
    _quay('5-6', 'centre est', (201.6, 60.3), (192.1, 60.3), 192.6, 447.7, 443.67, 191.6, steps=[28]),
    _quay('7-8', 'ouest', (37.6, 74.3), (47.1, 74.6), 46.0, 447.7, 443.55, 47.7, steps=[28]),
    _quay('7-8', 'rampe', (85.1, 75.65), (54.3, 75.65), 64.5, 447.71, 443.55, 54.0),
    # (the map has these two 0.4 m farther north, with the edge of the platform: the game's edges lie as much farther south, along its tracks)
    _quay('7-8', 'centre ouest', (170.9, 74.0), (180.4, 74.0), 179.2, 447.72, 443.615, 180.5, steps=[28]),
    _quay('7-8', 'centre est', (203.7, 74.1), (194.2, 74.1), 195.3, 447.725, 443.615, 193.7, steps=[28]),
]

# In the western wing of the station (w30), from the square and from the great hall down to the western underpass; cut into its floor, along one wall each, a parapet on the free side only (`gh`). The map (OSM 52064917,
# 59688027) has 16 steps on the first 12.6 m, uphill all along: 2.7 m of steps, behind their foot the floor falls on by a tenth; and a ramp as long and as steep as those of the islands behind the wall of platform 1.
# `hall`: their name for the tests; `ways`: gone from the streets of the game; `hole`: m along where the ground is cut away.
_GW = dict(wall=.3, head=2.4, ends=['open', 'tube'], guard='wall', bar=.2)


def _wing(name, a, b, hall, **k):
    (ax, az), (bx, bz) = _gare(*a), _gare(*b)
    return _cut(f'Gare, {name}', (ax, az), (bx - ax, bz - az), math.dist(a, b), hall=hall, **{**_GW, **k})


HALL_STAIRS = [
    _wing('escalier ouest', (48.35, 1.3), (48.35, 11.5), 'escalier', w=2.7, y=447.46, prof=[[0, 0], [4.8, 2.72], [10.2, 3.22]], steps=[16], cover=4.95, gh=[.88, 0], ways=[52064917]),
    # (it closes 0.3 m behind the front of the shop windows that stand over its lower part)
    _wing('rampe ouest', (83.3, 18.45), (54.0, 18.45), 'rampe', w=3.3, y=447.52, prof=[[0, 0], [29.0, 3.66]], cover=21.3, gh=[0, .88], ways=[59688027]),
    # In the hall of the eastern pavilion, down to the central underpass: a stair of 26 steps, beside it to the east two escalators (OSM 52064918, 1224488622); open over its whole length, a railing of glass on three
    # sides (photo of 2022). One slope for all three: the escalators are a little steeper in truth.
    _wing('escalier central', (184.4, 11.4), (184.4, 21.4), 'centre', w=6.3, y=447.47, prof=[[0, 0], [.9, 0], [8.4, 3.606]], steps=[26], cover=8.55, wall=.2, guard='pane', bar=None, rails=[.55, -1.1, -2.75],
          esc=[[-2.75, -1.1], [-1.1, .55]], lane=1.75, ways=[52064918]),
]
OPEN = STAIRWELLS + PLATFORM_STAIRS + HALL_STAIRS


def openings(platform):
    """[ax, az, bx, bz, half width] of the cuts in the slab of a platform: its edges lie inside the parapets, at the head it ends at the first step"""
    out = []
    for w in PLATFORM_STAIRS:
        if w['platform'] == platform:
            (ax, az), (bx, bz) = w['a'], w['b']
            t = (w['cover'] + w['wall'] / 2) / math.dist(w['a'], w['b'])
            out.append([ax, az, round(ax + (bx - ax) * t, 2), round(az + (bz - az) * t, 2), round(w['w'] / 2 - w['wall'] / 2, 3)])
    return out


def under_platforms():
    """The ground under a platform is cut away in one piece along all its stairs: the slab lies over it (a square of the ground has few holes to give). Those of the western wing one by one."""
    out = []
    for name in dict.fromkeys(w['platform'] for w in PLATFORM_STAIRS):
        C = [w for w in PLATFORM_STAIRS if w['platform'] == name]
        P = [footprint(w, .05, covered=False) for w in C]
        uv = [((x - _GO[0]) * _GC + (z - _GO[1]) * _GS, (z - _GO[1]) * _GC - (x - _GO[0]) * _GS) for r in P for x, z in r]
        v0, v1 = min(v for _, v in uv), max(v for _, v in uv)
        a, b = _gare(min(u for u, _ in uv), (v0 + v1) / 2), _gare(max(u for u, _ in uv), (v0 + v1) / 2)
        out.append(dict(name=f'Gare, {name}', a=[round(q, 2) for q in a], b=[round(q, 2) for q in b], w=round(v1 - v0 - .2, 2), top=round(max(w['y'] for w in C) + .1, 2), h=5))
    # in the western wing the ground is the floor: it ends in the middle of the parapets and at the first step
    for w in HALL_STAIRS:
        (ax, az), (bx, bz) = w['a'], w['b']
        t = (w['cover'] + w['wall'] / 2) / math.dist(w['a'], w['b'])
        out.append(dict(name=w['name'], a=w['a'], b=[round(ax + (bx - ax) * t, 2), round(az + (bz - az) * t, 2)], w=round(w['w'] - w['wall'], 2), top=round(w['y'] + .3, 2), h=5))
    return out


def footprint(w, grow=0.0, covered=True):
    """Corner ring of a cut, `grow` m wider all round; covered=False: only the part open to the sky."""
    (ax, az), (bx, bz) = w['a'], w['b']
    L = math.hypot(bx - ax, bz - az)
    tx, tz = (bx - ax) / L, (bz - az) / L
    u0, u1, h = -grow, (L if covered else min(w.get('cover', L), L)) + grow, w['w'] / 2 + grow
    return [(ax + tx * u - tz * v, az + tz * u + tx * v) for u, v in ((u0, -h), (u1, -h), (u1, h), (u0, h))]


def in_underpass(x, z, grow=None, cuts=UNDERPASSES):
    """Is (x, z) within `grow` metres (default: its `level`) of an underpass cut (cuts=STAIRWELLS: of any), its covered end included?"""
    reach = grow
    for w in cuts:
        grow = w.get('level', 0) if reach is None else reach
        (ax, az), (bx, bz) = w['a'], w['b']
        L = math.hypot(bx - ax, bz - az)
        u, v = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / L
        if -grow < u < (w['cover'] if w.get('platform') or w.get('hall') else L) + grow and abs(v) < w['w'] / 2 + grow:        # (over the covered end of a stair in a platform its slab goes on)
            return True
    return False


def beside_wells(x, z, clear=0.3, mouth=1.0):
    """(x, z), or when it lies in an underpass cut or in front of it, the point beside its parapet (canopy posts, pipeline/buildings)."""
    for w in UNDERPASSES:
        (ax, az), (bx, bz) = w['a'], w['b']
        L = math.hypot(bx - ax, bz - az)
        tx, tz, to = (bx - ax) / L, (bz - az) / L, w['w'] / 2 + clear
        u, v = (x - ax) * tx + (z - az) * tz, (z - az) * tx - (x - ax) * tz
        if -mouth <= u <= L + clear and abs(v) <= to - 0.02:
            d = math.copysign(to, v) - v
            x, z = x - tz * d, z + tx * d
    return x, z
