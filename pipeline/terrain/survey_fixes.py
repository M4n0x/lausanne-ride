"""Corrections of the height survey itself, applied to the raw grid (height.orig.bin) before anything else reads it.

swissALTI3D is bare earth, but in a few places what it calls ground is not: the building pit of a museum that has stood
for years, a shaft under what is a playground today, or a footbridge and a house taken for a hill. Every step built on the raw grid (corridors, banks, walls) then
makes cliffs and trenches of it. Inside `poly` the ground is laid anew as a smooth membrane from the good ground around
it: cells just outside the polygon whose height is within [lo, hi]; other cells outside do not pull.

`flat` pieces are level at the height given with them (where two overlap, the later one). With `ramp` a strip along a line takes the heights given at the line's points (a stair the survey never saw: half = m to either
side). With `survey25` the vertices inside first take the surface survey of 2025 (surface.py) where it shows open ground: even over
2 m, within [lo, hi]. The membrane fills what is left (trees, cars, the line of a wall).
"""
import numpy as np
from scipy import ndimage, sparse
from scipy.sparse.linalg import spsolve
import shapely
from shapely.geometry import LineString, Polygon

import joints
import ground25
import laser25
import shafts
import tops
from surface import REBUILT, surface



def strip(name, half, pts):
    """The ground along a path [(x, z, y) ...], half m to either side, at the heights of its line: a stair or a lane so narrow, between
    walls, that the 2 m survey took the ground beside it. Heights: laser points of 2025 on the line (surface.py)."""
    return dict(name=name, lo=0, hi=9999, poly=list(LineString([q[:2] for q in pts]).buffer(half + 0.1, cap_style='flat').exterior.coords)[:-1],
                ramp=[dict(half=half + 0.2, pts=pts)])


EVEN = 0.35   # m: over 2 m the surface survey varies less than this on open ground

# the pit of the Hôtel Alpha-Palmiers: the line `palmiers-rand` of walls/yards.json, closed under the house on the street
PALMIERS = [(-333.2, -476.2), (-333.2, -484.5), (-333.2, -491.5), (-333.2, -492.05), (-332.4, -492.1), (-332.25, -494.5), (-332, -497.5), (-330.4, -497.6),
            (-329.95, -504.75), (-331.9, -504.8), (-331.7, -508), (-331.65, -511.2), (-332.1, -513.2), (-332.1, -515.3), (-331.15, -515.4), (-330.75, -515.4),
            (-327.55, -514.2), (-326.15, -514.15), (-325.27, -515.67), (-326.25, -516.23), (-327.07, -517.01), (-327.66, -517.98), (-327.99, -519.06), (-328.03,
            -520.19), (-327.79, -521.29), (-327.28, -522.3), (-326.53, -523.15), (-325.59, -523.78), (-324.53, -524.15), (-324.7, -524.85), (-324.62, -526),
            (-324.2, -527.05), (-323.45, -527.7), (-323.18, -528.31), (-323.39, -529.45), (-323.31, -530.6), (-322.93, -531.7), (-322.29, -532.66), (-321.42,
            -533.43), (-320.38, -533.95), (-319.25, -534.19), (-318.09, -534.13), (-316.98, -533.77), (-316.01, -533.15), (-314.1, -533.96), (-313.85, -534.62),
            (-313.47, -535.22), (-313.65, -535.72), (-312.86, -536.43), (-311.92, -536.92), (-310.89, -537.17), (-309.83, -537.16), (-308.81, -536.89), (-307.88,
            -536.39), (-307.11, -535.66), (-307.2, -535.6), (-304.15, -535.5), (-303.8, -535), (-304.4, -531.7), (-304.2, -531.25), (-300.4, -531.1), (-297.5,
            -531.45), (-295.2, -531.65), (-293.7, -531.05), (-293.47, -530.85), (-292.3, -530.75), (-291.2, -530.36), (-290.21, -529.73), (-289.42, -528.87),
            (-288.85, -527.85), (-288.55, -526.72), (-288.53, -525.55), (-288.79, -524.41), (-288.4, -524.15), (-287.6, -523.65), (-287.31, -523.41), (-285.63,
            -523.82), (-283.9, -523.84), (-282.21, -523.48), (-280.65, -522.76), (-279.28, -521.7), (-278.18, -520.37), (-277.4, -518.83), (-276.98, -517.15),
            (-276.94, -515.43), (-277.29, -513.74), (-276.95, -512.6), (-276.3, -509.1), (-275.5, -506.1), (-274.5, -503.1), (-273.75, -500.3), (-273.45, -499.3),
            (-272.6, -499.85), (-270.7, -500.72), (-268.35, -501.12), (-267, -499.95), (-266.85, -499.45), (-266.6, -496.3), (-266.8, -494.6), (-269.5, -493),
            (-274.5, -491.3), (-279.4, -488.6), (-286.5, -486.2), (-292.9, -482.8), (-296.5, -483.4), (-300.6, -482), (-303, -480), (-309, -478.5), (-317.5,
            -475.6), (-330.5, -471.4), (-333.2, -471.4)]

