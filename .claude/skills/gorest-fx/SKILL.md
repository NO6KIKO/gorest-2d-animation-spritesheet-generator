---
name: gorest-fx
description: Make, restyle and export 2D game effects (fire, ice, lightning, explosions, slashes, auras, portals, status icons, weather, 380+ ready-made) as sprite sheets in pixel art, 1-bit, ASCII, neon, papercraft, ink or anime-cel style, timed like hand animation, matched to a character's palette, with Aseprite JSON and Godot SpriteFrames. Use when someone wants game VFX, a spell or hit effect, an effect sprite sheet, an effect in a particular art style, or effects that match their character.
---

# gorest-fx

Effects are **data, then style**. An *archetype* (burst, nova, slash, beam, portal…) is a motion that
emits style-free shapes — discs, tapered lines, rings, polygons, glints — each with a **heat** (0 = the
darkest step, 1 = white-hot) and a **material** (core, smoke, solid, accent). An *element* (fire, ice,
lightning, water, poison, holy, shadow, arcane, earth, wind, blood, nature, tech, gold) gives the shapes
their colours (Oklab ramps) and their grain (fire throws blobs, ice throws shards, water throws drops that
fall). A *style* decides what heat looks like on screen. A *recipe* is one line of data pairing them.

Everything runs on Node 22+ with no install: `node packages/gorest-fx/cli/fx.ts …`.

## 1. Find an effect

```bash
node packages/gorest-fx/cli/fx.ts list                 # all 384
node packages/gorest-fx/cli/fx.ts list frost           # search ids, names, tags
node packages/gorest-fx/cli/fx.ts list slash fire
```

Ids are `element/name` (`ice/frost-nova`, `fire/flame-slash`, `combo/meteor-strike`). A query can also be an
element (`ice`), an archetype (`slash`), a glob (`fire/*`), or a comma list.

## 2. Look before you hand anything over

```bash
node packages/gorest-fx/cli/fx.ts review ice/frost-nova,fire/flame-slash --zoom 2   # every frame, labelled
node packages/gorest-fx/cli/fx.ts styles ice/frost-nova                              # one GIF, all 7 styles
```

Open the PNG/GIF it prints with your image tool and judge it like a picky artist (table in §6). Never
describe an effect you have not looked at.

## 3. Render and export

```bash
node packages/gorest-fx/cli/fx.ts render ice/frost-nova --style pixel --scale 1 --out fx-out
```

writes `fx-out/<id>/<style>/`:

| file | what |
|---|---|
| `<name>.png` | the sheet (indexed PNG for pixel styles: tiny, exact palette) |
| `<name>_glow.png` | pixel styles only: an **additive light layer**, same grid. Blend it "add" in the engine, tint it, or drop it. The colour sheet itself never has soft alpha. |
| `<name>.json` | Aseprite hash JSON: per-frame `duration`, one frame tag per **phase** (`charge`, `hit`, `burst`, `fade`…), `meta.gorestFx` with pivot, loop, ramps |
| `<name>.tres` | Godot 4 `SpriteFrames` with per-frame relative durations |
| `<name>.gif` | preview at the real timing |
| `contact.png` | every frame with phase and hold |

Options:

- `--style pixel|onebit|ascii|neon|paper|ink|cel`
- `--scale 0.5|1|2` — 1 suits a 32 px tall character, 0.5 a 16 px one, 2 a 64 px one. The effect is
  re-rasterised at that size (not upscaled), so detail stays 1 px wide.
- `--element ice` — re-cast any recipe in another element.
- `--palette "#1a1c2c,#5d275d,#b13e53,#ef7d57,#ffcd75"` — your own main ramp, any length; it is
  resampled by lightness in Oklab.
- `--match hero.png` — snap the ramps to a character's palette (and adopt its darkest colour), so the
  effect looks drawn by the same hand. `examples/with-character.ts` makes a before/after GIF.
- `--seed 7` — a different but equivalent take. `--flip` — face left (effects face right).
- `--params '{"size":1.4,"count":20}'` — the archetype's own knobs (see `defaults` in its source).
- `--opts '{"colors":5,"outline":"all","glow":0.5,"palette1":"gameboy"}'` — style knobs:
  `colors` (pixel ramp length), `dither`, `outline` (`solid`|`all`|`none`), `glow` (0..1),
  `palette1` (onebit: `mono`, `playdate`, `gameboy`, `amber`, `phosphor`), `jag` (paper/ink edge
  roughness), `accent:"off"` (ink without vermilion), `ink:"#33ff66"` (ascii single colour).

