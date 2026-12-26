"""Build the brand images from brand/assets/logo.svg. Run once per logo change:

    pip install pillow resvg_py
    python brand/scripts/make-assets.py
"""

import colorsys
import io
import math
import random
from pathlib import Path

import resvg_py
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "brand" / "assets"
SIZE = 1024


def emblem(width):
    svg = (OUT / "logo.svg").read_text(encoding="utf-8")
    png = resvg_py.svg_to_bytes(svg_string=svg, width=width)
    return Image.open(io.BytesIO(bytes(png))).convert("RGBA")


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
    emblem(2048).save(OUT / "logo.png", optimize=True)
    tile = icon(emblem(round(SIZE * 0.78)))
    (OUT / "avatars").mkdir(parents=True, exist_ok=True)
    tile.save(OUT / "icon-source.png", optimize=True)
    tile.resize((512, 512), Image.LANCZOS).save(OUT / "app-icon.png", optimize=True)
    tile.resize((512, 512), Image.LANCZOS).save(OUT / "mark.webp", quality=90)
    for source in sorted((ROOT / "src/assets/avatars").glob("*.jpg")):
        avatar(source.stem).save(OUT / "avatars" / source.name, quality=88)


main()
