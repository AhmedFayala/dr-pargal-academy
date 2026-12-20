#!/usr/bin/env python3
"""Generate the Android launcher and splash mark assets from the design tokens.

The arch geometry is the same BrandMark path used by the app and the dashboard
(viewBox 0 0 32 32). Colours are read from packages/design-tokens/src/tokens.ts so
the PNGs cannot drift from the ratified palette. The adaptive foreground is
scaled into Android's 66dp safe-zone circle (61% of the 108dp layer), which the
legacy foreground missed (its arch height was 56% of the layer, putting the leg
corners outside the safe circle).

Usage: python3 tools/assets/generate-mobile-icons.py
"""

from __future__ import annotations

import math
import re
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
TOKENS = ROOT / "packages" / "design-tokens" / "src" / "tokens.ts"
ASSETS = ROOT / "apps" / "mobile" / "assets"
RECEIPTS = ROOT / "apps" / "mobile" / "receipts" / "icon-proof"

# BrandMark paths: outer arch and inner arch, viewBox 0 0 32 32.
OUTER_POINTS = [(6.0, 27.0), (6.0, 14.0)] + [
    (16.0 + 10.0 * math.cos(math.radians(a)), 14.0 - 10.0 * math.sin(math.radians(a)))
    for a in range(180, -1, -1)
] + [(26.0, 14.0), (26.0, 27.0)]
INNER_POINTS = [(12.0, 27.0), (12.0, 18.0)] + [
    (16.0 + 4.0 * math.cos(math.radians(a)), 18.0 - 4.0 * math.sin(math.radians(a)))
    for a in range(180, -1, -1)
] + [(20.0, 18.0), (20.0, 27.0)]
OUTER_STROKE = 2.4
INNER_STROKE = 1.6
# Visual bounds of the outer stroked arch (centre of the 32-box is not the
# centre of the drawn mark: the bottom cap extends past y=27).
VISUAL_CENTRE_Y = 15.5
SS = 4


def read_tokens() -> dict[str, dict[str, str]]:
    text = TOKENS.read_text(encoding="utf-8")
    wanted = ("bg", "brand-panel", "on-brand", "accent", "primary", "text")
    result: dict[str, dict[str, str]] = {}
    for mode in ("light", "dark"):
        block = re.search(rf"{mode}:\s*\{{(.*?)\n  \}},", text, re.S)
        if block is None:
            raise SystemExit(f"token block not found: {mode}")
        colors: dict[str, str] = {}
        for role in wanted:
            match = re.search(
                rf'(?:"{re.escape(role)}"|{re.escape(role)}):\s*"(#[0-9a-fA-F]{{6}})"',
                block.group(1),
            )
            if match is None:
                raise SystemExit(f"token not found: {mode}.{role}")
            colors[role] = match.group(1)
        result[mode] = colors
    return result


def hex_rgba(value: str, alpha: int = 255) -> tuple[int, int, int, int]:
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), alpha)


def arch_mask(
    size: int, box_fraction: float, path: list[tuple[float, float]], stroke_width: float
) -> Image.Image:
    """Anti-aliased alpha mask of one arch path."""
    canvas = size * SS
    scale = box_fraction * canvas / 32.0
    cx = canvas / 2.0
    cy = canvas / 2.0
    points = [
        (round(cx + (x - 16.0) * scale), round(cy + (y - VISUAL_CENTRE_Y) * scale))
        for x, y in path
    ]
    mask = Image.new("L", (canvas, canvas), 0)
    draw = ImageDraw.Draw(mask)
    width = max(1, round(stroke_width * scale))
    draw.line(points, fill=255, width=width, joint="curve")
    radius = width / 2.0
    for x, y in (points[0], points[-1]):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=255)
    return mask.resize((size, size), Image.Resampling.LANCZOS)


def compose(
    size: int,
    background: str | None,
    foreground: str,
    box_fraction: float,
    inner_alpha: float,
    inner_color: str | None = None,
) -> Image.Image:
    base = Image.new("RGBA", (size, size), (0, 0, 0, 0) if background is None else hex_rgba(background))
    outer = arch_mask(size, box_fraction, OUTER_POINTS, OUTER_STROKE)
    inner = arch_mask(size, box_fraction, INNER_POINTS, INNER_STROKE)
    fg = hex_rgba(foreground)
    layer = Image.new("RGBA", (size, size), fg)
    base.paste(layer, (0, 0), outer)
    inner_rgb = hex_rgba(inner_color or foreground)
    inner_layer = Image.new("RGBA", (size, size), inner_rgb)
    scaled = inner.point(lambda value: round(value * inner_alpha))
    base.paste(inner_layer, (0, 0), scaled)
    return base


