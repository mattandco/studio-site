# Draws the pictures shown when a link to the site is shared, one for each language.
# The words are each home page's own heading (hero.title), so nothing is written twice.
# Usage: python3 brand/src/share-images.py GolosText-Regular.ttf GolosText-Medium.ttf Alexandria-Regular.ttf [ar ...]
# (the fonts are on Google Fonts; needs Pillow, with libraqm to join the Arabic letters.
# Name languages at the end to draw only those.)
#
# Sites that show link previews keep their copy by file name. When the drawing or a
# heading changes, raise VERSION here and in lib/seo.ts so they fetch the new one.
import json
import sys
from itertools import combinations
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

VERSION = 1
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "share"
W, H, MARGIN = 1200, 630, 72
SCALE = 4  # drawn large, then reduced, for smooth edges
INK, LINE = "#242126", "#DBDBDB"
# The logo's proportions, as in brand/src/logo.html
DOTS = [
    (-3.6, -7.2, "#D9480F"), (-3.6, 0, "#2457D6"), (-3.6, 7.2, "#138A55"),
    (3.6, -7.2, "#B57A00"), (3.6, 0, "#7B3FE4"), (3.6, 7.2, "#D6246E"),
]
LOGO, TEXT, LEADING = 150, 60, 74
regular, medium, arabic = sys.argv[1:4]
only = sys.argv[4:]


def advance(font, text, tracking):
    """Each character's x, with the font's kerning and the letter spacing."""
    x, places = 0.0, []
    for i, char in enumerate(text):
        places.append(x)
        pair = text[i : i + 2]
        x += (font.getlength(pair) - font.getlength(pair[1]) if len(pair) == 2 else font.getlength(char)) + tracking
    return places, x - tracking


def write(draw, x, baseline, text, font, tracking):
    for char, dx in zip(text, advance(font, text, tracking)[0]):
        draw.text((x + dx, baseline), char, font=font, fill=INK, anchor="ls")


def wrap(font, text, tracking, width):
    """Fewest lines that fit, not ending on a small word like "de" if it can be helped, then the most even."""
    words = text.split(" ")
    for count in range(len(words)):
        choices = []
        for cuts in combinations(range(1, len(words)), count):
            edges = [0, *cuts, len(words)]
            lines = [" ".join(words[a:b]) for a, b in zip(edges, edges[1:])]
            widest = max(advance(font, line, tracking)[1] for line in lines)
            if widest <= width:
                small = sum(len(line.split(" ")[-1]) <= 3 and line[-1].islower() for line in lines[:-1])
                choices.append((small, widest, lines))
        if choices:
            return min(choices)[2]
    raise ValueError(f"Too long to fit: {text}")


def wrap_arabic(font, text, width):
    """As wrap, for joined letters: whole lines are measured, with no letter spacing."""
    words = text.split(" ")
    for count in range(len(words)):
        choices = []
        for cuts in combinations(range(1, len(words)), count):
            edges = [0, *cuts, len(words)]
            lines = [" ".join(words[a:b]) for a, b in zip(edges, edges[1:])]
            widest = max(font.getlength(line, direction="rtl", language="ar") for line in lines)
            if widest <= width:
                # "غير" (non-) belongs with the word after it.
                parted = sum(line.endswith("غير") for line in lines[:-1])
                choices.append((parted, widest, lines))
        if choices:
            return min(choices)[2]
    raise ValueError(f"Too long to fit: {text}")


def draw_share(title, rtl=False):
    image = Image.new("RGB", (W * SCALE, H * SCALE), "#FFFFFF")
    draw = ImageDraw.Draw(image)
    left, right = MARGIN * SCALE, (W - MARGIN) * SCALE

    size = LOGO * SCALE
    baseline = 194 * SCALE
    unit = 0.493 * size / 14
    top = baseline + 0.04 * size - 0.74 * size
    # The outer dots, not the mark's own box, line up with the text below.
    wordmark = ImageFont.truetype(medium, size)
    gap = 7 * unit + 0.24 * size
    # On a page that reads from the right, the logo keeps its own order and sits at the right.
    start = right - 6.48 * unit - gap - advance(wordmark, "Nestvested", -0.02 * size)[1] if rtl else left
    cx, cy = start + 6.48 * unit, top + 10.5 * unit
    for x, y, colour in DOTS:
        px, py, r = cx + x * unit, cy + y * unit, 2.88 * unit
        draw.ellipse((px - r, py - r, px + r, py + r), fill=colour)
    write(draw, cx + gap, baseline, "Nestvested", wordmark, -0.02 * size)

    last = (H - MARGIN - 4) * SCALE
    if rtl:
        leading = 92
        font = ImageFont.truetype(arabic, TEXT * SCALE)
        lines = wrap_arabic(font, title, right - left)
        last -= 14 * SCALE
        for i, line in enumerate(reversed(lines)):
            draw.text((right, last - i * leading * SCALE), line, font=font, fill=INK, anchor="rs", direction="rtl", language="ar")
    else:
        leading = LEADING
        font = ImageFont.truetype(regular, TEXT * SCALE)
        tracking = -0.015 * TEXT * SCALE
        lines = wrap(font, title, tracking, right - left)
        for i, line in enumerate(reversed(lines)):
            write(draw, left - 0.06 * TEXT * SCALE, last - i * leading * SCALE, line, font, tracking)
    rule = last - (len(lines) - 1) * leading * SCALE - 94 * SCALE
    draw.rectangle((left, rule, right, rule + 2 * SCALE - 1), fill=LINE)
    return image.resize((W, H), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
for lang in only or ("en", "es", "fr", "de", "pt", "ar"):
    copy = json.loads((ROOT / "content" / "translations" / f"{lang}.json").read_text("utf8"))
    path = OUT / f"nestvested-share-{lang}-v{VERSION}.png"
    draw_share(copy["hero"]["title"], lang == "ar").save(path, optimize=True)
    print(path.relative_to(ROOT), path.stat().st_size)
