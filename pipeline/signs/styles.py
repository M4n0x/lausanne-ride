"""Text sign styles: chains without a logo file (their colours + an OFL typeface of a similar style; the real logos are
in logo_styles.py and win) and the neutral styles for unbranded shops. Colours are sRGB hex; the runtime converts to linear.

A style is a dict:
  font      key into FONTS
  upper     upper-case the text
  form      'board' (fascia box with text), 'letters' (individual letters on the wall),
            'lightbox' (board with lit text), 'valance' (text on the awning valance; cafés)
  bg, fg    board / letter colours; edge = board frame colour (None: same as bg)
  metal     letters are brushed metal (brass / steel): metalness in the material attribute
  cap       cap height of the letters (m) for 'letters'; boards derive it from the board height
  blade     also hang a projecting blade sign (style of the blade: 'text' | 'cross' | 'logo')
  logo      a drawn mark left of the text: 'mbox' (Migros: letter in a square), 'cross' (Swiss cross
            square, Post), 'kbox' (k kiosk), 'bcv', None
"""

# key -> (file, variation name or None)
FONTS = {
    'grotesk': ('Inter[opsz,wght].ttf', 'Bold'),
    'grotesk-x': ('Inter[opsz,wght].ttf', 'ExtraBold'),
    'grotesk-m': ('Inter[opsz,wght].ttf', 'Medium'),
    'geo': ('Montserrat[wght].ttf', 'Bold'),
    'geo-x': ('Montserrat[wght].ttf', 'ExtraBold'),
    'geo-l': ('Montserrat[wght].ttf', 'Medium'),
    'round': ('Nunito[wght].ttf', 'Black'),
    'round-b': ('Nunito[wght].ttf', 'Bold'),
    'cond': ('Oswald[wght].ttf', 'SemiBold'),
    'cond-b': ('Oswald[wght].ttf', 'Bold'),
    'cond2': ('BarlowCondensed-SemiBold.ttf', None),
    'bebas': ('BebasNeue-Regular.ttf', None),
    'didone': ('PlayfairDisplay[wght].ttf', 'Bold'),
    'didone-r': ('PlayfairDisplay[wght].ttf', 'Regular'),
    'roman': ('Cinzel[wght].ttf', 'Bold'),
    'roman-r': ('Cinzel[wght].ttf', 'Regular'),
    'serif': ('Lora[wght].ttf', 'SemiBold'),
    'bask': ('LibreBaskerville[wght].ttf', 'Bold'),
    'deco': ('JosefinSans[wght].ttf', 'SemiBold'),
    'heavy': ('ArchivoBlack-Regular.ttf', None),
    'slab': ('ZillaSlab-Bold.ttf', None),
    'script': ('Pacifico-Regular.ttf', None),
}

WHITE, BLACK = '#f2f1ec', '#151515'
PHARMA_GREEN = '#00a651'