def contrast(a: str, b: str) -> float:
    def luminance(value: str) -> float:
        channels = []
        for index in (0, 2, 4):
            raw = int(value.lstrip("#")[index : index + 2], 16) / 255.0
            channels.append(raw / 12.92 if raw <= 0.04045 else ((raw + 0.055) / 1.055) ** 2.4)
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]

    hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def circle_crop(image: Image.Image) -> Image.Image:
    size = image.size[0]
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    result = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    result.paste(image, (0, 0), mask)
    return result


def squircle_crop(image: Image.Image, radius_fraction: float = 0.22) -> Image.Image:
    size = image.size[0]
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, size - 1, size - 1), radius=round(size * radius_fraction), fill=255
    )
    result = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    result.paste(image, (0, 0), mask)
    return result


def main() -> None:
    tokens = read_tokens()
    light = tokens["light"]
    dark = tokens["dark"]

    # Legacy launcher icon: full-bleed brand panel, arch centre stage.
    icon = compose(1024, light["brand-panel"], light["on-brand"], 0.62, 0.72)
    icon.save(ASSETS / "icon.png", optimize=True)

    # Adaptive foreground: transparent layer; arch fits inside the 66dp safe circle.
    adaptive = compose(1024, None, light["on-brand"], 0.57, 0.72)
    adaptive.save(ASSETS / "adaptive-icon.png", optimize=True)

    # Monochrome (themed) layer: single-colour alpha mask on transparency.
    mono = compose(1024, None, "#FFFFFF", 0.57, 0.72)
    mono.save(ASSETS / "adaptive-icon-monochrome.png", optimize=True)

    # Splash marks: same geometry per theme, arch only.
    splash_light = compose(512, None, light["accent"], 0.8, 0.55)
    splash_light.save(ASSETS / "splash-icon-light.png", optimize=True)
    splash_dark = compose(512, None, dark["accent"], 0.8, 0.55)
    splash_dark.save(ASSETS / "splash-icon-dark.png", optimize=True)

    # Proof sheet: exact icon asset on light/dark wallpapers at 192px, 96px, 48px,
    # plus the Android circle and rounded-square adaptive masks at 192px.
    RECEIPTS.mkdir(parents=True, exist_ok=True)
    for name, wallpaper, ink in (
        ("light", light["bg"], light["text"]),
        ("dark", dark["bg"], dark["text"]),
    ):
        sheet = Image.new("RGB", (1200, 520), hex_rgba(wallpaper)[:3])
        draw = ImageDraw.Draw(sheet)
        # Legacy icon at three launcher-relevant sizes.
        small = icon.resize((192, 192), Image.Resampling.LANCZOS)
        sheet.paste(small, (40, 80), small)
        small = icon.resize((96, 96), Image.Resampling.LANCZOS)
        sheet.paste(small, (280, 80), small)
        small = icon.resize((48, 48), Image.Resampling.LANCZOS)
        sheet.paste(small, (420, 80), small)
        # Adaptive composition: brand-panel background + foreground + masks.
        adaptive_full = compose(1024, light["brand-panel"], light["on-brand"], 0.57, 0.72)
        circle = circle_crop(adaptive_full).resize((192, 192), Image.Resampling.LANCZOS)
        sheet.paste(circle, (560, 80), circle)
        squircle = squircle_crop(adaptive_full).resize((192, 192), Image.Resampling.LANCZOS)
        sheet.paste(squircle, (800, 80), squircle)
        # Labels are drawn by the receipt manifest; keep the sheet purely visual.
        sheet.save(RECEIPTS / f"icon-on-{name}-wallpaper.png", optimize=True)

    print(
        {
            "icon": "apps/mobile/assets/icon.png",
            "adaptive": "apps/mobile/assets/adaptive-icon.png",
            "monochrome": "apps/mobile/assets/adaptive-icon-monochrome.png",
            "splash": [
                "apps/mobile/assets/splash-icon-light.png",
                "apps/mobile/assets/splash-icon-dark.png",
            ],
            "archOnPanel": round(contrast(light["on-brand"], light["brand-panel"]), 2),
            "panelOnLightWallpaper": round(contrast(light["brand-panel"], light["bg"]), 2),
            "panelOnDarkWallpaper": round(contrast(light["brand-panel"], dark["bg"]), 2),
            "archOnDarkWallpaper": round(contrast(light["on-brand"], dark["bg"]), 2),
        }
    )


if __name__ == "__main__":
    main()
