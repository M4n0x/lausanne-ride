"""Parks along the Avenue du Théâtre (w19): what build_roads.py takes from here."""

# Mapped as place=square, but a garden with lawns, beds and paths of its own: the measured ground cover draws it, not one plane of slabs.
# (Promenade Lucienne-Schnegg, 70 % of it lawn, beds, gravel and earth in the photo of 2023)
GARDENS = {1329898188}

# The gravel path along the low wall, mapped 0.9 to 1.5 m too close to it: its middle on the photo (build_roads.RESHAPE)
RESHAPE = {329763633: [(3366906531, None, 187.8, -488.2), (3366906534, None, 183.3, -489.0), (3366906553, None, 177.0, -492.5), (3366906566, None, 173.6, -495.8),
                       (3366906573, None, 169.7, -497.9), (3366907694, None, 163.7, -500.4), (3366907711, None, 160.3, -502.1)]}