# Brands: matched on the OSM brand / name (lower case, startswith or exact key).
BRANDS = {
    # supermarkets
    # photos: migros-1/2 (La Sallaz): bold slightly condensed caps, orange, backlit letters on a black band
    'migros': dict(font='cond-b', upper=True, form='board', bg='#161616', fg='#ff6600', h=1.0, big=True, lit=False),
    'migrolino': dict(font='heavy', upper=False, form='board', bg='#ff6000', fg=WHITE),
    # photos: coop-4, migros-2: lowercase rounded "coop", orange, individual letters (black band on modern stores)
    'coop': dict(font='round', upper=False, form='board', bg='#161616', fg='#f26a10', h=1.0, text='coop', big=True),
    'coop pronto': dict(font='round', upper=False, form='board', bg='#d6d6d2', parts=[('coop', '#f26a10'), (' pronto', '#3c3c3c')], text='coop pronto'),
    'coop city': dict(font='round', upper=False, form='letters', fg='#f26a10', cap=0.75, text='coop city', big=True),
    # photos: denner-1..3: white bold caps on a red lightbox fascia
    'denner': dict(font='heavy', upper=True, form='board', bg='#e30613', fg=WHITE, h=0.8, big=True),
    'lidl': dict(font='heavy', upper=True, form='board', bg='#0050aa', fg='#fff000', edge='#d7141a'),
    'aldi': dict(font='heavy', upper=True, form='board', bg='#00447c', fg=WHITE),
    # photo manor-1 (Rue St-Laurent): two vertical aubergine banners, white wide caps reading upward, red mark
    'manor': dict(font='geo-x', upper=True, form='banner', bg='#2a2230', fg=WHITE, mark='#e2001a', big=True),
    # photo globus-1 (Rue Centrale): slate panel with white serif caps high on the facade (4th floor)
    'globus': dict(font='bask', upper=True, form='board', bg='#4a5058', fg=WHITE, h=0.95, yabove=12.5, big=True),
    'aligro': dict(font='heavy', upper=True, form='board', bg='#e30613', fg=WHITE),
    'spar': dict(font='heavy', upper=True, form='board', bg='#e30613', fg=WHITE),
    'volg': dict(font='heavy', upper=True, form='board', bg='#ffd500', fg='#d6001c'),
    # photo kkiosk-1 (Flon): sky-blue lightbox, red "k", white rounded "kiosk"
    'k kiosk': dict(font='round', upper=False, form='board', bg='#1ea0dc', parts=[('k', '#e30613'), (' kiosk', WHITE)], text='k kiosk'),
    'avec': dict(font='round', upper=False, form='board', bg='#1b1b1b', fg='#ffd200', text='avec.'),
    'ouranos': dict(font='roman', upper=True, form='letters', fg='brass', cap=0.26, text='Ouranos'),     # between two piers of the Lausanne Palace: no room for the full name (w19)
    'press & books': dict(font='grotesk', upper=False, form='board', bg='#1d3c78', fg=WHITE),
    # pharmacies (all also get the green cross blade)
    'amavita': dict(font='geo-x', upper=True, form='board', bg='#00898a', fg=WHITE, blade='cross', cross='#14b5b0', text='AMAVITA'),
    'sun store': dict(font='geo-x', upper=True, form='board', bg='#ffd100', fg='#e04e0e', blade='cross', text='SUN STORE'),
    'benu': dict(font='geo-x', upper=True, form='board', bg='#d6001c', fg=WHITE, blade='cross', text='BENU'),
    'pharmacieplus': dict(font='geo', upper=False, form='board', bg=WHITE, fg='#00843d', blade='cross'),
    'pharmacie populaire': dict(font='geo', upper=False, form='board', bg='#00843d', fg=WHITE, blade='cross'),
    # banks, post
    # photo bcv-3: grey fascia, green stripe, white/green mark
    'banque cantonale vaudoise': dict(font='geo-x', upper=True, form='board', bg='#6a6e70', fg=WHITE, edge='#00965e', text='BCV', logo='bcv'),
    'bcv': dict(font='geo-x', upper=True, form='board', bg='#6a6e70', fg=WHITE, edge='#00965e', text='BCV', logo='bcv'),
    # photos ubs-1/2: individual red serif caps above the entrance
    'ubs': dict(font='bask', upper=True, form='letters', fg='#e60000', cap=0.4, text='UBS'),
    'credit suisse': dict(font='serif', upper=False, form='letters', fg='#0f2c52', cap=0.34, text='Credit Suisse'),
    'raiffeisen': dict(font='grotesk-x', upper=True, form='board', bg=BLACK, fg=WHITE, edge='#e30613', text='RAIFFEISEN'),
    'postfinance': dict(font='grotesk', upper=False, form='board', bg='#ffcc00', fg=BLACK, text='PostFinance'),
    'migros bank': dict(font='heavy', upper=True, form='letters', fg='#ff6000', cap=0.36, text='MIGROS BANK'),
    # photos post-1/3: yellow, black bold "LA POSTE", red Swiss-cross square; the blade is yellow over white
    'la poste': dict(font='grotesk-x', upper=True, form='board', bg='#ffcc00', fg=BLACK, logo='cross', text='LA POSTE', blade='post'),
    'die post': dict(font='grotesk-x', upper=True, form='board', bg='#ffcc00', fg=BLACK, logo='cross', text='LA POSTE', blade='post'),
    'crédit agricole': dict(font='grotesk', upper=False, form='board', bg='#007a6c', fg=WHITE, text='Crédit Agricole'),
    'bancomat': None,
    # fast food, cafés
    "mcdonald's": dict(font='heavy', upper=False, form='board', bg='#c8102e', fg='#ffc72c', text="McDonald's"),
    'mccafé': dict(font='geo', upper=False, form='board', bg='#2c2a29', fg='#ffc72c', text='McCafé'),
    'starbucks': dict(font='geo', upper=True, form='board', bg='#00704a', fg=WHITE, text='STARBUCKS'),
    'burger king': dict(font='round', upper=True, form='board', bg='#d62300', fg='#f5ebdc'),
    'subway': dict(font='heavy', upper=True, form='board', bg='#008938', fg='#ffc20d'),
    'brezelkönig': dict(font='round', upper=False, form='board', bg='#c8102e', fg=WHITE, text='Brezelkönig'),
    'le pain quotidien': dict(font='serif', upper=False, form='board', bg='#f3ecdc', fg='#5b4a3a'),
    'caffè spettacolo': dict(font='serif', upper=False, form='board', bg='#3a1f14', fg='#e7d3a8'),
    'sushi shop': dict(font='geo', upper=True, form='board', bg=BLACK, fg=WHITE),
    'holy cow!': dict(font='heavy', upper=True, form='board', bg='#d81e05', fg=WHITE),
    'ateapic': dict(font='round-b', upper=False, form='board', bg='#f6efe4', fg='#3b2a1d'),
    # retail chains
    'h&m': dict(font='heavy', upper=True, form='letters', fg='#e50010', cap=0.7, text='H&M'),
    'zara': dict(font='didone', upper=True, form='letters', fg=BLACK, cap=0.6),
    'c&a': dict(font='heavy', upper=True, form='board', bg='#ffffff', fg='#0055a5', text='C&A'),
    'mango': dict(font='didone-r', upper=True, form='letters', fg=BLACK, cap=0.45),
    'interdiscount': dict(font='grotesk-x', upper=False, form='board', bg='#e30613', fg=WHITE),
    'fust': dict(font='heavy', upper=True, form='board', bg='#e30613', fg=WHITE),
    'swisscom': dict(font='geo', upper=False, form='board', bg=WHITE, fg='#001155'),
    'sunrise': dict(font='geo', upper=False, form='board', bg='#da291c', fg=WHITE),
    'salt': dict(font='heavy', upper=False, form='board', bg=BLACK, fg=WHITE, text='salt.'),
    'ochsner sport': dict(font='grotesk-x', upper=True, form='board', bg=BLACK, fg=WHITE),
    'dosenbach': dict(font='grotesk-x', upper=True, form='board', bg='#ffe100', fg='#e30613'),
    'visilab': dict(font='geo', upper=False, form='board', bg=WHITE, fg='#d50032'),
    'optic 2000': dict(font='geo', upper=True, form='board', bg='#003d7c', fg=WHITE),
    'fielmann': dict(font='grotesk-x', upper=True, form='board', bg='#0d3b7a', fg=WHITE),
    'christ': dict(font='serif', upper=True, form='letters', fg='#1a1a1a', cap=0.35),
    'marionnaud': dict(font='didone', upper=True, form='letters', fg=BLACK, cap=0.32),
    'yves rocher': dict(font='serif', upper=False, form='board', bg='#1f4d2b', fg=WHITE),
    'manor food': dict(font='grotesk-x', upper=True, form='letters', fg='#d4001a', cap=0.5),
    'louis vuitton': dict(font='didone-r', upper=True, form='letters', fg='#1a1a1a', cap=0.3),
    'hermès': dict(font='didone-r', upper=True, form='letters', fg='#1a1a1a', cap=0.3),
    'longchamp': dict(font='didone-r', upper=True, form='letters', fg='#1a1a1a', cap=0.28),
    'bally': dict(font='didone', upper=True, form='letters', fg='#1a1a1a', cap=0.32),
    'lacoste': dict(font='grotesk', upper=True, form='letters', fg='#1a1a1a', cap=0.3),
    'update fitness': dict(font='heavy', upper=False, form='board', bg='#1e1e1e', fg='#e4007c'),
    'activ fitness': dict(font='heavy', upper=True, form='board', bg='#e30613', fg=WHITE),
    "let's go fitness": dict(font='heavy', upper=True, form='board', bg='#ffd400', fg=BLACK),
    '5àsec': dict(font='heavy', upper=False, form='board', bg='#e30613', fg=WHITE),
    'kuoni': dict(font='serif', upper=True, form='board', bg='#0b2a4a', fg=WHITE),
    # photos pathe-1/2 (Flon): playful yellow letters with an exclamation mark, high on the glass facade
    'pathé': dict(font='round', upper=True, form='letters', fg='#ffd200', cap=1.1, text='PATHÉ!', big=True, yabove=7.0, lit=True),
    "otto's": dict(font='heavy', upper=False, form='board', bg='#ffdd00', fg='#e30613'),
    'conforama': dict(font='heavy', upper=False, form='board', bg='#e30613', fg=WHITE),
    'micasa': dict(font='heavy', upper=False, form='board', bg='#ff6000', fg=WHITE),
    'do it + garden': dict(font='heavy', upper=False, form='board', bg='#ff6000', fg=WHITE),
    'payot': dict(font='serif', upper=True, form='board', bg='#2a2a2a', fg=WHITE),
    'fnac': dict(font='heavy', upper=True, form='board', bg='#e1a925', fg=BLACK),
    'claire\'s': dict(font='geo', upper=False, form='board', bg='#1a1a1a', fg='#ff5fa2'),
    'tally weijl': dict(font='heavy', upper=True, form='board', bg='#ff4f9a', fg=WHITE),
    'bata': dict(font='heavy', upper=False, form='board', bg='#e30613', fg=WHITE),
    'kiko': dict(font='geo', upper=True, form='board', bg=BLACK, fg=WHITE),
    'nespresso': dict(font='didone', upper=True, form='letters', fg='#1a1a1a', cap=0.32),
    'läderach': dict(font='serif', upper=False, form='board', bg='#4a2a1b', fg='#e6d2ad'),
    'sprüngli': dict(font='serif', upper=False, form='letters', fg='#2f4a30', cap=0.3),
    'globus delicatessa': None,
}

