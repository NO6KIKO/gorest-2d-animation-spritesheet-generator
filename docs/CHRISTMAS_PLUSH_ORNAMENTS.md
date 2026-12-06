# Christmas plush ornaments (3D pixel zoo)

Turn any animal, or a photo of your own pet, into a hanging Christmas plush ornament in 3D pixel art.
Every ornament follows the same recipe: a sitting plush body, a red-and-white candy-cane rope harness,
a gold clasp on top, a gold bell on the chest, a Santa hat with holly, blush and bead eyes. It hangs
from its rope, spins 360°, swings a little and wags its tail.

<p align="center">
  <img src="./readme/plush-ornaments/giraffe-turnaround.gif" alt="Giraffe ornament spinning on its rope" width="240" />
  <img src="./readme/plush-ornaments/zoo-grid.png" alt="The 30 built-in plush ornaments" width="520" />
</p>

There is no drawing and no image model in this tool. Each animal is a small voxel model written as
data, and `ornament.py` (numpy only) renders it as pixel art: toon light in five steps with a checker
dither, a dark outline, ambient occlusion and a little fur noise. It runs offline on any computer
with Python, a full animal in about 15 seconds.

## The fast way: ask Claude

1. Open [Claude Code](https://claude.ai/code) (or any coding agent) on this repository, or paste the repo link:
   `https://github.com/NO6KIKO/gorest-2d-animation-spritesheet-generator`
2. Attach a picture of the animal or pet you want (optional; a name is enough).
3. Send this prompt:

```text
Read docs/CHRISTMAS_PLUSH_ORNAMENTS.md and make my animal from the picture as a Christmas plush
ornament with tools/plush-ornament. Add it to tools/plush-ornament/my_animals.py, check the preview
from every side, fix anything that looks off, then render all the outputs and show me the GIFs.
```

Claude writes a short spec for your animal, renders a five-angle preview, compares it with your
picture, adjusts colours, ears, tail or markings, and then renders the turnaround, idle loop,
16-direction sheet and sprite stack. A new animal usually takes two or three preview rounds.

## Doing it yourself

Needs Python 3.9 or newer with `numpy` and `Pillow` (`pip install numpy pillow`).

```bash
cd tools/plush-ornament
python make.py --list                                  # the 30 built-in animals
python make.py giraffe --preview                       # out/giraffe_preview.png: front, 3/4, side, back, side
python make.py giraffe                                 # every output for one animal (about 15 seconds)

cp my_animals.example.py my_animals.py                 # your own animals
python make.py corgi --specs my_animals.py --preview
python make.py corgi --specs my_animals.py
```

<p align="center">
  <img src="./readme/plush-ornaments/corgi-preview.png" alt="Preview sheet of the example corgi from five angles" width="900" />
</p>

### Outputs (in `out/<name>/`)

| File | What it is |
|---|---|
| `<name>_turnaround.gif` | 48-frame 360° spin with the turntable scene, 12 fps, 2x |
| `<name>_idle.gif` | 24-frame idle loop at a front 3/4 angle: swing, tail wag, ear sway |
| `<name>_spin48_sheet.png` | the 48 spin frames, transparent, one row |
| `<name>_idle_sheet.png` | the 24 idle frames, transparent, one row |
| `<name>_16dir_sheet.png` (+ `_4x`) | 16 directions, transparent, one row (frame 0 faces the camera, then turning by 22.5°) |
| `<name>_thumb_4x.png` | transparent thumbnail |
| `<name>_sprite_stack_slices.png` | top-down slices for sprite stacking in Godot, Unity, Phaser or GameMaker (ground slice on the left) |
| `<name>_sheets.json` | frame sizes, fps and the slice size/count |
| `<name>_model.json` | the voxel model that was rendered |

All sheets share one frame size per sheet, so they load straight into any spritesheet player,
including the Spritesheet Only view of this app.

## Writing an animal spec

A spec is one Python dict in `A` (see `my_animals.example.py`; `zoo.py` has 30 worked examples).
The template (`template.py`) builds the plush body, rope, bell and hat; the spec only says what makes
the animal different. Coordinates are design units (1 unit = 3 voxels): x to the right, y away from
the viewer (the face looks toward -y), z up. The head centre is at `(0, -3, 26.5)`; in `zoo.py` that
is `HY, HZ`.

| Key | What it does |
|---|---|
| `name` | display name |
| `fur`, `fur_d`, `fur_l` | main colour, shade (toe lines, default ears), light colour (belly, muzzle, paws) as RGB |
| `ear`, `inner` | ear colour and inner-ear colour |
| `pal` | extra named colours, e.g. `{"spot": (186, 112, 50)}`, usable in any op |
| `head_col`, `cheek_col`, `muzzle_col`, `chest_col` | recolour the head, cheek fluff, muzzle and chest |
| `leg`, `arm`, `paw`, `pad_col` | colours of hind legs, front legs, paws and paw pads; `pads=False`, `toes=False`, `chest=False` turn those off |
| `muzzle` | `dog`, `long` (horse, deer), `short` (cat, bear), `snout` (pig), `beak` (birds, needs `beak`/`beak_d` in `pal`), `flat` (build it yourself in `face_ops`) |
| `ears` | `floppy`, `round` (`ear_r`), `point` (`ear_h`), `long` (rabbit, `ear_h`), `side` (cow, deer, `ear_len`), `flap` (elephant), `none`; `ear_at=(x, z)` moves them |
| `tail` | `dog`, `ball` (`tail_r`), `thin` (with a `tuft` colour), `bushy` (`tail_big`, `tail_tip`, `tail_rings`), `curl`, `flat`, `short`, `none` |
| `head_r`, `neck`, `body_s` | head radii, extra neck height (giraffe 10, alpaca 7), body width |
| `eye=(x, z, r)`, `blush_at=(x, z)`, `blush=False`, `tongue=False`, `cheeks=False` | face placement and switches |
| `hat_s`, `hat_dy`, `hat_dz`, `hat_tip` | hat size, nudge, and which side the tip curls to (`1` right, `-1` left) |
| `body_paint`, `face_under`, `face_paint` | markings: spots, stripes, masks, eye patches (`face_under` goes under the eyes) |
| `body_extra`, `head_extra`, `ear_extra`, `tail_extra`, `hat_extra`, `face_ops` | extra shapes: horns, antlers, manes, trunks, wool puffs, spikes |

Shape helpers from `kit.py`: `E(center, radius, color)` ellipsoid, `C(from, to, radius, color)` capsule,
`T(points, radii, color)` tube, `disk(x, z, r, color)` and `line((x, z), (x, z), width, color)` paint the
front surface. Add `mode="paint"` to recolour existing voxels only, `mode="carve"` to cut, and
`mirror="x"` to repeat on the other side. `zoo.py` also has `spots()`, `stripes()`, `head_stripes()`,
`antlers()` and `spikes()`.

Tips that save rounds:

- Change one thing at a time and re-run `--preview` (about 4 seconds).
- If the hat hides ears, horns or antlers, shrink it (`hat_s` 0.6 to 0.75) or move it (`hat_dy`, `hat_tip=-1`).
- Markings on the face go in `face_under` when they must sit under the eyes (panda patches, raccoon mask).
- Keep the rope and bell: they are what makes it the ornament.

## Raw voxel models

`make.py --model file.json` renders a model written directly as JSON: `palette` (name to RGB),
`material` (`fur` and `gloss` amounts per colour, `flat` colours), `bounds` (`min`/`max` in design
units), `parts` (each with `name`, optional `pivot`, and `ops`), `hang` (`point`, `swing_degrees`),
optional `scene` colours and `glints`. The ops are the shapes above plus `box`, `region`
(`z_above`, `x_below`, ...), `wrap` (rope bands on an earlier part) and `twist` (candy-cane stripes).
Every `<name>_model.json` that `make.py` writes is a complete example.

## Credits and licence

- The code in `tools/plush-ornament/` is MIT, like the rest of the source code in this repository.
- The 16-direction sheet and the sprite-stack output follow the approach of
  [sprite-stacking](https://github.com/danielwh2/sprite-stacking) by Daniel White (MIT).
- The images in `docs/readme/plush-ornaments/` are demo material (see `public/ASSET_LICENSE.md`).
  Ornaments you render from your own specs are yours; the 30 built-in animals and their renders are Gorest examples.
- Want it without installing anything? The hosted 3D Pixel tool at [sprite.gorest.ai](https://sprite.gorest.ai/) builds a voxel model from a picture for you.