**In a game:** set the sprite's origin to `meta.gorestFx.pivot`, nearest-neighbour filtering, no
compression, play each frame for its `duration`. Fire gameplay events on the phase tags (deal damage on the
first frame of `hit`/`strike`/`impact`, not at a guessed time). One-shots end empty; loops are seamless.

## 4. A new effect without code: a recipe

Most requests are a recipe — an archetype, an element and parameters, optionally with layers:

```json
{
  "id": "custom/storm-meteor",
  "name": "Storm meteor",
  "archetype": "rain",
  "element": "lightning",
  "params": { "count": 1, "size": 1.5, "spread": 0 },
  "layers": [
    { "archetype": "burst", "element": "fire", "params": { "ground": true }, "from": 0.2, "to": 1 },
    { "archetype": "shockwave", "params": { "squash": 0.3 }, "from": 0.2, "to": 0.7 }
  ]
}
```

```bash
node packages/gorest-fx/cli/fx.ts recipe storm-meteor.json --style paper
```

`from`/`to` place a layer in the recipe's time; `dx`/`dy` move it. A `timeline` array overrides the beats:
`[{ "name": "hit", "span": 0.1, "frames": 1, "ms": 90 }, …]`. To keep it, add a row to `TABLE` or
`COMBOS` in `src/catalog.ts`.

## 5. A new motion: an archetype

Only when no archetype moves the right way. Add it to `src/archetypes/` and register it in
`archetypes/index.ts`. The contract:

- `timeline(params)` returns **beats with a frame budget**: `[["anticipation", span, frames, ms], …]`.
  One-shots are 6–16 frames; an impact beat is 1 frame held 60–100 ms; fast motion 35–50 ms frames,
  dissipation 70–100 ms. Never sample a fixed fps.
- `draw(c, out)` pushes primitives for normalised time `c.t` (0..1). It must be a **pure function of t**:
  no state between frames, no `Math.random`, no clock — use `R(c, i, k)` / `RR(c, a, b, i, k)` for
  per-particle randomness, `fly()` for ballistic motion, `grain()` to draw a particle in the element's own
  grain, `smoke()` for lit puffs, `flash()` for the hero frame.
- Units: 1 = one pixel of a 32 px character at scale 1; x right, y down; (0, 0) is the anchor (feet for
  `ground`, impact point for `center`, muzzle/hand for `hand`). Face right.
- One-shots draw nothing (or nearly) by t ≈ 0.95. Loops use whole cycles: `fract(t * k + phase)` with
  integer k, `sin(TAU * t * k)`, `loopNoise`.
- Never pick colours in an archetype. Say heat and material; the element and style do the rest.

## 6. Check, then fix the worst thing, then look again

```bash
node packages/gorest-fx/cli/fx.ts check all                      # pixel style
node packages/gorest-fx/cli/fx.ts check fire --styles neon,paper
```

It flags over-budget frame counts, empty frames mid-effect, one-shots that don't clear, soft alpha or too
many colours in a pixel style, and unreadable effects. Then look:

| you see | fix |
|---|---|
| floaty, no punch | a 1-frame white hero beat held 60–100 ms, `ease.outExpo` for the throw, shorter fast beats |
| mush at 1x | fewer, bigger shapes; heat contrast (core 0.9+, edge 0.3–0.5); fewer colours (`colors: 4–5`) |
| speckle | lower `dither`, or larger smoke puffs; lone smoke pixels are removed automatically |
| stiff, mechanical | vary every particle's size, speed, delay and life with `RR(...)` |
| pops off at the end | shrink, fade alpha (`a`) or cool heat before t = 0.95 |
| seam in a loop | integer cycles only; `check` compares t = 0 and t = 1 |
| clashes with the character | `--match sprite.png`, or `--palette` from the game's palette |
| too much glow | `--opts '{"glow":0.3}'` or drop `_glow.png` |

## Rules

- Write new effects as recipes or archetypes in this package. Do not paste code from other effect
  libraries; borrow ideas only.
- Generic motifs only: never recreate a specific game's effects, characters or logos.
- Keep `npm run lint` clean after code changes.
