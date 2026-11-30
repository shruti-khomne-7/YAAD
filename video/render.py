"""
YAAD promo video: "Meet YAAD - a digital Donna".

Draws every frame with Pillow (original, faceless illustrations in the app's own
palette - no stills or likenesses from Suits), mixes the voiceover from
build/audio (made by tts.ps1) with a soft music bed and small UI sounds, and
encodes an MP4 with ffmpeg (from the imageio-ffmpeg package).

  python render.py            -> build/yaad-digital-donna.mp4
  python render.py --stills   -> build/stills/*.png (one frame per scene, for review)
"""
import json
import math
import os
import subprocess
import sys
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, 'build')
AUDIO = os.path.join(BUILD, 'audio')
W, H, FPS = 1280, 720, 30
SR = 44100

# ---------------------------------------------------------------- palette (from css/styles.css)
C = {
    'bg': (30, 28, 27), 'bg2': (38, 35, 34), 'surface': (45, 42, 40), 's2': (56, 52, 50),
    'border': (74, 69, 66), 'text': (243, 239, 236), 'muted': (185, 177, 172),
    'rose': (185, 121, 127), 'rosedeep': (156, 95, 102), 'roseink': (228, 180, 185),
    'sage': (125, 148, 113), 'red': (192, 57, 43), 'white': (255, 255, 255),
    'paper': (236, 231, 223), 'ink': (62, 57, 54), 'inkfaint': (150, 142, 136),
    'shadow': (14, 12, 12), 'suit': (22, 20, 20), 'suit2': (40, 36, 35),
}

FONT_FILES = {'r': 'segoeui.ttf', 'sb': 'seguisb.ttf', 'b': 'segoeuib.ttf', 'bl': 'seguibl.ttf'}
_fonts = {}


def F(weight, size):
    key = (weight, size)
    if key not in _fonts:
        path = os.path.join(os.environ.get('WINDIR', 'C:\\Windows'), 'Fonts', FONT_FILES[weight])
        try:
            _fonts[key] = ImageFont.truetype(path, size)
        except OSError:
            _fonts[key] = ImageFont.truetype('arial.ttf', size)
    return _fonts[key]


# ---------------------------------------------------------------- easing
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smooth(x):
    x = clamp(x)
    return x * x * (3 - 2 * x)


def out_cubic(x):
    x = clamp(x)
    return 1 - (1 - x) ** 3


def out_back(x, s=1.4):
    x = clamp(x)
    return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2


def prog(t, a, b, ease=smooth):
    if b <= a:
        return 1.0 if t >= a else 0.0
    return ease((t - a) / (b - a))


def lerp(a, b, x):
    return a + (b - a) * x


def mix(c1, c2, x):
    return tuple(int(round(lerp(a, b, x))) for a, b in zip(c1, c2))


