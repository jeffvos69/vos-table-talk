"""Regenerate app icons: python3 scripts/icons.py  (needs Pillow + Source Serif Pro Bold)."""
from PIL import Image, ImageDraw, ImageFont
import os
SERIF = "/usr/share/fonts/truetype/sand-box/custom/Source Serif Pro/SourceSerifPro-Bold.ttf"
MAROON, DEEP, CREAM, GOLD = (107, 29, 46), (74, 18, 32), (247, 239, 221), (216, 160, 28)
out = os.path.join(os.path.dirname(__file__), "..", "public", "icons")

def make(size, card_scale):
    S = 1024
    im = Image.new("RGB", (S, S), MAROON)
    # soft vignette
    g = Image.new("L", (S, S), 0); ImageDraw.Draw(g).ellipse((-200, -200, S + 200, S + 200), fill=255)
    im = Image.composite(im, Image.new("RGB", (S, S), DEEP), g.resize((S, S)))
    d = ImageDraw.Draw(im)
    cw, ch = int(S * card_scale * 0.78), int(S * card_scale * 0.94)
    x0, y0 = (S - cw) // 2, (S - ch) // 2
    d.rounded_rectangle((x0 + 0, y0 + 14, x0 + cw, y0 + ch + 14), radius=int(cw * .12), fill=(40, 8, 18))
    d.rounded_rectangle((x0, y0, x0 + cw, y0 + ch), radius=int(cw * .12), fill=CREAM)
    f = ImageFont.truetype(SERIF, int(ch * 0.72))
    d.text((S // 2, y0 + ch * 0.52), "?", font=f, fill=MAROON, anchor="mm")
    sm = ImageFont.truetype(SERIF, int(ch * 0.075))
    d.text((S // 2, y0 + ch * 0.1), "F A M I L Y", font=sm, fill=GOLD, anchor="mm")
    d.rounded_rectangle((S // 2 - ch * .09, y0 + ch * 0.905, S // 2 + ch * .09, y0 + ch * 0.925), radius=8, fill=GOLD)
    return im.resize((size, size), Image.LANCZOS)

os.makedirs(out, exist_ok=True)
make(180, 0.86).save(f"{out}/apple-touch-icon.png")
make(192, 0.86).save(f"{out}/icon-192.png")
make(512, 0.86).save(f"{out}/icon-512.png")
make(512, 0.66).save(f"{out}/icon-maskable-512.png")
make(32, 0.9).save(f"{out}/favicon-32.png")
