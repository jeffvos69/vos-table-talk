"""Generate OG image and iOS startup splashes. python3 scripts/brand-images.py"""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = os.path.join(os.path.dirname(__file__), "..", "public")
SERIF = "/usr/share/fonts/truetype/sand-box/custom/Source Serif Pro/SourceSerifPro-Bold.ttf"
SERIF_SB = "/usr/share/fonts/truetype/sand-box/custom/Source Serif Pro/SourceSerifPro-Semibold.ttf"
# DM Sans variable: pick a high weight via a static-looking size; use a bold-ish TTF if needed
SANS = "/usr/share/fonts/truetype/sand-box/google/DM Sans/DMSans-VariableFont_opsz,wght.ttf"
MAROON, DEEP, DARK = (107, 29, 46), (74, 18, 32), (56, 13, 24)
CREAM, GOLD = (247, 239, 221), (216, 160, 28)

def radial_bg(w, h):
    im = Image.new("RGB", (w, h), DARK)
    # simple vignette toward top-center maroon
    overlay = Image.new("RGB", (w, h), MAROON)
    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    # fade ellipse
    md.ellipse((-int(w * 0.2), -int(h * 0.25), int(w * 1.2), int(h * 0.95)), fill=255)
    # blur the mask for softness
    from PIL import ImageFilter
    mask = mask.filter(ImageFilter.GaussianBlur(radius=max(w, h) // 12))
    im = Image.composite(overlay, im, mask)
    return im

def font(path, size):
    return ImageFont.truetype(path, size)

def paint_wordmark(d, cx, cy, scale):
    """Draw FAMILY / Table Talk / Made by Jeff Vos centered at (cx, cy). scale is a typical width."""
    fam = font(SANS, max(14, int(scale * 0.028)))
    title = font(SERIF, max(36, int(scale * 0.11)))
    by = font(SANS, max(14, int(scale * 0.022)))
    d.text((cx, cy - int(scale * 0.09)), "FAMILY", font=fam, fill=GOLD, anchor="mm")
    d.text((cx, cy), "Table Talk", font=title, fill=CREAM, anchor="mm")
    d.text((cx, cy + int(scale * 0.09)), "Made by Jeff Vos", font=by, fill=(232, 214, 190), anchor="mm")

def make_splash(w, h, path):
    im = radial_bg(w, h)
    d = ImageDraw.Draw(im)
    paint_wordmark(d, w // 2, int(h * 0.48), min(w, h))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, "PNG", optimize=True)
    print("wrote", path, im.size)

def make_og(path):
    w, h = 1200, 630
    im = radial_bg(w, h)
    d = ImageDraw.Draw(im)
    # cream card
    cw, ch = 820, 460
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    d.rounded_rectangle((x0 + 0, y0 + 10, x0 + cw, y0 + ch + 10), radius=48, fill=(40, 8, 18))
    d.rounded_rectangle((x0, y0, x0 + cw, y0 + ch), radius=48, fill=CREAM)
    fam = font(SANS, 28)
    title = font(SERIF, 96)
    sub = font(SERIF_SB, 28)
    cx, cy = w // 2, y0 + ch // 2
    d.text((cx, y0 + 70), "FAMILY", font=fam, fill=GOLD, anchor="mm")
    d.text((cx, cy + 6), "Table Talk", font=title, fill=MAROON, anchor="mm")
    d.text((cx, y0 + ch - 64), "A family conversation card game", font=sub, fill=MAROON, anchor="mm")
    im.save(path, "PNG", optimize=True)
    print("wrote", path, im.size)

if __name__ == "__main__":
    make_og(os.path.join(ROOT, "og.png"))
    sizes = [
        (1290, 2796), (1179, 2556), (1170, 2532), (1284, 2778),
        (1125, 2436), (828, 1792), (1242, 2688), (1242, 2208),
        (750, 1334), (1320, 2868), (1206, 2622),
    ]
    splash = os.path.join(ROOT, "splash")
    for w, h in sizes:
        make_splash(w, h, os.path.join(splash, f"{w}x{h}.png"))
