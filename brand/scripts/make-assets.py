"""Build the brand images from the logo. Run once per logo change:

    python brand/scripts/make-assets.py path/to/logo.png

The logo sits on a light background; only the emblem above the wordmark is used.
"""

import colorsys
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "brand" / "assets"
SIZE = 1024


def emblem(path):
    """The emblem alone, its light background turned into transparency."""
    image = Image.open(path).convert("RGB")
    width, height = image.size
    pixels = image.load()
    # Colored pixels belong to the emblem; the wordmark is black or white.
    colored = [
        (x, y)
        for y in range(height)
        for x in range(width)
        if max(pixels[x, y]) - min(pixels[x, y]) > 45
    ]
    left, right = min(x for x, _ in colored), max(x for x, _ in colored)
    top, bottom = min(y for _, y in colored), max(y for _, y in colored)
    crop = image.crop((left, top, right + 1, bottom + 1))
    scale = SIZE * 0.72 / max(crop.size)
    crop = crop.resize((round(crop.width * scale), round(crop.height * scale)), Image.LANCZOS)
    alpha = Image.new("L", crop.size)
    # Smoothstep keeps the edge clean and drops JPEG noise in the background.
    alpha.putdata(
        [
            round(255 * (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (max(p) - min(p) - 12) / 26))))
            for p in crop.getdata()
        ]
    )
    flat = Image.new("RGB", crop.size)
    draw = ImageDraw.Draw(flat)
    top_color, bottom_color = (157, 99, 168), (46, 163, 218)
    for y in range(crop.height):
        t = y / max(1, crop.height - 1)
        draw.line(
            [(0, y), (crop.width, y)],
            fill=tuple(round(a + (b - a) * t) for a, b in zip(top_color, bottom_color)),
        )
    flat.putalpha(alpha)
    return flat


def icon(mark):
    scale = 4
    mask = Image.new("L", (SIZE, SIZE))
    big = Image.new("L", (SIZE * scale // 2, SIZE * scale // 2))
    ImageDraw.Draw(big).rounded_rectangle(
        [0, 0, big.width - 1, big.height - 1], radius=round(big.width * 0.22), fill=255
    )
    mask.paste(big.resize((SIZE, SIZE), Image.LANCZOS))
    tile = Image.new("RGBA", (SIZE, SIZE), (255, 255, 255, 255))
    tile.alpha_composite(mark, ((SIZE - mark.width) // 2, (SIZE - mark.height) // 2))
    tile.putalpha(mask)
    return tile


def avatar(name):
    """An abstract pattern, always the same for one name."""
    rng = random.Random(name)
    hue = rng.choice([0.55, 0.58, 0.62, 0.72, 0.77, 0.82, 0.88, 0.08, 0.45])
    rgb = lambda h, l, s: tuple(round(c * 255) for c in colorsys.hls_to_rgb(h % 1, l, s))
    image = Image.new("RGB", (768, 768), rgb(hue, 0.82, 0.55))
    draw = ImageDraw.Draw(image)
    for _ in range(4):
        x, y, r = rng.randint(80, 690), rng.randint(80, 690), rng.randint(130, 330)
        color = rgb(hue + rng.uniform(-0.08, 0.08), rng.uniform(0.4, 0.7), 0.5)
        if rng.random() < 0.5:
            draw.ellipse([x - r, y - r, x + r, y + r], fill=color)
        else:
            turn = rng.uniform(0, math.pi)
            sides = rng.choice([3, 4, 6])
            draw.polygon(
                [
                    (x + r * math.cos(turn + 2 * math.pi * i / sides), y + r * math.sin(turn + 2 * math.pi * i / sides))
                    for i in range(sides)
                ],
                fill=color,
            )
    return image.resize((256, 256), Image.LANCZOS)


def main():
    mark = emblem(sys.argv[1])
    tile = icon(mark)
    (OUT / "avatars").mkdir(parents=True, exist_ok=True)
    tile.save(OUT / "icon-source.png", optimize=True)
    tile.resize((512, 512), Image.LANCZOS).save(OUT / "app-icon.png", optimize=True)
    tile.resize((512, 512), Image.LANCZOS).save(OUT / "mark.webp", quality=90)
    for source in sorted((ROOT / "src/assets/avatars").glob("*.jpg")):
        avatar(source.stem).save(OUT / "avatars" / source.name, quality=88)


main()
