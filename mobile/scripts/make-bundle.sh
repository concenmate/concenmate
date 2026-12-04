#!/bin/bash
# 製作 App「網站更新包」（v1.235.0）：網站改動不用經 Google Play 審核，App 下次打開時自動下載。
# 用法：npm run bundle:dev   → 測試版更新包（上載到 Staging 後台「手機 App」分頁）
#       npm run bundle:prod  → 正式版更新包（上載到正式網站後台「手機 App」分頁）
# 注意：只適用於網站檔案（index.html、js、assets）的改動。加入新的原生套件或權限，仍然要發布新版 App。
set -e
ENV="${1:-dev}"
cd "$(dirname "$0")/.."
bash scripts/sync-web.sh "$ENV"
VER=$(grep -o 'APP_VERSION = "v[^"]*"' www/index.html | sed 's/.*"v\(.*\)"/\1/')
mkdir -p dist
OUT="dist/concenmate-web-${ENV}-${VER}.zip"
rm -f "$OUT"
(cd www && zip -rqX "../$OUT" . -x "*.DS_Store")
echo ""
SIZE=$(du -h "$OUT" | cut -f1); echo "已製作更新包：mobile/${OUT}（${SIZE}）"
echo "下一步：到$([ "$ENV" = prod ] && echo "正式網站" || echo " Staging ")後台「總覽」→「手機 App」→「上載網站更新包」，選擇這個檔案。"
