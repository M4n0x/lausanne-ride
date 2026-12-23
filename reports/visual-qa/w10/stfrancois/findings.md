# Visual QA Report — `stfrancois` (Wave 10 / Round 2)

- **District:** Place Saint-François, Rue de Bourg, Rue Centrale, Rue Pépinet, Avenue Benjamin-Constant, Georgette, top of Rue du Petit-Chêne, east end of Grand-Pont, Mon-Repos (`x ∈ [-160, 700]`, `z ∈ [-820, -550]`).
- **Coverage:** 92 road stops across 40 streets (154 baseline shots) + 24 custom verification and close-up views (178 images inspected).
- **Round-1 verification (30 findings):** **10 fixed**, **16 improved**, **4 not fixed**, **0 cannot tell**.
- **Round-2 findings total:** **26** (**11 high**, **11 medium**, **4 low**).

---

## Round-1 Verification Summary

- **Fixed (10):** Église Saint-François floating roof truss & tower frieze (`stfrancois-01`), Rue de Bourg & sloped-street low awnings/sunk signs (`stfrancois-03`), systemic 1px horizontal white dotted facade seams (`stfrancois-09`), rebuilt cars/vans & randomized VD plates (`stfrancois-11`), broken SE colonnade geometry (`stfrancois-13`), Pont Charles-Bessières bridge shadow leak (`stfrancois-15`), sunk bicycle tires & first-person handlebar grips (`stfrancois-19`), cartoon asphalt puddle blobs/crack loops (`stfrancois-27`), church leaded stained-glass windows (`stfrancois-28`), and occluded POI label / blank bus-stop signs (`stfrancois-29`).
- **Improved (16):** Hôtel des Postes rooftop box removed (`stfrancois-02`), crosswalk grass blades removed (`stfrancois-05`), Rue Caroline sunk car fixed (`stfrancois-07`), crosswalks clipped inside curbs (`stfrancois-10`), Place Saint-François lighting balance (`stfrancois-12`), Rue de l'Ancienne-Douane road-in-road fixed (`stfrancois-14`), trolleybus bellows & red tail lights (`stfrancois-16`), Grand-Pont wall lantern (`stfrancois-18`), pedestrian fade dithering & wrists (`stfrancois-20`), tree trunk horizontal seam (`stfrancois-21`), mirrored shop signs & church bakery sign (`stfrancois-22`), church plaza mound (`stfrancois-23`), overhead wires (`stfrancois-24`), Mon-Repos retaining walls (`stfrancois-25`), varied shop interiors (`stfrancois-26`), and junction stop-bar cross (`stfrancois-30`).
- **Not fixed (4):** Rue Caroline building-on-building intersection & sidewalk-blocking wall (`stfrancois-04`), floating beige ribbon on Rue Centrale (`stfrancois-06`), Place de la Louve dead-end wall/mound/floating slab (`stfrancois-08`), and flat-grey Galerie Saint-François tunnel (`stfrancois-17`).

---

## Top 10 Issues Now (Most Visible First)

1. **4-story open corner gap on Hôtel des Postes + mismatched west facade & sealed bank colonnade (`stfrancois-w10-01`, High)**  
   A giant vertical triangular gap rips down the northwest corner of Hôtel des Postes exposing blue sky and hollow interior, the west wing remains bright washed-out cream, and the adjacent bank colonnade doorways are still sealed with flat banded stone walls.  
   - Images: `custom/u04-poste-corner-bcv-colonnade.png`, `custom/c05-hotel-des-postes-roof-hole.png`, `p087-place-saint-francois-right.png`  
   - Crop: `crops/stfrancois-w10-01-poste-corner-gap.png`

