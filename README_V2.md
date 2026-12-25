# Ironclad Arena V2
Poletko's Ironclad Arena with a new look and controls; the rules are the original's. The original is in `../original` and is never changed.
- `src/game.js` (was inside index.html), `src/style.css`, `src/look.js`: sky, ground, water, trees, grass; every country is one entry in `THEMES`
- view from behind or from the turret (`Tank.updateCamera`; `eye` is where the sight looks from, `cam` where the picture is taken)
- `src/touch.js`: touch controls, one set per view. `src/pads.js`: which controller button does what (the same idea as in Tank Arena and Tromostovje)
- `src/music.js`: songs from `/tank-arena/music/`, else `tunes/`; effects and music have their own volume
- fixed: too few starting places on maps with much water (tanks started inside each other and the numbers broke)
- network codes start with IA2, so different versions can't be mixed
- Tests: `python3 tools/test.py [--webkit] [--net] [--shots DIR]`. Raise `BUILD` in `src/game.js` with every release.