# Neutral styles for shops without a brand: picked by a hash of the name, weighted by category.
BOARD_PALETTE = [
    # (bg, fg)
    ('#1e2a22', '#e9e1cf'), ('#1c2333', '#eae6dc'), ('#151515', '#f1efe9'), ('#4a1c1e', '#efe3c9'),
    ('#eeeae0', '#1d1d1d'), ('#e7dfcc', '#3a2a1c'), ('#2f3b2f', '#d8c48c'), ('#5c5f62', '#f4f2ec'),
    ('#0f3a4a', '#f2efe6'), ('#7b2a1e', '#f4e8cf'), ('#f4f1ea', '#7b2a1e'), ('#26323b', '#c9a75b'),
    ('#3b2f2a', '#efe6d2'), ('#d9cdb4', '#1f3a2f'),
]
LETTER_COLORS = ['#1b1b1b', '#2a2622', '#1f3529', '#3a2418', '#1d2a3c', 'brass', 'brass', '#45484b', '#6b1d1d']
SANS = ['grotesk', 'geo', 'geo-l', 'cond', 'cond2', 'deco', 'grotesk-m', 'bebas']
SERIF = ['didone', 'serif', 'bask', 'roman', 'slab', 'didone-r', 'roman-r']
CAFE = ['serif', 'didone', 'script', 'bask', 'deco', 'geo-l', 'slab']
AWNING_TEXT = ['#f3eee2', '#efe7d2', '#f3eee2']