# ---------------------------------------------------------------- background with film grain
def make_background():
    y = np.linspace(0, 1, H)[:, None]
    x = np.linspace(-1, 1, W)[None, :]
    base = np.array(C['bg'], dtype=np.float32)
    bottom = np.array(C['bg2'], dtype=np.float32)
    grad = base[None, None, :] * (1 - y[..., None]) + bottom[None, None, :] * y[..., None]
    vignette = 1 - 0.28 * (x[..., None] ** 2) * 0.6 - 0.18 * ((y[..., None] - 0.45) ** 2)
    grad = grad * vignette
    # One fixed grain layer: a grain that changes every frame looks like motion to the
    # encoder and made the file ~10x bigger, for almost no visible difference.
    rng = np.random.default_rng(7)
    g = rng.normal(0, 6.0, (H, W, 1)).astype(np.float32)
    return [Image.fromarray(np.clip(grad + g, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')]


# ---------------------------------------------------------------- canvas with opacity groups
class Canvas:
    def __init__(self, base):
        self.img = base

    def group(self, alpha, fn):
        """Draw fn(draw, layer) on a transparent layer and composite it at `alpha`."""
        if alpha <= 0.003:
            return
        layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        fn(ImageDraw.Draw(layer), layer)
        if alpha < 0.997:
            a = layer.getchannel('A').point(lambda v: int(v * alpha))
            layer.putalpha(a)
        self.img.alpha_composite(layer)


# ---------------------------------------------------------------- text helpers
def wrap(text, font, max_w):
    words, lines, cur = text.split(), [], ''
    for w in words:
        trial = (cur + ' ' + w).strip()
        if font.getlength(trial) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def text_block(d, xy, text, font, fill, max_w, anchor='la', spacing=1.25, align='left'):
    x, y = xy
    lines = wrap(text, font, max_w)
    lh = font.size * spacing
    for i, line in enumerate(lines):
        if align == 'center':
            d.text((x, y + i * lh), line, font=font, fill=fill, anchor='ma')
        else:
            d.text((x, y + i * lh), line, font=font, fill=fill, anchor=anchor)
    return len(lines) * lh


# ---------------------------------------------------------------- illustrations (original, faceless)
def man_silhouette(d, cx, base_y, s=1.0, color=None, raise_arm=1.0, tie=True):
    """A generic lawyer in a suit, seen as a silhouette. No face, no likeness."""
    col = color or C['suit']
    lapel = C['suit2']
    head_r = 46 * s
    hy = base_y - 300 * s
    # shoulders / jacket
    d.polygon([(cx - 150 * s, base_y), (cx - 140 * s, base_y - 150 * s), (cx - 92 * s, base_y - 222 * s),
               (cx + 92 * s, base_y - 222 * s), (cx + 140 * s, base_y - 150 * s), (cx + 150 * s, base_y)], fill=col)
    # lapels + shirt + tie
    d.polygon([(cx - 34 * s, base_y - 224 * s), (cx, base_y - 150 * s), (cx + 34 * s, base_y - 224 * s)], fill=(210, 204, 198))
    d.polygon([(cx - 40 * s, base_y - 222 * s), (cx - 6 * s, base_y - 140 * s), (cx - 62 * s, base_y - 150 * s)], fill=lapel)
    d.polygon([(cx + 40 * s, base_y - 222 * s), (cx + 6 * s, base_y - 140 * s), (cx + 62 * s, base_y - 150 * s)], fill=lapel)
    if tie:
        d.polygon([(cx - 9 * s, base_y - 214 * s), (cx + 9 * s, base_y - 214 * s), (cx + 14 * s, base_y - 120 * s),
                   (cx, base_y - 100 * s), (cx - 14 * s, base_y - 120 * s)], fill=C['rosedeep'])
    # neck + head (solid: faceless)
    d.rectangle([cx - 20 * s, hy + 30 * s, cx + 20 * s, base_y - 215 * s], fill=col)
    d.ellipse([cx - head_r, hy - head_r * 1.12, cx + head_r, hy + head_r * 1.05], fill=col)
    # neat hair line
    d.chord([cx - head_r * 1.02, hy - head_r * 1.2, cx + head_r * 1.02, hy + head_r * 0.2], 180, 360, fill=(12, 11, 11))
    # arm raised towards the mouth (holding a dictaphone)
    if raise_arm > 0:
        sx, sy = cx + 112 * s, base_y - 170 * s
        hx = lerp(cx + 150 * s, cx + 70 * s, raise_arm)
        hyy = lerp(base_y - 40 * s, hy + 40 * s, raise_arm)
        d.line([(sx, sy), (cx + 150 * s, lerp(base_y - 60 * s, base_y - 110 * s, raise_arm)), (hx, hyy)], fill=col, width=int(44 * s), joint='curve')
        return hx, hyy
    return None


def woman_silhouette(d, cx, base_y, s=1.0, color=None):
    """A generic executive assistant as a silhouette. No face, no likeness."""
    col = color or C['suit']
    hy = base_y - 300 * s
    hr = 44 * s
    # long hair behind the head
    d.rounded_rectangle([cx - 66 * s, hy - 50 * s, cx + 66 * s, base_y - 150 * s], radius=int(58 * s), fill=(58, 30, 28))
    # shoulders / blazer
    d.polygon([(cx - 140 * s, base_y), (cx - 128 * s, base_y - 140 * s), (cx - 84 * s, base_y - 205 * s),
               (cx + 84 * s, base_y - 205 * s), (cx + 128 * s, base_y - 140 * s), (cx + 140 * s, base_y)], fill=col)
    d.polygon([(cx - 30 * s, base_y - 206 * s), (cx, base_y - 150 * s), (cx + 30 * s, base_y - 206 * s)], fill=C['rose'])
    d.rectangle([cx - 18 * s, hy + 28 * s, cx + 18 * s, base_y - 200 * s], fill=col)
    d.ellipse([cx - hr, hy - hr * 1.1, cx + hr, hy + hr * 1.05], fill=col)
    d.chord([cx - hr * 1.15, hy - hr * 1.3, cx + hr * 1.15, hy + hr * 0.35], 180, 360, fill=(58, 30, 28))


def desk(d, x0, x1, y):
    d.rounded_rectangle([x0, y, x1, y + 22], radius=6, fill=(54, 44, 40))
    d.rectangle([x0 + 20, y + 22, x0 + 34, H], fill=(44, 36, 33))
    d.rectangle([x1 - 34, y + 22, x1 - 20, H], fill=(44, 36, 33))


def dictaphone(d, x, y, s=1.0, rec=True, t=0.0):
    w, h = 54 * s, 120 * s
    d.rounded_rectangle([x - w / 2, y - h / 2, x + w / 2, y + h / 2], radius=int(14 * s), fill=(70, 66, 64), outline=(110, 104, 100), width=2)
    for i in range(5):
        yy = y - h / 2 + 16 * s + i * 8 * s
        d.line([(x - w / 2 + 12 * s, yy), (x + w / 2 - 12 * s, yy)], fill=(40, 38, 37), width=max(1, int(3 * s)))
    d.rounded_rectangle([x - w / 2 + 10 * s, y + 6 * s, x + w / 2 - 10 * s, y + 30 * s], radius=int(4 * s), fill=(28, 26, 26))
    on = rec and (int(t * 2.2) % 2 == 0)
    d.ellipse([x - 7 * s, y + 38 * s, x + 7 * s, y + 52 * s], fill=C['red'] if on else (90, 40, 36))


def sound_waves(d, x, y, t, s=1.0, color=None, n=3):
    col = color or C['roseink']
    for i in range(n):
        ph = (t * 1.6 + i / n) % 1.0
        r = (18 + ph * 70) * s
        a = int(255 * (1 - ph))
        d.arc([x - r, y - r, x + r, y + r], -40, 40, fill=col + (a,), width=max(2, int(4 * s)))


def paper_list(d, x, y, w, h, rows, title=None):
    """rows: list of (label, state) where state in 'todo', 'done', 'pending', None(hidden)."""
    d.rounded_rectangle([x + 6, y + 8, x + w + 6, y + h + 8], radius=14, fill=(10, 9, 9, 140))
    d.rounded_rectangle([x, y, x + w, y + h], radius=14, fill=C['paper'])
    d.line([(x + 52, y + 14), (x + 52, y + h - 14)], fill=(214, 160, 160), width=2)
    ty = y + 26
    if title:
        d.text((x + 70, ty), title, font=F('b', 24), fill=C['ink'], anchor='lm')
        ty += 46
    for label, state, alpha in rows:
        if alpha <= 0:
            continue
        a = int(255 * alpha)
        bx = x + 70
        d.rounded_rectangle([bx, ty - 13, bx + 26, ty + 13], radius=5, outline=C['ink'] + (a,), width=3)
        fill = C['ink'] + (a,)
        if state == 'done':
            d.line([(bx + 5, ty), (bx + 11, ty + 7), (bx + 22, ty - 8)], fill=C['sage'] + (a,), width=4)
            fill = C['inkfaint'] + (a,)
        d.text((bx + 42, ty), label, font=F('sb', 24), fill=fill, anchor='lm')
        if state == 'done':
            tw = F('sb', 24).getlength(label)
            d.line([(bx + 42, ty + 1), (bx + 42 + tw, ty + 1)], fill=C['inkfaint'] + (a,), width=2)
        if state == 'pending':
            cx = x + w - 46
            d.ellipse([cx - 13, ty - 13, cx + 13, ty + 13], outline=C['inkfaint'] + (a,), width=3)
            d.line([(cx, ty - 7), (cx, ty), (cx + 6, ty + 4)], fill=C['inkfaint'] + (a,), width=3)
        ty += 56


def big_x(d, cx, cy, r, p, color=None):
    col = color or C['red']
    a = (cx - r, cy - r)
    b = (cx + r, cy + r)
    c = (cx + r, cy - r)
    e = (cx - r, cy + r)
    p1, p2 = clamp(p * 2), clamp(p * 2 - 1)
    if p1 > 0:
        d.line([a, (lerp(a[0], b[0], p1), lerp(a[1], b[1], p1))], fill=col, width=22)
    if p2 > 0:
        d.line([c, (lerp(c[0], e[0], p2), lerp(c[1], e[1], p2))], fill=col, width=22)


def mic_icon(d, cx, cy, s, color):
    d.rounded_rectangle([cx - 9 * s, cy - 22 * s, cx + 9 * s, cy + 6 * s], radius=int(9 * s), outline=color, width=max(2, int(3.4 * s)))
    d.arc([cx - 16 * s, cy - 14 * s, cx + 16 * s, cy + 16 * s], 0, 180, fill=color, width=max(2, int(3.4 * s)))
    d.line([(cx, cy + 16 * s), (cx, cy + 25 * s)], fill=color, width=max(2, int(3.4 * s)))
    d.line([(cx - 9 * s, cy + 25 * s), (cx + 9 * s, cy + 25 * s)], fill=color, width=max(2, int(3.4 * s)))


def logo(d, cx, cy, r, glow=0.0):
    if glow > 0:
        for i in range(6, 0, -1):
            rr = r + i * 9 * glow
            d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=C['rose'] + (int(14 * glow),))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=C['rose'])
    mic_icon(d, cx, cy - 2 * r / 46, r / 30, C['white'])


def check_mark(d, cx, cy, s, color, p=1.0):
    pts = [(cx - 10 * s, cy), (cx - 3 * s, cy + 8 * s), (cx + 12 * s, cy - 9 * s)]
    if p >= 0.5:
        d.line(pts, fill=color, width=max(2, int(4 * s)), joint='curve')
    else:
        q = p * 2
        d.line([pts[0], (lerp(pts[0][0], pts[1][0], q), lerp(pts[0][1], pts[1][1], q))], fill=color, width=max(2, int(4 * s)))


# ---------------------------------------------------------------- the YAAD phone UI
PHONE = (760, 64, 1120, 650)   # x0, y0, x1, y1


def phone(d, rect=PHONE, recording=0.0, t=0.0, title='Your reminders'):
    x0, y0, x1, y1 = rect
    d.rounded_rectangle([x0 + 10, y0 + 14, x1 + 10, y1 + 14], radius=46, fill=(8, 7, 7, 150))
    d.rounded_rectangle([x0, y0, x1, y1], radius=46, fill=(12, 11, 11))
    d.rounded_rectangle([x0 + 10, y0 + 10, x1 - 10, y1 - 10], radius=38, fill=C['bg'])
    # header: logo + name
    logo(d, x0 + 46, y0 + 48, 15)
    d.text((x0 + 70, y0 + 48), 'YAAD', font=F('b', 20), fill=C['text'], anchor='lm')
    # mic
    mcx, mcy, mr = (x0 + x1) / 2, y0 + 128, 44
    col = mix(C['rose'], C['red'], recording)
    if recording > 0:
        ph = (t * 1.2) % 1
        rr = mr + ph * 26
        d.ellipse([mcx - rr, mcy - rr, mcx + rr, mcy + rr], outline=C['red'] + (int(160 * (1 - ph) * recording),), width=4)
    d.ellipse([mcx - mr, mcy - mr, mcx + mr, mcy + mr], fill=col)
    mic_icon(d, mcx, mcy, 1.25, C['white'])
    d.text((mcx, mcy + 64), 'Speak up', font=F('sb', 15), fill=C['muted'], anchor='mm')
    d.text((x0 + 30, y0 + 232), title, font=F('b', 19), fill=C['text'], anchor='lm')
    return (x0 + 24, y0 + 256, x1 - 24, y1 - 24)


def task_card(d, x0, y0, x1, title, due, pct=None, due_color=None, highlight=0.0, h=None, overdue=False):
    hgt = h or (96 if pct is not None else 74)
    border = mix(C['border'], C['rose'], highlight)
    d.rounded_rectangle([x0, y0, x1, y0 + hgt], radius=14, fill=C['surface'], outline=border, width=2)
    d.rounded_rectangle([x0, y0, x0 + 4, y0 + hgt], radius=2, fill=C['red'] if overdue else C['rose'])
    d.ellipse([x0 + 16, y0 + 22, x0 + 24, y0 + 30], fill=C['rose'])
    d.text((x0 + 34, y0 + 26), title, font=F('sb', 17), fill=C['text'], anchor='lm')
    d.text((x0 + 34, y0 + 52), due, font=F('b', 15), fill=due_color or C['roseink'], anchor='lm')
    if pct is not None:
        tx0, tx1, ty = x0 + 34, x1 - 70, y0 + 78
        d.rounded_rectangle([tx0, ty - 4, tx1, ty + 4], radius=4, fill=C['s2'])
        if pct > 0:
            d.rounded_rectangle([tx0, ty - 4, tx0 + (tx1 - tx0) * pct / 100, ty + 4], radius=4, fill=C['rose'])
        d.text((x1 - 18, ty), '%d%%' % round(pct), font=F('b', 15), fill=C['roseink'], anchor='rm')
    return hgt


def bubble(d, x, y, w, text, p_type=1.0, who='user', alpha=1.0):
    """Speech bubble. who='user' (the person) or 'app' (YAAD's short reply)."""
    if alpha <= 0:
        return 0
    a = int(255 * alpha)
    font = F('sb', 19)
    shown = text[:max(1, int(round(len(text) * clamp(p_type))))] if p_type < 1 else text
    lines = wrap(text, font, w - 40)
    shown_lines = wrap(shown, font, w - 40)
    hgt = 26 + len(lines) * 26
    fill = (C['s2'] if who == 'user' else C['rosedeep']) + (a,)
    d.rounded_rectangle([x, y, x + w, y + hgt], radius=18, fill=fill)
    tail = [(x + 30, y + hgt - 1), (x + 52, y + hgt - 1), (x + 26, y + hgt + 16)] if who == 'user' else \
        [(x + w - 30, y + hgt - 1), (x + w - 52, y + hgt - 1), (x + w - 26, y + hgt + 16)]
    d.polygon(tail, fill=fill)
    for i, line in enumerate(shown_lines):
        d.text((x + 20, y + 14 + i * 26), line, font=font, fill=C['text'] + (a,))
    return hgt


# ---------------------------------------------------------------- captions
def caption(cv, text, alpha):
    if not text or alpha <= 0:
        return

    def draw(d, _):
        font = F('sb', 26)
        lines = wrap(text, font, 980)
        lh = 36
        bh = len(lines) * lh + 22
        y0 = H - 40 - bh
        widest = max(font.getlength(l) for l in lines)
        x0 = (W - widest) / 2 - 22
        d.rounded_rectangle([x0, y0, W - x0, y0 + bh], radius=12, fill=(10, 9, 9, 190))
        for i, l in enumerate(lines):
            d.text((W / 2, y0 + 11 + i * lh + lh / 2), l, font=font, fill=C['text'], anchor='mm')

    cv.group(alpha, draw)


def feature_rail(cv, active, t, alpha=1.0):
    """Left column on the demo scenes: what YAAD does that a to-do list can't."""
    items = ['Multiple tasks, one breath', 'Partial progress', 'Reschedule unfinished work', 'Modify existing tasks']

    def draw(d, _):
        d.text((90, 150), 'With YAAD you can', font=F('sb', 22), fill=C['muted'], anchor='lm')
        for i, label in enumerate(items):
            y = 206 + i * 64
            if i < active:
                d.ellipse([90, y - 15, 120, y + 15], fill=C['sage'])
                check_mark(d, 105, y, 0.95, C['white'])
                col = C['muted']
            elif i == active:
                p = prog(t, 0.0, 0.5)
                d.ellipse([90, y - 15, 120, y + 15], fill=mix(C['s2'], C['rose'], p))
                d.text((105, y), str(i + 1), font=F('b', 17), fill=C['white'], anchor='mm')
                col = mix(C['muted'], C['text'], p)
            else:
                d.ellipse([90, y - 15, 120, y + 15], outline=C['border'], width=2)
                d.text((105, y), str(i + 1), font=F('b', 17), fill=C['muted'], anchor='mm')
                col = (120, 113, 108)
            d.text((138, y), label, font=F('b' if i == active else 'sb', 26 if i == active else 23), fill=col, anchor='lm')

    cv.group(alpha, draw)


# ---------------------------------------------------------------- scenes
# Each scene: draw(cv, t, D, seg). t = seconds into the scene, D = scene length.

def sc_intro(cv, t, D, seg):
    rise = prog(t, 0.0, 1.4, out_cubic)

    def city(d, _):
        rng = np.random.default_rng(3)
        x = 0
        base = H - 20
        while x < W:
            bw = int(rng.integers(60, 130))
            bh = int(rng.integers(140, 380))
            top = base - bh + (1 - rise) * 300
            if top >= H - 1:          # still below the frame while the skyline rises
                x += bw
                continue
            d.rectangle([x, top, x + bw - 6, H], fill=(24, 22, 22))
            for wy in range(int(top) + 14, H - 30, 26):
                for wx in range(x + 10, x + bw - 18, 18):
                    lit = (wx * 7 + wy * 13) % 11 < 3 + int(t * 2) % 2 * ((wx + wy) % 3 == 0)
                    if lit:
                        d.rectangle([wx, wy, wx + 8, wy + 12], fill=(214, 178, 120, 150))
            x += bw

    cv.group(1.0, city)

    def title(d, _):
        p = prog(t, 0.3, 1.2)
        d.text((W / 2, 250 - (1 - p) * 20), 'You might have watched', font=F('sb', 40), fill=C['muted'] + (int(255 * p),), anchor='mm')
        q = prog(t, 0.8, 1.7, out_back)
        f = F('bl', int(120 * (0.8 + 0.2 * q)))
        d.text((W / 2, 350), 'SUITS', font=f, fill=C['text'] + (int(255 * prog(t, 0.8, 1.4)),), anchor='mm')

    cv.group(1.0, title)


def sc_louis(cv, t, D, seg):
    raise_p = prog(t, 0.2, 1.1, out_cubic)
    hand_pos = {}

    def art(d, _):
        desk(d, 560, 1180, 560)
        hand = man_silhouette(d, 880, 560, s=1.15, raise_arm=raise_p)
        if hand:
            hand_pos['xy'] = hand
            dictaphone(d, hand[0] - 8, hand[1] - 50, s=0.9, rec=True, t=t)
        # files on the desk
        d.rounded_rectangle([600, 528, 760, 560], radius=4, fill=(205, 196, 182))
        d.rounded_rectangle([612, 512, 752, 532], radius=4, fill=(184, 174, 160))

    cv.group(prog(t, 0, 0.5), art)
    if 'xy' in hand_pos:
        hx, hy = hand_pos['xy']
        # sound waves on their own layer, on the far side of the device (away from the head)
        cv.group(prog(t, 0.6, 1.0), lambda d, _: sound_waves(d, hx + 18, hy - 60, t, s=0.9))

    def label(d, _):
        p = prog(t, 0.4, 1.0)
        d.text((110, 260), 'Louis Litt', font=F('bl', 64), fill=C['text'] + (int(255 * p),), anchor='lm')
        q = prog(t, 1.6, 2.2)
        d.text((112, 330), 'No Donna.', font=F('sb', 32), fill=C['muted'] + (int(255 * q),), anchor='lm')
        r = prog(t, 2.6, 3.2)
        d.text((112, 376), 'Just a Dictaphone.', font=F('b', 32), fill=C['roseink'] + (int(255 * r),), anchor='lm')

    cv.group(1.0, label)


def _two_panels(d, t, dim=0.0, show_right=1.0, show_left=1.0):
    fade = lambda c: mix(c, C['bg'], dim * 0.65)
    # left: dictaphone records
    if show_left > 0:
        a = int(255 * show_left)
        d.rounded_rectangle([110, 120, 590, 560], radius=24, fill=C['surface'] + (a,), outline=C['border'] + (a,), width=2)
        dictaphone(d, 350, 300, s=1.6, rec=dim < 0.5, t=t)
        if dim < 0.5:
            sound_waves(d, 290, 270, t, s=1.2)
        d.text((350, 470), 'Records what you say', font=F('b', 30), fill=fade(C['text']) + (a,), anchor='mm')
    if show_right > 0:
        a = int(255 * show_right)
        d.rounded_rectangle([690, 120, 1170, 560], radius=24, fill=C['surface'] + (a,), outline=C['border'] + (a,), width=2)
        paper_list(d, 760, 170, 340, 240, [('Pay electricity bill', 'todo', show_right),
                                           ('Call the client', 'todo', show_right),
                                           ('File the brief', 'todo', show_right)], title='To-do')
        d.text((930, 470), 'Stores what you need to do', font=F('b', 30), fill=fade(C['text']) + (a,), anchor='mm')


def sc_compare(cv, t, D, seg):
    left = prog(t, 0.2, 0.9)
    right = prog(t, D * 0.42, D * 0.42 + 0.7)
    cv.group(1.0, lambda d, _: _two_panels(d, t, 0.0, right, left))


def sc_neither(cv, t, D, seg):
    dim = prog(t, 0.1, 0.8)
    cv.group(1 - 0.55 * dim, lambda d, _: _two_panels(d, t, dim, 1.0, 1.0))
    cv.group(1.0, lambda d, _: big_x(d, W / 2, 340, 150, prog(t, 0.3, 1.1)))

    def txt(d, _):
        p = prog(t, 1.0, 1.6)
        d.text((W / 2, 70), 'Neither manages your work.', font=F('bl', 40), fill=C['text'] + (int(255 * p),), anchor='mm')

    cv.group(1.0, txt)


def sc_donna(cv, t, D, seg):
    def art(d, _):
        woman_silhouette(d, 360, 600, s=1.2)

    cv.group(prog(t, 0, 0.6), art)

    def lbl(d, _):
        p = prog(t, 0.2, 0.8)
        d.text((360, 128), 'Donna', font=F('bl', 52), fill=C['text'] + (int(255 * p),), anchor='mm')

    cv.group(1.0, lbl)
    cards = [(0.22, 'Handles many things'), (0.47, 'Tracks progress'), (0.70, 'Adapts when plans change')]
    for i, (frac, label) in enumerate(cards):
        start = D * frac
        p = prog(t, start, start + 0.6, out_back)
        if p <= 0:
            continue
        y = 160 + i * 140

        def card(d, _, i=i, label=label, start=start, y=y, p=p):
            x0 = 640 + (1 - p) * 80
            d.rounded_rectangle([x0, y, x0 + 520, y + 108], radius=18, fill=C['surface'], outline=C['rose'], width=2)
            d.text((x0 + 100, y + 54), label, font=F('b', 30), fill=C['text'], anchor='lm')
            ix, iy = x0 + 52, y + 54
            if i == 0:
                for k in range(3):
                    d.rounded_rectangle([ix - 22 + k * 6, iy - 20 + k * 8, ix + 18 + k * 6, iy - 4 + k * 8], radius=4,
                                        fill=C['rose'] if k == 2 else C['s2'], outline=C['roseink'], width=1)
            elif i == 1:
                bp = prog(t, start + 0.3, start + 1.8)
                d.rounded_rectangle([ix - 26, iy - 5, ix + 26, iy + 5], radius=5, fill=C['s2'])
                d.rounded_rectangle([ix - 26, iy - 5, ix - 26 + 52 * (0.3 + 0.6 * bp), iy + 5], radius=5, fill=C['rose'])
            else:
                d.rounded_rectangle([ix - 22, iy - 20, ix + 22, iy + 22], radius=6, outline=C['roseink'], width=3)
                d.line([(ix - 22, iy - 8), (ix + 22, iy - 8)], fill=C['roseink'], width=3)
                ap = prog(t, start + 0.3, start + 1.0)
                d.line([(ix - 10, iy + 8), (ix - 10 + 22 * ap, iy + 8)], fill=C['rose'], width=4)
                if ap > 0.9:
                    d.polygon([(ix + 12, iy + 2), (ix + 20, iy + 8), (ix + 12, iy + 14)], fill=C['rose'])

        cv.group(clamp(p), card)


def sc_whatif(cv, t, D, seg):
    glow = 0.5 + 0.5 * math.sin(t * 3)
    pos = {}

    def body(d, _):
        hand = man_silhouette(d, 400, 640, s=1.1, raise_arm=0.65)
        pos['p'] = (hand[0] - 10, hand[1] - 40)

    a = prog(t, 0, 0.6)
    cv.group(a, body)
    px, py = pos['p']

    def halo(d, _):
        # each ring on this separate layer, so it blends over the figure instead of cutting into it
        for i in range(5, 0, -1):
            rr = 30 + i * 18 * (0.7 + 0.3 * glow)
            d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=C['rose'] + (255,))

    cv.group(a * 0.09, halo)

    def device(d, _):
        d.rounded_rectangle([px - 26, py - 46, px + 26, py + 46], radius=10, fill=(12, 11, 11), outline=C['rose'], width=3)
        logo(d, px, py, 14)

    cv.group(a, device)

    def txt(d, _):
        p = prog(t, 0.4, 1.0)
        d.text((720, 280), 'What if Louis had', font=F('sb', 44), fill=C['muted'] + (int(255 * p),), anchor='lm')
        q = prog(t, 0.9, 1.5, out_back)
        d.text((720 - (1 - q) * 30, 350), 'a digital Donna?', font=F('bl', 58), fill=C['text'] + (int(255 * clamp(q)),), anchor='lm')

    cv.group(1.0, txt)


