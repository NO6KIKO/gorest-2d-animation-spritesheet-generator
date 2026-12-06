"""Christmas plush ornament maker: a voxel plush animal hanging from a candy-cane rope,
rendered as pixel art (turntable, idle loop, 16 directions, sprite stack).

    python make.py --list                         # the 30 built-in animals
    python make.py giraffe --preview              # 5 angles in one PNG, to check the model fast
    python make.py giraffe                        # all outputs for one animal
    python make.py corgi --specs my_animals.py    # your own animal (a file with a dict A = {...})
    python make.py --model my_model.json          # a raw voxel model written as JSON

Needs Python 3.9+, numpy and Pillow. See docs/CHRISTMAS_PLUSH_ORNAMENTS.md.
"""
import argparse, importlib.util, json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
from PIL import Image
from ornament import Ornament

WIG = {"tail": ("z", 26, 6), "ear_r": ("y", 7, 2), "ear_l": ("y", -7, 2)}   # tail wag, ear sway (degrees, beats per loop)


def build(model):
    return Ornament(model, size=(240, 272), wiggles=WIG)


def crop(frames, pad=2):
    al = np.any(np.stack([f[..., 3] > 0 for f in frames]), 0)
    ys, xs = np.where(al)
    y0, y1, x0, x1 = max(ys.min() - pad, 0), ys.max() + 1 + pad, max(xs.min() - pad, 0), xs.max() + 1 + pad
    return [f[y0:y1, x0:x1] for f in frames]


def up(a, s):
    return Image.fromarray(a).resize((a.shape[1] * s, a.shape[0] * s), Image.NEAREST)


def gif(frames, path, ms, s=2):
    ims = [up(f, s).convert("RGB") for f in frames]
    ims[0].save(path, save_all=True, append_images=ims[1:], duration=ms, loop=0)


def load_specs(path):
    sp = importlib.util.spec_from_file_location("user_specs", path)
    mod = importlib.util.module_from_spec(sp)
    sp.loader.exec_module(mod)
    return mod.A


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("animal", nargs="?", help="animal key in zoo.py or in --specs")
    ap.add_argument("--specs", help="python file with A = {key: spec dict} (see zoo.py)")
    ap.add_argument("--model", help="raw voxel model JSON instead of a spec")
    ap.add_argument("--out", default=os.path.join(HERE, "out"))
    ap.add_argument("--preview", action="store_true", help="only write <out>/<name>_preview.png (front, 3/4, side, back, side)")
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()
    from template import animal
    specs = load_specs(a.specs) if a.specs else load_specs(os.path.join(HERE, "zoo.py"))
    if a.list:
        print("\n".join(f"{k:10s} {v['name']}" for k, v in specs.items())); return
    if a.model:
        model = json.load(open(a.model)); name = a.animal or os.path.splitext(os.path.basename(a.model))[0]
    else:
        if a.animal not in specs:
            sys.exit(f"unknown animal {a.animal!r}; use --list or --specs")
        model = animal(specs[a.animal]); name = a.animal
    os.makedirs(a.out, exist_ok=True)
    sc = build(model)
    if a.preview:
        ims = [sc.render(t, 0) for t in (0, .125, .25, .5, .75)]
        up(np.concatenate(ims, 1), 2).save(f"{a.out}/{name}_preview.png"); print(f"{a.out}/{name}_preview.png"); return
    D = os.path.join(a.out, name); os.makedirs(D, exist_ok=True)
    json.dump(model, open(f"{D}/{name}_model.json", "w"))
    turn = [sc.render(i / 48, i / 48) for i in range(48)]                          # spin + swing + wiggles, with the turntable scene
    gif(turn, f"{D}/{name}_turnaround.gif", 83)
    spin = crop([sc.render(i / 48, i / 48, alpha=True) for i in range(48)])
    Image.fromarray(np.concatenate(spin, 1)).save(f"{D}/{name}_spin48_sheet.png")
    gif([sc.render(.06, i / 24, tick=2 * i) for i in range(24)], f"{D}/{name}_idle.gif", 100)
    idle = crop([sc.render(.06, i / 24, alpha=True) for i in range(24)])
    Image.fromarray(np.concatenate(idle, 1)).save(f"{D}/{name}_idle_sheet.png")
    up(idle[0], 4).save(f"{D}/{name}_thumb_4x.png")
    dirs = crop([sc.render(i / 16, 0, alpha=True, swing=False) for i in range(16)])
    sheet = np.concatenate(dirs, 1)
    Image.fromarray(sheet).save(f"{D}/{name}_16dir_sheet.png"); up(sheet, 4).save(f"{D}/{name}_16dir_sheet_4x.png")
    strip, info = sc.slices()
    Image.fromarray(strip).save(f"{D}/{name}_sprite_stack_slices.png")
    meta = {"name": name, "frames": {"spin48": [spin[0].shape[1], spin[0].shape[0]], "idle24": [idle[0].shape[1], idle[0].shape[0]],
            "dir16": [dirs[0].shape[1], dirs[0].shape[0]]}, "fps": {"spin48": 12, "idle24": 10}, "sprite_stack": info}
    json.dump(meta, open(f"{D}/{name}_sheets.json", "w"), indent=1)
    print(D)


if __name__ == "__main__":
    main()
