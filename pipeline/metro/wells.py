"""Open stairs and ramps cut into the ground: the hand-checked list behind metro.json `stairwells`. Pure data, so the
terrain, streets, props, trees and grass can read the same footprints without waiting for metro.json.

Straight from a (top) to b (foot), w = between the outer faces of the parapets.
  prof     floor as [m along, metres under the ground at a]  ('b' = level with the ground at b)
  steps    treads of each sloping piece of `prof` (default: one per 16.5 cm)
  cover    m along from which it goes on under the ground / a ceiling
  head     clear height under that ceiling (default 2.7)
  ends     [at a, at b]: open | door | wall | passage (the dark mouth of an underpass) | join (meets another cut)
  doors    glazed side doors, pass: dark side mouths: [m along, side (+1 right of a->b), width]
  gaps     where a side has no wall because another cut joins there: [side, from, to]
  guard    glass (default) | wall (solid parapet, `gh` m high) | rail (white steel railing)
  rails    escalator balustrades / centre handrails, m right of the axis; esc = escalator lanes [from, to]
  lane     m right of the axis where a rider goes down (default 0)
  canopy   portico over it (Riponne): [from, to] m along, width, height;  roof: light vault [from, to], height
  hedge    planted strip on the slab behind the head wall, m deep;  skylight: glass pyramid beside the cut
  level    the 2 m survey blurs the pit into a hollow: the ground within `level` m of the cut is filled to the level
           around it (pipeline/terrain/level_wells.py)
"""
import math