FIXES = [
    # Plateforme 10: the survey was flown while mudac / Photo Elysée was a 12 m deep pit. Since 2022 an asphalt forecourt
    # (447.1-447.4 m) and lawns up to the street behind lie there (aerial photo).
    dict(name='plateforme-10', lo=444.5, hi=456.5,
         poly=[(-837, -486), (-817, -478.5), (-800, -473.5), (-784, -466), (-770, -463), (-764, -460.5), (-753, -461),
               (-751, -484), (-744, -487), (-737, -493), (-738, -503), (-745, -510), (-757, -520), (-770, -531),
               (-790, -540), (-815, -542), (-836, -538)],
         # the forecourt itself is level
         flat=[dict(y=447.3, poly=[(-826, -484), (-800, -476), (-778, -470), (-770, -496), (-746, -489), (-749, -462), (-826, -462)])]),
    # Ruelle du Grand-Pont: the footbridge along the building beside the Grand-Pont (492.4 m) and the building itself stand in
    # the survey as a hill over Place des Pionnières (480.7 m). The ground under them runs on from the lane and the square.
    dict(name='ruelle-du-grand-pont', lo=478.0, hi=487.6,
         poly=[(-212.2, -776.5), (-197.8, -776.5), (-199.8, -765), (-203.6, -757.5), (-206.2, -749), (-209.8, -741),
               (-213.5, -734), (-219, -727.5), (-231, -727.5), (-231, -757), (-222, -764), (-212.2, -764.2)]),
    # Route Hélène-Monastier before the arches of the Grand-Pont: the survey carries the bridge's edge up to 8 m in front of it (0.5 to 2.4 m over the
    # street). The street before the bar Les Arches as the survey has it further out, on its even slope (report 133).
    strip('arches-rue', 3.0, [(-264.8, -788.3, 485.8), (-259.2, -780.0, 485.1), (-253.6, -771.7, 484.5), (-248.1, -763.4, 483.8), (-243.6, -756.7, 483.3), (-240.3, -751.7, 482.9), (-236.9, -746.7, 482.5), (-233.6, -741.8, 482.1), (-230.3, -736.8, 481.7), (-226.9, -731.8, 481.3), (-223.6, -726.8, 480.9), (-220.3, -721.8, 480.8)]),
    # Avenue William-Fraisse beside the railway: a house in steps up the bank (1429), its terraces 437.7, 443.4 and 446.5 m, stands in the survey as
    # the bank itself and came through its own roofs in spikes. Below it the ground of the street; the bed between it and the railway (laser 2025)
    dict(name='fraisse-terrasses', lo=0, hi=0,
         poly=[(-568.5, -297.7), (-573.1, -283.7), (-564.6, -280.9), (-561.0, -289.0), (-560.3, -296.8), (-558.8, -301.9), (-561.2, -303.6), (-562.9, -301.2), (-564.7, -300.2)],
         flat=[dict(y=435.6, poly=[(-568.5, -297.7), (-571.0, -290.0), (-561.0, -290.0), (-560.3, -296.8), (-563.0, -297.5)]),
               dict(y=434.4, poly=[(-571.0, -290.0), (-573.1, -283.7), (-564.6, -280.9), (-561.0, -290.0)]),
               dict(y=442.2, poly=[(-560.3, -296.8), (-558.8, -301.9), (-561.2, -303.6), (-562.9, -301.2), (-564.0, -298.6), (-563.0, -297.5)])]),
    # The gravel works at the Quai des Chalands (report 109): the survey has its heaps and the walls between them, as spikes on the 2 m grid. The level
    # yard as the laser of 2025 shows it between them; the heaps are drawn by src/world/sagrave.
    dict(name='sagrave', lo=372.7, hi=374.6, survey25=True, poly=[(-1088.5, 561.4), (-1040.3, 605.6), (-1048.0, 614.0), (-1018.5, 641.0), (-1010.9, 632.7), (-960.2, 679.3), (-969.5, 689.4), (-967.0, 692.8), (-990.1, 718.0), (-1121.5, 597.3)]),
    # Place de la Louve: the south corner of the square is 1.5-2.5 m too low (survey filled in under the big tree)
    dict(name='place-de-la-louve', lo=485.6, hi=489.0,
         poly=[(-111.5, -826.5), (-96, -826.5), (-94.8, -818.6), (-107.6, -813.6), (-111.5, -817)]),
    # Playground west of Chauderon: a 23 m deep shaft (470 m) in the middle of the level square (492.7 m, aerial photo)
    dict(name='playground-shaft', lo=492.0, hi=493.7,
         poly=[(-922, -1113.8), (-922, -1126), (-918, -1126), (-916, -1127.9), (-916, -1134), (-910, -1134), (-906, -1131.6),
               (-904, -1129.6), (-902, -1127.6), (-902, -1122.5), (-904, -1121.9), (-906, -1120), (-908, -1114)]),
    # Plateforme 10, foot of Avenue Louis-Ruchonnet: the rest of the building pit (441.6 m), level with the forecourt today
    dict(name='plateforme-10-east', lo=446.3, hi=447.8,
         poly=[(-728, -496), (-724, -500.2), (-715.9, -500.2), (-714, -498.1), (-712, -496.1), (-709.9, -494.1), (-706, -492.1),
               (-704, -490.1), (-700, -490.1), (-700, -484), (-704, -484), (-704, -482.2), (-712, -482.2), (-714, -484.2),
               (-716, -486.2), (-718, -487.8), (-720.2, -489.8), (-723, -492.2), (-724.2, -494.2), (-728, -494.5)]),
    # Rue Pierre-Viret: the café's terrace below the street's wall is level up to the house (the survey climbs under it to the
    # street, and the way to the café's door carried that out), and so is the pavement above, up to the same house's other side
    dict(name='pierre-viret-cafe', lo=509.3, hi=509.7,
         poly=[(12.2, -907.5), (18.2, -907.5), (18.2, -909), (17.7, -912), (17.3, -914.0), (12.2, -914.0), (11.2, -911), (11.2, -908)],
         flat=[dict(y=509.47, poly=[(12.2, -907.5), (18.2, -907.5), (18.2, -909), (17.7, -912), (17.3, -914.0), (12.2, -914.0), (11.2, -911), (11.2, -908)])]),
    dict(name='pierre-viret-pavement', lo=513.0, hi=513.6, poly=[(12.2, -918), (14, -918), (16, -915.6), (16, -914.3), (14.2, -914.3), (12.2, -916.2)],
         flat=[dict(y=513.35, poly=[(12.2, -918), (14, -918), (16, -915.6), (16, -914.3), (14.2, -914.3), (12.2, -916.2)])]),
    # ... the landing where the Escaliers du Marché turn above the street (the survey: the bank 2.6 m over it), the flight up to it,
    # and the house's terrace beside them
    dict(name='marche-virage', lo=515.9, hi=516.7, poly=[(34, -926), (36, -926), (36, -922), (34, -922)],
         flat=[dict(y=516.6, poly=[(34, -926), (36, -926), (36, -924), (34, -924)]), dict(y=516.0, poly=[(34, -924), (36, -924), (36, -922), (34, -922)])]),
    dict(name='viret-terrasse', lo=515.6, hi=515.75, poly=[(30.2, -918), (34, -918), (34, -914), (30.2, -914)],
         flat=[dict(y=515.67, poly=[(30.2, -918), (34, -918), (34, -914), (30.2, -914)])]),
    # Three cellar pits that reach out from under a building into the pavement or lawn beside it
    dict(name='cellar-259--263', lo=472.3, hi=474.6,
         poly=[(250, -264), (252, -266), (254, -270), (256, -274), (258, -274), (264, -272), (266, -270), (266, -254), (260, -254),
               (256, -256), (250, -258)]),
    dict(name='cellar-122--280', lo=462.7, hi=465.2,
         poly=[(116, -288), (120, -288), (124, -286), (126, -282), (126, -274), (124, -272), (120, -272), (120, -276), (118, -276),
               (118, -284), (116, -284)]),
    dict(name='mon-repos-pool', lo=511.9, hi=514.0,
         poly=[(526, -628), (532, -628), (534, -620), (534, -614), (536, -612), (538, -607), (538, -602), (532, -602), (532, -608),
               (530, -610), (530, -614), (528, -616), (528, -624), (526, -624)]),
    # Foot of Rue du Petit-Chêne at the station: the ground under the corner building bulges 1.4 m into the paved corner
    dict(name='petit-chene-foot', lo=450.8, hi=453.95,
         poly=[(-355, -401.2), (-348.4, -401.2), (-348.4, -386.8), (-353.2, -386.8), (-355, -391)]),
    # Footbridge to a house door below Avenue d'Ouchy (way 46785016): its deck stands in the survey as a ridge across the lane under it
    dict(name='footbridge-46785016', lo=445.9, hi=446.7,
         poly=[(-13.9, -189.9), (-13.9, -193.9), (-12, -196), (-10, -196), (-10, -192), (-12, -189.9)]),
    # Pont Bessières, both ends (w17): behind its abutments the street stands on vaults and fill between retaining walls
    # (pipeline/walls 'bessieres-*'). Bare earth goes on up the valley's side under it, and the street began with a pit
    dict(name='pont-bessieres-nord', survey25=True, lo=514.0, hi=516.3,
         poly=[(165.13, -795.08), (142.73, -819.38), (144, -822), (158, -820), (172, -816), (178.2, -815.7), (177.4, -814.4),
               (175.9, -812.9), (177.4, -811.1), (176.5, -810.2), (175.34, -808.51), (177.34, -806.34)]),
    dict(name='pont-bessieres-sud', survey25=True, lo=514.0, hi=516.3,
         poly=[(221.68, -733.89), (223.68, -731.72), (224.6, -730.9), (225.5, -729), (231, -731), (240, -739), (239.5, -743.4),
               (236.9, -742.5), (235.87, -742.90), (233.88, -745.08)]),
    # Under its north end (w20): the bare earth of 2025 has a slope there, laid from the edge of the street down to the next ground seen, 8 m before the pier; the m2
    # comes out of the pier over level ground (photos, and the laser on both sides of the deck). East of its portal a terrace, 505.5, up to a wall 80.3 m along the
    # bridge (pipeline/terrain/tops.json h772-5, laser 2025: a straight edge over 8 m, +/- 0.1 m)
    dict(name='pont-bessieres-culee-n', lo=491.5, hi=493.8, poly=[(170.40, -788.54), (163.43, -796.12), (176.75, -808.38), (183.72, -800.80)],
         flat=[dict(y=492.25, poly=[(170.40, -788.54), (163.43, -796.12), (176.75, -808.38), (183.72, -800.80)]), dict(y=493.0, poly=[(177.26, -799.48), (178.2, -800.0), (180.2, -800.5), (181.3, -801.9), (181.42, -803.30), (180.14, -804.70), (175.98, -800.87)]), dict(y=505.5, poly=[(175.98, -800.87), (172.59, -804.55), (176.75, -808.38), (180.14, -804.70)])]),
    # Plateforme 10 (w17): the street and its parking above the forecourt, up to the wall between them...
    dict(name='plateforme-10-rue', survey25=True, lo=453.5, hi=455.0,
         poly=[(-760.5, -523.9), (-757, -522.5), (-754.7, -520), (-752.5, -518), (-749, -516), (-746.7, -514), (-744.8, -512),
               (-740.9, -509.6), (-737, -505.9), (-733.3, -502.5), (-729.5, -499.4), (-726.1, -495.9), (-721.8, -493), (-718.3, -489.7),
               (-714.4, -486.5), (-710.3, -483.6), (-705.6, -481.8), (-700.9, -480.1), (-696.3, -478.3), (-694, -481), (-698, -492),
               (-706, -498), (-714, -502), (-722, -507), (-728, -511.5), (-735, -515), (-745, -519), (-750, -522), (-754, -525.5),
               (-758, -528.5), (-760.5, -528.5)]),
    # ... the garden north of the museum and of the podium's lawn, and the stair up to it from the west...
    dict(name='plateforme-10-nord', survey25=True, lo=453.2, hi=458.5,
         poly=[(-842, -530), (-842, -541), (-822, -542.5), (-812, -545), (-798, -545), (-795, -542.5), (-788, -540.5), (-778, -536.5),
               (-770, -534), (-766, -530.5), (-758.5, -527.9), (-759.5, -523.6), (-762.5, -518.05), (-763.5, -510.2), (-804.6, -523.7),
               (-809, -530.6), (-823, -529.9), (-835, -528.5), (-836.2, -508.5), (-840.4, -508.5), (-840.4, -530)],
         ramp=[dict(half=2.0, pts=[(-838.3, -509, 447.15), (-838.3, -512, 448.1), (-838.3, -516, 449.5), (-838.3, -520, 451.0),
                                   (-838.3, -524, 452.3), (-838.3, -528, 453.8), (-838.3, -531.5, 455.2)])]),
    # ... the neighbour's garden above that stair, blurred into it at the edge...
    dict(name='plateforme-10-voisin', survey25=True, lo=452.8, hi=455.6,
         poly=[(-850, -509), (-850, -502.8), (-846.5, -502.8), (-845.2, -503.8), (-842.9, -505.5), (-841.5, -509.7), (-840.8, -510.8), (-840.4, -512),
               (-840.4, -530), (-842, -530), (-842, -512), (-843.5, -509)]),
    dict(name='plateforme-10-pied', lo=446.4, hi=447.5,
         poly=[(-846, -502.6), (-845, -503.5), (-842.8, -505.3), (-841.4, -509.3), (-840.7, -510.4), (-840.2, -510), (-840.2, -500.5), (-846, -500.5)]),
    # ... and the stair along the museum, from the forecourt
    dict(name='plateforme-10-escalier', lo=447.0, hi=455.5,
         poly=[(-743.6, -510.8), (-744.8, -511.9), (-746.7, -513.9), (-749, -515.9), (-752.5, -518.1), (-754.7, -520.1), (-757, -522.4), (-760.2, -523.8),
               (-763.3, -523.8), (-763.3, -517.6), (-745.9, -508.7)],
         ramp=[dict(half=4.5, pts=[(-744.5, -511, 447.15), (-762, -520.3, 455.0)])]),
    # w17: Pont Marc-Dufour and Pont Chauderon, the streets behind their abutments (walls 'dufour-*', 'chauderon-*'). The bare
    # earth has the bridges taken out and slopes from the street down to what lies under them, up to 7 m too low
    dict(name='pont-marc-dufour-ouest', survey25=True, lo=452.9, hi=454.2,
         poly=[(-1212.8, -558.5), (-1201.9, -563.1), (-1195.9, -548.9), (-1194.1, -548.9), (-1194.6, -547.4), (-1194.1, -545.8), (-1193.4, -543.5), (-1206, -541)]),
    dict(name='pont-marc-dufour-est', survey25=True, lo=456.2, hi=457.8,
         poly=[(-1162.2, -580.1), (-1151.1, -584.8), (-1145.1, -570.6), (-1156.2, -565.9)]),
    dict(name='pont-chauderon-nord', survey25=True, lo=490.6, hi=492.6,
         poly=[(-730.6, -1004.6), (-731.4, -1002.9), (-732.1, -1001.6), (-732.6, -1000.7), (-733.4, -999.6), (-734.2, -998.3), (-733.1, -996.4),
               (-716.1, -988.0), (-714.2, -988.5), (-712.3, -990.4), (-709.5, -990.3), (-709.5, -997), (-708, -1008), (-722, -1010), (-729.2, -1008)],
         flat=[dict(y=490.85, poly=[(-713.06, -994.3), (-716.16, -988.0), (-732.9, -996.3), (-729.8, -1002.6)])]),     # inside the deck's slab
    # w17: the Vuachère, open from the Quai d'Ouchy to the lake (wall 'vuachere'). The lake reaches up to its culvert
    dict(name='vuachere', water=True, lo=371.0, hi=371.9, flat=[dict(y=371.85, poly=[(598.8, 988.3), (602.6, 988.3), (602.4, 1003), (602.1, 1015), (602.0, 1021.5),
                                                                          (602.0, 1036), (591.9, 1036), (595.9, 1027.6), (597.5, 1021.8), (598.3, 1012.9)])],
         poly=[(598.8, 988.3), (602.6, 988.3), (602.4, 1003), (602.1, 1015), (602.0, 1021.5), (602.0, 1036), (591.9, 1036), (595.9, 1027.6),
               (597.5, 1021.8), (598.3, 1012.9)]),
    # w17: garden stairs, and the covered passage they go into (building 2325)
    dict(name='escalier-344982519', lo=417, hi=422, poly=[(-199.7, 431.8), (-206.9, 457.3), (-211.5, 456.0), (-204.3, 430.5)],
         ramp=[dict(half=2.5, pts=[(-202, 431.2, 421.5), (-203.1, 435.1, 419.6), (-204.3, 439.4, 418.45), (-204.7, 440.8, 417.8), (-205.9, 445.2, 417.7),
                                   (-208, 452.4, 417.6), (-209.2, 456.7, 417.55)])]),
    # w19: stairs between walls, up to 5 m too low or too high: riders met a ledge at their foot or their top
    # (the Rue du Tunnel's yard has the stair up its north side 10 m over its floor, three metres beside it: both flights and the yard)
    strip('escalier-1529754399', 1.5, [(-1233.1, -385.4, 427.9), (-1232.7, -387.4, 428.9), (-1232.3, -389.3, 430.1), (-1231.9, -391.3, 431.0),
                                       (-1231.5, -393.2, 431.8), (-1231.0, -395.4, 433.0), (-1229.0, -395.1, 433.2), (-1227.3, -394.8, 433.3)]),
    strip('escalier-126785736', 1.6, [(187.6, -1241.9, 520.7), (188.2, -1241.3, 520.9), (188.4, -1240.5, 520.9), (188.0, -1239.8, 520.9), (187.3, -1239.5, 520.9),
                                      (186.5, -1239.6, 521.2), (184.7, -1240.4, 522.3), (182.1, -1242.2, 523.9), (180.0, -1245.2, 524.8), (178.3, -1247.9, 526.5),
                                      (177.2, -1249.6, 526.8), (175.6, -1252.2, 529.0), (173.5, -1252.5, 529.5)]),
    strip('escalier-1085770827', 1.4, [(187.0, -1242.2, 520.4), (186.2, -1242.7, 519.9), (185.2, -1243.3, 519.1), (183.7, -1245.7, 517.6), (182.7, -1247.4, 516.4),
                                       (182.4, -1249.4, 516.2), (182.2, -1251.4, 516.1)]),
    strip('cour-650010741', 1.6, [(182.2, -1251.0, 516.1), (190.2, -1251.2, 516.2), (195.9, -1249.6, 516.4), (208.3, -1245.5, 516.5)]),
    strip('escalier-338117867', 1.5, [(19.9, -412.8, 475.0), (17.1, -410.2, 475.0), (16.2, -410.4, 474.6), (13.2, -411.3, 473.0), (11.3, -411.8, 472.1), (9.4, -412.4, 471.0),
                                      (8.4, -412.7, 470.5)]),
    strip('escalier-1266301424', 1.5, [(-1116.8, -600.5, 459.8), (-1118.0, -603.5, 459.8), (-1116.7, -604.2, 459.9), (-1113.0, -605.8, 462.0), (-1109.3, -607.3, 463.7),
                                       (-1107.5, -608.1, 464.2), (-1103.8, -609.7, 466.3), (-1102.2, -610.4, 466.4)]),
    strip('escalier-329763644', 1.4, [(164.6, -535.4, 496.5), (162.6, -535.8, 497.0), (158.7, -536.7, 498.2), (157.7, -536.9, 498.4), (154.3, -537.6, 499.7)]),
    strip('escalier-1223205794', 1.3, [(1064.2, -184.3, 486.6), (1066.2, -184.0, 487.4), (1068.2, -183.8, 488.5), (1070.2, -183.5, 489.0), (1072.1, -183.3, 490.1),
                                       (1074.1, -183.0, 491.0), (1074.6, -184.6, 491.2), (1074.7, -186.6, 492.4), (1074.7, -187.5, 492.8)]),
    # paths between walls, up to 1 m too high or too low where a wall stands beside them
    strip('sentier-921511858', 1.4, [(-1206.7, -650.4, 468.3), (-1203.2, -647.6, 468.2), (-1200.1, -645.0, 468.2), (-1195.5, -641.2, 468.3), (-1191.8, -638.2, 468.3)]),
    strip('passerelle-46829069', 2.5, [(659.3, -911.0, 548.0), (660.5, -921.3, 548.2), (651.6, -922.2, 549.0)]),     # the survey took the footbridge for a bank
    # the passage under the station's tracks is level; its stairs up to the platform are short: they start in its last metres
    strip('escalier-637107274', 2.0, [(-311.2, -221.6, 439.4), (-309.4, -226.4, 442.6), (-308.0, -232.2, 447.0)]),
    # w18: rebuilt since the survey was flown (surface.py)
    *(dict(name=r['name'], lo=0, hi=9999, poly=r['poly'], ramp=[dict(half=20, pts=r['line'])]) for r in REBUILT),
    # Chauderon, the bus platform under the long roof: a cut in the survey down to the subway, level today (surface.py REBUILT has the same)
    # the rockery at the garden path off the Avenue Auguste-Verdeil: the bank under its stones and shrubs (laser 2025: 536.8 beside the path, 539 three metres on)
    dict(name='verdeil', lo=535, hi=540.5, poly=[(1083.9, -412.1), (1088.2, -412.1), (1088.2, -406.2), (1086.2, -406.2), (1084.2, -408.4)]),
    # Hôtel Alpha-Palmiers (w20): the house is dug into the hill, the bare earth ran on through it as if it were not there and came out of its roofs. One pit down to the lowest
    # floor inside the line `palmiers-rand` of walls/yards.json: the garden (laser 2025: 464.6, its northern part 465.7), the light wells, the yards; the model has their floors
    dict(name='palmiers', lo=0, hi=9999,
         poly=PALMIERS,
         flat=[dict(y=464.6, poly=PALMIERS), dict(y=465.7, poly=[(-312.2, -512.5), (-286.5, -512.5), (-286.5, -503.5), (-312.2, -503.5)]),
               dict(y=465.3, poly=[(-276, -501.4), (-272, -501.4), (-272, -491), (-276, -491)]), dict(y=466.7, poly=[(-272, -501.4), (-270, -501.4), (-270, -491), (-272, -491)]),
               dict(y=468.3, poly=[(-270, -501.4), (-266.2, -501.4), (-266.2, -491), (-270, -491)])]),
    # ... and the yard of the school beside it goes on under the roof of its covered walk, to the wall of the garden
    dict(name='palmiers-ecole', lo=0, hi=9999, poly=[(-352.3, -490.5), (-349.8, -489.7), (-344.6, -488.1), (-341.5, -487.1), (-335.3, -485.2), (-333.5, -491.8), (-345, -492.4), (-351.8, -493.1)],
         flat=[dict(y=470.2, poly=[(-353, -494), (-342, -494), (-342, -484), (-353, -484)]), dict(y=470.36, poly=[(-342, -494), (-333, -494), (-333, -484), (-342, -484)])]),
    dict(name='chauderon-bus', lo=493.0, hi=493.95, poly=[(-581, -1028.5), (-553, -1028.5), (-553, -1039.5), (-581, -1039.5)]),
]