def sc_reveal(cv, t, D, seg):
    s = prog(t, 0.0, 0.8, out_back)
    glow = 0.6 + 0.4 * math.sin(t * 2.4)

    def art(d, _):
        r = 70 * s
        if r > 1:
            logo(d, W / 2, 240, r, glow=glow * clamp(s))
        p = prog(t, 0.6, 1.2)
        word = 'YAAD'
        f = F('bl', 96)
        spacing = 18 + (1 - p) * 30
        total = sum(f.getlength(ch) for ch in word) + spacing * (len(word) - 1)
        x = W / 2 - total / 2
        for ch in word:
            d.text((x, 410), ch, font=f, fill=C['text'] + (int(255 * p),), anchor='lm')
            x += f.getlength(ch) + spacing
        q = prog(t, 1.4, 2.0)
        d.text((W / 2, 492), 'a digital Donna', font=F('sb', 34), fill=C['roseink'] + (int(255 * q),), anchor='mm')
        r2 = prog(t, 2.4, 3.0)
        d.text((W / 2, 540), 'A voice-first, AI-based task manager', font=F('r', 26), fill=C['muted'] + (int(255 * r2),), anchor='mm')

    cv.group(1.0, art)


def sc_todo(cv, t, D, seg):
    # three beats timed to "Add a task. Mark it complete. Or leave it pending."
    b1, b2, b3 = D * 0.38, D * 0.58, D * 0.78

    def art(d, _):
        d.text((W / 2, 110), 'A traditional to-do list', font=F('b', 34), fill=C['muted'], anchor='mm')
        rows = [('Pay electricity bill', 'done' if t > b2 + 0.4 else 'todo', 1.0),
                ('Call Rahul', 'pending' if t > b3 + 0.2 else 'todo', 1.0),
                ('Finish assignment', 'todo', prog(t, b1, b1 + 0.4))]
        paper_list(d, 400, 160, 480, 300, rows, title='To-do')
        labels = [('Add', b1), ('Complete', b2), ('Leave pending', b3)]
        x = 330
        for i, (lab, at) in enumerate(labels):
            p = prog(t, at, at + 0.4)
            w = F('b', 26).getlength(lab) + 48
            col = mix(C['s2'], C['rosedeep'], p)
            d.rounded_rectangle([x, 520, x + w, 572], radius=26, fill=col)
            d.text((x + w / 2, 546), lab, font=F('b', 26), fill=C['text'], anchor='mm')
            x += w + 22
        q = prog(t, D - 1.3, D - 0.7)
        d.text((W / 2, 625), "That's all it can do.", font=F('sb', 28), fill=C['roseink'] + (int(255 * q),), anchor='mm')

    cv.group(1.0, art)


