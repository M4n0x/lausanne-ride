"""How each real logo (pipeline/signs/logos/<id>.svg) hangs on its shop: which OSM / Overture names it belongs to, the
fascia colour, and the extras. Matched before the text styles of styles.py.

  names   exact brand or name (lower case); a trailing '*' matches a name that starts with it, a leading '~' a word
          found anywhere in the name
  bg      fascia colour behind the logo ('art': the colour the artwork itself has at its border)
  form    'board' (fascia panel) or 'letters' (cut-out logo fixed on the wall; one-colour artwork, colour `fg`)
  fit     logo height / board height;  h board height (m);  cap logo height for 'letters' (m)
  tint    one-colour artwork re-coloured (the white-on-colour version the shops use)
  text    wording set next to a pictorial logo, in `font` / `fg`
  blade   False: no projecting sign;  True: always one;  None: like the other shops of the street
  vinyl   True: a white cut-out of the (one-colour) logo on the shop window
"""

import re

W, K = '#ffffff', '#141414'


def L(names, bg=W, **kw):
    d = dict(names=names.split('|'), bg=bg, form='board', fit=0.6)
    d.update(kw)
    return d


LOGOS = {
    # food retail
    'migros': L('migros|supermarché migros*|mm migros*|migros restaurant*|change migros*', '#161616', h=0.95, fit=0.5, big=True),
    'migrolino': L('migrolino*', W),
    'coop': L('coop|coop supermarché*|coop restaurant*', '#161616', h=0.95, fit=0.6, big=True),
    'coop-city': L('coop city*', '#161616', art='coop', h=0.95, fit=0.6, big=True, text='city', font='round', fg='#f28b00'),
    'coop-pronto': L('coop pronto*', W, fit=0.78, h=0.9),
    'denner': L('denner|denner *', 'art', h=0.85, big=True),
    'lidl': L('lidl|lidl *', '#0050aa', h=1.1, fit=0.86, blade=True),
    'aldi': L('aldi|aldi *', '#00005f', h=1.1, fit=0.9, blade=True),
    'k-kiosk': L('k kiosk*|kkiosk*', '#1ea0dc', h=0.7, blade=True),
    'avec': L('avec|avec.', W, tint=K),
    'manor': L('manor|manor *', '#2a2230', big=True, h=0.95),
    'globus': L('globus|globus *', 'art', h=1.0, fit=0.9, big=True),
    # pharmacies (all keep the lit green cross)
    'amavita': L('amavita|~amavita', W, vinyl=True),
    'sun-store': L('sun store*|sunstore*|pharmacie sun store*', W),
    'benu': L('benu|~benu', W),
    'pharmacieplus': L('pharmacieplus*|pharmacie plus*', W, h=0.8, fit=0.8),
    # banks, insurances, post
    'ubs': L('ubs|ubs *', W, fit=0.6, h=0.75, blade=True),
    'bcv': L('bcv|bcv chauderon*|bcv st*|banque cantonale vaudoise*', W, h=0.75, blade=True),
    'credit-suisse': L('credit suisse*', W, h=0.7),
    'raiffeisen': L('raiffeisen*|banque raiffeisen*', W, h=0.7, blade=True),
    'postfinance': L('postfinance*', '#ffcc00', h=0.7, blade=True),
    'migros-bank': L('migros bank*|banque migros*', W, h=0.7, blade=True),
    'la-poste': L('la poste|die post|poste *|la poste *|my post 24*', '#ffcc00', h=0.8, fit=0.66, blade=True, text='La Poste', font='grotesk-x', fg='#151515'),
    'cler': L('cler|banque cler*|bank cler*', W, h=0.7, blade=True),
    'credit-agricole': L('crédit agricole*|credit agricole*', W, h=0.8, fit=0.75, blade=True),
    'wir': L('banque wir*|wir bank*', W, h=0.7),
    'css': L('css|css *', W, h=0.7),
    'baloise': L('bâloise*|baloise*', W, h=0.7),
    'caritas': L('~caritas', W, h=0.7),
    # phones, electronics, media
    'swisscom': L('swisscom*', W, h=0.8, fit=0.74, blade=True),
    'sunrise': L('sunrise*', W, h=0.8, fit=0.8, blade=True),
    'salt': L('salt|salt *|salt.', K, tint=W, h=0.75, blade=True, vinyl=True),
    'mobilezone': L('mobilezone*', W, h=0.7),
    'lebara': L('lebara*', W),
    'interdiscount': L('interdiscount*', W, h=0.85, fit=0.8),
    'fust': L('fust|fust *|dipl. ing. fust*', W, h=0.8, fit=0.7),
    'fnac': L('fnac|fnac *', W, h=1.0, fit=0.88, blade=True),
    'bang-olufsen': L('bang & olufsen*|b&o*', W, tint=K, form='letters', fg='#1b1b1b', cap=0.34),
    # restaurants, cafés, food
    'mcdonalds': L("mcdonald's*|mcdonalds*|mcdonald’s*", '#25282a', h=0.95, fit=0.74, text="McDonald's", font='geo', fg=W, blade=True),
    'mccafe': L('mccafé*|mccafe*', '#25282a', tint=W, h=0.8, fit=0.7),
    'holy-cow': L('holy cow*', '#1c1a18', h=0.95, fit=0.84, text='HOLY COW!', font='bebas', fg=W, blade=True),
    'freitag': L('freitag', K, h=0.7, fit=0.42),
    'dpam': L('du pareil au même*|dpam*', W, h=0.85, fit=0.72),
    'lets-go-fitness': L("let's go fitness*|let’s go fitness*", W, h=0.9, fit=0.76, blade=True),
    'llaollao': L('llaollao*', W, h=0.7),
    'starbucks': L('starbucks*', '#1c1c1c', h=0.95, fit=0.88, text='STARBUCKS', font='geo', fg=W, blade=True),
    'burger-king': L('burger king*', '#f5ebdc', h=1.0, fit=0.84, blade=True),
    'kfc': L('kfc|kfc *', W, h=1.0, fit=0.86, blade=True),
    'subway': L('subway*', '#02452b', h=0.8, blade=True),
    'five-guys': L('five guys*', 'art', h=0.95, fit=0.86, blade=True),
    'brezelkoenig': L('brezelkönig*|brezelkoenig*', W, h=0.8, fit=0.72),
    'krispy-kreme': L('krispy kreme*', W, h=0.8, fit=0.7),
    'pain-quotidien': L('le pain quotidien*', '#f3ecdc', tint='#2b2622', fit=0.36),
    'paillasse': L('paillasse*|aimé pouly*|pouly|pouly *', '#e9dfcb', h=0.85, fit=0.72),
    'laderach': L('läderach*', '#2a1a12', tint='#e6d2ad', h=0.75),
    'nespresso': L('nespresso*', K, tint=W, form='letters', fg='#1a1a1a', cap=0.36),
    'fooby': L('fooby*', W, h=0.85, fit=0.72),
    'gidor': L('gidor*', K, h=0.8, fit=0.7),
    # beauty, watches, opticians
    'kiko': L('kiko*', K, tint=W, vinyl=True),
    'marionnaud': L('marionnaud*', W),
    'douglas': L('douglas*', K, tint=W),
    'import-parfumerie': L('import parfumerie*', W),
    'loccitane': L("l'occitane*|l’occitane*", '#ffcb05', tint=K, h=0.75),
    'rituals': L('rituals*', '#1d1d1b', tint=W, fit=0.34, vinyl=True),
    'sephora': L('sephora*', K, tint=W, vinyl=True),
    'aesop': L('aesop*|aésop*', W, form='letters', fg='#2a2622', cap=0.3),
    'kiehls': L("kiehl's*|kiehls*|kiehl’s*", W),
    'dior': L('~christian dior|dior|dior *', W, form='letters', fg='#1a1a1a', cap=0.36),
    'swarovski': L('swarovski*', W, h=0.7, fit=0.5),
    'christ': L('christ|christ *', W, h=0.7),
    'swatch': L('swatch|swatch *', W, h=0.75, blade=True),
    'victorinox': L('victorinox*', W, h=0.75),
    'visilab': L('visilab*', '#d2001f', tint=W, h=0.75, blade=True, vinyl=True),
    'fielmann': L('fielmann*', '#00457c', tint=W, h=0.75, blade=True),
    'optic-2000': L('optic 2000*', W, h=0.75),
    'afflelou': L('alain afflelou*|afflelou*', W, h=0.8, fit=0.66),
    'amplifon': L('amplifon*', W),
    # fashion, shoes, sports
    'hm': L('h&m|h&m *|h & m*', W, form='letters', fg='#cc071e', cap=0.72, big=True, blade=True),
    'zara': L('zara', W, form='letters', fg='#151515', cap=0.6, vinyl=True),
    'ca': L('c&a|c & a', W, h=0.95, fit=0.74, blade=True),
    'mango': L('mango', W, h=0.75, fit=0.5, vinyl=True),
    'jack-jones': L('jack & jones*|jack&jones*', W, tint=K, h=0.7),
    'bershka': L('bershka*', K, tint=W, vinyl=True),
    'pull-bear': L('pull & bear*|pull&bear*', W, form='letters', fg='#1b1b1b', cap=0.36, vinyl=True),
    'stradivarius': L('stradivarius*', W, form='letters', fg='#1b1b1b', cap=0.36, vinyl=True),
    'benetton': L('united colors of benetton*|benetton*', 'art', h=0.85, fit=0.9),
    'tezenis': L('tezenis*', W, h=0.8, fit=0.7),
    'intimissimi': L('intimissimi*', W, tint='#2b2622'),
    'hunkemoller': L('hunkemöller*', W),
    'beldona': L('beldona*', W, tint=K, fit=0.4),
    'promod': L('promod*', W, tint=K),
    'pimkie': L('pimkie*', W),
    'esprit': L('esprit', '#e2001a', tint=W, h=0.75),
    'levis': L("levi's*|levis*", W, h=0.9, fit=0.86, blade=True),
    'maje': L('maje', W, form='letters', fg='#1b1b1b', cap=0.36),
    'zadig-voltaire': L('zadig*', K, tint=W, fit=0.46),
    'armani': L('emporio armani*|giorgio armani*|armani*', K, tint=W, fit=0.4),
    'boss': L('boss*|hugo boss*', W, form='letters', fg='#1b1b1b', cap=0.42),
    'lacoste': L('lacoste*', W, form='letters', fg='#1c3f2a', cap=0.32),
    'louis-vuitton': L('louis vuitton*', W, form='letters', fg='brass', cap=0.55),
    'hermes': L('hermès*|hermes*', W, form='letters', fg='brass', cap=0.3),
    'bally': L('bally*', W, form='letters', fg='#1a1a1a', cap=0.32),
    'longchamp': L('longchamp*', W, form='letters', fg='#1a1a1a', cap=0.5),
    'bompard': L('bompard*|eric bompard*|éric bompard*', W, h=0.7),
    'pkz': L('pkz*', K, tint=W, vinyl=True),
    'bongenie': L('bongenie*|bongénie*', W, form='letters', fg='#2a2622', cap=0.4),
    'tally-weijl': L('tally weijl*', W, h=0.75),
    'new-yorker': L('new yorker*', W, h=0.75),
    'snipes': L('snipes*', K),
    'foot-locker': L('foot locker*', W, h=0.75, blade=True),
    'blue-tomato': L('blue tomato*', W, h=0.8, fit=0.76),
    'ochsner-sport': L('ochsner sport*', W, h=0.8),
    'bata': L('bata', W, h=0.75, blade=True),
    'we': L('we', W, tint=K),
    'chicoree': L('chicorée*|chicoree*', W, h=0.85, fit=0.8),
    'zebra': L('zebra', W, tint=K),
    'claires': L("claire's*|claires*", W, h=0.7),
    'lovisa': L('lovisa*', W, h=0.75, fit=0.72),
    'petit-bateau': L('petit bateau*', W, h=0.9, fit=0.84),
    'decathlon': L('decathlon*', W, h=0.9, blade=True),
    'ochsner-shoes': L('ochsner shoes*', W, h=0.85, fit=0.7),
    'transa': L('transa', '#1c1c1c', h=0.85, fit=0.8),
    'baechli': L('bächli*|baechli*', W, h=1.0, fit=0.86),
    'sandro': L('sandro', W, form='letters', fg='#1b1b1b', cap=0.3),
    'vero-moda': L('vero moda*', W, form='letters', fg='#1b1b1b', cap=0.3),
    'american-vintage': L('american vintage*', W, tint=K, fit=0.66),
    'apm-monaco': L('apm monaco*', W, tint=K, h=0.9, fit=0.74),
    'bolia': L('bolia*', K, tint=W, fit=0.5),
    'bucherer': L('bucherer*', W, form='letters', fg='#1a1a1a', cap=0.4),
    'tissot': L('tissot*', W, h=0.7),
    'calzedonia': L('calzedonia*', W, h=0.8, fit=0.66),
    'calida': L('calida*', W, tint=K, fit=0.5),
    'carhartt': L('carhartt*', K, tint=W, h=0.85, fit=0.7),
    'depot': L('depot', W, fit=0.46),
    'falconeri': L('falconeri*', K, tint=W, fit=0.42),
    'kookai': L('kookaï*|kookai*', W, form='letters', fg='#1b1b1b', cap=0.4),
    'jld': L('jean louis david*', '#1a1a1a', tint=W, fit=0.5),
    'acuitis': L('acuitis*', W, h=0.8, fit=0.7),
    'oakberry': L('oakberry*', '#4b1d6b', tint=W, fit=0.5),
    # home, gifts, travel, cars, leisure
    'flying-tiger': L('flying tiger*', W, h=0.8),
    'gifi': L('gifi*', W, h=1.0, fit=0.86, blade=True),
    'ottos': L("otto's", '#a5082c', h=1.0, fit=0.9),
    'nature-decouvertes': L('nature et découvertes*|nature & découvertes*', W, h=0.8, fit=0.74),
    'sixt': L('sixt*', '#ff5f00', h=0.75),
    'europcar': L('europcar*', 'art', h=0.8, fit=0.9),
    'tesla': L('tesla*', W, tint=K),
    'polestar': L('polestar*', 'art', h=0.8, fit=0.95),
    'avis': L('avis', W, h=0.7),
    'hertz': L('hertz*', '#ffd100', h=0.75, fit=0.72),
    'tui': L('tui|tui *', W, h=0.75, fit=0.7),
    'kuoni': L('kuoni*', W, h=0.75),
    'activ-fitness': L('activ fitness*', 'art', h=1.0, fit=0.96, blade=True),
    'pathe': L('pathé*|pathe*', W, form='letters', fg='#ffd200', cap=1.6, big=True),
    'ibis': L('ibis|ibis lausanne*|ibis budget*', W, h=0.9, fit=0.84, blade=True),
    'movenpick': L('mövenpick ice*', W, h=0.7),
    'moxy': L('moxy*', W, form='letters', fg='#e6007e', cap=0.7),
}


def _hit(pat, s):
    p = pat.strip('*').lstrip('~')
    if s == p:
        return True
    if pat[0] == '~':
        return re.search(r'(?<!\w)' + re.escape(p) + r'(?!\w)', s) is not None
    return pat[-1] == '*' and s.startswith(p) and not s[len(p.rstrip()):][:1].isalpha()


def logo_of(brand, name):
    """(logo key, style) for a POI's brand tag and name, or (None, None). The name decides before the brand tag, the
    longest pattern wins."""
    for s in (name, brand):
        s = (s or '').lower().replace('’', "'").strip()
        hits = [(len(pat), k) for k, st in LOGOS.items() for pat in st['names'] if s and _hit(pat, s)]
        if hits:
            k = max(hits)[1]
            return k, LOGOS[k]
    return None, None
