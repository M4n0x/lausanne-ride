"""Decks of the Chauderon complex (and a stair at the Rue des Terreaux), placed by hand on the laser points of 2025 (w19), all classes: the ramp is not among the ground points.

The tower stands over an open hall on two levels: 492.9 at the street, 489.65 on the side of the yard. Between them run two escalators and a
ramp that leaves the lower floor on its southern lane, turns in the yard at 491.3 and comes back on the northern lane at the level of the
street. OpenStreetMap has the two lanes the other way round, so a rider would have had to climb 3 m inside the hall. A gallery between the
escalators leads from the ramp to the street. Same form as deck_survey.json."""
import numpy as np

UP, LOW = 492.92, 489.65
AT, WEST = np.array([-640.0, -993.9]), np.array([-0.9252, -0.3794])     # the ramp's middle rail at the tower, and its direction
NORTH = np.array([0.3794, -0.9252])


def _p(s, t, y, node=0):
    q = AT + WEST * s + NORTH * t
    return [round(float(q[0]), 2), round(float(q[1]), 2), y, node]


DECKS = {
    1492555158: dict(width=1.5, parapet='stone', why='ramp in the yard, from the hall up to the street', pts=[
        _p(-.6, -.95, LOW, 13677292220), _p(1.5, -.95, 489.7), _p(5, -.95, 490.1), _p(9, -.95, 490.55), _p(13.6, -.95, 491.25), _p(14.9, -.7, 491.32),
        _p(14.9, 1.1, 491.32), _p(13.6, 1.35, 491.38), _p(9, 1.35, 491.9), _p(5, 1.35, 492.45), _p(1.5, 1.35, UP), _p(-.6, 1.35, UP, 13677292221)]),
    1492555159: dict(width=2.0, split=2, why='gallery between the escalators, from the ramp to the street', pts=[
        _p(-.6, 1.35, UP, 13677292221), [-631.8, -989.4, UP, 5337105384], [-626.25, -1003.3, UP, 13677292213]]),
    552854773: dict(width=1.4, why='western escalator', pts=[[-632.2, -1005.9, UP, 13677292219], [-632.55, -1004.97, UP, 0], [-635.9, -996.4, LOW, 13677292215]]),
    1492555153: dict(width=1.4, why='eastern escalator', pts=[[-626.3, -992.9, LOW, 13677292218], [-623.05, -1001.57, UP, 0], [-622.7, -1002.5, UP, 13677292214]]),
    # Rue des Terreaux: mapped 1 to 3 m beside its flight, through the wall of the yard
    33819707: dict(width=1.9, why='stair from the ramp up to the pavement', pts=[[-534.3, -975.55, 490.5, 277945164], [-529.3, -975.3, 492.85, 603075695]]),
    # Rue des Côtes-de-Montbenon, by the crossing: a flight of its own, from the terrace (482.9) over the pavement (479.4), which runs on under it. Laid on the
    # ground it had raised that to 481.2, a heap across the pavement
    1333223176: dict(width=2.2, why='upper steps, down to the landing', pts=[[-420.4, -722.8, 482.95, 12334656176], [-419.1, -723.4, 482.35, 12334656177]]),
    1333223175: dict(width=2.0, why='landing', pts=[[-419.1, -723.4, 482.35, 12334656177], [-419.2, -724.9, 482.35, 12334656178], [-416.9, -725.5, 482.35, 12334656179]]),
    1333223177: dict(width=2.2, why='flight down to the pavement', pts=[[-416.9, -725.5, 482.35, 12334656179], [-412.4, -723.5, 479.5, 12334656180]]),
}
for _d in DECKS.values():
    _d.update(ends=['', ''], src='hand')
DROP = {1492555154}      # goes on down to the subway under the street-level floor, which stays closed