def sc_speak(cv, t, D, seg):
    def art(d, _):
        d.text((90, 280), 'With YAAD,', font=F('sb', 44), fill=C['muted'], anchor='lm')
        p = prog(t, 0.4, 1.0)
        d.text((90, 350), 'just speak.', font=F('bl', 64), fill=C['text'] + (int(255 * p),), anchor='lm')
        q = prog(t, 0.9, 1.4)
        d.text((92, 420), 'Hindi, Marathi or English.', font=F('sb', 28), fill=C['roseink'] + (int(255 * q),), anchor='lm')
        phone(d, recording=prog(t, 0.5, 0.9), t=t)

    cv.group(1.0, art)


def _demo_common(cv, t, D, seg, idx):
    feature_rail(cv, idx, t)


def sc_multi(cv, t, D, seg):
    _demo_common(cv, t, D, seg, 0)
    u0, u1, r0 = seg['_u0'], seg['_u1'], seg['_r0']
    rec = 1.0 if u0 - 0.2 <= t <= u1 + 0.1 else 0.0
    items = [('call Rahul', 'tomorrow'), ('pay my electricity bill', 'tomorrow'), ('complete 30% of my assignment', 'tomorrow')]

    def art(d, _):
        x0, y0, x1, y1 = phone(d, recording=rec, t=t, title='3 new tasks')
        y = y0 + 8
        for i, (title, due) in enumerate(items):
            p = prog(t, r0 - 0.4 + i * 0.25, r0 + 0.1 + i * 0.25, out_back)
            if p <= 0:
                continue
            xo = (1 - clamp(p)) * 60
            hgt = task_card(d, x0 + xo, y, x1 + xo, title, due, highlight=1 - clamp(p))
            # per-card tick / cross
            bx = x1 + xo - 70
            d.rounded_rectangle([bx, y + 40, bx + 30, y + 64], radius=6, fill=C['sage'])
            check_mark(d, bx + 15, y + 52, 0.6, C['white'])
            d.rounded_rectangle([bx + 36, y + 40, bx + 66, y + 64], radius=6, fill=C['red'])
            d.line([(bx + 45, y + 46), (bx + 57, y + 58)], fill=C['white'], width=3)
            d.line([(bx + 57, y + 46), (bx + 45, y + 58)], fill=C['white'], width=3)
            y += hgt + 10

    cv.group(1.0, art)
    _bubbles(cv, t, seg)


