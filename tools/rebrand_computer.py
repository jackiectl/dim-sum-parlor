"""Rebrand the machine baked into the computer lightmap.

The upstream model is branded "Heffernan / henry inc" in four places: the monitor
bezel, the keyboard badge, and two spec stickers on the case. The scene is MIT and
stays credited in the room's credits poster and in LICENSE.md, but the hardware in
Jackie's room should not carry someone else's brand.

Thin strokes (text, barcodes) are healed against a blur of their own neighbourhood,
so the plate shape and the baked lighting gradient survive; only the printing goes.

    python tools/rebrand_computer.py
"""

from PIL import Image, ImageDraw, ImageFilter, ImageFont

TEXTURE = 'static/models/Computer/baked_computer.jpg'
SANS_BOLD = '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'
SANS = '/usr/share/fonts/dejavu/DejaVuSans.ttf'

# Regions carrying the upstream brand, in 4096-space. Boxes are cut generously:
# the feathered edge is semi-transparent, so ink sitting near a border would bleed
# back through.
BEZEL = (1300, 2618, 1706, 2757)  # monitor front, printed upside-down in the atlas
KEYBOARD = (2250, 1915, 2420, 1995)
STICKER_BACK = (1695, 525, 1840, 755)
STICKER_CASE = (2765, 3275, 3020, 3455)


def heal(im, box, dark_bg=False):
    """Wipe everything printed inside `box`.

    Each column is refilled with the median of its own *background* half — the
    brighter half on a light plate, the darker half on a black sticker. Ink of any
    weight goes (the globe glyph is far too heavy for a thin-stroke filter), the
    plate's horizontal lighting gradient survives, and because every value comes
    from inside the box there is no seam against the surrounding case.
    """
    x0, y0, x1, y1 = box
    region = im.crop(box)
    px = region.load()
    w, h = region.size
    for x in range(w):
        column = sorted((sum(px[x, y]) / 3, px[x, y]) for y in range(h))
        half = column[: h // 2] if dark_bg else column[h // 2 :]
        fill = half[len(half) // 2][1]
        for y in range(h):
            px[x, y] = fill
    region = region.filter(ImageFilter.GaussianBlur(6))

    # Feather the paste, or the flattened patch shows up as a rectangle against
    # the plate's own gradient. The ink all sits in the middle, so fading the
    # outer 20 px back to the original costs nothing.
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rectangle([10, 8, w - 10, h - 8], fill=255)
    im.paste(region, box, mask.filter(ImageFilter.GaussianBlur(6)))


def flat_fill(im, box, inset=8):
    """Repaint a uniform plate, keeping its rounded border and drop shadow."""
    x0, y0, x1, y1 = box
    colour = im.getpixel(((x0 + x1) // 2, y0 + inset + 4))
    ImageDraw.Draw(im).rounded_rectangle(
        [x0 + inset, y0 + inset, x1 - inset, y1 - inset], radius=14, fill=colour
    )


def badge(im, box, ink, upside_down=False):
    """Draw the new brand centred in `box`, on its own layer so it can be rotated."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    big = ImageFont.truetype(SANS_BOLD, int(h * 0.42))
    small = ImageFont.truetype(SANS, int(h * 0.17))
    d.text((w // 2, h * 0.30), 'Jackie', font=big, fill=ink, anchor='mm')
    d.text((w // 2, h * 0.62), 'dim sum parlor', font=small, fill=ink, anchor='mm')

    if upside_down:
        layer = layer.rotate(180)
    im.paste(layer, (x0, y0), layer)


def main():
    im = Image.open(TEXTURE).convert('RGB')

    # Monitor bezel — the one you actually read while sitting at the desk.
    heal(im, BEZEL)
    badge(im, BEZEL, ink=(74, 74, 74, 255), upside_down=True)

    # Keyboard badge sits on a uniform plate; blurring would smear its border.
    flat_fill(im, KEYBOARD)
    badge(im, KEYBOARD, ink=(105, 105, 105, 255))

    # Spec stickers: wipe only. Their print is illegible at any camera distance,
    # and a blank label reads fine.
    heal(im, STICKER_BACK, dark_bg=True)
    heal(im, STICKER_CASE, dark_bg=True)

    im.save(TEXTURE, quality=92, subsampling=0)
    print(f'rebranded {TEXTURE}')


if __name__ == '__main__':
    main()
