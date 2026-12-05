# ConcenMate 平台架構升級計劃

> 目標：符合投資者盡職審查的正統做法。開始 2026-12-04。每完成一步，在這裏打勾並更新 SECURITY-SETTINGS.md。

## 已決定（2026-12-04）

- 所有程式碼、文件、測試、App 放入同一個私人 repo（monorepo）：`concenmate/concenmate`，保留全部歷史紀錄
- repo 搬出 iCloud，放在 `~/Projects/concenmate`，每部 Mac 各自由 GitHub clone，以 git push／pull 同步（設計圖、市場推廣等非程式檔可留在 iCloud）
- 網站發佈由 GitHub Pages 改為 Cloudflare Workers 靜態網站（Cloudflare 現行建議做法，Pages 已列為舊方法；私人 repo 免費；設定檔 wrangler.jsonc）
- Staging 改為 `staging.concenmate.com`（staging 分支自動部署），以 Cloudflare Access 鎖住；e2e 測試用 Access service token
- 管理後台日後獨立為 `admin.concenmate.com`（階段 2），同樣以 Cloudflare Access 鎖住

## 目標結構

```
concenmate/                 （私人 repo）
├── web/                    學生／導師網站（Cloudflare Pages 發佈此資料夾）
├── admin/                  管理網站（階段 2）
├── functions/              Cloud Functions
├── firestore.rules、storage.rules、firebase.json、firestore.indexes.json
├── mobile/                 Capacitor App（不含 node_modules、build 輸出）
├── tests/rules、tests/e2e
├── docs/
└── tools/
```

## 階段 0：搬發佈平台（每步都可以還原）

- [x] 0.1（2026-12-04 完成：規則測試 135 pass、App 打包正常、已 push platform 分支）在 `~/Projects/concenmate` clone repo；開 `platform` 分支，把網站搬入 `web/`，加入 docs、tests、mobile、tools、.gitignore；更新所有路徑（App 打包、測試、部署文件）。正式網站在切換前仍由 main 分支的 GitHub Pages 提供，不受影響
- [x] 0.2（2026-12-04 完成：Worker「concenmate」連接 repo，platform 分支部署成功，concenmate.concenmate-study.workers.dev 正常顯示並自動用測試資料庫；workers.dev 只作臨時測試，不加入 Firebase 授權）Cloudflare Pages 連接 repo（輸出資料夾 `web`），用 `platform` 分支的預覽網址測試（自動用測試資料庫）；Firebase 測試專案加入新網域（授權網域、API 金鑰網站限制、App Check reCAPTCHA 金鑰、Storage CORS）
- [x] 0.3（2026-12-04 完成，e2e 27 pass／1 skip 經門口驗證服務權杖通過。進度：Worker「concenmate-staging」已部署並接上 staging.concenmate.com；Cloudflare Zero Trust（Free，團隊 rough-bird-79f6）Access 應用「ConcenMate Staging」已生效：policy Team（Allow，電郵 concenmate.study@gmail.com、alvischan.business@gmail.com，One-time PIN 登入）、policy e2e（Service Auth，服務權杖 e2e-tests，1 年）；已測試名單外電郵無法進入。Firebase 測試專案已加入新網域（Authentication 授權網域、瀏覽器 API 金鑰網站限制、reCAPTCHA 金鑰 concenmate-dev-web、Storage CORS），functions 已部署（驗證電郵連結改用 staging.concenmate.com）；已測試登入、貼圖、溫習室鏡頭正常。舊 concenmate.github.io 及 pakchan422.github.io 設定待 0.5 移除。Cloudflare Workers 自訂網域只接主要分支，所以 Staging 另開 Worker「concenmate-staging」，部署指令 npx wrangler deploy --env staging，網域寫在 wrangler.jsonc）建立 `staging` 分支及 `staging.concenmate.com`，加 Cloudflare Access（電郵驗證碼＋e2e 用 service token）；e2e 改指向新 Staging；驗證電郵等連結改用新網址
- [ ] 0.4（做法：正式 Worker 以路由 concenmate.com/* 及 www.concenmate.com/* 接管，保留 DNS 紀錄，切換不中斷，移除路由即可還原；保安標頭寫入 web/_headers；正式 Worker 關閉 workers.dev 及預覽網址）切換正式網站：合併入 main，Cloudflare Pages 加入 concenmate.com 及 www；保安標頭改寫在 `web/_headers`（有版本紀錄），之後移除 Cloudflare 控制台的 Transform Rule；測試正式網站及 App
- [ ] 0.5 repo 轉 Private；停用 GitHub Pages；封存 concenmate-staging repo
- [ ] 0.6 更新文件（ARCHITECTURE、SECURITY-SETTINGS、部署流程）及 Claude 技能（部署流程、檔案路徑）
- [ ] 0.7 MacBook Neo 由 GitHub clone，確認兩部 Mac 都可以 push／pull

## 之後階段

- 階段 1：admin.concenmate.com 骨架＋Cloudflare Access＋Firebase 新網域設定
- 階段 2：抽出共用登入／Firebase／雙重驗證程式；管理後台搬到 admin/；主網站及 App 刪除管理員程式
- 階段 3：管理網站 e2e 測試；更新文件；整理「保安及合規概覽」給投資者