def sc_partial(cv, t, D, seg):
    _demo_common(cv, t, D, seg, 1)
    u0, u1, r0 = seg['_u0'], seg['_u1'], seg['_r0']
    rec = 1.0 if u0 - 0.2 <= t <= u1 + 0.1 else 0.0
    p = prog(t, r0 - 0.2, r0 + 0.9)

    def art(d, _):
        x0, y0, x1, y1 = phone(d, recording=rec, t=t)
        due = 'Friday' if p < 0.5 else 'tomorrow'
        task_card(d, x0, y0 + 8, x1, 'homework', due, pct=30 * p, highlight=prog(t, r0 - 0.2, r0) * (1 - prog(t, r0 + 1.2, r0 + 1.8)))
        task_card(d, x0, y0 + 122, x1, 'pay electricity bill', 'today')

    cv.group(1.0, art)
    _bubbles(cv, t, seg)


def sc_reschedule(cv, t, D, seg):
    _demo_common(cv, t, D, seg, 2)
    u0, u1, r0 = seg['_u0'], seg['_u1'], seg['_r0']
    rec = 1.0 if u0 - 0.2 <= t <= u1 + 0.1 else 0.0
    p = prog(t, r0 - 0.2, r0 + 0.5)

    def art(d, _):
        x0, y0, x1, y1 = phone(d, recording=rec, t=t)
        task_card(d, x0, y0 + 8, x1, 'homework', 'tomorrow', pct=30)
        y = y0 + 122
        hl = prog(t, r0 - 0.3, r0) * (1 - prog(t, r0 + 1.2, r0 + 1.8))
        if p < 1:
            task_card(d, x0 + p * 30, y, x1 + p * 30, 'pay electricity bill', 'today, overdue', due_color=(242, 167, 163), highlight=hl, overdue=True)
        if p > 0:
            # the card slides back in with its new date
            task_card(d, x0 + (1 - p) * 30, y, x1 + (1 - p) * 30, 'pay electricity bill', 'Friday', highlight=hl)
        # arrow button pulse
        ax, ay = x1 - 40, y + 26
        d.ellipse([ax - 16, ay - 16, ax + 16, ay + 16], fill=C['rosedeep'] if 0 < p < 1 else C['s2'])
        d.line([(ax - 7, ay), (ax + 7, ay)], fill=C['white'], width=3)
        d.polygon([(ax + 3, ay - 6), (ax + 9, ay), (ax + 3, ay + 6)], fill=C['white'])

    cv.group(1.0, art)
    _bubbles(cv, t, seg)


