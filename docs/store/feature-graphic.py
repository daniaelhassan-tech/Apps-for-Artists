"""Generate the Ultramarine Play Store feature graphic.

Pigment Reverence philosophy: warm pigment-buff ground, a single textured
brush stroke meeting two pigments, a quiet serif wordmark left, generous breath.
"""

import os
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

random.seed(29)  # PB29 = Ultramarine
np.random.seed(29)

# ----- canvas + palette -----

W, H = 1024, 500

BG = (224, 214, 188)            # #E0D6BC titan buff
ULTRAMARINE = (40, 53, 147)     # #283593
YELLOW = (250, 236, 31)         # #FAEC1F
RED = (214, 59, 44)             # #D63B2C
MAGENTA = (160, 35, 74)         # #A0234A
GREEN = (0, 76, 59)             # #004C3B
UMBER = (107, 68, 35)           # #6B4423
TAGLINE_GREY = (80, 70, 56)
ATTRIBUTION_GREY = (130, 120, 102)

FONT_DIR = "/Users/dania/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin/38ccafec-35fb-422d-8e2a-4d7ff235dabb/b7e6af29-3b0a-4bbc-8fb0-5174e1be2458/skills/canvas-design/canvas-fonts"

OUT_PATH = "/Users/dania/Code/apps-for-artists-worktrees/feat-play-store-submission/apps/mobile/assets/store/feature-graphic.png"


# ----- canvas + textured ground -----

img = Image.new("RGB", (W, H), BG)

