// Every text of the screens, in English. fr.js and de.js have the same keys (test/lang.test.js), plus the cards of the stories
// (blurb.*; their English is in public/data/landmarks/landmarks.json). {x} = filled in by the game. Names of places stay French.
export default {
  'lang': 'Language', 'on': 'On', 'off': 'Off', 'compass': 'N NE E SE S SW W NW', 'decimal': '.', 'key.space': 'Space', 'key.drag': 'Drag',

  'ld.loading': 'Loading {title}', 'ld.start': 'Starting', 'ld.ready': 'Ready', 'ld.go': 'Ride', 'ld.goon': 'Continue ride', 'ld.was': '{n} of {total} stories', 'ld.lake': 'the lake',
  'tip.pedal': 'Pedal', 'tip.steer': 'Steer', 'tip.assist': 'E-assist', 'tip.brake': 'Brake', 'tip.jump': 'Jump', 'tip.look': 'Look around', 'tip.all': 'All controls',
  'load.heightfield': 'Terrain', 'load.terrain': 'Terrain and aerial imagery', 'load.imagery': 'Aerial imagery', 'load.buildings': 'Buildings',
  'load.roads': 'Streets and bridges', 'load.trees': 'Trees', 'load.grass': 'Grass', 'load.water': 'The lake', 'load.boats': 'Boats', 'load.shore': 'The shore',
  'load.docks': 'Bike stations', 'load.sky': 'Sky and light', 'load.clouds': 'Clouds', 'load.boundary': 'City limits', 'load.horizon': 'The Alps', 'load.props': 'Street furniture',
  'load.walls': 'Walls', 'load.stairs': 'Stairs', 'load.signs': 'Signs', 'load.venues': 'Cafés and terraces', 'load.landmarks': 'Landmarks',
  'load.heroes': 'Famous buildings', 'load.hero-lakeside': 'By the lake', 'load.subways': 'Underpasses', 'load.underpass': 'The arch at the station',
  'load.rail': 'Railway', 'load.metro': 'Metro', 'load.traffic': 'Traffic', 'load.people': 'People in the streets', 'load.audio': 'Sound',
  'load.flyover': 'Flight path', 'load.warmup': 'Warming up the graphics',

  'fly.ouchy': 'Château & harbour', 'fly.avenue': '+75 m up to the station', 'fly.land': '↑ / W to pedal', 'fly.skip': 'Skip intro',
  'air.up': 'V: take off', 'air.move': 'Fly', 'air.height': 'Up, down', 'air.fast': 'Fast', 'air.land': 'Back on the bike', 'air.nowhere': 'No street near here', // src/ui/fly/index.js

  'hud.altitude': 'Altitude', 'hud.grade': 'Grade', 'hud.assist': 'Assist', 'hud.help': 'Help', 'hud.map': 'Map', 'hud.menu': 'Menu',
  'hud.nofull': 'Fullscreen not available here', 'map.you': 'You', 'map.dock': 'Bike station', 'map.go': 'Click a red station to go there', 'map.locked': 'Ride past to discover', 'story': 'Story', 'stories': 'Stories', 'near': 'Near {name}',
  'docks.found': 'Station discovered: {name}', 'post.again': 'Listen again:',
  'sound.on': 'Sound on', 'sound.off': 'Sound off',
  'first': 'Ride anywhere.', 'first.her': 'Ride anywhere. Noélie has {n} stories for you.', 'first.alone': 'Ride anywhere. {n} stories to discover.',

  'ctl.title': 'Controls', 'ctl.riding': 'Riding', 'ctl.town': 'Around town', 'ctl.screen': 'Interface',
  'ctl.pedal': 'Pedal', 'ctl.back': 'Brake, then walk back', 'ctl.left': 'Steer left', 'ctl.right': 'Steer right',
  'ctl.assist': 'E-assist: hold for a push uphill', 'ctl.jump': 'Jump: kerbs, steps, benches, low walls', 'ctl.respawn': 'Back to the last safe spot',
  'ctl.again': 'Hear a story again', 'ctl.bell': 'Ring the bell: Noélie answers', 'ctl.ask': 'Point to the nearest story',
  'ctl.camera': 'Camera: first person, chase, cinematic', 'ctl.look': 'Look around: hold the mouse button and drag',
  'cam.chase': 'Camera: chase', 'cam.first': 'Camera: first person', 'cam.cinematic': 'Camera: cinematic', 'turbo.on': 'ADHD mode on: 80 km/h with Shift', 'turbo.off': 'ADHD mode off',
  'cam.other': 'Press C for the view from behind',
  'ctl.skip': 'Skip the intro flight',
  'ctl.map': 'Map: small / large', 'ctl.help': 'This help', 'ctl.sound': 'Sound on / off', 'ctl.full': 'Fullscreen', 'ctl.menu': 'Pause menu',
  'help.or': 'or', 'help.close': 'to close',
  'help.1': 'Ride anywhere, in any order, from Ouchy on the lake up to the cathedral.',
  'help.2': 'Circles on the map are stories. Ride close and Noélie tells you one; press T and she points to the nearest.',
  'help.3': 'Squares are bike stations. Ride past to discover them: then click one on the large map (M) or choose it in the pause menu (Esc) to go there. Hold Shift when the street gets steep.',
  'help.credits': 'Full credits in the pause menu (Esc).',

  'menu.paused': 'Paused', 'menu.resume': 'Resume', 'menu.quality': 'Quality', 'menu.docks': 'Stations', 'menu.new': 'New ride', 'menu.credits': 'Credits',
  'menu.count': 'Stories {n}/{total}',
  'q.shadows': 'Shadows', 'q.shadows.note': 'Sun shadows from buildings, trees and you', 'q.res': 'Resolution', 'q.res.note': 'Lower is smoother on laptops',
  'q.sharp': 'Sharp', 'q.fast': 'Fast', 'q.high': 'Preset: high.', 'q.low': 'Preset: low.', 'q.lightest': 'Start with {code} for the lightest version.',
  'st.lead': '{n} of {total} found. No order, no hurry.', 'st.all': 'All {total} found.', 'st.again': 'Listen again whenever you like.',
  'st.found': 'Found', 'st.found.listen': 'Found: listen again', 'st.open': 'Still out there, nearest first', 'st.listen': 'Listen',
  'her.lead': 'Your guide, on the radio from the cathedral’s tower. Ring with B and she answers. Press T and she points to the nearest story.',
  'her.voice': 'Voice', 'her.subtitles': 'Subtitles', 'her.up': 'Click and drag up to look up', 'her.look': 'Look this way: click and drag', 'docks.lead': 'Ride past a station to discover it. After that you can start again from here or click it on the map (M).', 'docks.all': 'You have discovered them all. Start again from wherever you like.',
  'docks.open': 'Discovered', 'docks.go': 'Go there',
  'new.lead': 'Start again with the opening flight and all {n} stories still to discover. What you have found is forgotten. Your settings stay.', 'new.go': 'Start again',

  'cr.lead': 'Lausanne rebuilt from open data. Thank you to everyone who maps and measures it.', 'cr.wait': 'Collecting data sources…',
  'cr.layers': 'Data used, layer by layer',
  'cr.small': 'Bike stations are generic and stand at former bike-share sites and main squares; no operator is represented. Rendered with three.js.',
  'cr.swisstopo': 'swissALTI3D terrain, swissSURFACE3D (LiDAR: tree positions and heights), swissBUILDINGS3D 3.0, SWISSIMAGE aerial imagery',
  'cr.osm': 'Streets, paths, trees, places — Open Database License (ODbL)',
  'cr.overture': 'Buildings, places, segments — CDLA-Permissive-2.0 / ODbL where derived from OSM',
  'cr.tiles': 'Distant terrain — EU-DEM produced using Copernicus data and information funded by the European Union; SRTM and GMTED2010 courtesy of the U.S. Geological Survey; ETOPO1 by NOAA',
  'cr.fso.who': 'Federal Statistical Office (FSO)', 'cr.fso': 'Federal Register of Buildings and Dwellings (GWR/RegBL): construction periods for the façade styles',
  'cr.fonts.who': 'Fonts on signs', 'cr.fonts': 'Libre Baskerville, Bebas Neue, Oswald, Barlow Condensed, Josefin Sans, Playfair Display, Montserrat and others — SIL Open Font License 1.1 (see public/data/signs/source.json)',
  'cr.logos.who': 'Shop logos', 'cr.logos': 'Trademarks of their owners, shown only to depict the real shops; vector files from Wikimedia Commons and the brands\' own sites (see pipeline/signs/logos/SOURCES.md)',
  'cr.rocketbox': 'The rider, Noélie and the people in the streets: Microsoft Rocketbox avatars, © Microsoft Corporation, MIT License (see LICENSE-rocketbox.txt in public/data/people, public/data/rider and public/data/noelie)',
  'cr.pbr.who': 'ambientCG and Poly Haven', 'cr.pbr': 'PBR material textures, CC0 (public domain): see public/data/materials/*/source.json',
  'cr.sentinel': 'Distant imagery, CC BY 4.0 — contains modified Copernicus Sentinel data 2016',

  'phone.title': 'Play it on a computer', 'phone.text': 'Ride from the lake up to the cathedral, through Lausanne in 3D. The bike is ridden with the keyboard.',
  'phone.send': 'Send me the link', 'phone.copy': 'Copy the link', 'phone.copied': 'Link copied', 'phone.type': 'or type:',
  'phone.try': 'Try it here anyway', 'phone.try.note': 'With a keyboard, 50 MB.', 'phone.alt': 'A cyclist on the Grand-Pont, below the cathedral of Lausanne', // ui/phone.js

  'problem.webgl': 'This game needs WebGL 2, which isn’t available in this browser or was blocked.',
  'problem.try': 'Try a recent Chrome, Edge, Firefox or Safari on a desktop computer, with hardware acceleration turned on.',
  'problem.lost': 'The graphics driver stopped. Reload the page or restart the browser.',
};
