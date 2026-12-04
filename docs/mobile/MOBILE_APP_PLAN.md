# ConcenMate 手機應用程式開發規劃

> 建立日期：2026-11-12　對應網站版本：v1.230.7
> 目標：推出 Android 及 iOS 版本，支援手機、平板及摺機（包括 iPhone Duo、Galaxy Z Fold）。
> 範圍：網站現有全部功能；導師付費功能日後另行規劃。

---

## 一、技術路線

### 1.1 三種常見做法

| 做法 | 例子 | 優點 | 缺點 |
|---|---|---|---|
| A. 原生各寫一次 | Swift（iOS）＋ Kotlin（Android） | 效能最好 | 要寫兩套全新程式，一人開發不可行 |
| B. 跨平台重寫 | Flutter、React Native | 一套程式兩個平台，接近原生 | 約 26,000 行前端要全部重寫，需時半年以上 |
| C. 混合式 App（建議） | **Capacitor**（Ionic 團隊開發） | 直接沿用現有網站程式；加入推送通知等原生功能；網站與 App 共用同一套程式 | 動畫及效能略遜原生；要處理部分網頁與 App 的差異 |

### 1.2 建議：Capacitor

- 現有網站已是手機優先設計、已有 PWA，最適合包裝成 App。
- 後端（Firebase、Cloud Functions、LiveKit）完全不用改，網站與 App 共用同一批用戶資料。
- 日後修改功能，大部分只需改一次，網站和 App 同時受惠。
- 業界不少教育、社交 App 採用同類做法，日後如有需要，個別畫面可再改寫為原生。

### 1.3 App Store 審核風險

- Apple 審核指引 4.2「最低功能要求」：只把網站包成 App 而沒有額外價值，可能被拒。
- 對策：加入網站做不到的原生功能，例如推送通知、溫習時螢幕常亮、原生相機權限、觸感回饋、App 內開啟外部連結等（見第四節）。

---

## 二、介面：手機、平板、摺機

### 2.1 需要支援的螢幕

| 類別 | 例子 | 闊度（約） |
|---|---|---|
| 細手機 | iPhone SE、細 Android | 375 px |
| 一般手機 | iPhone 15–17、Pixel | 390–430 px |
| 摺機外屏 | iPhone Duo 外屏 5.4 吋、Galaxy Z Fold 外屏 | 約 360–390 px |
| 摺機內屏 | iPhone Duo 內屏 7.6 吋、Galaxy Z Fold 內屏 | 約 600–900 px |
| 平板 | iPad、iPad Pro 13 吋、Android 平板 | 768–1,366 px |
| 分割畫面 | iPad Split View、iPhone Duo 分割畫面 | 只佔半個螢幕 |

**iPhone Duo 重點（2026 年 10 月推出）：** 外屏 5.4 吋、內屏 7.6 吋，兩個螢幕長闊比例相同；運行 iOS 27，摺開時介面控制會移到螢幕兩側，Apple 表示開發者需要調整介面。

### 2.2 設計原則

1. **按可用闊度排版，不按裝置類型**：同一部 iPad 在分割畫面時可能只有手機闊度。
2. **三個版面斷點**：
   - 細（< 600 px）：單欄，底部導覽列。
   - 中（600–1,024 px，摺機內屏、細平板）：雙欄，左側精簡導覽。
   - 闊（> 1,024 px，平板橫放）：現有電腦版面。
3. **摺開或合上時不可中斷**：溫習室、直播連線及計分要持續；畫面尺寸改變時只重新排版，不重新載入。
4. **安全區域**：避開瀏海、動態島、圓角、摺痕及 Home 指示條（CSS `env(safe-area-inset-*)`）。
5. **橫向及直向都可用**：視像格仔按方向重排。
6. **觸控目標至少 44×44 pt**（Apple 指引）。

### 2.3 需要修改的網站部分

- 側邊欄改為「細：底部導覽列／中及闊：側邊欄」。
- 視訊溫習室格仔及直播畫面監聽尺寸變化，摺開時即時重排。
- 對話框、資訊卡最大闊度限制，避免在 7.6 吋內屏拉得太闊。
- 全部頁面加入安全區域留白。

---

## 三、資料夾及程式結構

