"""Compress the photographs taken by scripts/stills.ts."""

import sys
from pathlib import Path

from PIL import Image

src, root = Path(sys.argv[1]), Path(sys.argv[2])
for name in ("hole-wide", "hole-tall"):
    Image.open(src / f"{name}.png").convert("RGB").save(root / "src/assets" / f"{name}.webp", quality=78, method=6)
Image.open(src / "card.png").convert("RGB").save(root / "public/card.jpg", quality=84, optimize=True, progressive=True)
