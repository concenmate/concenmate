#!/bin/bash
# 揀 App 用邊個 Firebase 專案嘅 google-services.json（推送通知用）
# 用法：bash scripts/use-firebase.sh dev   → concenmate-dev（測試）
#       bash scripts/use-firebase.sh prod  → concenmate-app（正式，上架用）
# 兩份檔案放喺 mobile/firebase/：google-services.dev.json、google-services.prod.json
set -e
ENV="${1:-dev}"
cd "$(dirname "$0")/.."
SRC="firebase/google-services.${ENV}.json"
WANT=$([ "$ENV" = prod ] && echo "concenmate-app" || echo "concenmate-dev")
if [ ! -f "$SRC" ]; then
  echo "找不到 $SRC。請先從 Firebase（$WANT）下載 google-services.json，改名後放入 mobile/firebase/。"
  exit 1
fi
GOT=$(python3 -c "import json;print(json.load(open('$SRC'))['project_info']['project_id'])")
if [ "$GOT" != "$WANT" ]; then
  echo "錯誤：$SRC 屬於 $GOT，應該係 $WANT。請檢查檔案。"
  exit 1
fi
cp "$SRC" android/app/google-services.json
echo "App 推送通知已設定為：$WANT"