```
concenmate-app/
├── concenmate/          網站（現有，GitHub Pages）
├── mobile/              新增：Capacitor 專案（另開 GitHub repo：concenmate-mobile）
│   ├── capacitor.config.json
│   ├── scripts/sync-web.sh     把 concenmate/ 的網站檔案複製到 www/
│   ├── www/                    App 內置的網站檔案（自動複製，不手改）
│   ├── ios/                    Xcode 專案
│   └── android/                Android Studio 專案
├── docs/mobile/         本規劃及 App 相關文件
└── tests/
```

- 網站程式只維護一份（`concenmate/`），App 每次推出前用腳本複製。
- 網站程式內以 `window.IS_NATIVE_APP` 判斷是否在 App 內，只在 App 內啟用原生功能、關閉「加至主畫面」提示等。

### 3.1 內容更新方式

| 方式 | 說明 | 建議 |
|---|---|---|
| 網站檔案打包入 App | 每次改網站都要重新上架（審核約 1–3 日） | 第一版採用 |
| App 開啟時載入 concenmate.com | 改網站即時生效 | Apple 較大機會以 4.2 拒絕，不建議 |
| 線上熱更新（例如 Capgo、Ionic Appflow） | 打包入 App，但可遠端更新網頁部分 | 第二階段再考慮（每月約 US$14 起） |

---

## 四、App 獨有功能（同時應付審核要求）

| 功能 | 用途 | 優先次序 |
|---|---|---|
| 推送通知（Firebase Cloud Messaging） | 好友邀請入房、追蹤的主播開始直播、每日溫習提醒、新私訊 | 必須 |
| 溫習時螢幕常亮 | 溫習室及直播期間不自動鎖機 | 必須 |
| 原生相機／咪高峰權限 | 首次入房時以系統視窗詢問，附中文說明 | 必須 |
| 啟動畫面及 App 圖示 | Ottie 啟動畫面（配合載入原則，不做長時間 Loading） | 必須 |
| 觸感回饋 | 扭蛋、升級、獲得石頭時輕微震動 | 建議 |
| App 內瀏覽器 | 開啟條款、外部連結時不跳出 App | 建議 |
| 分享 | 合照、溫習日記用系統分享選單 | 建議 |
| 主畫面小工具（Widget） | 顯示今日溫習分鐘及連續日數 | 日後 |

### 4.1 背景限制（要預先向用戶說明）

- iOS 及 Android 在 App 轉到背景時會暫停或限制鏡頭。
- 溫習室：用戶切換到其他 App 時，鏡頭會暫停，計分亦應暫停（與防掛機原則一致）。
- 直播主播：轉到背景即視為鏡頭關閉，現有「連續 2 次沒有畫面即結束」規則適用。

---

## 五、後端需要的調整

| 項目 | 內容 |
|---|---|
| App Check | 網站用 reCAPTCHA；App 要改用 iOS App Attest 及 Android Play Integrity（Firebase 支援） |
| 推送通知 | 新增 `users/{uid}/devices/{token}`；新增 Cloud Functions 在指定事件時發送通知；後台可調整通知設定 |
| 登入 | 沿用帳號 ID＋密碼；因沒有使用 Google／Facebook 登入，Apple 不要求加入「以 Apple 登入」 |
| 版本控制 | `admin_config/appVersion` 設定最低支援版本，過舊版本提示到商店更新 |
| Sentry | 加入 Capacitor 版 Sentry，分開記錄 App 版本 |
| 營運開支 | 推送通知（FCM）免費；預計其他開支不變 |

---

## 六、上架要求（兒童及青少年相關）

| 項目 | Apple App Store | Google Play |
|---|---|---|
| 開發者帳戶 | Apple Developer Program，每年 US$99 | Google Play Console，一次性 US$25 |
| 年齡分級 | 填寫問卷；有用戶自創內容、直播、私訊，預計 13+ 或以上 | IARC 問卷；目標年齡設 13 歲以上，避免適用「家庭政策」的額外要求 |
| 私隱標籤 | App Privacy（收集的資料類別） | Data safety 表格 |
| 用戶自創內容（指引 1.2） | 須有過濾、舉報、封鎖、停權——已具備 | 同樣要求——已具備 |
| 刪除帳戶 | App 內可自行刪除——已具備（v1.230.0） | 同樣要求，另須提供網頁刪除方法 |
| 審核用測試帳戶 | 須提供可登入的示範帳戶 | 同樣需要 |
| 截圖 | iPhone 6.9 吋、iPad 13 吋 | 手機、7 吋及 10 吋平板 |
| 付費（日後導師功能） | 數碼內容必須使用 App 內購買，Apple 抽成 15–30% | Google Play 結算，抽成 15% 起 |

