from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter


OUT = Path("temp/generated_attack_fx")


def blank(width: int, height: int) -> Image.Image:
    return Image.new("RGBA", (width, height), (0, 0, 0, 0))


def trim_alpha(img: Image.Image, padding: int = 18) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    return img.crop((
        max(0, bbox[0] - padding),
        max(0, bbox[1] - padding),
        min(img.width, bbox[2] + padding),
        min(img.height, bbox[3] + padding),
    ))


def bezier(points: list[tuple[float, float]], steps: int = 96) -> list[tuple[float, float]]:
    def mix(a: tuple[float, float], b: tuple[float, float], t: float) -> tuple[float, float]:
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

    result = []
    for i in range(steps):
        t = i / (steps - 1)
        layer = points[:]
        while len(layer) > 1:
            layer = [mix(layer[j], layer[j + 1], t) for j in range(len(layer) - 1)]
        result.append(layer[0])
    return result


def tapered_ribbon(
    size: tuple[int, int],
    path: list[tuple[float, float]],
    widths: list[float],
    color: tuple[int, int, int, int],
    blur: float = 0,
) -> Image.Image:
    left: list[tuple[float, float]] = []
    right: list[tuple[float, float]] = []
    for i, (x, y) in enumerate(path):
        prev = path[max(0, i - 1)]
        nxt = path[min(len(path) - 1, i + 1)]
        dx = nxt[0] - prev[0]
        dy = nxt[1] - prev[1]
        length = math.hypot(dx, dy) or 1
        nx = -dy / length
        ny = dx / length
        w = widths[i]
        left.append((x + nx * w * 0.5, y + ny * w * 0.5))
        right.append((x - nx * w * 0.5, y - ny * w * 0.5))
    layer = blank(*size)
    ImageDraw.Draw(layer).polygon(left + right[::-1], fill=color)
    if blur:
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
    return layer


def width_profile(count: int, peak: float, head: float = 0.2, tail: float = 0.06) -> list[float]:
    values = []
    for i in range(count):
        t = i / (count - 1)
        ease_in = min(1.0, t / 0.36)
        ease_out = max(0.0, (1 - t) / 0.18)
        body = math.sin(math.pi * min(1, t * 0.88 + 0.08)) ** 0.42
        values.append(peak * max(tail, min(1.0, body * ease_in + head * (1 - ease_in)) * max(0.28, ease_out)))
    return values


def apply_alpha_texture(layer: Image.Image, seed: int, strength: int = 34) -> Image.Image:
    rng = random.Random(seed)
    alpha = layer.getchannel("A")
    noise = Image.new("L", layer.size, 0)
    npx = noise.load()
    step = 5
    for y in range(0, layer.height, step):
        for x in range(0, layer.width, step):
            v = rng.randint(255 - strength, 255)
            for yy in range(y, min(y + step, layer.height)):
                for xx in range(x, min(x + step, layer.width)):
                    npx[xx, yy] = v
    noise = noise.filter(ImageFilter.GaussianBlur(2.4))
    textured_alpha = ImageChops.multiply(alpha, noise)
    out = layer.copy()
    out.putalpha(textured_alpha)
    return out


def soft_fade_edges(img: Image.Image, left: int = 80, right: int = 48) -> Image.Image:
    alpha = img.getchannel("A")
    mask = Image.new("L", img.size, 255)
    px = mask.load()
    for x in range(img.width):
        l = min(1.0, x / max(1, left))
        r = min(1.0, (img.width - 1 - x) / max(1, right))
        v = round(255 * min(l, r))
        if v < 255:
            for y in range(img.height):
                px[x, y] = min(px[x, y], v)
    out = img.copy()
    out.putalpha(ImageChops.multiply(alpha, mask))
    return out


def slash_paths(stage: int) -> tuple[list[tuple[float, float]], list[tuple[float, float]]]:
    if stage == 1:
        main = bezier([(48, 266), (178, 130), (518, 104), (760, 162)])
        inner = bezier([(142, 226), (292, 176), (536, 164), (690, 168)])
    elif stage == 2:
        main = bezier([(28, 216), (220, 132), (584, 122), (796, 158)])
        inner = bezier([(132, 190), (338, 166), (594, 164), (722, 166)])
    else:
        main = bezier([(58, 316), (178, 116), (500, 42), (772, 132)])
        inner = bezier([(148, 270), (284, 174), (514, 114), (694, 142)])
    return main, inner


