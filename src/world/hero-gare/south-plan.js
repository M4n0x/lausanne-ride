// The front of the station towards platform 1 in numbers (w30). Node-safe: south.js draws it, quay-plan.js and the tests read it. Station axes: u to the east, v to the south, y above sea level.
// Measured in photos of 2006, November 2015, November 2017, 28 February 2020 and March 2022 (Wikimedia Commons, for comparison only), whose cameras are solved on gutters and dormers of the laser
// survey of 2025: ± 0.3 m along the wall, ± 0.1 m in height. What no photo shows is said where it stands. The wall lies in one plane (WALLS.wing.s), only the great hall's 0.27 m behind it.

/** Under the roof of the platform a green girder runs along the wall; its lower edge is the head of every opening. ROOF: where the wall comes out over that roof. */
export const HEAD = 450.86, ROOF = 452.3;

// ---- over the roof of the platform ----------------------------------------------------------------------------------------
/** Fields of the wall up to the eaves of the wing [from, to, what], between the pavilions of the west, the hall and the big window of the eastern one: ashlar; white render; 'bay' = stone from the roof to the eaves, windows in two rows; 'wing' = a course of stone on a white wall, pairs of windows in stone between white panels over it. */
export const FIELDS = [
  [-0.14, 1, 'ashlar'], [1, 1.9, 'render'], [1.9, 4.85, 'bay'], [4.85, 5.95, 'render'],
  [17.65, 18.5, 'render'], [18.5, 28.1, 'bay'], [28.1, 28.95, 'render'],
  [40.95, 43.05, 'render'], [43.05, 45.95, 'bay'], [45.95, 48, 'render'], [48, 91.05, 'wing'],
  [123, 179.6, 'wing'], [191.9, 213.75, 'wing'], [213.75, 214.7, 'ashlar'],
];
/** Pairs of windows of the main floor: middles; each window so far from it, half as wide as. They stand between the dormers (station-plan.js), not under them. The two at 177.14 and 194.2 are in the white bays of pavilion c. */
export const PAIRS = [3.35, 20.1, 23.5, 26.85, 44.5, 49.3, 53.05, 59.05, 62.95, 68.25, 72.2, 77.35, 81.25, 86.1, 89.6, 127.5, 131.75, 135.9, 140, 144.1, 149, 153.8, 158, 162.15, 167, 171.85, 177.14, 194.2, 201.46, 206.2, 210.75];
export const PAIR = { off: 0.75, half: 0.46, y: [456.42, 457.87], frame: 1.5 };
/** Stone bays and pavilions: low windows of brown wood over the roof, a panel with three grooves, a sill, the window of the main floor; the pavilions have a third row under their eaves. */
export const BAY = { low: [452.36, 454.42], panel: [454.62, 456.08], sill: [456.13, 456.3], high: [456.3, 458.05], top: [459.5, 460.8], deep: 0.37 };
export const FIVE = { step: 1.55, half: 0.45 };
/** Low windows in the white wall. West: one wide window of so many lights over every recess of the ground floor. East: two over every opening. */
export const WIDE = [[48, 55.2, 7], [57.8, 64.3, 6], [66.9, 73.5, 6], [76.1, 82.7, 6], [85.3, 90.8, 5]];
export const TWO = { off: [0.28, 1.44], y: [452.36, 454.13] };
/** Pavilion c: one big window of dark steel between two pilasters; in its white side bays a small window over the eaves of the wing, which run on before it and end round. */
export const BIG = { glass: [180.15, 191.3], deep: 0.45, y: [452.3, 459.86], head: 460.64, pilasters: [[179.6, 180.15], [191.3, 191.9]], small: [177.62, 178.42, 459.41, 460.35], eaves: [177.5, 193.5] };
/** The raised wall of the eastern end: windows [from, to]; its white boxes for the blinds, its gutter. */
export const ATTIC = { u: [195.2, 213], v: 21.92, y: [459.2, 461.02], windows: [[195.55, 196.96], [197.82, 198.38], [200.23, 201.15], [201.59, 202.52], [204.81, 205.73], [206.11, 207.05], [209.36, 210.28], [210.68, 211.6]], light: [459.78, 460.5], box: 460.78 };
/** Rain pipes down to the roof of the platform (the hall has two of its own); where no strut of that roof is seen: before the big window. */
export const PIPES = [5.6, 17.5, 28.5, 41.4, 56.7, 75, 90.75, 123.3, 142.1, 151.6, 158.05, 173.75, 179.45, 192.1, 197.4, 213.9], HALL_PIPES = [91.55, 122.5], NO_STRUT = [180, 192];

