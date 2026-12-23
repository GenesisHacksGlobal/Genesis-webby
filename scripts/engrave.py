"""
Turn event photographs into engraved ink plates for the home page story.

Look: copperplate hatching (line width follows tone), cross-hatching in the shadows,
inked contour lines, and one vermilion spot colour for saturated reds, printed on paper.
Output is a 3-colour lossless WebP: paper, ink, vermilion. Real photos, drawn, not invented.

Every plate:  python3 scripts/engrave.py --all          (redraws each plate in public/story)
One plate:    python3 scripts/engrave.py dsc09252       (also how to add a new one)

Plates are 900 px wide with 300 hatch lines across. The lines are cut at three times that size and
each pixel then takes the colour that covers most of it: cutting them straight at 900 px turns the
fine hatching into speckle, and resizing a finished plate breaks the three-colour palette, which
makes the file larger. Lossless WebP is about 30% smaller than an 8-bit PNG here.

Needs Python 3 with numpy and Pillow.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / 'public' / 'gallery' / 'hackers-occupied-pune'
PLATES = ROOT / 'public' / 'story'

WIDTH = 900  # plate width in px; InkPhoto.tsx states the same size
LINES = 300  # hatch lines across the plate
CUT = 3  # the lines are cut at CUT times the plate's size
TUNED_AT = 1600.0  # the blur radii below were tuned on a plate this wide

PAPER = (242, 238, 230)
INK = (12, 11, 16)
SPOT = (226, 59, 39)  # vermilion


def blur(a, r):
    img = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8))
    return np.asarray(img.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255.0


def hatch(h, w, angle, period, phase=0.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    a = np.deg2rad(angle)
    # A slow wobble so lines read as hand-cut, not ruled.
    t = (xx * np.cos(a) + yy * np.sin(a)) / period + phase
    t += 0.18 * np.sin((xx * np.sin(a) - yy * np.cos(a)) / (period * 9.0))
    return np.abs((t % 1.0) - 0.5) * 2.0  # 0 on the line centre, 1 between lines


def cover(mask):
    """How much of each plate pixel a mask cut at CUT times the size covers, 0 to 1."""
    h, w = mask.shape
    return mask.astype(np.float32).reshape(h // CUT, CUT, w // CUT, CUT).mean(axis=(1, 3))


def engrave(src, out, width=WIDTH):
    im = Image.open(src).convert('RGB')
    height = round(im.height * width / im.width)
    w, h = width * CUT, height * CUT
    rgb = np.asarray(im.resize((w, h), Image.LANCZOS), dtype=np.float32) / 255.0
    k = w / TUNED_AT

    lum = rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114
    # Local contrast so figures separate from bright walls, then a print-like curve.
    lum = np.clip(lum + (lum - blur(lum, 24 * k)) * 1.15, 0, 1)
    lum = np.clip((lum - 0.06) / 0.86, 0, 1) ** 1.15
    dark = 1.0 - blur(lum, 0.8 * k)

    p = w / LINES
    ink = hatch(h, w, 32, p) < np.clip((dark - 0.2) * 1.15, 0, 1)
    ink |= hatch(h, w, -38, p * 0.9, 0.3) < np.clip((dark - 0.56) * 1.7, 0, 1)
    ink |= hatch(h, w, 82, p * 0.8, 0.6) < np.clip((dark - 0.78) * 2.4, 0, 1)
    ink |= dark > 0.94

    # Contours: gradient of a softened tone map, thresholded into drawn lines.
    s = blur(lum, 1.6 * k)
    gy, gx = np.gradient(s)
    edge = np.hypot(gx, gy)
    ink |= edge > np.percentile(edge, 94.5)

    # Spot colour: strongly saturated reds and oranges print in vermilion instead of black.
    mx, mn = rgb.max(2), rgb.min(2)
    sat = (mx - mn) / (mx + 1e-5)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    # True reds only (cans, shirts, signage). Skin keeps g/r around 0.6-0.8, so it stays in ink.
    reddish = (g < r * 0.42) & (b < r * 0.5) & (sat > 0.6) & (r > 0.32)
    reddish = blur(reddish.astype(np.float32), 1.2 * k) > 0.5
    spot = reddish & ((dark > 0.18) | ink)

    # Palette index per pixel: 0 paper, 1 ink, 2 vermilion.
    plate = np.zeros((height, width), dtype=np.uint8)
    plate[cover(ink & ~spot) > 0.5] = 1
    plate[cover(spot) > 0.5] = 2
    img = Image.fromarray(plate)
    img.putpalette(PAPER + INK + SPOT)
    img.save(out, 'WEBP', lossless=True, quality=100, method=6)


if __name__ == '__main__':
    names = sys.argv[1:]
    if names == ['--all']:
        names = sorted(f.stem for f in PLATES.glob('*.webp'))
    if not names:
        sys.exit(__doc__)
    total = 0
    for name in names:
        out = PLATES / f'{name}.webp'
        engrave(PHOTOS / f'{name}.webp', out)
        total += out.stat().st_size
        print(f'{out.relative_to(ROOT)} {out.stat().st_size / 1024:.0f} KB')
    print(f'{len(names)} plates, {total / 1024:.0f} KB')
