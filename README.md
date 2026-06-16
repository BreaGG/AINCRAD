# AINCRAD · Floor 1 — *The Town of Beginnings*

A small browser game built with **WebGL** and **Three.js**, inspired by the
floating castle **Aincrad** from *Sword Art Online*.

A single floor rendered as a living world enclosed within a colossal floating
fortress: rolling grasslands and forests, a walled town of timber-and-plaster
houses around a fountain plaza, a meandering river, and the great metallic
pillars that hold up the next floor — their tops vanishing into a warm,
melancholic haze. Townsfolk wander the streets, deer and boar roam the wilds,
and beyond the walls dire wolves, fallen knights, cave spiders and stone golems
wait for anyone brave enough to leave the safety of the town.

> *Aincrad does not feel like a world built for the player — it feels like a
> world that existed long before their arrival and will continue long after
> they are gone.*

---

## ▶ Play it

The game uses native ES modules, so it must be served over HTTP (opening
`index.html` from `file://` will not work). No build step is required.

**Option A — Node**
```bash
npm start
# then open http://localhost:5173
```

**Option B — Python**
```bash
python3 -m http.server 5173
# then open http://localhost:5173
```

Three.js is loaded in the browser from a CDN via an
[import map](https://developer.mozilla.org/docs/Web/HTML/Element/script/type/importmap),
so the only thing you need is a static file server and an internet connection.

Then click **LINK START**.

---

## 🎮 Controls

| Input | Action |
|------|--------|
| **W A S D** | Move |
| **Shift** | Sprint (uses stamina) |
| **Mouse** | Look / orbit camera |
| **Mouse wheel** | Zoom camera |
| **Left click** | Sword attack |
| **Right click** | Raise shield / guard |
| **Space** | Dodge roll (brief invulnerability) |
| **Esc** | Pause (release mouse) |

> Note: the **A** and **D** strafe keys are intentionally inverted.

You begin just inside the southern gate. Hunt wildlife for sport, or venture
past the walls into the frontier to fight the monsters — but mind your health:
fall in battle and you wake again in the town.

---

## ✨ Features

- **A whole enclosed floor** — rolling, procedurally shaped terrain with a
  carved river, sandy banks, grasslands, forests and highlands, all wrapped in
  warm exponential fog and a distant enclosing wall.
- **The fortress itself** — colossal seam-lit pillars rising to a girdered
  ceiling lost in mist, selling the impossible scale of Aincrad.
- **A living town** — fountain plaza, two rings of timber houses, a blacksmith
  with a glowing forge, a tavern, a stone chapel with a spire, market stalls,
  walls and gate towers.
- **A real ecosystem** — wandering named townsfolk (merchants, guards,
  healers…), grazing deer and boar that flee when approached, and monsters that
  patrol, give chase and attack.
- **Melee combat** — directional sword swings with critical hits, a shield
  guard that reduces damage from the front, dodge rolls, knockback, hit sparks,
  slash arcs and floating damage numbers.
- **Atmosphere** — a custom gradient sky with a low sun, drifting clouds,
  floating motes of pollen, gentle water and wind-swayed grass.
- **A real lo-fi look** — soft rounded low-poly characters and buildings (no
  hard cubes), warm golden-hour light, a dreamy bloom glow, a faded split-tone
  colour grade, film grain and a soft vignette.
- **Stylised, asset-free art** — every character, building and tree is built
  procedurally from primitives, so there is nothing to download.

---

## 🧱 Project structure

```
index.html              Import map, UI overlays, canvas host
css/style.css           HUD / menu styling (an SAO-flavoured interface)
src/
  main.js               Entry point + WebGL capability check
  Game.js               Renderer, world assembly, loop & state machine
  core/
    Config.js           Tunable world/atmosphere/population constants
    Input.js            Keyboard + pointer-lock mouse look
    Utils.js            Math helpers + deterministic value noise
  world/
    Terrain.js          Shared height field, ground mesh, water
    Environment.js      Sky shader, sun, fog, clouds, motes
    Aincrad.js          Pillars, ceiling, outer wall
    Town.js             Buildings, landmarks, walls, spawn points
    Nature.js           Instanced trees, rocks, bushes, grass
  entities/
    CharacterFactory.js Procedural player/NPC/animal/monster models
    Player.js           Third-person controller & combat
    EntityManager.js    Spawning, AI, combat resolution, effects
  ui/
    HUD.js              Vitals, compass, labels, damage numbers, log
test/
  smoke.mjs             Headless DOM-stubbed loop test (`npm test`)
```

### Testing

A headless smoke test stubs a minimal DOM, assembles the entire floor and ticks
the game loop (movement, AI, combat, death/respawn) under Node to catch
regressions without a GPU:

```bash
npm install   # installs three for the test only
npm test
```

---

## 🛠 Built with

- [Three.js](https://threejs.org/) `r160` (WebGL renderer)
- Vanilla ES modules, HTML & CSS — no bundler, no framework

## 📜 Notes & credits

This is a non-commercial fan tribute to the world of **Sword Art Online** /
**Aincrad** created by Reki Kawahara. All geometry, code and art here are
original and built from scratch; no game assets are used. Licensed under MIT
(see `package.json`).
