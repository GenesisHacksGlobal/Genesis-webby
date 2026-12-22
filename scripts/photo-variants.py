#!/usr/bin/env python3
"""Make the smaller copies of gallery photos that the site's srcset points at.

For every original WebP in public/gallery/ and public/images/delhi/ this writes
<name>-640.webp and <name>-960.webp next to it, unless they already exist and are newer.
src/data/images.ts (photoSrcSet) builds the srcset from the same widths.

Usage: python3 scripts/photo-variants.py [--force]
Needs Pillow (pip install pillow).
"""
import sys
from pathlib import Path

from PIL import Image

WIDTHS = (640, 960)
QUALITY = 78
PUBLIC = Path(__file__).resolve().parent.parent / "public"
ROOTS = (PUBLIC / "gallery", PUBLIC / "images" / "delhi")


def originals():
    for p in sorted(p for root in ROOTS for p in root.rglob("*.webp")):
        stem = p.stem
        if any(stem.endswith(f"-{w}") for w in WIDTHS):
            continue
        yield p


def main(force: bool) -> int:
    made = skipped = 0
    for src in originals():
        with Image.open(src) as im:
            im.load()
            for w in WIDTHS:
                out = src.with_name(f"{src.stem}-{w}.webp")
                if not force and out.exists() and out.stat().st_mtime >= src.stat().st_mtime:
                    skipped += 1
                    continue
                if im.width <= w:
                    print(f"warning: {src.name} is only {im.width} px wide; skipping {w}", file=sys.stderr)
                    continue
                h = round(im.height * w / im.width)
                im.resize((w, h), Image.LANCZOS).save(out, "WEBP", quality=QUALITY, method=6)
                made += 1
    print(f"photo variants: {made} written, {skipped} up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main("--force" in sys.argv[1:]))
