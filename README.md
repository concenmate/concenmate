# ConcenMate 書伴

為香港學生而設的線上溫習平台：視訊溫習室、Study with me 直播溫習、溫習時數及排行榜、Ottie 貼圖收集。

網站：https://concenmate.com

## 資料夾結構

```text
concenmate/                  （私人 monorepo）
├── web/                     學生／導師網站（Cloudflare Pages 發佈此資料夾）
│   ├── index.html           主頁面（HTML、CSS、版本號 APP_VERSION）
│   ├── js/                  前端程式（載入次序見 index.html 尾段）
│   ├── assets/              圖片、圖示、聲音
│   ├── sw.js、favicon.ico、manifest.webmanifest、robots.txt、sitemap.xml
├── functions/               Firebase Cloud Functions（伺服器程式）
├── firestore.rules          Firestore 安全規則
├── firestore.indexes.json   Firestore 索引
├── storage.rules            Storage 安全規則
├── firebase.json、.firebaserc Firebase 部署設定
├── mobile/                  Capacitor 手機 App（打包時由 scripts/sync-web.sh 複製 web/）
├── tests/rules/             Firestore 規則自動測試
├── tests/e2e/               Playwright 端對端測試（只對 Staging）
├── docs/                    開發文件（架構、進度、保安設定、平台升級計劃）
└── tools/                   翻譯對照表、Storage CORS 設定
```

設計素材及市場推廣檔案不放在 repo 內。

## 第一次在新電腦設定

```bash
git clone https://github.com/concenmate/concenmate.git ~/Projects/concenmate
cd ~/Projects/concenmate
(cd functions && npm install)
(cd tests/rules && npm install)
(cd tests/e2e && npm install && npx playwright install)
(cd mobile && npm install)
```

e2e 測試帳戶密碼放在 `tests/e2e/.env`（不入 git，參考 `.env.example`）。