def sc_modify(cv, t, D, seg):
    _demo_common(cv, t, D, seg, 3)
    u0, u1, r0 = seg['_u0'], seg['_u1'], seg['_r0']
    rec = 1.0 if u0 - 0.2 <= t <= u1 + 0.1 else 0.0
    p = prog(t, r0 - 0.2, r0 + 1.0)

    def art(d, _):
        x0, y0, x1, y1 = phone(d, recording=rec, t=t)
        hl = prog(t, r0 - 0.3, r0) * (1 - prog(t, r0 + 1.3, r0 + 1.9))
        task_card(d, x0, y0 + 8, x1, 'homework', 'tomorrow', pct=30 + 30 * p, highlight=hl)
        task_card(d, x0, y0 + 122, x1, 'pay electricity bill', 'Friday')

    cv.group(1.0, art)
    _bubbles(cv, t, seg)


def _bubbles(cv, t, seg):
    u0, u1, r0 = seg['_u0'], seg['_u1'], seg['_r0']

    def draw(d, _):
        if t >= u0 - 0.1:
            a = prog(t, u0 - 0.1, u0 + 0.2)
            bubble(d, 90, 486, 600, '"' + seg['user'] + '"', p_type=prog(t, u0, u1, lambda x: x), who='user', alpha=a)
        if t >= r0:
            a = prog(t, r0, r0 + 0.25)
            w = F('sb', 19).getlength(seg['replyCaption']) + 50
            bubble(d, 1120 - w, 30, w, seg['replyCaption'], who='app', alpha=a)

    cv.group(1.0, draw)


