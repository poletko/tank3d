# Ironclad Arena V3
V2 (see README_V2.md) and:
- maps: `THEMES` in `src/look.js` (summer, winter with frozen lakes, desert, evening), snow or fireflies in the air (`airPoints`), marks of the tracks (`TrackMarks`)
- tanks with more parts; paint burns and plates fall off with the damage (`wearable`, `Tank.wear`), numbers on the turrets
- difficulty: `SKILL` in `src/game.js`; hard ones aim ahead
- modes: all against all, teams (`TEAMS`, `sides`), waves (`KINDS`, `W`, `nextWave`, `updateWaves`, shared lives; record per difficulty in `ironclad.v3.best.*`)
- all of it also over the network; codes start with IA3
- Tests: `python3 tools/test.py [--webkit] [--only] [--net] [--shots DIR]` (`tools/more.py` is the V3 part)
- V3.1: map size 400 m, 1.2 km or 3 km (`SIZES`, `setSize`). Ground in squares with four levels of detail (`buildTerrain`), trees with a simple version for far away, grass is planted around the players (`growGrass`), shadows follow the view (`aimSun`), start and return near the fight (`startPlaces`, `Tank.spawn`)
- V3.2: keyboard setup (`src/keys.js`, tab Keyboard) with pause and quit keys; saved in `ironclad.keys`