# Hotels: where the name goes (from photos). 'roof' = letters along the top of the street / lake facade,
# 'entrance' = letters above the ground floor, both = both.
HOTELS = {
    # pathe-1/2: yellow rounded "PATHÉ!" over the Flon entrance, ~5-6 m up. Anchored on Pathé's east wall as drawn
    # by hero-flon (their coordinates, Wave 8): the footprint wall near the POI is an inner one
    'pathé flon': dict(font='round', fg='#ffd200', art='pathe', place='frieze', cap=2.2, y=5.9, text='PATHÉ!', track=0.02,
                       at=[-528.93, -867.45, 1.914], w=12.0),
    # place: 'frieze' = letters on the facade `y` m above the street; at = [x, z, heading] anchors (raycast on the
    # rendered walls, pipeline/signs/raycast.mjs) where the footprint file has no wall; face = preferred heading (deg)
    # lausanne-palace-2/3: "LAVSANNE-PALACE" gilded serif caps in the frieze over the porte-cochère, ~4.5 m
    'lausanne palace': dict(font='roman', fg='gold', place='frieze', cap=0.45, y=4.6, text='LAVSANNE-PALACE',
                            track=0.18, face=0),
    # beau-rivage-3: "BEAU-RIVAGE" gilded serif caps on the lake-side frieze of the centre block (2nd/3rd floor)
    'beau-rivage palace': dict(font='roman', fg='gold', place='frieze', cap=0.6, yabs=390.9, text='BEAU-RIVAGE', track=0.12,
                               at=[-258.0, 694.25, 3.049], w=40.0),
    # angleterre-1: "HOTEL ANGLETERRE ET RÉSIDENCE" dark serif caps under the eaves
    # anchored on the hero-ouchy model (Wave 9): lake front of the Angleterre part of block 2667 (facet 0), in the
    # band between the top-floor window heads (384.0) and the eaves (385.5), on the frieze 8 cm proud of the facet
    'angleterre': dict(font='didone', fg='#3a3a3a', place='frieze', cap=0.35, yabs=384.75,
                       text='HOTEL ANGLETERRE ET RÉSIDENCE', track=0.06, at=[-445.457, 770.657, 2.882], w=26.0),
    # Place du Port 5: the hotel's own house (hero-ouchy/port.js), under the sills of the second floor (Commons, 2012 and 2019)
    "hôtel du port": dict(font='grotesk', fg='#4a4d52', place='frieze', cap=0.38, yabs=381.5, text='HOTEL DU PORT',
                          track=0.05, at=[-478.13, 778.38, 2.868], w=6.2),
    # royal-savoy-1: framed panel on the central tower, olive-gold "ROYAL" over a smaller "HOTEL"
    'royal savoy': dict(font='deco', fg='#a89a5a', place='panel', cap=0.9, yabs=427.0, text='ROYAL', sub='HOTEL', bg='#2b2a26',
                        at=[-432.0, 327.48, -2.688]),
    # chateau-ouchy-1: nothing readable in the photos -> small gold caps over the quay-side veranda
    "château d'ouchy": dict(font='roman', fg='gold', place='frieze', cap=0.35, y=4.4, text="CHÂTEAU D'OUCHY", track=0.1),
    'mövenpick': dict(font='grotesk-m', fg=WHITE, place='frieze', cap=0.8, y=None, eaves=1.2, text='MÖVENPICK'),
}
