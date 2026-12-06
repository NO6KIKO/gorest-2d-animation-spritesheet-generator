"""Your own animals. Copy this file to my_animals.py, add an entry, then:
    python make.py corgi --specs my_animals.py --preview
Every spec key is documented in docs/CHRISTMAS_PLUSH_ORNAMENTS.md; zoo.py has 30 worked examples."""
from kit import E, C, T, disk, line
HY, HZ = -3, 26.5        # head centre (y, z) in design units; the face looks toward -y
A = {}

A["corgi"] = dict(
    name="Corgi",
    fur=(232, 150, 76), fur_d=(194, 112, 52), fur_l=(255, 248, 238),   # main / shade / belly-muzzle-paws
    ear=(232, 150, 76), inner=(250, 214, 196),
    muzzle="dog", ears="point", ear_h=5.6, ear_at=(4.8, HZ + 4.2),
    tail="ball", tail_r=2.2, tail_col="fur",
    cheek_col="fur_l",
    face_paint=[line((0, HZ + 1.5), (0, HZ + 6.4), 1.4, "fur_l")],   # white blaze up the forehead
    hat_s=.8,
)