M2_WELLS = [
    dict(name='Lausanne-Gare', a=[-351.25, -368.65], b=[-340.3, -366.31], w=4.0, prof=[[.3, 0], [10, 4.2]], cover=7.67,
         ends=['open', 'door'], totem=[-0.6, 2.8], osm=[862089270, 315754583, 3218862496]),
    dict(name='Riponne - Maurice Béjart', a=[-100.36, -980.64], b=[-105.14, -971.29], w=4.6, prof=[[.3, 0], [9.4, 4.1]], cover=8.6,
         ends=['open', 'door'], canopy=[[-0.8, 9.5], 5.1, 3.1], hide=[688], open=[688], totem=[-2.5, 3.6], osm=[165268177, 126797959, 1768232157]),
    dict(name='Riponne - Maurice Béjart', a=[-75.3, -960.45], b=[-82.1, -962.05], w=4.0, prof=[[.3, 0], [5.9, 2.8]], cover=5.4,
         ends=['open', 'door'], osm=[343286177, 130073014, 1433736856]),
    dict(name='Jordils', a=[-532.0, 512.9], b=[-517.6, 447.2], w=3.0, prof=[[0, 0], [38, 1.6], [56.6, 1.6], [66.9, 'b']],
         ends=['open', 'open'], doors=[[44.7, 1, 1.8], [52.9, 1, 1.8]], totem=[67.6, -1.9],
         osm=[1376875715, 1376875720, 1337996406, 1086371197, 12748863731, 12748863732]),
    dict(name='Jordils', a=[-512.9, 499.0], b=[-509.5, 481.7], w=2.6, prof=[[.3, 0], [8.2, 2.8]], ends=['open', 'wall'],
         doors=[[16.2, 1, 1.8]], totem=[-0.8, 3.0], osm=[940419723, 1337996407, 3218893378]),
    dict(name='Jordils', a=[-504.1, 450.7], b=[-506.3, 461.7], w=2.6, prof=[[.3, 0], [9.0, 4.9]], ends=['open', 'wall'],
         doors=[[10.2, 1, 1.6]], totem=[2.2, -2.0], osm=[1376875719, 1337996410, 12376293247]),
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
         ends=['open', 'passage'], guard='wall', gh=1.0, rails=[1.42, 2.75], esc=[[1.42, 2.75]], lane=-.8, hedge=1.5, level=4, ways=[8020205]),
    # ... and its lower mouth on the Petit-Chêne: a level cut along the facade, into the slope of the square
    _cut('Saint-François ouest, Petit-Chêne', (-144.24, -580.7), (.3665, -.9304), 14, w=4.4, prof=[[.5, 0], [3, .4], [10, .5]], cover=9.8, head=2.3, hedge=2.5,
         ends=['open', 'passage'], guard='rail', level=2, ways=[5118828]),
    # Tunnel Est: north side (two flights either side of a balustrade), south side (two escalators), both walled round
    _cut('Saint-François est, nord', (-11.27, -552.5), (0, -1), 9.7, w=3.75, prof=[[0, 0], [1.9, 0], [7.6, 4.0]], steps=[24], cover=7.2,
         ends=['open', 'passage'], guard='wall', gh=1.0, rails=[0], lane=.9, level=2.5, ways=[24607569], osm=[338141308]),
    _cut('Saint-François est, sud', (-13.67, -599.0), (0, 1), 9.7, w=4.0, prof=[[0, 0], [2.2, 0], [8.2, 4.3]], cover=7.35,
         ends=['open', 'passage'], guard='wall', gh=1.0, rails=[-1.6, 0, 1.6], esc=[[-1.6, 0], [0, 1.6]], lane=-.85, level=2.5,
         ways=[44176030], osm=[86932031]),
    # along the Kiosque: two flights face each other, the passage leaves between them, under the pavilion
    _cut('Saint-François est, kiosque', (-4.17, -600.55), (.762, .647), 11.2, w=2.42, prof=[[.4, 0], [4.4, 2.75], [6.8, 2.75], [10.8, 'b']],
         steps=[16, 16], ends=['open', 'open'], **{'pass': [[5.6, 1, 2.0]]}, guard='wall', gh=1.0, level=3.5, ways=[338140490, 338140489], osm=[417331402]),
    _cut('Chauderon', (-619.18, -1051.48), (.9395, .3426), 14.5, w=4.6, prof=[[0, 0], [2.9, 1.65], [6.6, 1.65], [12.3, 4.95]], steps=[10, 20],
         cover=11.3, ends=['open', 'passage'], guard='rail', level=3.5, ways=[25507656]),
    _cut('Jumelles', _j(.2, 0), (-_S[0], -_S[1]), 5.3, group='jumelles', w=3.2, prof=[[0, 0], [2.2, 1.1]], steps=[6], ends=['open', 'wall'],
         gaps=[[1, 2.2, 5.1]], guard='rail', level=3.5, ways=[23413104]),
    _cut('Jumelles', _j(1.6, -3.65), _E, 2.95, group='jumelles', part=True, w=3.3, prof=[[0, 1.1], [.3, 1.1], [2.7, 2.3]], steps=[8],
         ends=['join', 'join'], guard='rail', level=3.5),
    _cut('Jumelles', _j(5.95, -5.3), _S, 13.6, group='jumelles', part=True, w=3.2, prof=[[0, 2.3], [3.7, 2.3], [8.6, 4.6]], steps=[14], cover=11.2,
         ends=['wall', 'passage'], gaps=[[1, .2, 3.1]], guard='rail', level=3.5,
         skylight=[*(round(v, 2) for v in _j(3.05, .6)), 2.2, 3.4, 1.3]),
    _cut('Riponne nord', (-48.28, -1021.25), (.436, -.9), 6.9, w=2.15, prof=[[.1, 0], [4.7, 2.9]], steps=[17], cover=4.7,
         ends=['open', 'passage'], guard='wall', gh=.8, level=2.5, ways=[61456949]),
    _cut('Vigie ouest', (-768.1, -811.7), (.98, -.196), 7.4, w=2.4, prof=[[.3, 0], [6.3, 3.6]], cover=4.6,
         ends=['open', 'passage'], guard='rail', ways=[1088119043]),
    _cut('Vigie est', (-730.07, -824.03), (-.695, .719), 11.4, w=2.9, prof=[[.4, 0], [4.3, 2.6], [6.3, 2.6], [9.0, 4.3]], cover=9.3,
         ends=['open', 'passage'], guard='rail', roof=[[-.5, 9.9], 2.75], level=6, ways=[1119973983]),
    # under Avenue de Rhodanie (position, direction, width from the 2025 surface survey). In truth its floor is 4.4 m down, 2.3 m
    # below the lake; the game's water lies under all land at lake level, so it stops above that
    _cut('Bellerive', (-817.6, 664.5), (.849, .528), 8.4, w=2.6, prof=[[.3, 0], [3.9, 2.0]], cover=5.4, head=2.25,
         ends=['open', 'passage'], guard='rail', level=3, ways=[956063203]),
]
STAIRWELLS = M2_WELLS + UNDERPASSES


def footprint(w, grow=0.0, covered=True):
    """Corner ring of a cut, `grow` m wider all round; covered=False: only the part open to the sky."""
    (ax, az), (bx, bz) = w['a'], w['b']
    L = math.hypot(bx - ax, bz - az)
    tx, tz = (bx - ax) / L, (bz - az) / L
    u0, u1, h = -grow, (L if covered else min(w.get('cover', L), L)) + grow, w['w'] / 2 + grow
    return [(ax + tx * u - tz * v, az + tz * u + tx * v) for u, v in ((u0, -h), (u1, -h), (u1, h), (u0, h))]


def in_underpass(x, z, grow=None):
    """Is (x, z) within `grow` metres (default: its `level`) of an underpass cut, its covered end included?"""
    reach = grow
    for w in UNDERPASSES:
        grow = w.get('level', 0) if reach is None else reach
        (ax, az), (bx, bz) = w['a'], w['b']
        L = math.hypot(bx - ax, bz - az)
        u, v = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / L
        if -grow < u < L + grow and abs(v) < w['w'] / 2 + grow:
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
