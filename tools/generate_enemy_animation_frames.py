from __future__ import annotations

from pathlib import Path
from typing import Iterable

from PIL import Image, ImageEnhance, ImageFilter, ImageOps


ROOT = Path("assets/resources/sprites/enemy")
ENEMY_TYPES = [
    "shanmenSoldier",
    "bambooGhost",
    "bambooAssassin",
    "inkSpirit",
    "brokenSwordPuppet",
    "steleSwordGuard",
    "ghostMonk",
    "inkArmorGeneral",
]
FRAME_SIZE = 256
FOOT_BASELINE = 230


def alpha_bbox(img: Image.Image, threshold: int = 8) -> tuple[int, int, int, int] | None:
    return img.getchannel("A").point(lambda value: 255 if value > threshold else 0).getbbox()


def shift_image(img: Image.Image, dx: int = 0, dy: int = 0) -> Image.Image:
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.alpha_composite(img, (dx, dy))
    return out


def tint(img: Image.Image, color: tuple[int, int, int], amount: float) -> Image.Image:
    rgba = img.convert("RGBA")
    overlay = Image.new("RGBA", rgba.size, (*color, 0))
    src = rgba.load()
    dst = overlay.load()
    for y in range(rgba.height):
        for x in range(rgba.width):
            r, g, b, a = src[x, y]
            if a:
                dst[x, y] = (
                    round(r * (1 - amount) + color[0] * amount),
                    round(g * (1 - amount) + color[1] * amount),
                    round(b * (1 - amount) + color[2] * amount),
                    a,
                )
    return overlay


def normalize_to_baseline(img: Image.Image, baseline: int = FOOT_BASELINE) -> Image.Image:
    bbox = alpha_bbox(img)
    if not bbox:
        return Image.new("RGBA", (FRAME_SIZE, FRAME_SIZE), (0, 0, 0, 0))
    left, top, right, bottom = bbox
    dx = 0
    dy = baseline - bottom
    shifted = shift_image(img, dx, dy)
    bbox = alpha_bbox(shifted)
    if not bbox:
        return shifted
    overflow_top = max(0, -bbox[1])
    overflow_bottom = max(0, bbox[3] - FRAME_SIZE)
    if overflow_top or overflow_bottom:
        shifted = shift_image(shifted, 0, overflow_top - overflow_bottom)
    return shifted


def transform_sprite(
    base: Image.Image,
    scale_x: float = 1.0,
    scale_y: float = 1.0,
    dx: int = 0,
    dy: int = 0,
    angle: float = 0.0,
    anchor_bottom: bool = True,
) -> Image.Image:
    bbox = alpha_bbox(base)
    if not bbox:
        return base.copy()
    cropped = base.crop(bbox)
    scaled = cropped.resize(
        (max(1, round(cropped.width * scale_x)), max(1, round(cropped.height * scale_y))),
        Image.Resampling.LANCZOS,
    )
    if angle:
        scaled = scaled.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    out = Image.new("RGBA", base.size, (0, 0, 0, 0))
    x = (FRAME_SIZE - scaled.width) // 2 + dx
    if anchor_bottom:
        y = FOOT_BASELINE - scaled.height + dy
    else:
        y = bbox[1] + dy
    out.alpha_composite(scaled, (x, y))
    return normalize_to_baseline(out)


def draw_slash(frame: Image.Image, index: int, enemy_type: str) -> Image.Image:
    slash = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    length = 78 if enemy_type not in {"steleSwordGuard", "inkArmorGeneral", "bambooGhost"} else 108
    height = 22 + index * 3
    x0 = 122 - index * 4
    y0 = 124 - index * 7
    for i in range(5):
        alpha = max(0, 145 - i * 24)
        color = (102, 245, 238, alpha)
        Image.Image.paste
        from PIL import ImageDraw

        draw = ImageDraw.Draw(slash)
        draw.arc(
            (x0 - i * 7, y0 - height - i * 5, x0 + length + i * 5, y0 + height + i * 5),
            start=202,
            end=337,
            fill=color,
            width=max(1, 5 - i),
        )
    return Image.alpha_composite(frame, slash.filter(ImageFilter.GaussianBlur(0.25)))


