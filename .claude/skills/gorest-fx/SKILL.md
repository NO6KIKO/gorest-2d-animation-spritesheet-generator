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
node packages/gorest-fx/cli/fx.ts list nova            # search ids, names, tags
node packages/gorest-fx/cli/fx.ts list slash fire
```

Ids are `element/name` (`holy/radiant-nova`, `fire/flame-slash`, `combo/meteor-strike`). A query can also be
an element (`holy`), an archetype (`slash`), a glob (`fire/*`), or a comma list. If nothing fits, the answer is
usually an existing archetype in another element (`--element`) or a recipe (§4), not new code.

## 2. Review the frames yourself

```bash
node packages/gorest-fx/cli/fx.ts review holy/radiant-nova,fire/flame-slash --zoom 2   # every frame, labelled
node packages/gorest-fx/cli/fx.ts styles holy/radiant-nova                             # one GIF, all 7 styles
```

Open the PNG/GIF it prints with your image tool before you report on an effect: read the silhouette at 1x,
the hold on the impact beat, and whether the last frame is empty. §6 lists common faults.

## 3. Render and export

```bash
node packages/gorest-fx/cli/fx.ts render holy/radiant-nova --style pixel --scale 1 --out fx-out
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
  effect sits in the same colour world. `examples/with-character.ts` makes a before/after GIF.
- `--seed 7` — reroll every random choice (particle angles, sizes, delays) while keeping the recipe.
- `--flip` — mirror horizontally; directional effects are authored pointing right.
- `--params '{"size":1.4,"count":20}'` — the archetype's own knobs (see `defaults` in its source).
- `--opts '{"colors":5,"outline":"all","glow":0.5,"palette1":"gameboy"}'` — style knobs:
  `colors` (pixel ramp length), `dither`, `outline` (`solid`|`all`|`none`), `glow` (0..1),
  `palette1` (onebit: `mono`, `playdate`, `gameboy`, `amber`, `phosphor`), `jag` (paper/ink edge
  roughness), `accent:"off"` (ink without vermilion), `ink:"#33ff66"` (ascii single colour).

**In an engine:** use `meta.gorestFx.pivot` as the sprite origin, point sampling, lossless textures, and each
frame's own `duration` (the frames are not evenly spaced). Trigger gameplay from the phase tags — apply damage
when the `hit`/`strike`/`impact` tag starts rather than after a hand-tuned delay.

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
  dissipation 70–100 ms. Frames come from the beats, not from a fixed fps.
- `draw(c, out)` pushes primitives for normalised time `c.t` (0..1) and keeps no state between calls.
  Randomness comes only from `R(c, i, k)` / `RR(c, a, b, i, k)` (keyed by particle and purpose); motion
  helpers are `fly()` (ballistic), `grain()` (a particle in the element's own grain), `smoke()` (a lit
  puff) and `flash()` (the bright impact beat).
- Units: 1 = one pixel of a 32 px character at scale 1; x right, y down. The origin is set by `anchor`:
  `ground` = the floor line under the character, `center` = the point of impact, `hand` = the muzzle or palm.
  Author directional motion pointing right.
- One-shots must be (almost) empty by t ≈ 0.95. Loops repeat with whole cycles only: `fract(t * k + phase)`
  with integer k, `sin(TAU * t * k)`, `periodicNoise`.
- Archetypes never choose colours: they set heat and material, and the element plus the style do the rest.

## 6. Lint, look, fix one thing, repeat

```bash
node packages/gorest-fx/cli/fx.ts check all                      # pixel style
node packages/gorest-fx/cli/fx.ts check fire --styles neon,paper
```

`check` reports frame counts over budget, empty frames in the middle, one-shots whose last frame is not
empty, soft alpha or too many colours in a pixel style, and effects too faint to read. Then review the
frames (§2) and fix the biggest problem first:

| symptom | likely cause → change |
|---|---|
| the hit has no weight | the impact beat is too short or not hot enough → hold a 1-frame beat at heat 1 for 60–100 ms; throw with `ease.outExpo` |
| shapes blur together at 1x | too many small primitives or too little heat contrast → fewer, larger shapes; core heat ≥ 0.9, edges 0.3–0.5; `colors: 4–5` |
| noisy single pixels | dither too strong on thin smoke → lower `dither` or enlarge the puffs (isolated smoke pixels are already removed) |
| particles move in lockstep | identical parameters per particle → key size, speed, delay and lifetime on `RR(c, …, i, k)` |
| last frame vanishes abruptly | nothing decays before the end → scale `r`, lower `a`, or drop heat as t approaches 0.95 |
| loop jumps when it wraps | non-integer cycle counts → `check` compares t = 0 with t = 1; use integer k |
| colours clash with the hero | default element ramp → `--match sprite.png` or `--palette` |
| glow overwhelms the sprite | additive layer too strong → `--opts '{"glow":0.3}'` or skip `_glow.png` |

## Rules

- New effects are recipes or archetypes written in this package. Do not copy code or text from other effect
  libraries.
- Keep motifs generic: do not reproduce effects, characters or logos from an existing game.
- Keep `npm run lint` clean after code changes.
