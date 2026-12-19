"""Turn rendered PNGs into the images the site ships.

OUT/kit/<piece>.webp   full size, for a project's own page
OUT/city.webp          every piece at quarter size in one sheet, for the graph
OUT/city.json          the sheet's order and geometry
"""

import json
import sys
from pathlib import Path

from PIL import Image, ImageEnhance

src, out = Path(sys.argv[1]), Path(sys.argv[2])
(out / "kit").mkdir(parents=True, exist_ok=True)
pieces = sorted(src.glob("*.png"))
W, H, COLS, SCALE = 800, 720, 10, 4
w, h = W // SCALE, H // SCALE
rows = -(-len(pieces) // COLS)
sheet = Image.new("RGBA", (w * COLS, h * rows))
for i, p in enumerate(pieces):
    im = Image.open(p).convert("RGBA")
    if im.size != (W, H):
        sys.exit(f"{p.name} is {im.size}, expected {(W, H)}")
    im.save(out / "kit" / f"{p.stem}.webp", quality=72, alpha_quality=85, method=6)
    # Fine detail averages out to grey when shrunk, so small buildings get some light back.
    small = ImageEnhance.Color(ImageEnhance.Brightness(im.resize((w, h), Image.LANCZOS)).enhance(1.3)).enhance(1.25)
    sheet.paste(small, (i % COLS * w, i // COLS * h))
sheet.save(out / "city.webp", quality=80, alpha_quality=90, method=6)
(out / "city.json").write_text(
    json.dumps({"frame": [w, h], "cols": COLS, "floor": 88 // SCALE, "pieces": [p.stem for p in pieces]}, indent=2) + "\n"
)