def make_shadow(frame: Image.Image) -> Image.Image:
    shadow = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    bbox = alpha_bbox(frame)
    if not bbox:
        return shadow
    mask = frame.getchannel("A").filter(ImageFilter.GaussianBlur(1.4))
    dark = Image.new("RGBA", frame.size, (0, 0, 0, 120))
    shadow.alpha_composite(dark, (-6, 5))
    shadow.putalpha(mask)
    return shadow


def fade_alpha(img: Image.Image, factor: float) -> Image.Image:
    out = img.copy()
    alpha = out.getchannel("A").point(lambda value: round(value * factor))
    out.putalpha(alpha)
    return out


def save_frames(enemy_type: str, action: str, frames: Iterable[Image.Image]) -> None:
    out_dir = ROOT / enemy_type / action
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.png"):
        old.unlink()
    for index, frame in enumerate(frames, start=1):
        normalize_to_baseline(frame).save(out_dir / f"{action}_{index:02d}.png")


def generate_for(enemy_type: str) -> None:
    base_path = ROOT / enemy_type / "idle" / "idle_01.png"
    base = normalize_to_baseline(Image.open(base_path).convert("RGBA"))

    idle = [
        transform_sprite(base, 1.0, 1.0, dy=0),
        transform_sprite(base, 1.0, 1.012, dy=-1),
        transform_sprite(base, 1.0, 1.02, dy=-2),
        transform_sprite(base, 1.0, 1.01, dy=-1),
    ]

    walk_specs = [
        (1.02, 0.98, -7, 0, -2.2),
        (1.00, 1.02, -3, -2, -1.0),
        (0.98, 1.04, 2, -4, 1.0),
        (1.02, 0.98, 7, 0, 2.1),
        (1.00, 1.02, 3, -2, 0.8),
        (0.98, 1.03, -2, -3, -0.8),
    ]
    walk = [transform_sprite(base, sx, sy, dx, dy, angle) for sx, sy, dx, dy, angle in walk_specs]

    attack_specs = [
        (0.98, 1.02, -8, -1, -4.5),
        (1.05, 0.97, 0, 0, 2.0),
        (1.12, 0.92, 14, 2, 5.5),
        (1.10, 0.94, 23, 1, 3.5),
        (1.02, 1.0, 5, 0, -1.0),
    ]
    attack = [transform_sprite(base, sx, sy, dx, dy, angle) for sx, sy, dx, dy, angle in attack_specs]
    attack = [draw_slash(frame, index, enemy_type) if index in (2, 3) else frame for index, frame in enumerate(attack)]

    hurt = [
        tint(transform_sprite(base, 1.0, 1.0, 7, 0, 4.0), (245, 236, 220), 0.22),
        tint(transform_sprite(base, 0.98, 1.0, 13, 1, 7.0), (120, 245, 235), 0.18),
        transform_sprite(base, 1.0, 1.0, 4, 0, 2.0),
    ]

    death: list[Image.Image] = []
    for i, (sx, sy, dx, dy, angle, alpha) in enumerate(
        [
            (1.0, 1.0, 4, 0, 6.0, 1.0),
            (1.04, 0.94, 10, 5, 12.0, 0.88),
            (1.08, 0.84, 15, 14, 18.0, 0.68),
            (1.12, 0.72, 20, 28, 23.0, 0.46),
            (1.16, 0.56, 24, 45, 28.0, 0.28),
            (1.18, 0.38, 28, 63, 32.0, 0.12),
        ]
    ):
        collapsed = transform_sprite(base, sx, sy, dx, dy, angle)
        smoke = make_shadow(collapsed)
        death.append(Image.alpha_composite(fade_alpha(collapsed, alpha), fade_alpha(smoke, 0.55 + i * 0.05)))

    save_frames(enemy_type, "idle", idle)
    save_frames(enemy_type, "walk", walk)
    save_frames(enemy_type, "attack", attack)
    save_frames(enemy_type, "hurt", hurt)
    save_frames(enemy_type, "death", death)


def main() -> None:
    for enemy_type in ENEMY_TYPES:
        generate_for(enemy_type)


if __name__ == "__main__":
    main()
