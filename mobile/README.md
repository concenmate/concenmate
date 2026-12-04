# 書伴 ConcenMate 手機 App

用 Capacitor 把 `../concenmate` 網站包裝成 Android（及日後 iOS）App。

- 網站程式只維護 `../concenmate` 一份；`www/` 由腳本自動複製，不要手改。
- `bash scripts/sync-web.sh dev`：連測試資料庫（concenmate-dev）
- `bash scripts/sync-web.sh prod`：連真實資料庫（上架用）
- 簽署金鑰（.jks／.keystore）絕不可上傳 GitHub，亦不可遺失（遺失後無法更新已上架的 App）。

規劃見 `../docs/mobile/MOBILE_APP_PLAN.md`。

## App 圖示及啟動畫面
- 來源圖：`../concenmate/assets/icons/icon-maskable-512.png`（與網站 PWA 圖示相同）
- 換圖示後執行：`python3 scripts/make-icons.py`，再 `npm run sync:dev`

## 編譯暫存檔位置
- `android/build.gradle` 已設定把編譯暫存檔放在 `~/.concenmate-android-build/`（不在桌面），避免 iCloud 同步產生「xxx 2.png」令編譯失敗。
- 如重新執行 `npx cap add android`，要再加回這段設定。

## 推送通知設定檔（google-services.json）
- 兩份放喺 `firebase/`：`google-services.dev.json`（concenmate-dev）、`google-services.prod.json`（concenmate-app）。
- `npm run sync:dev`／`npm run sync:prod` 會自動複製對應嗰份去 `android/app/google-services.json`，並檢查專案名稱，放錯會停止。
- 唔好再直接改 `android/app/google-services.json`。