2. **Traffic vehicles clipping straight through the rider, camera, and road intersections (`stfrancois-w10-02`, High, systemic ×5)**  
   Moving cars still drive straight through the rider on Avenue de Béthusy (rider sticking out of a white sedan's hood) and Avenue Mon-Repos (rider emerging from a silver sedan's roof), swallow the chase camera at Grand-Pont, and sink wheels ~20–25 cm into sloped intersections.  
   - Images: `p043-avenue-de-bethusy-chase.png`, `p051-avenue-mon-repos-chase.png`, `p090-rue-du-grand-pont-chase.png`, `p056-rue-philippe-francois-de-lan-chase.png`  
   - Crop: `crops/stfrancois-w10-02-rider-clipped-in-car.png`

3. **New retaining wall prism/bush corruption & terrain wedges poking through walls (`stfrancois-w10-03`, High, systemic ×4, NEW)**  
   On Rue Mathurin-Cordier, a sharp sloped stone-block prism shoots out of the new retaining wall into floating bushes with a detached coping rail hovering along the top; on Avenue de Béthusy, steep green terrain spikes poke straight through the vertical concrete retaining wall onto the sidewalk.  
   - Images: `p042-rue-mathurin-cordier-left.png`, `p042-rue-mathurin-cordier-chase.png`, `p043-avenue-de-bethusy-chase.png`, `p044-avenue-de-bethusy-chase.png`  
   - Crop: `crops/stfrancois-w10-03-retaining-wall-prism.png`

4. **Giant white triangular corrupted corner facade slicing across shopfronts on Rue Saint-Martin (`stfrancois-w10-04`, High, NEW)**  
   Under Pont Charles-Bessières, a large white diagonal polygon cuts right across the ground- and first-floor windows of the corner building, exposing pleated interior strips and diagonal z-fighting over the shopfronts.  
   - Images: `custom/u05-p022-white-wedge-closeup.png`, `p022-rue-saint-martin-chase.png`  
   - Crop: `crops/stfrancois-w10-04-rue-saint-martin-wedge.png`

5. **Large light-grey concrete/sidewalk polygon slabs poking through asphalt roads (`stfrancois-w10-05`, High, systemic ×10)**  
   Wide angular bright-grey concrete triangles and slabs poke straight through dark asphalt lanes, crosswalks, and cobblestones across Avenue Benjamin-Constant, Place Saint-François, Rue du Grand-Pont, Rue Philippe-François-de-Langallerie, Rue Marterey, and Rue du Rôtillon.  
   - Images: `p069-avenue-benjamin-constant-chase.png`, `p082-place-saint-francois-chase.png`, `p027-rue-philippe-francois-de-lan-chase.png`, `p090-rue-du-grand-pont-right.png`, `custom/c13-grand-pont-west.png`  
   - Crop: `crops/stfrancois-w10-05-road-polygon-bleed.png`

6. **Severe building-on-building clipping & sidewalk-blocking blank walls on Rue Caroline (`stfrancois-w10-06`, High, systemic ×6)**  
   Two distinct facades still intersect across their lower stories on Rue Caroline, flanked by giant blank charcoal/olive ground-floor boxes and concrete slabs protruding straight across sidewalks on Rue Caroline, Rue Saint-Pierre, Grand-Pont, and Rue Centrale.  
   - Images: `custom/c08-rue-caroline-overlap.png`, `p030-rue-caroline-right.png`, `p030-rue-caroline-chase.png`, `p062-rue-saint-pierre-chase.png`  
   - Crop: `crops/stfrancois-w10-06-rue-caroline-overlap.png`

7. **Floating curved beige roadway ribbon across Rue Centrale building (`stfrancois-w10-07`, High)**  
   An unsupported curved beige road slab still hovers ~7 m in mid-air across the upper windows of the pink corner building on Rue Centrale (also visible from Rue Pépinet).  
   - Images: `p001-rue-centrale-chase.png`, `p089-rue-pepinet-chase.png`  
   - Crop: `crops/stfrancois-w10-07-floating-ribbon.png`

