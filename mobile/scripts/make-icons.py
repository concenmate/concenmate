#!/usr/bin/env python3
# 由網站的 Ottie 圖示（assets/icons/icon-maskable-512.png）產生 Android App 圖示及啟動畫面。
# 用法：cd mobile && python3 scripts/make-icons.py   （需要 Pillow：pip3 install pillow）
import os, re, glob
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
MOBILE = os.path.dirname(HERE)
SRC = os.path.join(MOBILE, '..', 'concenmate', 'assets', 'icons', 'icon-maskable-512.png')
RES = os.path.join(MOBILE, 'android', 'app', 'src', 'main', 'res')
NAVY = (0x2A, 0x42, 0x75)
NAVY_HEX = '#2A4275'

src = Image.open(SRC).convert('RGBA')
# 原圖中間的淺藍圓形（連 Ottie）位置：x/y 97–414（略向內裁，避免邊位深色線）
C0, C1 = 98, 414
circle = src.crop((C0, C0, C1, C1))
SS = 4  # 超取樣令圓邊平滑
mask = Image.new('L', (circle.width * SS, circle.height * SS), 0)
ImageDraw.Draw(mask).ellipse((0, 0, mask.width - 1, mask.height - 1), fill=255)
mask = mask.resize(circle.size, Image.LANCZOS)
circle.putalpha(mask)

def circle_on(canvas_w, canvas_h, diameter, bg):
    im = Image.new('RGBA', (canvas_w, canvas_h), bg)
    c = circle.resize((diameter, diameter), Image.LANCZOS)
    im.alpha_composite(c, ((canvas_w - diameter) // 2, (canvas_h - diameter) // 2))
    return im

DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, k in DENS.items():
    folder = os.path.join(RES, 'mipmap-' + d)
    os.makedirs(folder, exist_ok=True)
    # 自適應圖示前景：108dp 畫布，圓形佔 58%（安全範圍 61%）
    fg = int(108 * k)
    circle_on(fg, fg, int(fg * 0.58), (0, 0, 0, 0)).save(os.path.join(folder, 'ic_launcher_foreground.png'))
    # 舊式圖示（Android 7 或以下）
    s = int(48 * k)
    sq = circle_on(s, s, int(s * 0.82), NAVY + (255,))
    rmask = Image.new('L', (s * SS, s * SS), 0)
    ImageDraw.Draw(rmask).rounded_rectangle((0, 0, s * SS - 1, s * SS - 1), radius=int(s * SS * 0.18), fill=255)
    sq.putalpha(rmask.resize((s, s), Image.LANCZOS))
    sq.save(os.path.join(folder, 'ic_launcher.png'))
    rd = circle_on(s, s, int(s * 0.82), NAVY + (255,))
    cm = Image.new('L', (s * SS, s * SS), 0)
    ImageDraw.Draw(cm).ellipse((0, 0, s * SS - 1, s * SS - 1), fill=255)
    rd.putalpha(cm.resize((s, s), Image.LANCZOS))
    rd.save(os.path.join(folder, 'ic_launcher_round.png'))

# 啟動畫面（Android 11 或以下用；12 或以上由系統以 App 圖示＋背景色顯示）
for p in glob.glob(os.path.join(RES, 'drawable*', 'splash.png')):
    w, h = Image.open(p).size
    circle_on(w, h, int(min(w, h) * 0.38), NAVY + (255,)).convert('RGB').save(p)

# 背景色
bgx = os.path.join(RES, 'values', 'ic_launcher_background.xml')
open(bgx, 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">%s</color>\n</resources>\n' % NAVY_HEX)

# Android 12 或以上的啟動畫面背景色
st = os.path.join(RES, 'values', 'styles.xml')
s = open(st).read()
if 'windowSplashScreenBackground' not in s:
    s = s.replace('<item name="android:background">@drawable/splash</item>',
                  '<item name="android:background">@drawable/splash</item>\n        <item name="windowSplashScreenBackground">@color/ic_launcher_background</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>')
    open(st, 'w').write(s)
print('已產生 App 圖示及啟動畫面（背景色 %s）' % NAVY_HEX)

# 推送通知細圖示（Android 狀態列只用圖示的透明度，須為白色剪影）：取 Ottie 淺色毛髮部分
from PIL import ImageFilter
fur = src.convert('RGB').crop((C0, C0, C1, C1))
fm = Image.new('L', fur.size, 0)
fp, mp = fur.load(), fm.load()
for y in range(fur.height):
    for x in range(fur.width):
        r, g, b = fp[x, y]
        if r > 170 and g > 170 and b > 160 and (r + g + b) > 540:
            mp[x, y] = 255
fm = fm.filter(ImageFilter.MedianFilter(5))
fm = fm.crop(fm.getbbox())
side = max(fm.size)
sq = Image.new('L', (side, side), 0)
sq.paste(fm, ((side - fm.width) // 2, (side - fm.height) // 2))
for d, k in DENS.items():
    folder = os.path.join(RES, 'drawable-' + d)
    os.makedirs(folder, exist_ok=True)
    s = int(24 * k)
    pad = max(1, int(s * 0.04))
    a = Image.new('L', (s, s), 0)
    a.paste(sq.resize((s - 2 * pad, s - 2 * pad), Image.LANCZOS), (pad, pad))
    icon = Image.new('RGBA', (s, s), (255, 255, 255, 0))
    icon.putalpha(a)
    icon.save(os.path.join(folder, 'ic_stat_notify.png'))
print('已產生推送通知細圖示 ic_stat_notify')