def crescent_band(
    size: tuple[int, int],
    outer: list[tuple[float, float]],
    inner: list[tuple[float, float]],
    color: tuple[int, int, int, int],
    blur: float = 0,
) -> Image.Image:
    layer = blank(*size)
    ImageDraw.Draw(layer).polygon(outer + inner[::-1], fill=color)
    if blur:
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
    return layer


def draw_brush_tail(img: Image.Image, stage: int) -> None:
    rng = random.Random(940 + stage)
    d = ImageDraw.Draw(img)
    base_y = {1: 238, 2: 196, 3: 282}[stage]
    for _ in range(12):
        x = rng.randint(105, 210)
        y = base_y + rng.randint(-28, 22)
        length = rng.randint(38, 88)
        height = rng.randint(8, 24)
        alpha = rng.randint(18, 46)
        d.ellipse((x - length, y - height, x + length * 0.45, y + height), fill=(67, 224, 247, alpha))


def draw_tip_flash(img: Image.Image, stage: int, point: tuple[float, float]) -> None:
    x, y = point
    layer = blank(img.width, img.height)
    d = ImageDraw.Draw(layer)
    d.ellipse((x - 34, y - 10, x + 8, y + 8), fill=(255, 255, 255, 160))
    d.ellipse((x - 66, y - 18, x + 20, y + 18), fill=(95, 238, 255, 68))
    img.alpha_composite(layer.filter(ImageFilter.GaussianBlur(5)))


def mist_specks(size: tuple[int, int], stage: int) -> Image.Image:
    rng = random.Random(1200 + stage)
    layer = blank(*size)
    d = ImageDraw.Draw(layer)
    for _ in range(34):
        x = rng.randint(80, size[0] - 70)
        y = rng.randint(60, size[1] - 70)
        r = rng.randint(2, 9)
        a = rng.randint(18, 54)
        d.ellipse((x - r * 2, y - r, x + r * 2, y + r), fill=(102, 236, 255, a))
    return layer.filter(ImageFilter.GaussianBlur(3.5))


def slash_main(stage: int) -> Image.Image:
    size = (820, 360)
    img = blank(*size)
    outer_path, inner_path = slash_paths(stage)

    glow_outer = [(x, y + {1: 3, 2: 3, 3: 8}[stage]) for x, y in outer_path]
    glow_inner = [(x, y - {1: 18, 2: 14, 3: 22}[stage]) for x, y in inner_path]
    glow = crescent_band(size, glow_outer, glow_inner, (34, 212, 244, 48), 20)
    body = crescent_band(size, outer_path, inner_path, (54, 224, 250, 92), 7)
    bright_inner = [(x, y - {1: 12, 2: 9, 3: 16}[stage]) for x, y in inner_path]
    blade = crescent_band(size, inner_path, bright_inner, (248, 255, 255, 226), 0.8)
    rim = blank(*size)
    rim_draw = ImageDraw.Draw(rim)
    rim_draw.line([(round(x), round(y)) for x, y in inner_path], fill=(255, 255, 255, 238), width={1: 7, 2: 6, 3: 8}[stage], joint="curve")
    rim_draw.line([(round(x), round(y)) for x, y in outer_path], fill=(85, 235, 255, 96), width={1: 8, 2: 7, 3: 10}[stage], joint="curve")

    for layer, seed in [(glow, stage * 10 + 1), (body, stage * 10 + 2), (blade, stage * 10 + 3)]:
      img.alpha_composite(apply_alpha_texture(layer, seed, 28))
    draw_brush_tail(img, stage)
    img.alpha_composite(rim.filter(ImageFilter.GaussianBlur(1.2)))
    tip = outer_path[-1]
    draw_tip_flash(img, stage, tip)
    img.alpha_composite(mist_specks(size, stage))
    return trim_alpha(soft_fade_edges(img, left=135, right=34))


