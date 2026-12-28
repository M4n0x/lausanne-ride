"""What the aerial photo of 2023 (10 cm) and the laser of 2025 show otherwise than OpenStreetMap, pitch by pitch (build_pitches.py).

All in the pitch's own frame: u along its long axis, v to the right of it, metres from the middle of the map's rectangle (`c`, `a` lay another
frame first: tennis courts lie on their painted lines, fitted to the photo to 0.1 m).
rect: the ground that is painted [u0, u1, v0, v1]; box: the lines, where they are not the edge of the ground; t, m: kind and lines (build_pitches.py);
ink: colour of the lines where they are not white; round: a disc; like: takes the colour of another one (its own lies in the shade); drop: not painted."""
import math

TENNIS = [-11.885, 11.885, -5.485, 5.485]


def tennis(x, z, a, *rect, **more):
    return dict(c=[x, z], a=a, rect=list(rect), box=TENNIS, **more)


FIX = {
    # lawns without a line on them
    46788227: dict(m=0), 46829071: dict(m=0), 44774311: dict(m=0), 48637125: dict(m=0),
    # artificial turf, white lines inside its edge
    272612193: dict(t=1, box=[-34.2, 31.4, -13.9, 12.3]), 159491693: dict(t=1, box=[-22, 23, -13, 11.8]),
    643733958: dict(rect=[-10.3, 11.7, -7, 4.9], m=7),           # (the map's outline takes in the plaza; only the halfway line is painted)
    47253664: dict(t=1, m=0),                                    # a football cage, no tennis court
    # sprint tracks: tartan with lanes, no sand; the last one asphalt
    # (box: from the first to the last line of the lanes, 1.2 m apart, measured to 0.05 m)
    44784082: dict(t=2, m=4, rect=[-46, 45, -6.3, 5.1], box=[-46, 45, -5.65, -.8]), 46829070: dict(t=2, m=4, box=[-42.2, 42.2, .41, 5.26]),
    46883048: dict(t=5, m=4, box=[-18.8, 18.8, -2.54, 1.31]), 44774312: dict(box=[-59.6, 59.6, -2.23, 2.67]),
    272612195: dict(box=[-42.5, 42.5, -3.12, 2.98]), 1293433236: dict(box=[-55, 55, -1.61, 1.84]),
    # courts
    44774310: dict(t=2, a=0.4847, c=[-1101.45, 182.24], rect=[-24, 26, -14.4, 15.1], box=TENNIS),   # (the map's outline takes in the lawn beside it)
    44774309: dict(drop=True),                                   # across the same red ground: its tennis lines would end under it (its hoops: props/sport.json)
    46507435: dict(rect=[-13.4, 13.7, -7.9, 8.6], box=[-13.05, 13.05, -7.1, 7.1], ink=[128, 118, 92]),
    1220346812: dict(rect=[-13.7, 13.4, -7.8, 8.5], box=[-13.05, 13.05, -7.05, 7.05], ink=[128, 118, 92]),
    48454568: dict(rect=[-16.9, 16.3, -8.3, 7.2], box=[-12.6, 12.3, -6.6, 5.6], ink=[164, 167, 176]),
    88747582: dict(drop=True),                                   # built over in 2026: Collège Champittet (buildings/laser_hand.json)
    297708558: dict(rect=[-11.8, 11.9, -8.4, 7.6], box=[-11, 11, -7, 6]),
    1330141026: dict(box=[-12.3, 8.8, -7.3, 6.7]),
    44787285: dict(m=0),                                         # two small goals on bare asphalt
    46883047: dict(t=2, rect=[-15.6, 16.6, -8.6, 8.6], box=[-14.6, 14.1, -7.5, 7.5], ink=[200, 150, 135]),
    272612192: dict(t=2, m=5, a=-1.3718 + math.pi / 2, rect=[-11.1, 27.7, -11.6, 11.2], box=[-9.9, 24.7, -9.7, 9.3], ink=[206, 158, 74]),   # one court with the next
    272612194: dict(drop=True),
    309477375: dict(rect=[-29.5, 24.2, -9, 9.2], box=[-19.2, 20.9, -7.4, 7.8]),
    48396707: dict(rect=[-9.2, 9.2, -6.3, 6.5], box=[-6.8, 8.3, -6.8, 3], ink=[170, 162, 140]),
    643733956: dict(t=5, m=0, round=5, rect=[-3.2, 6.8, -4.7, 5.3]),
    # skating, sand pits
    552862308: dict(rect=[-21, 13, -5.5, 14.5]), 309477360: dict(t=8, rect=[-6.3, 6.2, -3.3, 3.5]),    # (a blue cover lies over the pit)
    # tennis courts: on their lines, the ground as far as its colour goes
    88747588: tennis(619.97, 762.78, .1616, -18, 17.8, -7.75, 8.3), 88747585: tennis(622.43, 747.47, .1622, -18, 17.8, -8.3, 7.75),
    48454560: tennis(934.15, -478.46, .8392, -17.2, 17.3, -7.4, 6.7), 44834424: tennis(282.32, 494.65, 3.13, -12.8, 12.8, -6.4, 6.4),
    44784074: tennis(-150.16, 724.82, -1.2307, -18.5, 18.4, -9.7, 9.3),
    # (2025: the laser has a cage of 20 x 10 m and 4 m high on this one, as for padel: OWN[1]; the photo of 2023 still shows the tennis court)
    44784075: dict(tennis(-98.25, 741.36, .1419, -18.5, 18.7, -9.7, 9.7), m=0, only='o'),
    44785285: tennis(228.70, 672.79, -2.8892, -18, 17.5, -7.9, 8.1),
    47986863: tennis(-104.59, 316.47, -2.7411, -17.4, 18, -7, 6.9), 47986860: tennis(-70.99, 330.78, .3963, -18.1, 17.5, -7.2, 7.5),
    47986858: tennis(-88.39, 351.83, -1.1661, -17.6, 17.7, -8.5, 10.4), 47986864: tennis(-107.61, 343.63, -1.1673, -17.6, 17.7, -10.4, 8.2),
    47986862: tennis(-122.68, 337.19, -1.1679, -17.3, 17.5, -8.2, 8.5), 47986867: tennis(-72.77, 358.51, -1.1692, -17.6, 17.5, -8.5, 8),
    47986859: tennis(-90.38, 376.90, -2.7523, -17.2, 17.8, -7.7, 6.2),
    # boules: some lie under trees, all of a place are of one gravel
    **{i: dict(like=1330382176) for i in (1330382180, 1330382178, 1330382182, 86030460, 1330382179, 1330382181, 1330382177)},
    1544012074: dict(like=0),                                    # (newer than the photo, which shows parked cars: the gravel of its kind)
}

# not in OpenStreetMap: seen on the photo or in the laser. Same fields, `c`, `a`, `rect` in full.
OWN = [
    # on the tennis court at (-98, 741): the cage of 2025; its carpet is not on any photo, so it has the colour of the old one
    dict(id=1, t=1, m=6, c=[-104.90, 740.43], a=.1479, rect=[-10, 10, -5, 5], like=44784075),
    # the yard of the school of Montriond: a square with a cross in white paint on the asphalt, 18 m
    dict(id=2, t=5, m=8, c=[-784.28, -209.30], a=.4178, rect=[-9.05, 9.05, -9.05, 9.05]),
    # a second jumping pit under a blue cover, in the corner of the sprint track at the school of Bethusy (the map has the one at its other end)
    dict(id=3, t=8, m=0, c=[732.70, -948.31], a=-3.0002, rect=[-8.2, 8.2, -3.1, 3.1]),
]