> 注意：私隱政策及服務條款要加入 App 相關內容（推送通知、裝置識別碼）。

---

## 七、開發階段及時間（以業餘時間估算）

| 階段 | 內容 | 預計時間 |
|---|---|---|
| 0. 準備 | 開立 Apple／Google 開發者帳戶；安裝 Xcode、Android Studio；確定 App 名稱、圖示、年齡分級 | 1 週 |
| 1. 網站版面調整 | 三個斷點、底部導覽、安全區域、摺開重排；先在網站上線測試 | 2–3 週 |
| 2. Capacitor 外殼 | 建立 `mobile/` 專案；Android 先行（測試較易），再做 iOS；App Check 改用原生 | 1–2 週 |
| 3. 原生功能 | 推送通知、螢幕常亮、相機權限、啟動畫面、分享、觸感 | 2–3 週 |
| 4. 測試 | 實機測試（見第八節）；Android 內部測試；iOS TestFlight 邀請香港同事試用 | 2 週 |
| 5. 上架 | 商店資料、截圖、私隱標籤、審核溝通 | 1–2 週 |
| **合計** | | **約 9–13 週** |

---

## 八、測試裝置

| 裝置 | 方法 |
|---|---|
| iPhone（一般及細） | Xcode 模擬器＋自己的 iPhone |
| iPhone Duo | Xcode 模擬器（摺開／合上）；有機會時借實機測試 |
| iPad（含 Split View） | Xcode 模擬器 |
| Android 手機、平板 | Android Studio 模擬器＋一部實機 |
| Galaxy Z Fold | Android Studio 摺機模擬器 |
| 自動測試 | 現有 Playwright 測試加入摺機及平板尺寸 |

---

## 九、開支

| 項目 | 費用 |
|---|---|
| Apple Developer Program | 每年 US$99 |
| Google Play Console | 一次性 US$25 |
| 推送通知（FCM） | 免費 |
| 線上熱更新（可選） | 每月約 US$14 起 |
| 實機測試（可選） | 二手 Android 手機約 HK$1,000 |

---

## 進度

- 2026-11-12：第一階段開始——v1.231.0 三種版面、底部導覽列、安全區域（Staging 測試中）。
- Google Play 使用機構帳戶（香港有限公司），由香港同事申請公司註冊及 D-U-N-S。
- Android Studio 已安裝（Rabbit 2）。
- 2026-11-13：v1.231.0 推上正式站；建立 `mobile/` Capacitor 8.6.2 專案（appId `com.concenmate.app`）。
- 2026-11-13：App 在 Android 模擬器成功連 concenmate-dev 登入及使用；扭蛋圖片載入問題已解決（v1.232.3）。
- 2026-11-13：App 圖示及啟動畫面——深藍底（#2A4275）＋網站 Ottie 揮手圓形圖示（與 PWA 圖示一致）；由 `mobile/scripts/make-icons.py` 從 `concenmate/assets/icons/icon-maskable-512.png` 產生（日後換圖示只需換該圖再執行）。安裝 `@capacitor/splash-screen`，v1.232.5 起等網頁載入畫面收起才淡出（只見一個載入畫面），最多 6 秒作後備。模擬器已確認圖示及啟動畫面正常。v1.232.6：App 內網頁載入畫面改為與啟動畫面相同（深藍＋Ottie），確認不再閃白底（已推上正式站）。
- 2026-11-13：Android 編譯暫存檔改放 `~/.concenmate-android-build/`，避免桌面 iCloud 同步產生「xxx 2.png」令編譯失敗。
- 2026-11-13：concenmate-dev 已加入 Android App（`com.concenmate.app`），`google-services.json` 放在 `mobile/android/app/`（prod 專案日後另加一個）。
- 2026-11-13：v1.233.0 推送通知第一版（Staging 測試中）：安裝 `@capacitor/push-notifications`；`patch-android.sh` 加入 POST_NOTIFICATIONS 權限及預設通知圖示 `ic_stat_notify`（Ottie 白色剪影，由 make-icons.py 產生）、顏色、頻道 `default`；App 在前台時不彈通知（presentationOptions: []）。
- 2026-11-14：concenmate-dev 已部署推送通知 Cloud Functions；模擬器「發送測試通知」成功收到（約數秒至十數秒延遲，屬正常）。真實事件測試：好友邀請、私訊、溫習室邀請均成功（開播通知待測）。正式環境（concenmate-app）上架前要：加入 Android App 及另一份 google-services.json、部署 functions、私隱政策加入推送通知裝置識別碼。
- 2026-11-14：v1.234.0 原生手感：返回鍵、螢幕常亮、未能連線畫面、停用長按選單及拉動白底（新增 @capacitor/app、@capacitor-community/keep-awake）。平板對話框原本已限制最闊 440px，毋須修改。
- 2026-11-14：決定 App 更新方式——網站改動用「網站更新包」自動更新（方法 A），配合後台「最低 App 版本」強制更新；改原生功能（新套件、權限）才發新版 App。
- 2026-11-14：v1.235.0 後台新增「手機 App」分頁（使用統計、推送通知總開關、上載網站更新包、最低 App 版本）。