8. **Dead-end wall, surging cobble mound & floating white slab at Place de la Louve (`stfrancois-w10-08`, High)**  
   The pedestrian street still dead-ends into a blank dark-grey wall over a surging cobblestone mound with a giant white slab floating across the alley, a floating cornice bar across upper windows, and a new jutting retaining-wall wedge.  
   - Images: `custom/c02-place-louve-wall-p005.png`, `p005-place-de-la-louve-chase.png`  
   - Crop: `crops/stfrancois-w10-08-place-louve-wall.png`

9. **Upside-down and sideways painted road stencils (`ZONE 30`, `BUS`) (`stfrancois-w10-09`, High, systemic ×9)**  
   While zebra crosswalks now stay neatly inside curbs, `ZONE 30` and `BUS` road stencils still render upside-down, rotated sideways across lanes, or colliding directly with yellow bus-bay zig-zags.  
   - Images: `custom/c05-hotel-des-postes-roof-hole.png`, `p058-avenue-du-tribunal-federal-chase.png`, `p076-avenue-du-theatre-chase.png`, `custom/c08-rue-caroline-overlap.png`, `custom/c09-rue-caroline-sunk-car.png`  
   - Crop: `crops/stfrancois-w10-09-upside-down-stencils.png`

10. **Unintended green turf strip across Place Saint-François cobblestones & grass bleeding onto asphalt (`stfrancois-w10-10`, High, systemic ×4) + misaligned trolleybus collector poles (`stfrancois-w10-11`, High, systemic ×3)**  
    A large bright-green oval turf strip sits right across the cobblestone plaza north of Église Saint-François (`p081-place-saint-francois-chase.png`, crop `crops/stfrancois-w10-10-plaza-grass-strip.png`) while grass patches still bleed onto asphalt on Avenue du Tribunal-Fédéral and Rue Mathurin-Cordier; meanwhile articulated tl trolleybuses still aim their roof collector poles into empty sky (`custom/u01-trolleybus-stfrancois-1.png`, crop `crops/stfrancois-w10-11-trolleybus-poles.png`).

---

## What Now Looks Convincing

- **Église Saint-François hero landmark:** Removing the floating roof truss, limiting the decorative frieze to the tower, and adding multicolored leaded stained-glass lancets (`custom/c04-eglise-stfrancois-overview.png`, `custom/c05-hotel-des-postes-roof-hole.png`, `custom/c15-church-stained-glass.png`) transformed the church into a genuinely photographic centerpiece.
- **Rue de Bourg & downtown shopfronts:** Raising sloped-street awnings and signs above head height, removing the 1px horizontal facade seam lines, fixing mirrored lettering, and adding category-specific shop interiors (watch displays in Tissot, wine racks in Le Passeur de Vin, café tables, telecom displays in Swisscom) made Rue de Bourg (`p072`, `p075`, `p078`, `custom/c07`) and Rue du Petit-Chêne (`p091`) look remarkably natural.
- **Rebuilt traffic, tl buses & bus stops:** Clearcoat vehicles with proper headlights/taillights and varied Swiss VD plates, articulated tl buses with dark bellows, orange LED destination signs, passengers, and red tail lights (`custom/u03`), and crisp Swiss `Saint-François` / `Benjamin Constant` / `Ours` bus shelters with timetables and kerb-aligned commuters (`p060-right`, `custom/c11`) are a massive step up from Round 1.
- **Clean asphalt, crosswalks & Parc de Mon-Repos:** Asphalt surfaces no longer show cartoon puddle blobs or pen-drawn crack loops, yellow zebra crosswalks stay cleanly inside granite curbs with zero grass blades sprouting through (`p047`, `custom/c06`), and the new stone retaining walls along Parc de Mon-Repos / Avenue du Tribunal-Fédéral (`p045`, `p047`) frame the park slopes beautifully.
- **Rider, bike & first-person view:** The bicycle tires now rest flush on the cobblestones (`custom/c10`), mature tree trunks are seamless all the way down to their grates, near-camera pedestrian dithering ghosts are completely gone, and first-person handlebars/hands (`custom/c12`) align cleanly onto the brown rubber grips.
