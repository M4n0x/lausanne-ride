# Logos (Wave 14)

**228 of 247 branded shops now show their real logo**, on the fascia colour the chain uses, with matching blade
signs and window vinyl for some. 19 still have a text sign. Signs drawn by the game: no extra draw call.

Burger King's "before" frame is hidden by a bus. Strips (before | after | real photo where the repo has one): [bata](compare/bata.jpg), [bcv](compare/bcv.jpg), [burger-king](compare/burger-king.jpg), [c-a-2](compare/c-a-2.jpg), [c-a](compare/c-a.jpg), [coop-4](compare/coop-4.jpg), [coop](compare/coop.jpg), [denner](compare/denner.jpg), [f-bluetomato](compare/f-bluetomato.jpg), [f-grandpont](compare/f-grandpont.jpg), [f-liondor](compare/f-liondor.jpg), [f-pesi](compare/f-pesi.jpg), [f-swarovski](compare/f-swarovski.jpg), [fielmann](compare/fielmann.jpg), [five-guys](compare/five-guys.jpg), [foot-locker](compare/foot-locker.jpg), [globus](compare/globus.jpg), [h-m](compare/h-m.jpg), [interdiscount](compare/interdiscount.jpg), [k-kiosk](compare/k-kiosk.jpg), [la-poste-1](compare/la-poste-1.jpg), [la-poste-2](compare/la-poste-2.jpg), [lidl](compare/lidl.jpg), [mango](compare/mango.jpg), [manor](compare/manor.jpg), [mcdonald-s](compare/mcdonald-s.jpg), [migros-1](compare/migros-1.jpg), [pathe](compare/pathe.jpg), [raiffeisen](compare/raiffeisen.jpg), [snipes](compare/snipes.jpg), [starbucks](compare/starbucks.jpg), [sun-store](compare/sun-store.jpg), [sunrise](compare/sunrise.jpg), [swarovski](compare/swarovski.jpg), [swisscom](compare/swisscom.jpg), [tesla](compare/tesla.jpg), [ubs](compare/ubs.jpg), [zara](compare/zara.jpg).

## Items

| item | result | images |
|---|---|---|
| Real logos on the shops | done: 142 vector logos in `pipeline/signs/logos/`, 142 of them on a shop | all strips |
| Provenance | done: `pipeline/signs/logos/sources.json` (readable: `SOURCES.md`) with URL, licence and what was changed; one "Shop logos" line in the credits | – |
| Fascia, blades, vinyl | done for the chains; fascia colours checked against photos for Coop, Denner, k kiosk, Manor and Pathé; the others follow the brand's usual colours (BCV: white here, a grey band in the only photo) | [k-kiosk](compare/k-kiosk.jpg), [manor](compare/manor.jpg), [pathe](compare/pathe.jpg) |
| Shops without a known logo | done: lettering picked by trade (jewellers in light romans, garages and phone shops in heavy grotesques, hairdressers thin or script...), capitals tight or spaced | [f-pesi](compare/f-pesi.jpg) |
| Legible at 10–20 m, no shimmer | done: mipmapped opaque tiles with a gutter in the fascia colour. Judged on still frames at 6–16 m; I did not measure shimmer in motion | all strips |
| gare-w13-09 awnings slicing signs | fixed: signs sit at least 0.28 m above the canvas, or the name goes on the awning | [f-pesi](compare/f-pesi.jpg), [after](after/f-pesi-near.jpg) |
| flon-w13-12 two names on one awning | fixed: one awning belongs to one shop (tested) | [f-grandpont](compare/f-grandpont.jpg) |
| oldtown-w13-15 | fixed: Le Comptoir des 3 Places, the double Kiehls, and "Cave du Chardon" cut by a bent wall (64 signs had that). **Not fixed:** the florist interiors (buildings) | [Comptoir](after/f-comptoir.jpg), [Kiehls](after/f-kiehls.jpg), [Cave du Chardon](after/f-cave.jpg) |
| stfrancois-w13-26 | Swarovski and Allegoria fixed. BG café still sits above the ground floor, next to the first-floor window: the ground floor there leaves no room. Coup de chapeau's sign is clear of its shop; a street tree still hides it from some angles | [f-swarovski](compare/f-swarovski.jpg), [Allegoria](after/f-allegoria.jpg), [BG café](after/f-bg-cafe.jpg), [Coup de chapeau](after/f-coup-de-chapeau.jpg) |
| stfrancois-w13-02 glass box and floating ALEXANDER SACHS | fixed: signs and shopfronts without a rendered wall behind them are dropped | [f-liondor](compare/f-liondor.jpg) |
| oldtown-w13-07 BLUE TOMATO sliced | fixed | [f-bluetomato](compare/f-bluetomato.jpg) |
| ouchy-w13-35 mirrored "P" | not mine, see "for props" | – |

