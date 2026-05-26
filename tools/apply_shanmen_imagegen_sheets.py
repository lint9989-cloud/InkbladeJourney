from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw


SHEET_DIR = Path("temp/enemy_sprite_sheet/shanmen_imagegen")
OUT_ROOT = Path("assets/resources/sprites/enemy/shanmenSoldier")
PREVIEW = Path("temp/enemy_sprite_sheet/shanmen_imagegen_preview.png")
FRAME = 256
FOOT_PAD = 18
TOP_PAD = 8
SIDE_PAD = 8
IDLE_TARGET_BODY_HEIGHT = 200

ACTIONS = {
    "idle": 4,
    "walk": 4,
    "attack": 5,
    "hurt": 3,
    "death": 6,
}

SOURCE_FRAME_COUNTS = {
    "idle": 4,
    "walk": 6,
    "attack": 5,
    "hurt": 3,
    "death": 6,
}


def alpha_bbox(img: Image.Image, threshold: int = 8):
    return img.getchannel("A").point(lambda value: 255 if value > threshold else 0).getbbox()


def remove_magenta(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    for y in range(rgba.height):
        for x in range(rgba.width):
            r, g, b, a = px[x, y]
            # The generated sheets use a saturated magenta background with slight compression variation.
            if r > 180 and b > 165 and g < 100:
                px[x, y] = (0, 0, 0, 0)
            elif r > 140 and b > 130 and g < 125:
                px[x, y] = (0, 0, 0, 0)
            else:
                # Despill magenta edge contamination without touching the cyan ghost fire.
                purple_edge = r > g * 1.25 and b > g * 1.35 and r > 60 and b > 70
                if purple_edge and a < 210:
                    px[x, y] = (0, 0, 0, 0)
                elif purple_edge:
                    px[x, y] = (
                        min(r, max(14, g + 20)),
                        g,
                        min(b, max(22, g + 34)),
                        a,
                    )
                else:
                    px[x, y] = (r, g, b, 0 if a < 14 else a)
    return rgba


def trim(img: Image.Image, padding: int = 10) -> Image.Image:
    bbox = alpha_bbox(img)
    if not bbox:
        return Image.new("RGBA", (FRAME, FRAME), (0, 0, 0, 0))
    left = max(0, bbox[0] - padding)
    top = max(0, bbox[1] - padding)
    right = min(img.width, bbox[2] + padding)
    bottom = min(img.height, bbox[3] + padding)
    return img.crop((left, top, right, bottom))


def normalize(img: Image.Image, action: str) -> Image.Image:
    trimmed = trim(img, 12)
    bbox = alpha_bbox(trimmed)
    if not bbox:
        return Image.new("RGBA", (FRAME, FRAME), (0, 0, 0, 0))

    max_w = FRAME - SIDE_PAD * 2
    max_h = FRAME - TOP_PAD - FOOT_PAD
    if action == "attack":
        max_w = FRAME - 4
        max_h = FRAME - TOP_PAD - FOOT_PAD
    if action == "death":
        max_w = FRAME - 8
        max_h = FRAME - TOP_PAD - FOOT_PAD

    if action == "idle":
        scale = IDLE_TARGET_BODY_HEIGHT / max(1, trimmed.height)
        scale = min(scale, max_w / trimmed.width)
    elif action == "attack":
        # Attack effects and blades can be much wider than the body. Preserve body size first.
        scale = min(max_w / trimmed.width, max_h / trimmed.height, 0.92)
    else:
        scale = min(max_w / trimmed.width, max_h / trimmed.height, 1.0)
    resized = trimmed.resize((round(trimmed.width * scale), round(trimmed.height * scale)), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (FRAME, FRAME), (0, 0, 0, 0))
    x = (FRAME - resized.width) // 2
    y = FRAME - FOOT_PAD - resized.height
    if resized.width <= FRAME:
        out.alpha_composite(resized, (x, y))
    else:
        crop_left = max(0, (resized.width - FRAME) // 2)
        out.alpha_composite(resized.crop((crop_left, 0, crop_left + FRAME, resized.height)), (0, y))
    return clean_purple_residue(out)


def clean_purple_residue(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    for y in range(rgba.height):
        for x in range(rgba.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            cyan_fire = g > 105 and b > 115 and r < 95 and b >= g * 0.82
            purple = not cyan_fire and r > g * 1.12 and b > g * 1.18 and b > 52 and r > 46
            if purple and a < 230:
                px[x, y] = (0, 0, 0, 0)
            elif purple:
                ink = max(10, min(42, round(g * 0.55)))
                px[x, y] = (ink, min(54, ink + 12), min(68, ink + 22), a)
    return rgba


def split_sheet(action: str, frame_count: int) -> list[Image.Image]:
    sheet = Image.open(SHEET_DIR / f"{action}_sheet.png").convert("RGBA")
    frames: list[Image.Image] = []
    source_count = SOURCE_FRAME_COUNTS[action]
    for index in range(frame_count):
        left = round(index * sheet.width / source_count)
        right = round((index + 1) * sheet.width / source_count)
        cell = sheet.crop((left, 0, right, sheet.height))
        cell = remove_magenta(cell)
        frames.append(normalize(cell, action))
    return frames


def save_action(action: str, frames: list[Image.Image]) -> None:
    out_dir = OUT_ROOT / action
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*.png"):
        old.unlink()
    for index, frame in enumerate(frames, start=1):
        frame.save(out_dir / f"{action}_{index:02d}.png")


def build_preview() -> None:
    cell_w, cell_h = 96, 116
    preview = Image.new("RGBA", (cell_w * 6, cell_h * len(ACTIONS)), (12, 14, 16, 255))
    draw = ImageDraw.Draw(preview)
    for row, (action, frame_count) in enumerate(ACTIONS.items()):
        draw.text((8, row * cell_h + 6), action, fill=(226, 234, 234, 255))
        paths = sorted((OUT_ROOT / action).glob("*.png"))
        for col in range(6):
            if not paths or col >= len(paths):
                continue
            img = Image.open(paths[col]).convert("RGBA")
            bbox = alpha_bbox(img)
            crop = img.crop(bbox) if bbox else img
            scale = min(82 / crop.width, 82 / crop.height)
            small = crop.resize((max(1, round(crop.width * scale)), max(1, round(crop.height * scale))), Image.Resampling.LANCZOS)
            x = col * cell_w + (cell_w - small.width) // 2
            y = row * cell_h + 28 + (82 - small.height) // 2
            preview.alpha_composite(small, (x, y))
            draw.text((col * cell_w + 42, row * cell_h + 101), str(col + 1), fill=(112, 126, 126, 255))
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    preview.save(PREVIEW)


def main() -> None:
    for action, frame_count in ACTIONS.items():
        save_action(action, split_sheet(action, frame_count))
    build_preview()


if __name__ == "__main__":
    main()
