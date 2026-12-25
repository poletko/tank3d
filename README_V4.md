# Ironclad Arena V4
V3 (see README_V3.md) and:
- map size 10 km (`SIZES.huge`); on big maps trees, stones and fine ground are made when somebody comes near (`growCell`, `groundPiece`)
- villages with names (`placeVillages`), roads (`buildRoads`, `findWay`), bridges (`decks`, `deckAt`)
- game mode Villages (`CAP`, `updateCapture`, `choosePlaces`); full map (`drawBigMap`)
- tanks to choose (`PLAY_KINDS`), two kinds of shells (`Tank.ammo`), crate items: mines, smoke, air strike (`ITEMS`, `useItem`)
- weather (`withWeather` in `src/look.js`), search lights at night (`beams`)
- computer tanks look for a way (`findRoute`), use cover, items and shells (`Bot`)
- settings in `ironclad.v4.*` (V3's are taken over once); network codes start with IA4
- Tests: `python3 tools/test.py [--webkit] [--only] [--net] [--shots DIR]`
