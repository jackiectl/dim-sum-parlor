"""Repaint the credits poster baked into the decor lightmap.

The upstream texture hangs a poster reading "Henry Heffernan Showcase 2022" on
the wall of the room. The scene is MIT-licensed and stays credited to him, but
the poster has to name whoever's room it now is. Everything outside the poster
rectangle is left byte-for-byte alone.

    python tools/repaint_credits.py            # writes the texture in place
"""

from PIL import Image, ImageDraw, ImageFont

TEXTURE = 'static/models/Decor/baked_decor_modified.jpg'
MONO = '/usr/share/fonts/dejavu/DejaVuSansMono.ttf'
CJK = '/usr/share/fonts/google-droid/DroidSansFallback.ttf'

PAPER = (224, 223, 221)
INK = (92, 92, 92)
INSET = 24  # keep the poster's rounded border and its baked shadow intact
SCALE = 1.35  # sized so the block fills the sheet the way the original did

# (text, size, style) — style: 'c' centred, 'l'/'r' two-column row, '' spacer
LINES = [
    ('"Dim Sum Parlor 點心"', 62, 'c'),
    ('CREDITS', 58, 'c'),
    ('', 90, ''),
    ('DEVELOPMENT', 54, 'c'),
    ('Tianlang (Jackie) Chen|All', 50, 'lr'),
    ('', 70, ''),
    ('3D SCENE & ENGINE', 54, 'c'),
    ('Henry Heffernan|portfolio-website (MIT)', 50, 'lr'),
    ('Mickael Boitte|Computer Model', 50, 'lr'),
    ('Sean Nicolas|Environment Models', 50, 'lr'),
    ('', 70, ''),
    ('SPECIAL THANKS', 54, 'c'),
    ('Bruno Simon|Three.js Journey', 50, 'lr'),
    ('', 70, ''),
    ('INSPIRATIONS', 54, 'c'),
    ('Henry Heffernan|Jesse Zhou', 50, 'lr'),
    ('', 100, ''),
    ('>>> dim_sum.sum(dim=-1)', 50, 'c'),
    ('Tianlang Chen (Jackie)', 50, 'c'),
]


def poster_bbox(im):
    """The poster is the bright rounded rectangle in the upper-left of the atlas."""
    px = im.load()
    xs, ys = [], []
    for y in range(0, 2900, 8):
        for x in range(0, 2100, 8):
            r, g, b = px[x, y]
            if r > 215 and g > 214 and b > 212:
                xs.append(x)
                ys.append(y)
    return min(xs), min(ys), max(xs), max(ys)


def has_cjk(s):
    return any(ord(c) > 0x2E80 for c in s)


def main():
    im = Image.open(TEXTURE).convert('RGB')
    x0, y0, x1, y1 = poster_bbox(im)
    print(f'poster bbox: {(x0, y0, x1, y1)}  size {(x1 - x0, y1 - y0)}')

    draw = ImageDraw.Draw(im)
    draw.rectangle(
        [x0 + INSET, y0 + INSET, x1 - INSET, y1 - INSET], fill=PAPER
    )

    cx = (x0 + x1) // 2
    left = x0 + 190
    right = x1 - 190
    y = y0 + 190

    for text, base, style in LINES:
        size = int(base * SCALE)
        if not style:
            y += size
            continue
        font = ImageFont.truetype(CJK if has_cjk(text) else MONO, size)
        if style == 'c':
            draw.text((cx, y), text, font=font, fill=INK, anchor='ma')
        else:
            a, b = text.split('|')
            draw.text((left, y), a, font=font, fill=INK)
            draw.text((right, y), b, font=font, fill=INK, anchor='ra')
        y += int(size * 1.45)

    im.save(TEXTURE, quality=92, subsampling=0)
    print(f'wrote {TEXTURE}; text ends at y={y} (poster ends at {y1})')


if __name__ == '__main__':
    main()
