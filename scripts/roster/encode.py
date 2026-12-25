"""Cuts one fighter's sheet of frames into an animated AVIF and a still of its first frame: encode.py <sheet.png> <out-prefix> <frames> <cols> <cellW> <cellH> <ms per frame>"""
import sys
from PIL import Image

sheet, out = sys.argv[1:3]
frames, cols, w, h, ms = map(int, sys.argv[3:])
img = Image.open(sheet).convert("RGBA")
cells = [img.crop((i % cols * w, i // cols * h, i % cols * w + w, i // cols * h + h)) for i in range(frames)]
# AVIF keeps only what changes from frame to frame: a tenth of the size of an animated WebP.
cells[0].save(f"{out}-loop.avif", save_all=True, append_images=cells[1:], duration=ms, quality=50, speed=6, max_threads=1)
cells[0].save(f"{out}-still.webp", quality=90, alpha_quality=95, method=6)
