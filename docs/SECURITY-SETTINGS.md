# ConcenMate 保安及系統設定紀錄

> 用途：開始任何保安、伺服器、Firebase／Google Cloud／Cloudflare 設定工作之前，**先讀這份文件**，確認是否已經做過。
> 每完成一項設定，就在這裏更新（日期＋版本＋做了甚麼）。最後更新：2026-12-04

## 已完成

| 項目 | 狀態 | 日期／版本 | 細節 |
| --- | --- | --- | --- |
| 管理員雙重驗證（TOTP） | 已強制 | 2026-12-03 / v1.266.1 | 兩個 Firebase 專案已升級 Identity Platform；Firestore／Storage 規則及 Cloud Functions 要求管理員已雙重驗證；admin_main 已在 Staging 及正式網站設定 |
| 新密碼最少 8 位 | 已強制 | 2026-12-03 / v1.266.0 | 前端、伺服器、Firebase 密碼政策（舊 6–7 位密碼仍可登入） |
| 作者名稱防假冒、暱稱保留字 | 已強制 | 2026-12-02 / v1.265.0 | 規則測試覆蓋 |
| Cloud Functions 套件更新 | 部分 | 2026-12-02 / v1.265.0 | 剩 8 個中等漏洞，需 firebase-admin 大版本升級 |
| 擁有者帳戶雙重驗證 | 完成 | 2026-12-03 | Google、GitHub、Cloudflare、域名註冊商；備用碼存放在手機以外 |
| Firestore 每日備份 | 完成（較早已設定） | 確認於 2026-12-03 | concenmate-app，每日，保留 7 天；時間點復原未開（收費） |
| 費用警報 | 完成（較早已設定） | 確認於 2026-12-03 | 每月 US$20；實際 50%／90%／100% 及預計 100% 寄電郵；只計 concenmate-app |
| Firebase 瀏覽器 API 金鑰限制網站 | 完成（較早已設定） | 見 PROGRESS「索引＋金鑰」 | dev：concenmate.github.io、concenmate-dev.firebaseapp.com、https://localhost、capacitor://localhost；prod：concenmate.com、www.concenmate.com、concenmate-app.firebaseapp.com、https://localhost、capacitor://localhost。新增網域（例如新 App 來源）時要加入 |
| 收回前端自行 +1 計數 | 已強制 | 2026-12-03 / v1.267.0 | 廣告點擊／曝光經 recordAdEvent（v1.263.0 起）；導師頁瀏覽、教材預覽經 recordTutorView；規則不再容許前端直接改 |
| Cloudflare 代理及保安標頭 | 完成 | 2026-12-04 | SSL 模式固定為 Full（自動模式已關，不用 Strict）；concenmate.com 四條 A 記錄及 www 轉為橙色雲 Proxied（live、turn、MX、TXT 保持 DNS only）；Response Header Transform Rule「ConcenMate 保安標頭」：X-Content-Type-Options nosniff、X-Frame-Options SAMEORIGIN、Referrer-Policy strict-origin-when-cross-origin（不可用 Managed Transforms 的 same-origin，會令 API 金鑰網站限制失效）；HSTS 6 個月，不含子網域、不 preload；Always Use HTTPS。已測試正式網站登入、溫習室、Study with me 正常。注意：Staging（github.io）不經 Cloudflare，測試不到這些設定 |
| App Check 網頁版 | 監控中，未強制 | 較早（Phase 4）已設定 | reCAPTCHA Enterprise（Fraud Defense）：正式及 Staging 各一條金鑰，寫在 js/app-core.js；iPhone App 不啟用網頁版 |

## App Check 現況（2026-12-03 截圖）

- Cloud Firestore：已驗證 47%、未驗證 53%，監控中（未強制）
- Authentication：已驗證 100%，監控中
- Storage：未有數據，未強制
- Cloud Functions：程式碼未加 enforceAppCheck
- 已註冊 App：ConcenMate 網頁（Fraud Defense）；書伴 ConcenMate Android（com.concenmate.app）**未註冊**；iOS 未加入
- 結論：手機 App 未有原生 App Check（Android 要 Play Integrity，iOS 要 App Attest），現在強制會令 App 無法使用。待 App 上架前一併處理

## 未做

- App Check 強制執行（等 App 原生 App Check）
- Content-Security-Policy（CSP）及 Permissions-Policy：暫不加，外部程式多，設錯會令功能壞；Permissions-Policy 要小心不可擋鏡頭及咪
- 相片連結定期更換
- firebase-admin 大版本升級
