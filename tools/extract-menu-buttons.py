from pathlib import Path
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(r"D:/Downloads/ChatGPT Image 2026年5月18日 02_07_35_副本.png")
OUT = ROOT / "temp" / "menu-buttons"

BUTTONS = [
    ("start", (18, 60, 428, 150)),
    ("continue", (80, 156, 402, 228)),
    ("talents", (80, 234, 402, 304)),
    ("gallery", (80, 310, 402, 380)),
    ("settings", (80, 386, 402, 456)),
    ("quit", (80, 461, 402, 532)),
]


def remove_black_background(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    pixels = rgba.load()
    width, height = rgba.size
    for y in range(height):
        for x in range(width):
            r, g, b, a = pixels[x, y]
            brightness = max(r, g, b)
            if brightness < 34:
                pixels[x, y] = (0, 0, 0, 0)
            elif brightness < 58:
                alpha = int((brightness - 34) / 24 * a)
                pixels[x, y] = (r, g, b, alpha)
    return rgba


def trim_alpha(img: Image.Image, padding: int = 10) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    left, top, right, bottom = bbox
    left = max(0, left - padding)
    top = max(0, top - padding)
    right = min(img.width, right + padding)
    bottom = min(img.height, bottom + padding)
    return img.crop((left, top, right, bottom))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    source = Image.open(SOURCE)
    for name, box in BUTTONS:
        button = source.crop(box)
        button = remove_black_background(button)
        button = trim_alpha(button)
        button.save(OUT / f"menu-button-{name}.png")
    print(f"Extracted {len(BUTTONS)} menu buttons to {OUT}")


if __name__ == "__main__":
    main()