11 shops lost their sign because no wall is drawn where it hung (I looked at six of the spots: open air or the inside of
another building): Alexander Sachs, Beauty Art d'Elena, Chorus, Dr. Sneakers, Elena Miro, Giraf Bar, Habana Bar, Le Salon &
Ses Barbières, Metro Flon Pharmacie, New Bead Box, Søstrene Grene.

## Coverage by brand

Ranked by how many shops stand on the main streets, then by number of shops. Streets = nearest named street in the data.

| brand | shops | real logo | text | on the main streets | streets |
|---|---|---|---|---|---|
| la-poste | 6 | 6 | 0 | 4 | Avenue de la Gare ×2, Avenue de Rhodanie, Rue du Petit-Chêne, Tunnel Est Saint-François… |
| migros | 10 | 10 | 0 | 2 | Avenue Frédéric-César-de-La-Harpe ×2, Avenue de Rhodanie, Voie du Chariot, Avenue de Montchoisi… |
| mcdonalds | 5 | 5 | 0 | 4 | Rue du Petit-Chêne, Rue de Bourg, Rue William-Haldimand, Rue du Port-Franc… |
| sun-store | 5 | 5 | 0 | 4 | Rue du Petit-Chêne, Rue des Terreaux, Rue du Grand-Pont, Rue William-Haldimand… |
| k-kiosk | 4 | 4 | 0 | 4 | Rue Pépinet, Place de la Riponne, Rue du Port-Franc, Passage des Terreaux |
| christ | 3 | 3 | 0 | 3 | Rue Saint-François ×2, Rue Saint-Laurent |
| interdiscount | 3 | 3 | 0 | 3 | Avenue Louis-Ruchonnet, Place Bel-Air, Rue Saint-Laurent |
| ochsner-shoes | 3 | 3 | 0 | 3 | Rue Saint-Laurent, Rue Saint-François, Voie du Chariot |
| amavita | 6 | 6 | 0 | 1 | Rue Adrien-Pichard ×2, Avenue Frédéric-César-de-La-Harpe, Georgette, Rue William-Haldimand… |
| bcv | 4 | 4 | 0 | 2 | Avenue d'Ouchy, Rue du Petit-Rocher, Saint-François, Place Chauderon |
| coop | 6 | 6 | 0 | 1 | Avenue Frédéric-César-de-La-Harpe, Boulevard de Grancy, Rue Marterey, Chemin des Faverges… |
| paillasse | 6 | 6 | 0 | 1 | Rue Etraz ×2, Rue William-Haldimand, Place Pépinet, Passage Vincent-Perdonnet… |
| ateapic | 3 | 0 | 3 | 2 | Passage des Terreaux, Rue de l'Industrie, Esplanade du Flon |
| import-parfumerie | 3 | 3 | 0 | 2 | Rue Saint-Laurent, Rue de l'Ale, Rue de la Grotte |
| starbucks | 3 | 3 | 0 | 2 | Lausanne-Gare, Place Saint-François, Rue Saint-Laurent |
| baechli | 2 | 2 | 0 | 2 | Avenue d'Ouchy ×2 |
| bongenie | 2 | 2 | 0 | 2 | Saint-François, Rue de Bourg |
| boss | 2 | 2 | 0 | 2 | Rue de Bourg, Rue du Pont |
| bucherer | 2 | 2 | 0 | 2 | Rue de Bourg, Passage Saint-François |
| denner | 4 | 4 | 0 | 1 | Passage de Montriond, Avenue de Montchoisi, Rue de la Borde, Rue des Terreaux |
| fooby | 2 | 2 | 0 | 2 | Rue Mauborget, Rue des Terreaux |
| fust | 2 | 2 | 0 | 2 | Ruelle du Grand-Pont, Rue du Pont |
| holy-cow | 4 | 4 | 0 | 1 | Rue Cheneau-de-Bourg, Rue des Terreaux, Escaliers Rodolphe-de-Billens, Rue Marterey |
| ubs | 2 | 2 | 0 | 2 | Place Saint-François, Tunnel Ouest Saint-François |
| mccafe | 3 | 3 | 0 | 1 | Rue du Petit-Chêne, Rue Chaucrau, Place Chauderon |
| sunrise | 3 | 3 | 0 | 1 | Lausanne-Gare, Rue de l'Ale, Rue William-Haldimand |
| swisscom | 3 | 3 | 0 | 1 | Rue du Petit-Chêne, Boulevard de Grancy, Rue William-Haldimand |
| amplifon | 2 | 2 | 0 | 1 | Rue William-Haldimand, Avenue de la Gare |
| benu | 4 | 4 | 0 | 0 | Avenue de Montchoisi, Rue Etraz, Rue Chaucrau, Chemin du Closelet |
| caritas | 4 | 4 | 0 | 0 | Avenue de Morges ×2, Avenue du Rond-Point, Rue du Tunnel |
| claires | 2 | 2 | 0 | 1 | Rue de Genève, Place de la Palud |
| coop-pronto | 2 | 2 | 0 | 1 | Avenue d'Ouchy, Place Chauderon |
| globus | 2 | 2 | 0 | 1 | Rue du Pont, Rue Mercerie |
| longchamp | 2 | 2 | 0 | 1 | Galerie Saint-François, Rue du Petit-Saint-Jean |
| salt | 2 | 2 | 0 | 1 | Rue du Petit-Chêne, Rue Adrien-Pichard |
| zadig-voltaire | 2 | 2 | 0 | 1 | Rue de la Paix, Rue du Pont |
| aesop | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| afflelou | 1 | 1 | 0 | 1 | Rue Centrale |
| american-vintage | 1 | 1 | 0 | 1 | Rue de Bourg |
| armani | 1 | 1 | 0 | 1 | Bel-Air |
| bally | 1 | 1 | 0 | 1 | Place Saint-François |
| beldona | 1 | 1 | 0 | 1 | Ruelle de Bourg |
| benetton | 1 | 1 | 0 | 1 | Rue Centrale |
| bershka | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| blue-tomato | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| burger-king | 1 | 1 | 0 | 1 | Rue du Grand-Pont |
| ca | 1 | 1 | 0 | 1 | Rue Saint-François |
| calida | 1 | 1 | 0 | 1 | Place de la Palud |
| calzedonia | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| chicoree | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| cler | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| depot | 1 | 1 | 0 | 1 | Rue de l'Ale |
| dior | 1 | 1 | 0 | 1 | Rue du Pont |
| dosenbach | 1 | 0 | 1 | 1 | Rue du Pont |
| douglas | 1 | 1 | 0 | 1 | Rue de Bourg |
| dpam | 1 | 1 | 0 | 1 | Rue Mauborget |
| falconeri | 1 | 1 | 0 | 1 | Rue de Bourg |
| fielmann | 1 | 1 | 0 | 1 | Rue du Pont |
| five-guys | 1 | 1 | 0 | 1 | Rue du Grand-Chêne |
| flying-tiger | 1 | 1 | 0 | 1 | Rue des Terreaux |
| gidor | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| hm | 1 | 1 | 0 | 1 | Rue du Pont |
| ibis styles | 1 | 0 | 1 | 1 | Passerelle du Grand-Pont |
| intimissimi | 1 | 1 | 0 | 1 | Passage Saint-François |
| jack-jones | 1 | 1 | 0 | 1 | Rue de Bourg |
| kiko | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| kookai | 1 | 1 | 0 | 1 | Rue du Pont |
| lacoste | 1 | 1 | 0 | 1 | Rue de Bourg |
| levis | 1 | 1 | 0 | 1 | Place de la Palud |
| llaollao | 1 | 1 | 0 | 1 | Place de la Palud |
| loccitane | 1 | 1 | 0 | 1 | Rue de la Louve |
| lush | 1 | 0 | 1 | 1 | Place de la Palud |
| maje | 1 | 1 | 0 | 1 | Rue de Bourg |
| mango | 1 | 1 | 0 | 1 | Rue de l'Ale |
| manor | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| marionnaud | 1 | 1 | 0 | 1 | Rue Centrale |
| migros-bank | 1 | 1 | 0 | 1 | Escaliers du Grand-Pont |
| moxy | 1 | 1 | 0 | 1 | Rue du Port-Franc |
| nespresso | 1 | 1 | 0 | 1 | Voie du Chariot |
| optic-2000 | 1 | 1 | 0 | 1 | Rue Centrale |
| ottos | 1 | 1 | 0 | 1 | Rue des Terreaux |
| pathe | 1 | 1 | 0 | 1 | Rue du Petit-Chêne |
| pharmacie populaire | 1 | 0 | 1 | 1 | Rue de l'Ale |
| pharmacieplus | 1 | 1 | 0 | 1 | Voie du Chariot |
| phase eight | 1 | 0 | 1 | 1 | Rue de Bourg |
| pimkie | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| pkz | 1 | 1 | 0 | 1 | Rue du Pont |
| polestar | 1 | 1 | 0 | 1 | Esplanade du Flon |
| postfinance | 1 | 1 | 0 | 1 | Esplanade du Flon |
| promod | 1 | 1 | 0 | 1 | Rue Saint-François |
| pull-bear | 1 | 1 | 0 | 1 | Place de la Palud |
| raiffeisen | 1 | 1 | 0 | 1 | Voie du Chariot |
| rituals | 1 | 1 | 0 | 1 | Place de la Palud |
| sandro | 1 | 1 | 0 | 1 | Rue de Bourg |
| snipes | 1 | 1 | 0 | 1 | Rue Saint-Laurent |
| stradivarius | 1 | 1 | 0 | 1 | Place de la Palud |
| subway | 1 | 1 | 0 | 1 | Rue du Petit-Chêne |
| sushi shop | 1 | 0 | 1 | 1 | Galerie Saint-François |
| swarovski | 1 | 1 | 0 | 1 | Rue de Bourg |
| swatch | 1 | 1 | 0 | 1 | Rue Saint-François |
| tesla | 1 | 1 | 0 | 1 | Esplanade du Flon |
| tezenis | 1 | 1 | 0 | 1 | Rue Saint-François |
| tissot | 1 | 1 | 0 | 1 | Rue de Bourg |
| update fitness | 3 | 0 | 3 | 0 | Boulevard de Grancy, Rue du Maupas, Rue de Genève |
| victorinox | 1 | 1 | 0 | 1 | Rue de Bourg |
| visilab | 1 | 1 | 0 | 1 | Place de la Palud |
| wir | 1 | 1 | 0 | 1 | Avenue Louis-Ruchonnet |
| zara | 1 | 1 | 0 | 1 | Rue du Pont |
| activ-fitness | 1 | 1 | 0 | 0 | Place Chauderon |
| aldi | 1 | 1 | 0 | 0 | Rue Saint-Martin |
| avis | 1 | 1 | 0 | 0 | Lausanne-Gare |
| açaí concept | 1 | 0 | 1 | 0 | Rue Neuve |
| baloise | 1 | 1 | 0 | 0 | Rue Adrien-Pichard |
| bang-olufsen | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| basta | 1 | 0 | 1 | 0 | Rue du Petit-Rocher |
| bata | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| bolia | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| bompard | 1 | 1 | 0 | 0 | Rue de la Paix |
| caffè spettacolo | 1 | 0 | 1 | 0 | Rue de la Vigie |
| coop-city | 1 | 1 | 0 | 0 | Rue de la Grotte |
| credit-agricole | 1 | 1 | 0 | 0 | Georgette |
| credit-suisse | 1 | 1 | 0 | 0 | Rue du Lion-d'Or |
| css | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| esprit | 1 | 1 | 0 | 0 | Rue Cheneau-de-Bourg |
| etam | 1 | 0 | 1 | 0 | Rue Adrien-Pichard |
| fassbind | 1 | 0 | 1 | 0 | Rue Marterey |
| foot-locker | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| freitag | 1 | 1 | 0 | 0 | Rue Neuve |
| gifi | 1 | 1 | 0 | 0 | Rue Chaucrau |
| hermes | 1 | 1 | 0 | 0 | Rue de la Paix |
| hertz | 1 | 1 | 0 | 0 | Place du Tunnel |
| hunkemoller | 1 | 1 | 0 | 0 | Passage des Jumelles |
| ibis | 1 | 1 | 0 | 0 | Rue du Maupas |
| jld | 1 | 1 | 0 | 0 | Place Chauderon |
| kfc | 1 | 1 | 0 | 0 | Place de l'Europe |
| kiehls | 1 | 1 | 0 | 0 | Rue Adrien-Pichard |
| krispy-kreme | 1 | 1 | 0 | 0 | Place Grand-Saint-Jean |
| kuoni | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| laderach | 1 | 1 | 0 | 0 | Passage des Jumelles |
| lebara | 1 | 1 | 0 | 0 | Rue Adrien-Pichard |
| lets-go-fitness | 1 | 1 | 0 | 0 | Boulevard de Grancy |
| lidl | 1 | 1 | 0 | 0 | Rue de Genève |
| louis-vuitton | 1 | 1 | 0 | 0 | Rue de la Paix |
| lovisa | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| mobilezone | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| nature-decouvertes | 1 | 1 | 0 | 0 | Rue du Petit-Saint-Jean |
| new-yorker | 1 | 1 | 0 | 0 | Rue de Genève |
| oakberry | 1 | 1 | 0 | 0 | Rue Adrien-Pichard |
| pain-quotidien | 1 | 1 | 0 | 0 | Lausanne-Gare |
| petit-bateau | 1 | 1 | 0 | 0 | Rue Caroline |
| proxi | 1 | 0 | 1 | 0 | Avenue de Béthusy |
| tally-weijl | 1 | 1 | 0 | 0 | Rue Adrien-Pichard |
| transa | 1 | 1 | 0 | 0 | Boulevard de Grancy |
| tui | 1 | 1 | 0 | 0 | Georgette |
| undiz | 1 | 0 | 1 | 0 | Rue William-Haldimand |
| vero-moda | 1 | 1 | 0 | 0 | Rue William-Haldimand |
| we | 1 | 1 | 0 | 0 | Place Grand-Saint-Jean |
| zebra | 1 | 1 | 0 | 0 | Passage des Jumelles |

