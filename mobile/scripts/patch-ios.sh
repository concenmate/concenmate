#!/bin/bash
# iOS 專案設定（npx cap add ios 之後執行一次；可重複執行）：
# 鏡頭、咪高峰、相簿權限說明（iPhone 必須要有，否則開鏡頭時 App 會即時關閉）、App 圖示、啟動畫面。
set -e
cd "$(dirname "$0")/.."
P="ios/App/App/Info.plist"
[ -f "$P" ] || { echo "找不到 $P，請先執行 npx cap add ios"; exit 1; }
add() { grep -q "<key>$1</key>" "$P" || perl -0pi -e "s#</dict>\s*</plist>\s*\$#\t<key>$1</key>\n\t<string>$2</string>\n</dict>\n</plist>\n#" "$P"; }
add NSCameraUsageDescription "書伴需要使用鏡頭，讓你在視訊溫習室及 Study with me 直播中與同伴一起溫習。"
add NSMicrophoneUsageDescription "書伴需要使用咪高峰，讓你在視訊溫習室中與同伴對話。"
add NSPhotoLibraryUsageDescription "書伴需要讀取相簿，讓你上載頭像及溫習日記相片。"
add NSPhotoLibraryAddUsageDescription "書伴需要儲存相片到相簿，例如溫習室合照。"
grep -q "<key>CFBundleDisplayName</key>" "$P" && perl -0pi -e 's#(<key>CFBundleDisplayName</key>\s*<string>)[^<]*(</string>)#${1}書伴 ConcenMate${2}#' "$P"
python3 - <<'PY'
from PIL import Image, ImageDraw
src = Image.open('../web/assets/icons/icon-maskable-512.png').convert('RGB')
# App 圖示：iOS 會自動切圓角，直接用全方形（深藍底＋Ottie）
src.resize((1024, 1024), Image.LANCZOS).save('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
# 啟動畫面：深藍底，中間 Ottie 圓形
NAVY = (0x2A, 0x42, 0x75)
c = src.crop((98, 98, 414, 414)).convert('RGBA')
m = Image.new('L', (c.width * 4, c.height * 4), 0); ImageDraw.Draw(m).ellipse((0, 0, m.width - 1, m.height - 1), fill=255)
c.putalpha(m.resize(c.size, Image.LANCZOS))
im = Image.new('RGBA', (2732, 2732), NAVY + (255,))
d = 760; im.alpha_composite(c.resize((d, d), Image.LANCZOS), ((2732 - d) // 2, (2732 - d) // 2))
im = im.convert('RGB')
for n in ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']:
    im.save('ios/App/App/Assets.xcassets/Splash.imageset/' + n)
print('已更新 iOS 圖示及啟動畫面')
PY
echo "已加入 iOS 權限說明："; grep -o '<key>NS[A-Za-z]*</key>' "$P"
