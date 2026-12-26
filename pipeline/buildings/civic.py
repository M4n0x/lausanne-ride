"""Which houses show a public front instead of a block of flats (w19).

A school, a hotel, a bank or a hospital of before 1946 got the dress of its age alone: the old ones a row of narrow houses, each in its
own pink or ochre, with green shutters, the later ones the shutters and plaster of flats. Only Belle Époque houses of more than 450 m2
that stand alone had stone. Now the federal register's class of use decides, for the whole house or, in a merged block, for the front
nearest to its entry: pale stone (plaster between the wars), no shutters, no balconies, no colour of its own per three windows. A house look
measured by hand (HOUSE_LOOKS) goes first. Test: test/buildings-public.test.js, on the built data.

**Schools (report 102).** A house the map calls a school shows its class rooms: high storeys, rows of large windows (before the war in threes), no
shutters, no balconies, no doors of flats but one wide entrance on the front towards its street, and its name over it (pipeline/signs/build.py). The
register has a third of them as something else or not at all, so the map decides. Gymnasiums, halls and the old houses of the Cité keep their own look.
"""
import re

SCHOOL = ('school', 'kindergarten', 'college')
NO_CLASSES = re.compile(r'sport|gym\b|aula|jardinier|mercerie', re.I)     # halls, a cottage, a hospital of 1765
ENTRANCE = {'Collège de Villamont': (337.5, -520.6)}     # where the laser shows the steps before the door: (x, z); the others by rule (build.py)
PART = re.compile(r"^(b[âa]timent|annexe|maison|pavillon|[A-Z]\d)|building", re.I)      # the name of a part: the school's own is that of its ground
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


def schools(osm):
    """[{poly, name, street}]: the school houses of the map. `osm`: [(tags, polygon)] of its houses and grounds, name only on the largest house of a school"""
    kind = lambda t: t.get('building') in SCHOOL or t.get('building') and t.get('amenity') in SCHOOL
    grounds = [(t['name'], p) for t, p in osm if t.get('amenity') in SCHOOL and t.get('name') and not t.get('building')]
    out, best = [], {}
    for t, p in osm:
        if not kind(t) or NO_CLASSES.search(t.get('name', '')) or p.is_empty:
            continue
        own = t.get('name') if t.get('name') and not PART.search(t['name']) else None
        name = own or next((n for n, g in grounds if g.contains(p.representative_point())), None)
        out.append(dict(poly=p, name=name, street=t.get('addr:street')))
        if name and p.area > (best[name]['poly'].area if name in best else 0):
            best[name] = out[-1]
    for q in out:
        if q['name'] and best[q['name']] is not q:
            q['name'] = None
    return out


def school_of(fp, tree, houses):
    """The school this house is: more than half of it"""
    return max((houses[i] for i in tree.query(fp, predicate='intersects') if fp.intersection(houses[i]['poly']).area > 0.5 * fp.area),
               key=lambda q: fp.intersection(q['poly']).area, default=None)
