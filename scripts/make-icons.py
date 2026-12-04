#!/usr/bin/env python3
"""Makes every app icon from assets/logo-original.png (the owner's logo, kept unchanged).

  python3 scripts/make-icons.py        needs Pillow and numpy (pip install pillow numpy)

The original has a darker band along the bottom that would show as a stripe on rounded or round icons, so the
logo (cream pages, gold bars) is cut out of the flat background and placed on one solid colour (BACKGROUND).
Writes, all committed to Git so the Android build needs no extra tool:
  assets/icon-only.png, assets/icon-foreground.png          1024 px sources
  assets/android-res/                                       launcher icons copied into the Android project
  public/icons/                                             PWA icons, favicon, apple-touch-icon
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "assets" / "logo-original.png"
BACKGROUND = (0x0B, 0x3B, 0x32)  # the original's main background = the app's theme colour
LOGO_COLOURS = [(0xF6, 0xF2, 0xE8), (0xE6, 0xDF, 0xCF), (0xC9, 0xA2, 0x4B)]  # left page, right page, bars
BAND_START_Y = 780  # the darker bottom band starts here; the logo is entirely above it


def edge_colours(colour: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Edge pixels (partly transparent) take the colour of the solid pixels next to them. Matching by distance alone
    gives the edge of the darker page a rim of the lighter page colour."""
    solid = alpha >= 0.99
    colour = colour.copy()
    for _ in range(3):
        total = np.zeros_like(colour)
        count = np.zeros(alpha.shape)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == 0 and dx == 0:
                    continue
                shifted_solid = np.roll(solid, (dy, dx), axis=(0, 1))
                total += np.where(shifted_solid[..., None], np.roll(colour, (dy, dx), axis=(0, 1)), 0.0)
                count += shifted_solid
        fill = (~solid) & (alpha > 0) & (count > 0)
        colour[fill] = total[fill] / count[fill][:, None]
        solid = solid | fill
    return colour


def cut_out_logo() -> Image.Image:
    """The logo as RGBA, cropped tight. Edge pixels are blends of the background and one logo colour, so the alpha
    is how far the pixel lies from the background towards the nearest logo colour."""
    rgb = np.asarray(Image.open(SOURCE).convert("RGB")).astype(float)
    height, width, _ = rgb.shape
    background = np.array(BACKGROUND, dtype=float)
    best_residual = np.full((height, width), np.inf)
    alpha = np.zeros((height, width))
    colour = np.zeros((height, width, 3))
    for logo in LOGO_COLOURS:
        direction = np.array(logo, dtype=float) - background
        t = np.clip(((rgb - background) @ direction) / float(direction @ direction), 0.0, 1.0)
        residual = np.linalg.norm(rgb - (background + t[..., None] * direction), axis=2)
        better = residual < best_residual
        best_residual = np.where(better, residual, best_residual)
        alpha = np.where(better, t, alpha)
        colour = np.where(better[..., None], np.array(logo, dtype=float), colour)
    alpha[BAND_START_Y:, :] = 0.0
    alpha[alpha < 0.03] = 0.0
    colour = edge_colours(colour, alpha)
    rgba = np.dstack([colour, alpha * 255.0]).round().astype(np.uint8)
    image = Image.fromarray(rgba, "RGBA")
    box = image.getchannel("A").point(lambda value: 255 if value > 0 else 0).getbbox()
    assert box, "no logo found in the source image"
    return image.crop(box)


def canvas(size: int, logo: Image.Image, width_fraction: float, background: bool) -> Image.Image:
    """`size` square; the logo centred with its width at `width_fraction` of it. Solid background or transparent."""
    base = Image.new("RGBA", (size, size), BACKGROUND + (255,) if background else (0, 0, 0, 0))
    target = max(1, round(size * width_fraction))
    scaled = logo.resize((target, max(1, round(target * logo.height / logo.width))), Image.LANCZOS)
    base.alpha_composite(scaled, ((size - scaled.width) // 2, (size - scaled.height) // 2))
    return base


def masked(image: Image.Image, shape: str) -> Image.Image:
    """Transparent corners: a rounded square or a circle (drawn 4x larger, then reduced, for smooth edges)."""
    size = image.width
    big = Image.new("L", (size * 4, size * 4), 0)
    draw = ImageDraw.Draw(big)
    if shape == "round":
        draw.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    else:
        draw.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=round(size * 4 * 0.2), fill=255)
    result = image.copy()
    result.putalpha(big.resize((size, size), Image.LANCZOS))
    return result


def save(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


def main() -> None:
    logo = cut_out_logo()
    full = 0.55       # logo width on a full icon
    adaptive = 0.44   # on the 108 dp adaptive layer: its diagonal stays inside the 66 dp safe circle
    maskable = 0.52   # PWA maskable: diagonal stays inside the 80% safe circle

    save(canvas(1024, logo, full, True), ROOT / "assets" / "icon-only.png")
    save(canvas(1024, logo, adaptive, False), ROOT / "assets" / "icon-foreground.png")

    icons = ROOT / "public" / "icons"
    save(canvas(192, logo, full, True), icons / "icon-192.png")
    save(canvas(512, logo, full, True), icons / "icon-512.png")
    save(canvas(512, logo, maskable, True), icons / "icon-maskable-512.png")
    save(canvas(180, logo, full, True), icons / "apple-touch-icon.png")
    save(canvas(32, logo, 0.62, True), icons / "favicon-32.png")

    res = ROOT / "assets" / "android-res"
    for density, launcher, layer in [("mdpi", 48, 108), ("hdpi", 72, 162), ("xhdpi", 96, 216), ("xxhdpi", 144, 324), ("xxxhdpi", 192, 432)]:
        full_icon = canvas(launcher * 4, logo, full, True)
        save(masked(full_icon, "square").resize((launcher, launcher), Image.LANCZOS), res / f"mipmap-{density}" / "ic_launcher.png")
        save(masked(full_icon, "round").resize((launcher, launcher), Image.LANCZOS), res / f"mipmap-{density}" / "ic_launcher_round.png")
        save(canvas(layer * 4, logo, adaptive, False).resize((layer, layer), Image.LANCZOS), res / f"mipmap-{density}" / "qhf_foreground.png")

    hex_background = "#%02x%02x%02x" % BACKGROUND
    adaptive_xml = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/qhf_background"/>\n'
        '    <foreground android:drawable="@mipmap/qhf_foreground"/>\n'
        '</adaptive-icon>\n'
    )
    for name in ("ic_launcher.xml", "ic_launcher_round.xml"):
        (res / "mipmap-anydpi-v26").mkdir(parents=True, exist_ok=True)
        (res / "mipmap-anydpi-v26" / name).write_text(adaptive_xml)
    (res / "values").mkdir(parents=True, exist_ok=True)
    (res / "values" / "qhf_colors.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        f'    <color name="qhf_background">{hex_background}</color>\n</resources>\n'
    )
    print(f"Logo {logo.width}x{logo.height}px; icons written under assets/ and public/icons/")


if __name__ == "__main__":
    main()
