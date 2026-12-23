# Builds open.json and README.md from the judgments below; fails unless every finding is counted exactly once.
import json, pathlib
H = pathlib.Path(__file__).parent; ROOT = H.parents[2]
d = json.load(open(ROOT / 'reports/visual-qa/w13/by-owner.json'))
F = {i['id']: i for v in d.values() for i in v}
Z = dict(o='oldtown', f='flon', g='gare', s='slopes', y='ouchy', t='stfrancois')
ids = lambda s: [f"{Z[w[0]]}-w13-{w[1:]}" for w in s.split()]
P = lambda i: dict(zip('x z heading'.split(), (F[ids(i)[0]][k] for k in ('x', 'z', 'heading'))))
XY = lambda x, z, h: dict(x=x, z=z, heading=h)

FIXED = ids('s10 f01 t01 t15 y12 f19 s19 o27 t16 s02 o11 f15 g01 t02 g21 f20 o26 s21 g26 s29 g09 f12 o15 t26 g03 o16 o20 y01 g16 y15 s03')
NOREPRO = ids('s26 o23 o06 g06 s25 t21 g24 o25 y33 g27 o29')

# cause, owner files, ids, severity, places [(label, place)], fix, risk, why
C = [
 ('Terrain mesh pokes through the road ribbon (pale, green or cobble patches on the asphalt)',
  ['src/world/roads/build.js', 'src/world/roads/index.js', 'pipeline/terrain/condition_corridors.py', 'src/world/metro/structures.js'],
  'f06 o04 f27 y28 g19 f03 t11', 'high', [('Rue du Petit-Chêne', P('f06')), ('Rue Pierre-Viret (new)', XY(51.3, -849.7, 2.229))],
  'Split ribbon triangles on the 2 m terrain grid lines and use max(ribbon, terrain) at the new points, or lower terrain vertices under carriageways after the bake. Add a test on the area more than 4 cm below the terrain. At Rue de Genève, drop the 2.9 m tram slab (structures.js:498) where the rails run in a street.',
  'Medium: more triangles (budget 680k) or a terrain bake; riding height must stay equal to the drawn surface.',
  'Confirmed by ray probe at Petit-Chêne, Charmettes, Grand-Pont, Riponne, Viret, Bessières and Jurigoz: the terrain lies in front of the ribbon exactly inside the patch. City-wide, 8,460 m² of asphalt is more than 4 cm under the terrain and 1,610 m² more than 8 cm, in 233 cells of 15 m. Place de l\'Europe and Rôtillon were not confirmed by probe.'),
 ('Retaining walls: saw-tooth ground, wedges, unwalled cliffs, double or slit parapets',
  ['src/world/walls/*', 'src/world/terrain/geometry.js', 'pipeline/walls/build.py'],
  'f02 f07 y05 s05 t04 t08 o14 g15 o03 y07 s01 g11 f16 y27 y18 y24 g05 o01 f04 t05', 'high', [('Place de l\'Europe', P('f02')), ('Avenue d\'Ouchy underpass', P('s01'))],
  'Left to the walls fixer. Please include the tunnel abutment wedges and Mon-Repos east, which is worse than in w13.',
  'Known to the walls fixer.', 'Known cause: the 2 m grid cannot follow a diagonal wall line.'),
 ('Tall blank plinths where the street falls along a façade',
  ['pipeline/buildings/build.py (facade_attrs, base_up, about 1564-1573)'],
  'f13 s13', 'high', [('Rue de Genève', P('f13')), ('Avenue du Rond-Point', P('s13'))],
  'Step the ground floor along the façade, or draw basement windows, garage doors or a stone band below the base when the drop exceeds about 2.5 m.',
  'Medium: full building rebuild (about 7 min) and collider restore; shop positions move with the base.',
  'With more than 1 m of fall, the ground floor starts at the highest street point and all wall below it is blank. It also shows on Petit-Chêne, Couvaloup and Avenue Mon-Repos.'),
 ('Historic buildings drawn as windowless stone blocks',
  ['pipeline/buildings/build.py (about 1512-1522 and 2206-2207)'],
  'o10 s11 y11', 'high', [('Place de la Cathédrale, Ancien Évêché', P('o10')), ('Avenue de Montchoisi', P('s11'))],
  'Keep K_STONE for churches, chapels, towers and the cathedral. Give the other oldstone buildings K_WALL_WIN with F_STONE, and let facade_details handle them.',
  'Medium: full rebuild and collider restore; check the hero and landmark buildings afterwards.',
  'Any named building with historic=* becomes oldstone, and oldstone walls use a shader kind that has no windows.'),
 ('Footways that run into buildings, parapets, water or unfenced roofs',
  ['pipeline/roads/build_roads.py (build_areas trim)', 'public/data/roads/render.json', 'reports/buildings-fix/exclude-ways.json'],
  'y10 s07 o02 f09 o22 o05 s06 y02', 'high', [('Débarcadère, way 1554168053', P('y10')), ('Passage de l\'Hôtel de Ville', P('o22'))],
  'Cut ways at the façade, drop door stubs and indoor stretches from drawing, spawning and robot routes, open passages tagged as such, add a railing to roof decks, and give way 68906789 a pontoon or drop it.',
  'Medium: changes the way graph used by people and the robot. Re-run both tests.',
  'The trim only stops the paint when the end node is more than 0.2 m inside an OSM footprint. The way itself stays rideable.'),
 ('Ground humps, pits and drops without a wall next to façades and paths',
  ['pipeline/terrain/condition_corridors.py', 'pipeline/terrain/surface_polish.py', 'public/data/buildings/roofways.json'],
  'f08 s09 g17 o19 y17 y06 s04 g10 o12 t17 t14 t06 t07', 'high', [('Ruelle du Grand-Pont', P('f08')), ('Place de la Cathédrale terrace', P('o12'))],
  'Clamp ground within 2-3 m of a façade to the street or door level, fill closed pits below path level, and add a wall where a real drop remains. Mon-Repos roof park: build the deck on building 1012 and drop its 8 m² shaft.',
  'High: full terrain bake, and it interacts with walls. Do it after the walls fixer lands.',
  'The surveyed ground is smoothed on a 2 m grid with no building or wall edge in it. The wall data has no wall near Ruelle du Grand-Pont or Métairie.'),
 ('Street surface too narrow, wrong or cut by a junction disc',
  ['pipeline/roads/build_roads.py (build_areas, motor)', 'src/world/roads/build.js (disc, about 1360-1372)'],
  't24 f22 f25 s24 f18', 'medium', [('Rue Marterey', P('t24')), ('Rue du Petit-Chêne', P('f22'))],
  'Do not subtract a cobbled street\'s own ribbon from its fill, so the setts reach the façades. Give the disc the material and wear of the widest way. Use straight setts on Pont Chauderon\'s pavements. Check the real surface of upper Petit-Chêne before changing it.',
  'Low to medium: roads data rebuild only.',
  'Rue Marterey counts as residential, so the fill is cut back 2.5 m from its own 4 m ribbon. Discs are drawn per material on top of paved ways.'),
 ('Floating roof slabs, shards and skinny building parts',
  ['pipeline/buildings/build.py (roof-wing posts about 2547-2600, floor_skirts)'],
  'f05 g02 f11 g13 o08 o09 y03 y04 t12 s18 s12 s30', 'high', [('Rue Pierre-Viret', P('o08')), ('Avenue de la Gare', P('g13'))],
  'Drop roof components that touch no wall and are small or under 0.5 m wide. Give large ones a fascia and posts to the ground. Merge parts under about 12 m² that are taller than 3 storeys into the neighbour.',
  'Medium: a size rule can remove real canopies. Review the list of dropped parts.',
  'The LOD2 roofs are taken as they are. Nothing filters detached or sliver parts.'),
 ('Overlapping or torn LOD2 building parts',
  ['pipeline/buildings/build.py'],
  't10 t09 t13 o07 g12 s14 o31 g04', 'high', [('Rue Saint-Martin', P('t09')), ('Rue Caroline', P('t10'))],
  'Remove wall faces that lie inside or on another part, and wall triangles with an edge under 0.3 m or a lean above 5°. Patch the rest by building id.',
  'Medium: faces removed wrongly leave holes. Compare open-edge counts.',
  'Neighbouring parts share coplanar walls, and some source triangles are slivers.'),
 ('Props in the way or with a broken face',
  ['pipeline/props/build.py', 'src/world/props/geometry.js:256 and :289'],
  'g07 f10 y13 f21 y30 t23 g20 o18 y35', 'high', [('Place de la Gare', P('g07')), ('Esplanade de Montbenon', P('f10'))],
  'Give untagged plaza walls seat height (about 0.45 m) instead of 1.4 m. Test fountains against ways, and benches and café tables against the full path width. Put shelters and racks on a pad. Make the pedestrian signal\'s black box thinner (z-fight). Swap the x signs of the parking meter\'s P.',
  'Low: props rebuild and a small geometry change.',
  'The stone blocks at the station are entries 41-48 of props.json "walls", all 1.4 m high. Fountains are never checked against paths, and benches only against the nearest one.'),
 ('Pale "sand" ground, bare quays and grass over paving',
  ['src/world/terrain/ground-shader.js (about 338-375)', 'src/world/water/quays.js', 'pipeline/roads/build_roads.py (areas)'],
  'y29 s15 o21 g23 y26 y19 y36 t27 f23 y37 s22', 'medium', [('Quai de la Nautique', P('y29')), ('Rue du Bugnon campus', P('o21'))],
  'Add area polygons (asphalt, slabs or gravel) for quays, campus yards and Cap de Vaudaire. Darken and texture the bright concrete class. Mask grass inside paved polygons.',
  'Low to medium: shader change affects the whole city. Check it in sun and in shade.',
  'Where there is no surface polygon, the shader falls back to the bright aerial-photo colour class.'),
 ('Doors stamped over windows',
  ['pipeline/buildings/build.py (1697-1715)', 'src/world/buildings/details.js (doorGeometry)'],
  'g08 y23 f29 s17', 'medium', [('Chemin des Magnolias', P('g08')), ('Rue du Lac', P('y23'))],
  'Put the door in the centre of a bay and blank that ground-floor window, or require a pier of at least 1.5 m. Add panels to the plain door.',
  'Low to medium: buildings rebuild; façade flags need one free bit.',
  'A 1.3 m door goes on the pier between two windows with only a bay-width check. Upper windows cut by overlapping volumes (slopes-w13-17) need the part cleanup as well.'),
 ('Cobbles and slabs climbing steep banks',
  ['pipeline/roads/build_roads.py (build_areas)'],
  'g22', 'medium', [('Avenue William-Fraisse', P('g22')), ('Below Place de la Cathédrale', P('o01'))],
  'Drop fill triangles steeper than about 25° unless they touch the way\'s own ribbon.',
  'Low: roads data rebuild. Real steep cobbled lanes keep their ribbon.',
  'The fill reaches 9-14 m from the way with no slope test. It is also part of oldtown-w13-01 and stfrancois-w13-17.'),
 ('Stairs across footpaths, hovering or misaligned',
  ['src/world/roads/build.js (fitFootways, stairs)'],
  's08 g18 y21 y08 s27 y25', 'medium', [('Parc de Milan', P('s08')), ('Chemin des Epinettes', P('g18'))],
  'Cut stair flights against footways as well as carriageways, align the end treads with the joining path, and close the underside.',
  'Medium: walkers stand on these treads (people test).',
  'fitFootways only cuts against carriageways, and treads take the highest ground across the flight.'),
 ('Trees through roofs, awnings and paths; bare hedge cores',
  ['pipeline/trees/build.mjs', 'src/world/trees/*'],
  'g14 y16 s23 y31 o24 f30 s28', 'medium', [('Avenue d\'Ouchy, Le Sémaphore', P('g14')), ('Chemin de Roseneck', P('y16'))],
  'Reject or shift trunks within 0.6 m of a roof edge, awning, lamp or path centre. Texture and darken the hedge core and hide it near the camera. Seat pit rings on the slope.',
  'Low: tree data rebuild; surveyed trees may move by up to about 1 m.',
  'Placement tests footprints, not eaves and awnings. The hedge core is a smooth plain shell. Cause taken from the pictures, code only partly read.'),
 ('Shopfronts buried, cut or blank side walls',
  ['pipeline/buildings/build.py', 'src/world/buildings/details.js'],
  'y09 y22 t20 t25 s20 y34', 'medium', [('Parc Olympique', P('y09')), ('Rue Mercerie', P('t20'))],
  'Skip shopfront bays whose base is below ground, step awnings with the slope, and add a few windows or a texture on blank side walls.',
  'Medium: same rebuild as the plinth fix, so do them together.',
  'Ground-floor bays follow one level per façade. Causes of the single fixture clips were not traced.'),
 ('Hero building leftovers',
  ['pipeline/hero-stfrancois/*', 'src/world/hero-lakeside/museum.js', 'src/world/hero-palud/rumine.js', 'pipeline/buildings/build.py (Casino)'],
  't03 y20 f17 t18 o17 o28', 'medium', [('Place Saint-François, UBS', P('t03')), ('Esplanade de Montbenon, Casino', P('f17'))],
  'Remove the floating discs and stone fin at UBS, the windowed wall in front of the Casino and the tile slivers on the church. Texture Rumine\'s left dome, and make the museum entrance glass reflect.',
  'Low: local changes.', 'Separate local model errors, not traced to a line.'),
 ('Street markings crossing kerbs, gutters and islands',
  ['pipeline/roads/markings.py (555-588)', 'src/world/roads/index.js (202-229)'],
  'y14 s16 o30 g25', 'low', [('Place du Tunnel', P('o30')), ('Rue du Liseron', P('y14'))],
  'Clip zebras to the carriageway minus islands, limit car-park zebras to the aisle, take gutters into account for ZONE 30, and draw no tar cracks on slabs.',
  'Low.', 'The ZONE 30 stencils that look upside down face oncoming traffic, which is correct. Only the overlap is real.'),
 ('Building passages and galleries without detail',
  ['pipeline/buildings/build.py', 'src/world/buildings/*'],
  'f24 t19 f14', 'low', [('Voie du Chariot', P('f24')), ('Galerie Saint-François', P('t19'))],
  'Add a ceiling light row, a wall band and shop glazing in the galleries.', 'Low.', 'The passages are plain cut-outs with one wall material.'),
 ('Print on people, walkers on banks, small rider and car model faults',
  ['src/world/people/material.js (334-344)', 'src/world/people/crowd.js', 'src/player/bike-model.js', 'src/world/traffic/models.js'],
  'o13 f26 f28 y38 y32 t22', 'medium', [('Avenue d\'Ouchy, Jordils stop', XY(*[-216.7, 21.7, 0.585])), ('Rue du Petit-Chêne', XY(-333.5, -550.1, 1.824))],
  'Limit the print to the torso and sleeves above the waist. Drop walk edges on banks steeper than about 30° across the path. Tighten the backpack strap, and smooth the car normals.',
  'Low: the print is a one-line shader condition.',
  'The print applies to every cloth region except the legs, so it covers hips, caps and backpacks.'),
]
assert len(C) <= 20
O = [i for c in C for i in ids(c[2])]
A = FIXED + NOREPRO + O
assert len(A) == len(set(A)), sorted(i for i in set(A) if A.count(i) > 1)
assert set(A) == set(F), (set(F) - set(A), set(A) - set(F))
json.dump([dict(cause=c[0], owner_files=c[1], ids=ids(c[2]), severity=c[3], places=[p for _, p in c[4]], fix=c[5], risk=c[6]) for c in C],
          open(H / 'open.json', 'w'), indent=1, ensure_ascii=False)