def membrane(val, fixed, free, rim):
    """`val` with a smooth membrane over the cells `free`, held by the cells `fixed` and `rim`."""
    idx = -np.ones(val.shape, int)
    idx[free] = np.arange(free.sum())
    r, c, v, b, d = [], [], [], np.zeros(free.sum()), np.zeros(free.sum())
    known = fixed | rim
    J, I = np.nonzero(free)
    for dj, di in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        Jn, In = J + dj, I + di
        k = idx[J, I]
        kn = known[Jn, In]
        b[k[kn]] += val[Jn[kn], In[kn]]; d[k[kn]] += 1
        fr = free[Jn, In]
        r += k[fr].tolist(); c += idx[Jn[fr], In[fr]].tolist(); v += [-1.0] * int(fr.sum()); d[k[fr]] += 1
    new = val.copy()
    if len(d):
        # (a cell with nothing around it that holds it keeps its height)
        alone = d == 0
        d[alone], b[alone] = 1, val[J[alone], I[alone]]
        A = sparse.csr_matrix((v + d.tolist(), (r + list(range(len(d))), c + list(range(len(d))))), shape=(len(d), len(d)))
        new[free] = spsolve(A, b)
    return new


def apply(H, meta, log=print):
    """Return a corrected copy of the raw heights H (m, [rows, cols])."""
    H = shafts.lay(laser25.lay(ground25.lay(H, meta), meta), meta)      # (what the laser of 2025 shows; the fixes below come on top)
    x0, z0, res = meta['x0'], meta['z0'], meta['res']
    rows, cols = H.shape
    for f in FIXES:
        pg = Polygon(f['poly'])
        bx = pg.bounds
        i0, i1 = int((bx[0] - x0) // res) - 2, int((bx[2] - x0) // res) + 3
        j0, j1 = int((bx[1] - z0) // res) - 2, int((bx[3] - z0) // res) + 3
        i0, j0, i1, j1 = max(i0, 0), max(j0, 0), min(i1, cols - 1), min(j1, rows - 1)
        X, Z = np.meshgrid(x0 + res * np.arange(i0, i1 + 1), z0 + res * np.arange(j0, j1 + 1))
        sub = H[j0:j1 + 1, i0:i1 + 1]
        inn = shapely.contains_xy(pg, X, Z)
        fixed = np.zeros_like(inn)
        val = sub.copy()
        for q in f.get('flat', []):
            m = shapely.contains_xy(Polygon(q['poly']), X, Z) & inn
            val[m], fixed[m] = q['y'], True
        for q in f.get('ramp', []):
            line = LineString([a[:2] for a in q['pts']])
            P, at = shapely.points(X, Z), [line.project(shapely.Point(a[:2])) for a in q['pts']]
            m = inn & ~fixed & (shapely.distance(line, P) <= q['half'])
            val[m], fixed[m] = np.interp(shapely.line_locate_point(line, P[m]), at, [a[2] for a in q['pts']]), True
        if f.get('survey25'):
            J, I = np.nonzero(inn & ~fixed)
            o = np.arange(-1.0, 1.01, 0.5)
            v = surface((X[J, I][:, None] + np.tile(o, 5)), (Z[J, I][:, None] + np.repeat(o, 5)))
            mid = np.median(v, axis=1)
            ok = (np.ptp(v, axis=1) < EVEN) & (mid >= f['lo']) & (mid <= f['hi'])   # (NaN, no tile: not open)
            val[J[ok], I[ok]], fixed[J[ok], I[ok]] = mid[ok], True
        rim = ndimage.binary_dilation(inn, structure=np.ones((3, 3), bool)) & ~inn & (sub >= f['lo']) & (sub <= f['hi'])
        new = membrane(val, fixed, inn & ~fixed, rim)
        log(f"survey fix {f['name']}: {int(inn.sum())} vertices, change {float((new - sub)[inn].min()):+.1f} to "
            f"{float((new - sub)[inn].max()):+.1f} m, now {float(new[inn].min()):.1f}-{float(new[inn].max()):.1f} m")
        H[j0:j1 + 1, i0:i1 + 1] = new
    H[:] = laser25.lay(H, meta, tops.FILE)      # (gardens on garages, and the courts below a square, were looked at one by one: they come on top)
    joints.lay(H, meta, log)      # and the streets in front of the bridges
    return H
