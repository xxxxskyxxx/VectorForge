"""Turn an image into raw RGBA bytes for test/run.js (Node has no image decoder).
python3 test/to_rgba.py <image> <out.rgba> [max_side]   → prints "W H"  (EXIF rotation applied)"""
import sys
from PIL import Image, ImageOps

src, out = sys.argv[1], sys.argv[2]
side = int(sys.argv[3]) if len(sys.argv) > 3 else 0
im = ImageOps.exif_transpose(Image.open(src)).convert('RGBA')
if side and max(im.size) > side:
    im.thumbnail((side, side), Image.LANCZOS)
open(out, 'wb').write(im.tobytes())
print(im.size[0], im.size[1])