sev = lambda L: ' / '.join(str(sum(F[i]['severity'] == s for i in L)) for s in ('high', 'medium', 'low'))
short = lambda L: ', '.join(i.replace('-w13-', '-') for i in L)
fmt = lambda p: f"({p['x']:g}, {p['z']:g}, {p['heading']:g})"
R = [f"""# Triage of the w13 road inspection on the frozen w14 build

**{len(O)} of the {len(F)} findings are still open, {len(FIXED)} are fixed and {len(NOREPRO)} could not be reproduced.** The open ones come down to {len(C)} causes. "Open" includes findings that are partly fixed.

| Status | Findings | High / medium / low |
|---|---|---|
| Fixed | {len(FIXED)} | {sev(FIXED)} |
| Open | {len(O)} | {sev(O)} |
| Not reproducible, or not a defect | {len(NOREPRO)} | {sev(NOREPRO)} |

I compared the w13 picture and a new one from the same place for every finding (405 views, plus 4 extra), and read the code for most causes. IDs are written without `-w13-`, so `flon-06` is `flon-w13-06`. Places are (x, z, heading).

## Root causes, most noticeable first

| # | Cause | Findings | Two places | Change in | Fix | Risk |
|---|---|---|---|---|---|---|"""]
for n, c in enumerate(C, 1):
    L = ids(c[2])
    R.append(f"| {n} | **{c[0]}** ({c[3]}) | {len(L)}: {short(L)} | {'; '.join(f'{l} {fmt(p)}' for l, p in c[4])} | {', '.join('`'+f+'`' for f in c[1])} | {c[5]} | {c[6]} |")
R.append("\n### Why each one happens\n")
R += [f"{n}. {c[7]}" for n, c in enumerate(C, 1)]
R.append(open(H / 'tail.md').read() if (H / 'tail.md').exists() else '')
R.append(f"\n## Status lists\n\n- **Fixed:** {short(FIXED)}\n- **Not reproducible, or not a defect:** {short(NOREPRO)}\n")
(H / 'README.md').write_text('\n'.join(R))
print(len(FIXED), len(O), len(NOREPRO), len(C), sev(FIXED), sev(O), sev(NOREPRO))
for c in C:
    print(len(ids(c[2])), c[0][:50], [(l, F_['street'][:30]) for (l, p) in c[4] for F_ in F.values() if (F_['x'], F_['z']) == (p['x'], p['z'])][:3])
