"""South of the Flon, read from the laser of 2025 (w19). The low side is on the right.

The Avenue Jean-Jacques-Mercier over its shops (report 77): the street's edge as the laser has it, on one line over 140 m. The wall came from three sources,
stood up to 0.8 m out over the roofs and had a hole of 12 m where the roof lies only 0.7 m under the street: the ground went down through the
roof there. Its foot is the floor of the shops, hidden by them. No parapet: the laser has not one point over the edge, so a railing.

The car park on the roof of the Parking Saint-François (Rue du Grand-Chêne, w19, report 76).

The surveys have its deck as ground, level with the street, and it is ridden on like one. But no wall stood round it: to the north and west the 2 m
grid fell from the deck to the roof of the station below as a slope, a plateau with ragged edges and grass hanging down from it. Lines and
levels are read from the laser of 2025: parapets north and east, the ledge before the north one, and the edges of the deck along the two ramps
that lead into the storeys below.

The slope between the Avenue Jules-Gonin and the Avenue Jean-Jacques-Mercier (report 95), laser of 2025 and free street photos. One wall, 2.7 m high in the west
and 1.3 m in the east, along the lower pavement (`gonin-bas`), a planted bank over it with the path of setts across, and over the bank the pavement: it has a
wall only in the west, beside the ramp of the car park (`gonin-haut`, `gonin-rampe`). What the rules had found up there were pieces of bank (`BANK`: no wall
there), one with a railing of 4 m. The edge of the pavement has its fences and hedge from end to end: pipeline/props/edges.json."""

DECK = 497.35
# (the deck and its ledge end up to 2 m short of their measured west corner: the map has the footbridge beside them that much too far east)
# name: (points (x, z), foot, top): parapet 1 m high on the top
DROPS = {
    'stfrancois-parking-n': ([(-253.6, -673.3), (-268.4, -676.45), (-280.7, -679.1)], 496.2, DECK),
    'stfrancois-parking-o': ([(-280.7, -679.1), (-282.4, -674.5), (-283.6, -671.0), (-284.5, -664.0), (-283.6, -662.8)], (479.8, 483.9, 485.8, 485.8, 485.8), DECK),
}
# no parapet: the ledge over the station's roof, the edges along the ramps (west, then east with the front over the way in)
SPOTS = {
    'mercier': ([(-423.5, -723.6), (-428.2, -724.6), (-433.6, -726.2), (-447.0, -730.05), (-470.0, -737.1), (-490.0, -743.3), (-522.0, -753.5), (-544.0, -760.4), (-559.7, -765.1), (-565.8, -765.35)],
                479.4, (483.2, 483.45, 483.75, 484.5, 485.65, 486.7, 488.45, 489.5, 490.25, 490.35)),
    'stfrancois-parking-rebord': ([(-253.2, -675.75), (-268.0, -679.0), (-279.9, -681.6), (-280.7, -679.1)], (485.2, 485.2, 484.5, 483.5), 496.2),
    'stfrancois-rampe-o': ([(-283.6, -662.8), (-283.6, -660.5), (-285.5, -654.2), (-287.9, -647.4)], (494.3, 494.35, 495.3, 496.2), (DECK, 497.3, 497.1, 496.85)),
    'stfrancois-rampe-e': ([(-261.7, -639.5), (-261.5, -644.5), (-261.1, -651.5), (-260.9, -655.6), (-257.3, -655.95)],
                           (496.45, 495.9, 494.9, 494.4, 494.4), (497.05, 497.2, 497.25, 497.3, 497.3)),
    'gonin-bas': ([(-397.5, -705.72), (-400.3, -706.0), (-403.3, -706.4), (-407.2, -707.1), (-411.15, -707.85), (-415.15, -708.4), (-418.85, -709.3), (-424.85, -710.45),
                   (-430.8, -711.75), (-436.55, -713.35), (-442.4, -714.85), (-446.3, -715.8), (-450.6, -717.25), (-454.3, -716.55), (-458.3, -715.8), (-462.7, -714.8), (-463.35, -713.55)],
                  (481.95, 482.05, 482.15, 482.35, 482.55, 482.75, 482.95, 483.2, 483.45, 483.8, 484.15, 484.4, 484.65, 484.85, 485.1, 485.35, 485.4),
                  (483.3, 483.45, 483.8, 484.1, 484.25, 484.75, 484.95, 485.3, 485.75, 486.2, 486.75, 487.55, 487.8, 487.85, 487.8, 487.8, 488.3)),
    'gonin-marches': ([(-394.4, -703.4), (-396.0, -703.4), (-397.5, -703.4), (-399.3, -703.45)], (481.95, 482.7, 483.5, 484.2), (485.2, 485.9, 485.9, 485.1)),     # behind the steps, up to the house
    'gonin-haut': ([(-454.7, -709.85), (-456.3, -710.4), (-457.8, -711.1), (-459.55, -711.85), (-461.3, -712.6), (-463.35, -713.55), (-465.1, -714.2), (-465.8, -714.5), (-465.75, -715.75)],
                   (491.2, 490.6, 490.2, 489.6, 489.0, 488.0, 485.4, 485.4, 485.4), (492.1, 492.1, 492.05, 492.05, 492.0, 491.95, 491.9, 491.85, 491.85)),
    'gonin-rampe': ([(-473.46, -718.3), (-474.6, -717.5), (-478.1, -718.8), (-479.85, -719.55), (-481.6, -720.3), (-483.55, -721.15), (-485.4, -721.75), (-487.2, -722.3)],
                    (485.4, 485.4, 485.4, 485.5, 487.4, 488.4, 489.2, 489.9), (491.75, 491.75, 491.7, 491.65, 491.6, 491.5, 491.45, 491.4)),
    'stfrancois-parapet-e': ([(-257.45, -656.4), (-256.6, -660.45), (-256.0, -663.5), (-254.6, -670.4), (-253.95, -673.5)], 497.25, 498.35),
}
RAIL = {'mercier', 'stfrancois-rampe-o', 'stfrancois-rampe-e'}
FREE = {'stfrancois-parapet-e'}         # stands on the deck and holds up none: the step itself is the front below (flon-metro-haut)
NAMES = {n for n in (*DROPS, *SPOTS) if not n.startswith('gonin')}     # (plain concrete)
BANK = [(-453.0, -713.0), (-448.0, -709.5), (-440.0, -706.3), (-433.0, -703.5), (-425.0, -702.0), (-410.0, -703.0), (-400.5, -702.5)]      # the bank over `gonin-bas`


def join(spots, drops, exact, fine, levels):
    """Adds these walls to the lists of build.py."""
    for table, mine in ((spots, SPOTS), (drops, DROPS)):
        for name, (line, foot, top) in mine.items():
            table.append((name, line))
            levels[name] = (foot, top)
            exact.add(name)
            fine.add(name)
