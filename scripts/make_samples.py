"""Generate 30 placeholder squares (prototype only). Usage: python3 scripts/make_samples.py"""
import pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = pathlib.Path(__file__).resolve().parent.parent / "src/assets/samples"
N = 1080

def rgb(h): return np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], float)

def gradient(stops):
    y = np.linspace(0, 1, N)
    pos = np.linspace(0, 1, len(stops))
    cols = np.stack([rgb(s) for s in stops])
    col = np.stack([np.interp(y, pos, cols[:, c]) for c in range(3)], 1)
    return np.repeat(col[:, None, :], N, 1)

def glow(img, cx, cy, r, color, strength=1.0):
    y, x = np.mgrid[0:N, 0:N]
    a = np.exp(-(((x - cx)**2 + (y - cy)**2) / (r*r))) * strength
    return img + (rgb(color) - img) * np.clip(a, 0, 1)[..., None]

def paint(img, draw_fn, color, blur=2, alpha=1.0):
    m = Image.new("L", (N, N), 0)
    draw_fn(ImageDraw.Draw(m))
    a = np.asarray(m.filter(ImageFilter.GaussianBlur(blur)), float)[..., None] / 255 * alpha
    return img * (1 - a) + rgb(color) * a

def ridge(rng, base, amp):
    x = np.linspace(0, N, 60)
    y = base + sum(np.sin(x / N * f * 6.28 + rng.uniform(0, 6.28)) * amp / f for f in (1, 2, 4, 7))
    return [(0, N)] + list(zip(x, y)) + [(N, N)]

def couple(d, x, y, s):
    for dx, h in ((-0.34, 1.0), (0.34, 0.9)):
        cx, top = x + dx*s, y - h*s*2.2
        d.ellipse([cx-.23*s, top, cx+.23*s, top+.5*s], fill=255)
        d.rounded_rectangle([cx-.34*s, top+.52*s, cx+.34*s, y], radius=.3*s, fill=255)

PALETTES = [
    ["#1d2447", "#7a4a6e", "#e8825a", "#f6c27a"], ["#06101f", "#12314f", "#3d6d86", "#9fc0c2"],
    ["#2b1b2f", "#6d2f45", "#c4574a", "#eaa66b"], ["#c9d6d8", "#e7e0d3", "#d8b99c", "#8f7a6a"],
    ["#0b1a14", "#1f3d2e", "#5c7a4a", "#c6b56f"], ["#05060d", "#141a33", "#2c2f55", "#574a6b"],
]

def scene(i):
    rng = np.random.default_rng(100 + i)
    pal = PALETTES[(i * 5 + i // 6) % len(PALETTES)]
    img = gradient(pal)
    kind = i % 5
    if kind == 0:  # sea and low sun
        sx, hz = rng.uniform(280, 800), int(rng.uniform(560, 700))
        img = glow(img, sx, hz - 90, 300, pal[-1], .8)
        img = paint(img, lambda d: d.ellipse([sx-70, hz-190, sx+70, hz-50], fill=255), "#fff0d2", 4)
        img[hz:] = img[hz:] * .45 + rgb(pal[1]) * .25
        def shimmer(d):
            for _ in range(240):
                y = rng.uniform(hz+6, N); w = rng.uniform(10, 90); x = rng.normal(sx, 30 + (y-hz)*.35)
                d.line([x-w/2, y, x+w/2, y], fill=int(rng.uniform(60, 220)), width=3)
        img = paint(img, shimmer, "#ffd9a0", 1.5, .8)
        if i % 2 == 0: img = paint(img, lambda d: couple(d, rng.uniform(300, 760), N-60, 80), "#0a0710", 2)
    elif kind == 1:  # layered hills
        img = glow(img, rng.uniform(200, 880), 330, 260, "#ffe4bd", .65)
        for k in range(5):
            shade = rgb(pal[0]) * (k/5) * .8 + rgb(pal[2]) * (1 - k/5)
            hexs = "#%02x%02x%02x" % tuple(int(v) for v in shade)
            pts = ridge(rng, 520 + k*120, 70)
            img = paint(img, lambda d: d.polygon(pts, fill=255), hexs, 3)
        if i % 3 == 0: img = paint(img, lambda d: couple(d, 560, 1020, 70), "#08060a", 2)
    elif kind == 2:  # city bokeh
        img = gradient(["#05050a", pal[1], "#0a0808"])
        for _ in range(130):
            x, y, r = rng.uniform(0, N), rng.normal(640, 190), rng.uniform(12, 64)
            c = ["#ffcf87", "#ff8f6b", "#8fc7ff", "#fff1d6", "#d77bb0"][rng.integers(5)]
            img = paint(img, lambda d: d.ellipse([x-r, y-r, x+r, y+r], fill=255), c, rng.uniform(2, 12), rng.uniform(.15, .6))
        if i % 2 == 0: img = paint(img, lambda d: couple(d, 540, N+20, 170), "#030206", 6)
    elif kind == 3:  # window light on a wall
        img = gradient(["#4a3328", "#9a6e4f", "#3a2720"])
        sk = rng.uniform(80, 240); x0 = rng.uniform(120, 320)
        for cx in range(2):
            for cy in range(3):
                x, y = x0 + cx*270, 130 + cy*250
                img = paint(img, lambda d: d.polygon([(x+sk*(1-cy*.3), y), (x+240+sk*(1-cy*.3), y+40), (x+240+sk*(.7-cy*.3), y+260), (x+sk*(.7-cy*.3), y+220)], fill=255), "#ffdca6", 14, .72)
        img = paint(img, lambda d: couple(d, 560, N+30, 160), "#24140f", 26, .7)
    else:  # night sky and lantern
        img = gradient(["#02030a", "#0d1430", pal[2]])
        def stars(d):
            for _ in range(700):
                x, y, r = rng.uniform(0, N), rng.uniform(0, 760), rng.uniform(.6, 2.4)
                d.ellipse([x-r, y-r, x+r, y+r], fill=int(rng.uniform(80, 255)))
        img = paint(img, stars, "#fdf6ea", .6)
        pts = ridge(rng, 880, 50)
        img = paint(img, lambda d: d.polygon(pts, fill=255), "#030305", 2)
        lx = rng.uniform(340, 740)
        img = glow(img, lx, 900, 150, "#ffab52", .85)
        img = paint(img, lambda d: couple(d, lx+110, 990, 62), "#010102", 2)
    y, x = np.mgrid[0:N, 0:N]
    vig = 1 - .42 * (((x-540)**2 + (y-540)**2) / (2*540**2))
    img = img * vig[..., None] + rng.normal(0, 4, (N, N))[..., None]
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))

for i in range(30):
    im = scene(i)
    im.save(OUT / f"{i+1:02d}_d.webp", quality=72)
    im.resize((256, 256), Image.LANCZOS).save(OUT / f"{i+1:02d}_t.webp", quality=76)
