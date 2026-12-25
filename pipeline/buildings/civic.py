"""Which houses show a public front instead of a block of flats (w19).

A school, a hotel, a bank or a hospital of before 1946 got the dress of its age alone: the old ones a row of narrow houses, each in its
own pink or ochre, with green shutters, the later ones the shutters and plaster of flats. Only Belle Époque houses of more than 450 m2
that stand alone had stone. Now the federal register's class of use decides, for the whole house or, in a merged block, for the front
nearest to its entry: pale stone (plaster between the wars), no shutters, no balconies, no colour of its own per three windows. A house look
measured by hand (HOUSE_LOOKS) goes first. Test: test/buildings-public.test.js, on the built data.
"""
ERA_OLD, ERA_BELLE, ERA_INTER, ERA_POST, ERA_MOD = 1, 2, 3, 4, 5
HOTEL = (1211, 1212)
HOUSES = HOTEL + (1261, 1262, 1263, 1264, 1265)    # hotels, theatres, museums, schools, hospitals, sports halls
TRADE = (1220, 1230, 1241)                         # offices, shops, stations: only the big ones; the small ones are town houses
HOUSE_AREA, TRADE_AREA = 300.0, 450.0              # m2 of the register: below, a villa or a town house in another use
GOTHIC = ("Château d'Ouchy",)                      # the one château of the map with pointed windows; the others are manor houses


def public_front(gklas, era, area):
    """True: a public front, without shutters or the balconies of flats."""
    if gklas in HOUSES:
        return era in (ERA_OLD, ERA_BELLE, ERA_INTER) and area >= HOUSE_AREA
    return gklas in TRADE and era in (ERA_BELLE, ERA_INTER) and area >= TRADE_AREA


def no_flats(gklas, era, area):
    """True: an office, a shop or a school of after 1946, without the balconies of flats (Tour Edipresse). Hotels and homes have some."""
    return gklas in TRADE + (1261, 1262, 1263, 1265) and era in (ERA_POST, ERA_MOD) and area >= HOUSE_AREA


def manor(name):
    """A château that is a country house: rows of plain windows, not the pointed ones."""
    return 'Château' in (name or '') and 'Saint-Maire' not in name and not any(g in name for g in GOTHIC)