**Still text:** ateapic ×3, dosenbach, ibis styles, lush, pharmacie populaire, phase eight, sushi shop, update fitness ×3, açaí concept, basta, caffè spettacolo, etam, fassbind, proxi, undiz.
No usable logo file was found for these. ateapic.com is another company (tea in the Antilles), so Ateapic stays text.

Known limits: eight logos were traced from a bitmap, seven of them from the brand's own site and Baloise's from Commons (see
`sources.json`). Whether each branch really has this fascia was only checked where the repo has a photo; most of those
photos show another branch.

## Budget

| file (as downloaded) | before | after |
|---|---|---|
| `public/data/signs/atlas.webp` | 689 KB | 785 KB |
| `public/data/signs/logos.webp` | 0 KB | 374 KB |
| `public/data/signs/signs.bin.gz` | 129 KB | 142 KB |
| `public/data/signs/signs.json` | 20 KB | 23 KB |
| `public/data/buildings/shopfronts.bin.gz` | 45 KB | 45 KB |
| **total** | | **+486 KB** (budget +500 KB) |

Draw calls: +0 (2 meshes before and after). Sign triangles: 155,018 → 164,580. No per-frame work added.

## Tests

`npm test`: 358 tests, 358 pass. `test/signs.test.js`: 11 pass, 4 of them new: every logo in the image hangs on a shop; the 25 most
common brands have their logo and at least 70 % of branded shops do; every vector file has a source and a licence and holds no
script or bitmap; one name per awning.


## For other owners

- **props**: the "P" on the Quai d'Ouchy parking meter is mirrored (ouchy-w13-35); it is not part of the signs layer.
- **buildings**: florist interiors are still plain cubes; facades torn diagonally at Rue Saint-Laurent / Place de la Palud and
  beside the Douglas shop, where an awning also hangs in mid-air ([image](after/f-douglas.jpg)).
- **hud**: I added one row, "Shop logos", to `src/ui/credits.js`.
- **docs**: `ARCHITECTURE.md` (~379–384) and `README.md` (~58–60, ~123) still say no logos are used.
