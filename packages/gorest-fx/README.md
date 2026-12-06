# gorest-fx

**384 code-drawn 2D game effects, in 7 art styles, timed like hand animation.**
Fire, ice, lightning, explosions, slashes, beams, auras, portals, status icons, weather and more —
rendered as sprite sheets for any engine, matched to your character's palette, in pixel art, 1-bit,
ASCII, neon, papercraft, ink or anime-cel style. No dependencies, no install: Node 22+ runs it directly.

<p align="center"><img src="docs/highlights_pixel.gif" width="720" alt="24 pixel-art effects playing: explosion, frost nova, lightning strike, slash, meteor, portal, heal, tornado, torch and more"></p>

```bash
node packages/gorest-fx/cli/fx.ts list nova                        # find
node packages/gorest-fx/cli/fx.ts review holy/radiant-nova         # look at every frame
node packages/gorest-fx/cli/fx.ts render holy/radiant-nova --style paper --scale 2
node packages/gorest-fx/cli/fx.ts styles fire/fire-explosion        # one effect, all 7 styles
npm run fx:view                                                    # browse all effects at http://localhost:4173
```

## Same effect, seven styles

<p align="center"><img src="docs/styles_fire-explosion.gif" width="900" alt="A fire explosion rendered in pixel, 1-bit, ASCII, neon, papercraft, ink and cel styles side by side"></p>

| style | what heat becomes |
|---|---|
| `pixel` | hard hue-shifted ramp steps, 1-bit alpha, ordered dither for translucency, rim shading, a separate additive glow layer |
| `onebit` | one ink (or a 4-shade handheld palette); heat becomes dither density |
| `ascii` | glyph cells: density picks the character, stroke direction picks `/ | \ -` |
| `neon` | contours become glowing tubes with a hot core line and bloom |
| `paper` | stacked cut-paper sheets with cast shadows, lit cut edges, fibre grain, boiling on twos |
| `ink` | sumi brush: washes, dry-brush gaps along the stroke, a vermilion hot core |
| `cel` | anime FX: three flat bands and a thick dark contour |

<p align="center"><img src="docs/highlights_paper.gif" width="720" alt="The same 24 effects in the papercraft style: stacked cut-paper sheets with cast shadows"></p>

## How it works

An effect is **data, then style**:

1. An **archetype** (36 of them: burst, nova, impact, slash, beam, pillar, strike, portal, aura, orbit,
   weather…) is a motion. For a normalised time `t` it emits style-free primitives — discs, tapered lines,
   rings, polygons, glints — each with a **heat** (0 = darkest step, 1 = white-hot) and a **material**
   (core, smoke, solid, accent). It never picks a colour or a pixel.
2. An **element** (14: fire, ice, lightning, water, poison, holy, shadow, arcane, earth, wind, blood,
   nature, tech, gold) gives the matter its Oklab ramp specs and its grain: fire throws blobs that rise and
   smoke, ice throws shards, water throws drops that fall, lightning throws zig-zag sparks that flicker.
3. A **style** rasterises the primitives into a shared "matter field" (material, heat, opacity, stroke
   direction per pixel) and draws it its own way.
4. A **recipe** — one line of data — names an archetype, an element, parameters and optional layers.
   The catalog is 372 recipes plus 12 layered combos.

**Timing is a frame budget, not a sample rate.** Each archetype declares beats —
`flash 1 frame × 60 ms, blast 3 × 50 ms, billow 4 × 70 ms, fade 3 × 90 ms` — so a one-shot is 7–16
frames with held impact frames, and exports keep per-frame durations and phase tags.

**Palettes are built, not listed.** Ramps are generated in Oklab by lightness with cool shadows and warm
highlights, any length. `--palette` resamples your colours by lightness; `--match sprite.png` snaps the
ramps to a character's palette and adopts its darkest colour.

**Scale re-rasterises.** `--scale 0.5 | 1 | 2` redraws at 16, 32 or 64 px character size with 1 px detail,
instead of upscaling.

## Exports

`render` writes the sheet (indexed PNG for pixel styles), `_glow.png` (additive light layer), Aseprite JSON
(per-frame `duration`, a frame tag per phase, `meta.gorestFx` pivot/loop/ramps), a Godot 4 `SpriteFrames`
`.tres`, a preview GIF and a contact sheet. `check` lints frame budgets, empty frames, one-shots that do not
clear, soft alpha or palette bloat in pixel styles, and loop seams.

## Layout

```
src/math.ts color.ts prims.ts field.ts kit.ts   core: rng/noise/easing, Oklab ramps, primitives, matter field, particle kit
src/archetypes/   oneshots.ts spells.ts loops.ts  36 motions
src/elements.ts   14 materials
src/styles/       pixel.ts (pixel, onebit) smooth.ts (ascii, neon, paper, ink, cel)
src/catalog.ts    384 recipes
src/render.ts     recipe → frames;  src/check.ts lint
src/export/       png.ts (indexed PNG + decoder) gif.ts (animated GIF) sheet.ts (pack, Aseprite, Godot, previews)
cli/fx.ts         list · render · recipe · review · styles · check · gallery
examples/with-character.ts   an effect next to a sprite, before/after palette matching
../../.claude/skills/gorest-fx/SKILL.md   agent skill: find, look at, customise, write and check effects
```

The engine (`src/`) has no Node imports except through the CLI, so it also runs in the browser.

Code is MIT like the rest of the repository. Rendered example media under `docs/` follows the repository's
media policy (`public/ASSET_LICENSE.md`).

## Acknowledgements

Thanks to [pixelfx](https://github.com/patch-gg/pixelfx) (MIT, Patch) for ideas we learned from: keeping the
additive glow in its own layer, ordered-dither transparency, and giving agents a render, look and refine loop.
gorest-fx is a separate design (data recipes over archetypes, elements and styles) and shares no code or text
with it.