- 2026-11-14：App 網站自動更新實測成功（v1.235.5 → v1.235.6）。更新套件規定要 SHA-256 檢查碼，後台上載時自動計算（v1.235.5 起）。
- 模擬器不用時：Device Manager 按 ■ 停止（只按電源鍵只會關螢幕，仍在運行）。

- 2026-11-14：之後次序（Alvis 決定）：(1) 測試「追蹤的主播開始直播」通知 → (2) iOS 版 → (3) 所有細節定案、真正上架前才做上架資料（截圖、描述、私隱政策更新、正式環境部署）。
- Alvis 要求：每次改動後，Claude 都要逐步列出日常流程（Staging → 測試 → git push；App 上架後加 bundle:prod 及後台上載），以免遺漏或做錯。

- 2026-11-14：Mac 升級至 macOS 27.2.1、Xcode 27.2。建立 iOS 專案（`@capacitor/ios` 8.6.2，Swift Package Manager），iPhone 18 Pro 模擬器（iOS 27.2）成功開啟 App。`scripts/patch-ios.sh`：鏡頭／咪高峰／相簿權限說明、App 名稱、圖示、啟動畫面（重新 `npx cap add ios` 後要再執行）。開啟 Xcode：`npm run ios`。iOS 推送通知要 Apple 開發者帳戶（US$99／年），待香港公司辦好。

- 2026-11-15：決定手機平時鎖定直向，只有溫習室及直播全螢幕可轉橫；平板及摺機不鎖定（v1.235.11）。iPhone（Face ID 機）不支援上下倒轉，屬正常。

### 發布流程（v1.235.0 起）
1. 網站改動照舊：Staging 測試 → `git push` 正式網站。
2. 更新 App：`cd mobile && npm run bundle:prod` → 正式網站後台「總覽 → 手機 App → 上載網站更新包」選 `mobile/dist/concenmate-web-prod-版本.zip`。測試環境用 `bundle:dev`，在 Staging 後台上載。
3. 只在加入新原生套件／權限時才在 Android Studio 發布新版 App（`android/app/build.gradle` 的 versionCode 加 1），需要時在後台提高「最低 App 版本」。

## 十、已決定事項（2026-11-12）

1. 採用 Capacitor。
2. App 名稱：書伴 ConcenMate；商店類別：教育。
3. 目標年齡：13 歲以上。
4. Android 先推出，熟悉流程後再推出 iOS。
5. 第一版推送通知：第十一節六種全部採用，每種可由用戶自行關閉；寧靜時間香港時間 23:00–07:00。

## 十一、第一版推送通知（已確認）