def sc_outro(cv, t, D, seg):
    s = prog(t, 0.0, 0.7, out_back)

    def art(d, _):
        logo(d, W / 2, 250, 64 * s, glow=0.8 * clamp(s))
        p = prog(t, 0.4, 0.9)
        d.text((W / 2, 400), 'YAAD', font=F('bl', 84), fill=C['text'] + (int(255 * p),), anchor='mm')
        q = prog(t, 0.9, 1.4)
        d.text((W / 2, 474), 'Your digital Donna.', font=F('sb', 36), fill=C['roseink'] + (int(255 * q),), anchor='mm')
        r = prog(t, 1.6, 2.2)
        d.text((W / 2, 540), 'Tap Speak up. Say it once. YAAD keeps track.', font=F('r', 24), fill=C['muted'] + (int(255 * r),), anchor='mm')

    cv.group(1.0, art)


SCENES = {
    'intro': sc_intro, 'louis': sc_louis, 'compare': sc_compare, 'neither': sc_neither, 'donna': sc_donna,
    'whatif': sc_whatif, 'reveal': sc_reveal, 'todo': sc_todo, 'speak': sc_speak, 'multi': sc_multi,
    'partial': sc_partial, 'reschedule': sc_reschedule, 'modify': sc_modify, 'outro': sc_outro,
}
MIN_LEN = {'intro': 3.0, 'reveal': 4.2, 'outro': 4.6, 'louis': 4.6, 'donna': 5.4, 'todo': 5.6}


# ---------------------------------------------------------------- audio + timeline
def read_wav(path):
    with wave.open(path, 'rb') as w:
        assert w.getframerate() == SR and w.getsampwidth() == 2, path
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
        if w.getnchannels() == 2:
            data = data.reshape(-1, 2).mean(axis=1)
    return data