# Add subtle paper-grain noise to the entire background
arr = np.array(img).astype(np.int16)
grain = np.random.normal(0, 2.6, arr.shape).astype(np.int16)
# Lower frequency noise — bigger fibres
low_freq = np.random.normal(0, 3.5, (H // 8, W // 8, 3))
low_freq_img = Image.fromarray(np.clip(low_freq + 128, 0, 255).astype(np.uint8)).resize(
    (W, H), Image.BICUBIC
)
low_freq_arr = np.array(low_freq_img).astype(np.int16) - 128
arr = np.clip(arr + grain + low_freq_arr // 2, 0, 255).astype(np.uint8)
img = Image.fromarray(arr)


# ----- brush stroke -----
#
# A single horizontal painted gesture on the right two-thirds.
# Left end: yellow; centre: a green mixing zone; right end: ultramarine.
# Subtle vertical drift so it doesn't read as a bar.

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def subtractive_mix(c1, c2, t):
    """Closer to real pigment mixing than linear lerp: multiply normalized colors."""
    n1 = np.array(c1) / 255.0
    n2 = np.array(c2) / 255.0
    mixed = (n1 ** (1 - t)) * (n2 ** t)
    return tuple(int(c * 255) for c in mixed)


# stroke geometry — confined to the right ~half so the wordmark has its own breathing room
stroke_x_start = 540
stroke_x_end = 980
stroke_length = stroke_x_end - stroke_x_start
stroke_center_y = 250
stroke_height = 142  # tall enough to feel like a confident gesture, not a bar

# noise field that we'll use to modulate the stroke alpha / shape
noise = np.random.rand(H, W).astype(np.float32)
# smooth the noise to get bristle-scale variation
noise_img = Image.fromarray((noise * 255).astype(np.uint8))
noise_img = noise_img.filter(ImageFilter.GaussianBlur(radius=1.5))
noise = np.array(noise_img).astype(np.float32) / 255.0

# build the stroke as an RGBA overlay
stroke_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
stroke_arr = np.array(stroke_layer)

# Define the centerline of the stroke — a gentle curve so it doesn't feel ruler-straight.
# Use a few sine components.
xs = np.arange(stroke_x_start, stroke_x_end)
t_along = (xs - stroke_x_start) / stroke_length

curve = (
    8 * np.sin(t_along * np.pi * 1.1 + 0.4)
    - 4 * np.sin(t_along * np.pi * 2.3 + 1.1)
    + 3 * np.sin(t_along * np.pi * 3.7 - 0.7)
)
centerline_y = stroke_center_y + curve

# Half-height envelope: thick at the start/end, slight pinch in the middle for breath
half_h = (
    stroke_height / 2
    * (0.95 + 0.10 * np.sin(t_along * np.pi * 1.6))
    * (0.94 + 0.06 * np.cos(t_along * np.pi * 0.8))
)

for i, x in enumerate(xs):
    cy = centerline_y[i]
    hh = half_h[i]
    # The local color depends on position along the stroke.
    # 0 → yellow, 0.5 → green (mixed), 1 → ultramarine.
    # Use a soft transition: yellow zone, broad mixing band, ultramarine zone.
    t = t_along[i]
    if t < 0.30:
        base = YELLOW
    elif t < 0.42:
        u = (t - 0.30) / 0.12
        base = subtractive_mix(YELLOW, GREEN, u)
    elif t < 0.58:
        u = (t - 0.42) / 0.16
        base = subtractive_mix(GREEN, ULTRAMARINE, u * 0.6)
    elif t < 0.72:
        u = (t - 0.58) / 0.14
        base = subtractive_mix(subtractive_mix(GREEN, ULTRAMARINE, 0.6), ULTRAMARINE, u)
    else:
        base = ULTRAMARINE

    y_top = int(cy - hh)
    y_bot = int(cy + hh)
    y_top = max(0, y_top)
    y_bot = min(H - 1, y_bot)

    if y_bot <= y_top:
        continue

    col_noise = noise[y_top : y_bot + 1, x]

    # Vertical falloff (softer top, harder bottom — like a loaded brush)
    yy = np.linspace(-1, 1, y_bot - y_top + 1)
    falloff = np.cos(yy * np.pi / 2) ** 1.4

    # Bristle texture — a few horizontal streaks
    bristle = 0.85 + 0.15 * np.sin(yy * 18 + i * 0.025)

    alpha = (falloff * bristle) * (0.78 + 0.22 * col_noise)
    alpha = np.clip(alpha, 0, 1)

    # Edge break-up so the stroke ends don't look stamped
    if t < 0.04:
        alpha *= t / 0.04
    if t > 0.96:
        alpha *= (1.0 - t) / 0.04

    # Color variation within the stroke — pull slightly toward umber in shadow areas,
    # slightly toward titan buff in highlight areas
    base_arr = np.array(base, dtype=np.float32)
    shadow_pull = np.clip(0.10 - col_noise * 0.10, 0, 0.10)
    highlight_pull = np.clip((col_noise - 0.85) * 0.40, 0, 0.10)
    col_block = np.tile(base_arr, (alpha.shape[0], 1))
    umber_arr = np.array(UMBER, dtype=np.float32)
    buff_arr = np.array(BG, dtype=np.float32)
    col_block = (
        col_block * (1 - shadow_pull[:, None] - highlight_pull[:, None])
        + umber_arr * shadow_pull[:, None]
        + buff_arr * highlight_pull[:, None]
    )

    a8 = (alpha * 255).astype(np.uint8)
    rgba = np.concatenate([col_block.astype(np.uint8), a8[:, None]], axis=1)
    stroke_arr[y_top : y_bot + 1, x, :] = rgba

stroke_layer = Image.fromarray(stroke_arr, "RGBA")

# A tiny bit of motion blur in the X direction — softens the bristle digitalness
stroke_layer = stroke_layer.filter(ImageFilter.GaussianBlur(radius=0.6))

# Composite
img = img.convert("RGBA")
img = Image.alpha_composite(img, stroke_layer)
img = img.convert("RGB")


# ----- granulation specks: a sprinkling of pigment granules around the stroke -----
# Real ultramarine granulates beautifully — the watercolor signature of PB29.

draw = ImageDraw.Draw(img, "RGBA")

granule_count = 220
for _ in range(granule_count):
    # bias granules toward the ultramarine end of the stroke
    bias = random.random() ** 0.6  # weights toward higher values
    x = int(stroke_x_start + stroke_length * bias)
    # spread vertically around the stroke centerline (with noise)
    idx = min(len(centerline_y) - 1, max(0, x - stroke_x_start))
    cy = centerline_y[idx]
    y = int(cy + random.gauss(0, stroke_height * 0.55))
    if not (40 < y < H - 40):
        continue
    r = random.choice([1, 1, 1, 1, 2, 2, 3])
    a = random.randint(45, 140)
    # color: skew blue/umber
    if random.random() < 0.7:
        c = ULTRAMARINE
    else:
        c = UMBER
    draw.ellipse((x - r, y - r, x + r, y + r), fill=c + (a,))


# ----- typography -----

wordmark_font = ImageFont.truetype(os.path.join(FONT_DIR, "YoungSerif-Regular.ttf"), size=88)
tagline_font = ImageFont.truetype(os.path.join(FONT_DIR, "Outfit-Regular.ttf"), size=22)

draw = ImageDraw.Draw(img)

# Wordmark
wordmark_text = "Ultramarine"
wm_bbox = draw.textbbox((0, 0), wordmark_text, font=wordmark_font)
wm_w = wm_bbox[2] - wm_bbox[0]
wm_h = wm_bbox[3] - wm_bbox[1]
wm_x = 62
wm_y = 198
draw.text((wm_x, wm_y), wordmark_text, fill=ULTRAMARINE, font=wordmark_font)

# Tagline — sits below the wordmark with optical breathing room
tag_text = "A calm color-mixing game"
tag_y = wm_y + wm_h + 24
draw.text((wm_x + 4, tag_y), tag_text, fill=TAGLINE_GREY, font=tagline_font)


# ----- final polish: tiny vignette to deepen edges, then save -----

vignette = Image.new("L", (W, H), 0)
vd = ImageDraw.Draw(vignette)
vd.ellipse((-200, -120, W + 200, H + 120), fill=255)
vignette = vignette.filter(ImageFilter.GaussianBlur(radius=80))
vignette_arr = np.array(vignette).astype(np.float32) / 255.0
# blend: at edges (vignette near 0), darken by ~6%; at center, no change
img_arr = np.array(img).astype(np.float32)
darkening = 1.0 - (1.0 - vignette_arr) * 0.05
img_arr = img_arr * darkening[:, :, None]
img = Image.fromarray(np.clip(img_arr, 0, 255).astype(np.uint8))

img.save(OUT_PATH, "PNG", optimize=True)
print(f"saved: {OUT_PATH}")
print(f"size: {img.size}")