def slash_trail(stage: int) -> Image.Image:
    size = (760, 280)
    outer, inner = slash_paths(stage)
    shifted_outer = [(x - 48, y + {1: 18, 2: 18, 3: 26}[stage]) for x, y in outer[:-10]]
    shifted_inner = [(x - 30, y + {1: 3, 2: 6, 3: 10}[stage]) for x, y in inner[:-10]]
    img = blank(*size)
    img.alpha_composite(crescent_band(size, shifted_outer, shifted_inner, (40, 215, 245, 42), 18))
    img.alpha_composite(crescent_band(size, shifted_outer, shifted_inner, (95, 238, 255, 38), 8))
    return trim_alpha(soft_fade_edges(apply_alpha_texture(img, 300 + stage, 46), left=80, right=70), 24)


def impact(stage: int) -> Image.Image:
    size = (340, 260)
    img = blank(*size)
    cx, cy = {1: (140, 138), 2: (130, 132), 3: (148, 122)}[stage]
    rng = random.Random(600 + stage)

    glow = blank(*size)
    gd = ImageDraw.Draw(glow)
    gd.ellipse((cx - 105, cy - 62, cx + 118, cy + 58), fill=(45, 225, 255, 54))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(18)))

    cloud = blank(*size)
    cd = ImageDraw.Draw(cloud)
    for _ in range(16):
        ang = rng.uniform(-0.7, 0.7)
        dist = rng.uniform(18, 96)
        x = cx + math.cos(ang) * dist
        y = cy + math.sin(ang) * dist * 0.45 + rng.uniform(-30, 26)
        rx = rng.uniform(16, 46)
        ry = rng.uniform(6, 18)
        cd.ellipse((x - rx, y - ry, x + rx, y + ry), fill=(95, 237, 255, rng.randint(34, 92)))
    img.alpha_composite(cloud.filter(ImageFilter.GaussianBlur(5)))

    flare = blank(*size)
    fd = ImageDraw.Draw(flare)
    for ang, length, spread in [(-15, 148, 20), (8, 168, 18), (32, 122, 16), (158, 84, 20), (206, 70, 18)]:
        rad = math.radians(ang)
        tip = (cx + math.cos(rad) * length, cy + math.sin(rad) * length)
        left = (cx + math.cos(rad + math.radians(90)) * spread, cy + math.sin(rad + math.radians(90)) * spread)
        right = (cx + math.cos(rad - math.radians(90)) * spread, cy + math.sin(rad - math.radians(90)) * spread)
        fd.polygon([left, tip, right], fill=(238, 255, 255, 150))
    img.alpha_composite(flare.filter(ImageFilter.GaussianBlur(2.8)))

    center = blank(*size)
    c = ImageDraw.Draw(center)
    c.ellipse((cx - 24, cy - 16, cx + 34, cy + 18), fill=(255, 255, 255, 236))
    c.ellipse((cx - 46, cy - 26, cx + 58, cy + 30), fill=(105, 240, 255, 88))
    img.alpha_composite(center.filter(ImageFilter.GaussianBlur(1.5)))
    return trim_alpha(apply_alpha_texture(img, 700 + stage, 22), 18)


def save_all() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for stage in (1, 2, 3):
        slash_main(stage).save(OUT / f"attack{stage}_main.png")
        slash_trail(stage).save(OUT / f"attack{stage}_trail.png")
        impact(stage).save(OUT / f"attack{stage}_impact.png")

    thumbs = []
    order = []
    for stage in (1, 2, 3):
        order.extend([OUT / f"attack{stage}_impact.png", OUT / f"attack{stage}_main.png", OUT / f"attack{stage}_trail.png"])
    for path in order:
        im = Image.open(path).convert("RGBA")
        canvas = Image.new("RGBA", (300, 170), (18, 22, 24, 255))
        scale = min(270 / im.width, 132 / im.height)
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.Resampling.LANCZOS)
        canvas.alpha_composite(im, ((300 - im.width) // 2, (170 - im.height) // 2))
        thumbs.append(canvas)
    sheet = Image.new("RGBA", (900, 510), (12, 14, 16, 255))
    for i, thumb in enumerate(thumbs):
        sheet.alpha_composite(thumb, ((i % 3) * 300, (i // 3) * 170))
    sheet.save(OUT / "attack_fx_preview.png")


if __name__ == "__main__":
    save_all()