def build_timeline(segments):
    t = 0.0
    clips = []      # (start_seconds, samples, gain)
    pops = []       # start seconds of UI "pop" sounds
    for seg in segments:
        narr = read_wav(os.path.join(AUDIO, seg['id'] + '.wav'))
        nd = len(narr) / SR
        lead = 0.35
        clips.append((t + lead, narr, 1.0))
        seg['_nstart'], seg['_nend'] = lead, lead + nd
        end = lead + nd
        if seg.get('user'):
            user = read_wav(os.path.join(AUDIO, seg['id'] + '_user.wav'))
            reply = read_wav(os.path.join(AUDIO, seg['id'] + '_reply.wav'))
            u0 = end + 0.45
            u1 = u0 + len(user) / SR
            r0 = u1 + 0.65
            r1 = r0 + len(reply) / SR
            clips.append((t + u0, user, 0.95))
            clips.append((t + r0, reply, 1.0))
            seg['_u0'], seg['_u1'], seg['_r0'] = u0, u1, r0
            pops.append(t + r0 - 0.15)
            end = r1
        D = max(end + 0.9, MIN_LEN.get(seg['scene'], 0))
        seg['_start'], seg['_D'] = t, D
        t += D
    return t, clips, pops


def music_bed(total):
    """A quiet, warm pad (A minor -> F -> C -> G) so the voice never sits on silence."""
    n = int(total * SR)
    tt = np.arange(n) / SR
    chords = [(220.0, 261.63, 329.63), (174.61, 220.0, 261.63), (130.81, 196.0, 261.63), (196.0, 246.94, 293.66)]
    out = np.zeros(n, dtype=np.float32)
    bar = 4.0
    for i in range(int(total / bar) + 1):
        a, b = int(i * bar * SR), int(min(n, (i + 1) * bar * SR + SR))
        if a >= n:
            break
        seg_t = tt[a:b] - i * bar
        env = np.clip(seg_t / 1.2, 0, 1) * np.clip((bar + 1 - seg_t) / 1.2, 0, 1)
        chord = chords[i % len(chords)]
        tone = sum(np.sin(2 * np.pi * f * tt[a:b]) + 0.3 * np.sin(2 * np.pi * f * 2 * tt[a:b]) for f in chord)
        out[a:b] += (tone * env * 0.010).astype(np.float32)
    fade = np.clip(tt / 2.0, 0, 1) * np.clip((total - tt) / 2.5, 0, 1)
    return out * fade


def pop(sr=SR):
    t = np.arange(int(0.09 * sr)) / sr
    return (np.sin(2 * np.pi * (660 + 600 * t / 0.09) * t) * np.exp(-t * 38) * 0.22).astype(np.float32)


def mix_audio(total, clips, pops):
    n = int(total * SR) + SR
    out = music_bed(n / SR)
    for start, data, gain in clips:
        a = int(start * SR)
        out[a:a + len(data)] += data * gain
    p = pop()
    for s in pops:
        a = int(s * SR)
        out[a:a + len(p)] += p
    peak = np.max(np.abs(out)) or 1.0
    out = out / max(1.0, peak / 0.95)
    path = os.path.join(BUILD, 'mix.wav')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((out * 32767).astype(np.int16).tobytes())
    return path


# ---------------------------------------------------------------- frames
def render_frame(bgs, fi, segments):
    t_global = fi / FPS
    seg = next((s for s in segments if s['_start'] <= t_global < s['_start'] + s['_D']), segments[-1])
    t = t_global - seg['_start']
    D = seg['_D']
    cv = Canvas(bgs[fi % len(bgs)].copy())
    fade = min(prog(t, 0.0, 0.35), 1 - prog(t, D - 0.3, D))
    if seg is segments[-1]:
        fade = min(prog(t, 0.0, 0.35), 1 - prog(t, D - 1.2, D))
    scene = Canvas(Image.new('RGBA', (W, H), (0, 0, 0, 0)))
    SCENES[seg['scene']](scene, t, D, seg)
    layer = scene.img
    if fade < 0.997:
        layer.putalpha(layer.getchannel('A').point(lambda v: int(v * fade)))
    cv.img.alpha_composite(layer)
    # subtitle: the narrator's line while it is spoken
    ns, ne = seg['_nstart'], seg['_nend']
    cap_a = min(prog(t, ns - 0.15, ns + 0.1), 1 - prog(t, ne + 0.25, ne + 0.5)) * fade
    caption(cv, seg['caption'], cap_a)
    return cv.img.convert('RGB')


def main():
    stills = '--stills' in sys.argv
    with open(os.path.join(HERE, 'script.json'), encoding='utf-8') as f:
        script = json.load(f)
    segments = script['segments']
    total, clips, pops = build_timeline(segments)
    bgs = make_background()
    nframes = int(math.ceil(total * FPS))
    print('[video] %d segments, %.1f s, %d frames' % (len(segments), total, nframes))

    if stills:
        out = os.path.join(BUILD, 'stills')
        os.makedirs(out, exist_ok=True)
        for s in segments:
            at = s.get('_r0', s['_D'] * 0.7)
            at = min(s['_D'] - 0.4, at + 1.0) if '_r0' in s else at
            fi = int((s['_start'] + at) * FPS)
            render_frame(bgs, fi, segments).save(os.path.join(out, '%s-%s.png' % (s['id'], s['scene'])))
        print('[video] stills in', out)
        return

    audio = mix_audio(total, clips, pops)
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    mp4 = os.path.join(BUILD, 'yaad-digital-donna.mp4')
    cmd = [ffmpeg, '-y', '-loglevel', 'error',
           '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % (W, H), '-r', str(FPS), '-i', '-',
           '-i', audio,
           '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-tune', 'animation', '-pix_fmt', 'yuv420p',
           '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', mp4]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi in range(nframes):
        proc.stdin.write(render_frame(bgs, fi, segments).tobytes())
        if fi % (FPS * 10) == 0:
            print('[video] %5.1f s' % (fi / FPS), flush=True)
    proc.stdin.close()
    proc.wait()
    if proc.returncode:
        raise SystemExit('ffmpeg failed: %d' % proc.returncode)
    print('[video] wrote', mp4)


if __name__ == '__main__':
    main()
