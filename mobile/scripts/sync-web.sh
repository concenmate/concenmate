#!/bin/bash
# 把網站檔案（../web）複製到 www/，供 App 打包使用。
# 用法：bash scripts/sync-web.sh dev   → App 連 concenmate-dev（測試資料）
#       bash scripts/sync-web.sh prod  → App 連 concenmate-app（真實資料，上架用）
set -e
ENV="${1:-dev}"
if [ "$ENV" != "dev" ] && [ "$ENV" != "prod" ]; then echo "請輸入 dev 或 prod"; exit 1; fi
cd "$(dirname "$0")/.."
SRC="../web"
rm -rf www && mkdir -p www
cp "$SRC/index.html" "$SRC/manifest.webmanifest" "$SRC/favicon.ico" www/
cp -R "$SRC/js" "$SRC/assets" www/
# 寫入 App 環境（index.html 內 window.CM_APP_ENV = ""）
sed -i '' "s/window.CM_APP_ENV = \"\";/window.CM_APP_ENV = \"$ENV\";/" www/index.html
grep -q "window.CM_APP_ENV = \"$ENV\";" www/index.html || { echo "找不到 CM_APP_ENV，請確認 index.html 是 v1.232.0 或之後"; exit 1; }
echo "已複製網站檔案到 www/（環境：${ENV}，版本：$(grep -o 'APP_VERSION = "[^"]*"' www/index.html)）"