// ---- the ground floor --------------------------------------------------------------------------------------------------------
/** What opens in the wall [from, to, kind, sill, head]: 'door' two leaves of brown wood with small panes under a fixed light; 'steel' three lights of dark steel over a sill; 'sash' a narrow window of wood; 'shop' a recess with glass
 *  in dark frames; 'blind' closed, a poster hangs there; 'recess' a deeper one with a plain back wall, where the machines stand (one-plan.js; photo of 2020); 'porch' the recess of pavilion a with its wooden porch; 'open' a way in. Seen: everything west of the hall but the glass at 29.6 and 76.1, the doors 147.3 and from
 *  175 on, window 193.6. The others stand under the windows of the main floor as those do; their kinds alternate. In the great hall the ways out are measured, its windows not. */
export const OPENINGS = [
  [1.98, 2.9, 'sash', 448.88, 450.56], [6.4, 17.05, 'porch'], [18.9, 19.85, 'sash', 449, 450.6], [20.35, 21.3, 'sash', 449, 450.6], [22.4, 24.3, 'door'], [25.7, 26.65, 'sash', 449, 450.6], [27.15, 28.1, 'sash', 449, 450.6],
  [29.6, 40.05, 'shop'], [43.1, 45.99, 'shop'], [48, 55.2, 'open'], [57.8, 64.3, 'shop'], [66.9, 73.5, 'recess'], [76.1, 82.7, 'shop'], [85.3, 90.8, 'open'],
  [94, 96.6, 'steel'], [100.15, 102.65, 'open'], [105.7, 108.3, 'steel'], [111.45, 113.95, 'open'], [117.4, 120, 'steel'],
  [126.25, 128.75, 'door'], [130.5, 133, 'steel'], [134.65, 137.15, 'door'], [138.75, 141.25, 'steel'], [142.85, 145.35, 'steel'], [147.25, 149.75, 'door'], [152.55, 155.05, 'steel'], [156.75, 159.25, 'blind'], [160.9, 163.4, 'steel'], [165.75, 168.25, 'steel'], [170.6, 173.1, 'blind'],
  [175, 177.5, 'door'], [180.15, 191.45, 'open'], [193.6, 196.15, 'steel'], [200.25, 202.9, 'door'], [204.9, 207.45, 'door'], [209.5, 212, 'door'],
];
/** How deep they are; the doors of the great hall are lined by the hall itself (hall-plan.js DOOR). */
export const DEEP = 0.67, RECESS = 1.31;
/** The porch of pavilion a: ochre wood, glazed on three sides, its front in the plane of the wall. */
export const PORCH = { u: [10.3, 13.3], top: 450.55, base: 448.66 };
/** Iron funnels in which the rain pipes end under the roof; the pipe goes on behind a flush plate of grey sheet. */
export const FUNNELS = [4.6, 17.5, 28.85, 47.64, 56.54, 74.8, 91.55, 122.5, 142.05, 151.6, 173.55, 179.65, 192, 197.67, 213.9];
/** Posters on the piers: middle, picture; one size, a slim frame of metal. Long boards that stand out from the wall [from, to, y from, to, picture], one of them before a closed opening; a big poster fills the other one (photo of 2022).
 *  None at 164 to 169, where the lockers stand. */
export const POSTERS = { w: 1.28, y: [448.93, 450.63], at: [[65.6, 'lake'], [74.8, 'alps'], [129.6, 'alps'], [133.8, 'map'], [146.3, 'lake'], [178.45, 'lake'], [192.95, 'map'], [203.8, 'alps'], [208.55, 'lake']], boards: [[149.5, 152.35, 448.96, 450.28, 'netmap'], [156.3, 159.15, 448.96, 450.28, 'poster'], [196.9, 199.85, 448.96, 450.4, 'alps']], big: [2.4, 448.25, 450.84, 'lake'] };
