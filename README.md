# God Sim (working title) v0.1

A top-down god simulation that runs in the browser: plain HTML/JS/Canvas, no build step, no assets required.
You are the god. A few villages live on their own: they work, eat, sleep, make friends, marry, have children, grow old and die, and they vote on big decisions. You can watch, bless, or ruin them.

- **Run:** open `index.html` through any static server (`python3 -m http.server`) or use the GitHub Pages site.
- **OBS browser source:** 1920x1080, URL `.../index.html?ui=0` hides the interface (press `H` to toggle it). Add `&seed=123&villages=2&speed=3`.
- **Controls:** pick a power (keys 1-8) and click the map; right-click / 🖐 inspects a villager. Drag or WASD to pan, wheel to zoom, Space pauses, `,` `.` change speed, H hides UI.
- **Seed:** `?seed=1234&villages=2` (1-3 villages). Same seed = same world and same starting people.

## Files
`sim.js` (simulation, no DOM, also runs in Node), `render.js`, `assets.js` (sprite loader + code-drawn fallbacks), `main.js` (UI and input), `ASSETS.md` (art spec), `tools/` (headless playtests).

## Headless playtests
`node tools/playtest.js <seed> <years> <villages> [v]`, `node tools/wartest.js`, `node tools/powertest.js`, `python3 tools/browser_qa.py` (Playwright).