| 事件 | 收件人 | 限制 | 預設 |
|---|---|---|---|
| 好友邀請你入溫習室 | 被邀請者 | 同一位好友每 10 分鐘最多 1 次 | 開 |
| 新好友邀請／對方接受了邀請 | 當事人 | — | 開 |
| 新私訊 | 收件人（不在 App 內時） | 同一對話 5 分鐘內只通知 1 次；通知只顯示「XXX 傳來訊息」，不顯示內容 | 開 |
| 你追蹤的主播開始直播 | 粉絲 | 每位主播每日最多 1 次；每人每日最多 3 次 | 開 |
| 每日溫習提醒 | 自行設定時間的用戶 | 當日已溫習則不發 | 關（用戶自行開啟） |
| 連續溫習日數快將中斷 | 連續 3 日或以上、當日未溫習的用戶 | 每日香港時間 20:00 一次 | 開 |

**共通規則**
- 寧靜時間：香港時間 23:00–07:00 不發送（直播及私訊亦不例外，保障學生休息）。
- 「設定」內每類通知可個別開關。
- 不在首次開啟時詢問通知權限；在用戶首次加好友或追蹤主播時才詢問，並說明用途（通過率較高）。
- 不發送宣傳或廣告通知。
- 第一版不包括：疑難解答區回覆（功能暫時隱藏）、溫習日記讚好、系統公告。

## 十二、上架前檢查清單（令 App 感覺像原生 App）

| 檢查項目 | 做法 |
|---|---|
| 長按文字或圖片不會彈出「拷貝」或「儲存圖片」 | 停用網頁長按選單（輸入格除外） |
| 撳按鈕不會閃出灰色或藍色方塊 | 取消點擊高亮 |
| 拉到頂或底不會露出白色背景 | 鎖定整頁，只讓內容區捲動 |
| 不能雙指放大整頁 | 停用縮放 |
| iOS 左右滑動可返回上一頁 | 加入返回手勢 |
| 狀態列配合主題，內容不被瀏海遮擋 | 設定狀態列顏色及安全區域 |
| 開啟時沒有白畫面 | Ottie 啟動畫面 |
| 沒有網絡時有自製提示 | 「未能連線」畫面，附重試按鈕 |
| 不出現「加至主畫面」或「下載 App」提示 | App 內隱藏 |
| 外部連結留在 App 內開啟 | 使用 App 內瀏覽器 |
| 審核資料 | 示範帳戶、測試步驟、兒童保護措施說明 |

## 十三、開發環境（Alvis 的 Mac）

| 軟件 | 用途 | 安裝方法 |
|---|---|---|
| Android Studio | 建立及測試 Android App，內附 Java 及 Android 模擬器 | developer.android.com/studio |
| Xcode | iOS App（第二階段才用，可先下載） | Mac App Store |
| Node.js | 已安裝（v23），Capacitor 可用 | — |
| Capacitor | 在 `mobile/` 專案內以 npm 安裝 | 開發時由 Claude 提供指令 |
| 硬碟空間 | 兩者合共約 40 GB | — |

**Google Play 開發者帳戶注意：** 個人帳戶上架前，須先進行封閉測試——最少 12 位測試者連續 14 日安裝 App，才可申請正式上架。機構帳戶不設此要求，但須提供 D-U-N-S 編號。

## 十四、尚待決定



1. 確認採用 Capacitor。
2. App 名稱（例如「書伴 ConcenMate」）及商店類別（教育）。
3. 目標年齡：13 歲以上（建議）。
4. 推送通知第一版包括哪些事件。
5. 先推出 Android 或兩個平台同時推出（建議 Android 先行，熟悉流程後再上 iOS）。
6. 香港同事負責的營運部分：商店評論回覆、用戶查詢、審核示範帳戶。

## 參考資料

- iPhone Duo 規格：https://tidbits.com/2026/09/11/apple-unfolds-the-iphone-duo/
- Capacitor：https://capacitorjs.com
- Apple App Store 審核指引：https://developer.apple.com/app-store/review/guidelines/
- 2026-11-22：App 改為分開兩份 google-services.json（mobile/firebase/ dev／prod），sync:dev／sync:prod 自動切換並檢查專案名稱（scripts/use-firebase.sh）。私隱政策已加入推送通知裝置識別碼。
