# ConcenMate 架構文件

本文件是「系統本身如何組成」的參考手冊，供接手者快速理解整個系統；版本進度及產品方向見 `PROGRESS.md`。

> 最後更新：2026 年 11 月 11 日，對應版本 `v1.228.4`（見 `index.html` 開頭的 `window.APP_VERSION`）
>
> 本文件及其他開發文件存放於 `~/Desktop/concenmate-app/docs/`（不在 git repo 內）。

## 1. 系統概覽

ConcenMate（書伴）是一個以前端為主的線上溫習室 / 學生專注力平台。大部分邏輯於瀏覽器端執行，但涉及安全把關、計分、發佈內容審查的操作已經收窄，改由 **Firebase Cloud Functions**（`functions/index.js`）統一處理，前端無法直接寫入該等敏感資料。

```
瀏覽器（學生／管理員）
    │
    ├─ 靜態網頁 ─── GitHub Pages（concenmate.com，由 Cloudflare 管理 DNS）
    │
    └─ 資料／服務 ─┬─ Firebase Authentication（登入）
                   ├─ Firebase Firestore（資料庫）
                   ├─ Firebase Storage（圖片檔案：頭像、貼紙、溫習相片）
                   ├─ Firebase Cloud Functions（見第 6 節，計分／審核／追蹤等寫入操作）
                   ├─ Cloud Vision API（SafeSearch，溫習相片自動內容審查）
                   ├─ Firebase App Check（防止濫用）
                   ├─ EmailJS（寄發驗證／重設密碼電郵；v1.201.0 起改由 Cloud Functions 伺服器端寄出）
                   ├─ Cloudflare Realtime TURN（中轉伺服器，v1.209.0 起）
                   └─ 自建 LiveKit 直播伺服器（Vultr 東京，live.concenmate.com，v1.227.0 起，見第 14 節）

視訊溫習室的鏡頭／麥克風畫面：瀏覽器之間優先直接以 WebRTC 傳送
（Firestore 僅用作交換連線所需的 signaling 訊息，並不經手實際
影像／聲音）。若雙方網絡（例如學校 Wi-Fi）阻擋直接連線，則經
Cloudflare 中轉伺服器轉送（見第 13 節）。

Study with me 直播：主播畫面上傳至自建 LiveKit 伺服器，再轉送給觀眾
（SFU 轉發，不錄影）；入場通行證（JWT）只由 Cloud Functions 簽發。
Staging 與正式站共用同一部直播伺服器。
```

## 2. 兩個 Firebase 專案（環境分隔）

| | `concenmate-app`（正式） | `concenmate-dev`（開發／測試） |
|---|---|---|
| 對應網址 | `concenmate.com`／`www.concenmate.com` | 其餘所有網址（包括 staging） |
| 資料 | 真實學生資料 | 完全獨立，任何測試均不會影響真實資料 |
| 判斷邏輯 | `index.html` 開頭的 `window.IS_PROD_SITE`（依瀏覽器 hostname 判斷） | 同上 |
| 付費方案 | Blaze（用量計費，設有每月 US$20 預算提醒，50%／90%／100% 通知） | Blaze（用量計費，設有預算提醒；建議調低至 US$10） |

**此判斷邏輯是整個安全模型的基礎**——只要不在 `index.html` 內任意更改 `IS_PROD_SITE` 該段邏輯，於 staging／本機測試的任何操作均不會觸及真實學生資料。

## 3. 檔案結構（v1.230.4 起按一般網站專案分類）

```
concenmate/                  （git repo，GitHub Pages 根目錄）
├── index.html               主檔：HTML 結構、CSS 樣式、少量未拆分的小型 <script>
├── js/
│   ├── i18n.js              多語言字典（繁體中文／English／廣東話）及 window.t()
│   ├── app-features.js      聊天視窗、時數扭蛋機、貼紙圖鑑、疑難解答區、好友、
│   │                        溫習日曆、溫習日記（相片動態牆）、追蹤系統、頭像裁剪
│   ├── app-core.js          Firebase 初始化、App Check、登入狀態監聽、房間列表監聽（ES module）
│   ├── room-video.js        視訊溫習室核心：WebRTC、鏡頭／麥克風、心跳偵測、背景音
│   ├── stream.js            Study with me 直播：大廳、開播、觀看、留言、全螢幕（livekit-client 經 jsDelivr 載入）
│   ├── admin-panel.js       管理後台（兩層分頁，見第 15 節）
│   └── tutor-panel.js       導師功能：側邊欄按帳戶類型切換、管理教材、教材中心
├── assets/
│   ├── images/              Logo、Ottie、表情（react-*）、石頭（stone-*）、扭蛋機及背景、合照標誌、社交預覽圖
│   ├── icons/               瀏覽器圖示（favicon-*）、App 圖示（icon-*、apple-touch-icon）
│   └── sounds/              溫習室背景聲音（mp3）
├── functions/
│   └── index.js             Cloud Functions：見第 6 節，所有敏感寫入操作的唯一入口
├── firebase.json            Firebase CLI 部署設定（functions／firestore／storage 三個目標）
├── firestore.rules          Firestore 安全規則
├── firestore.indexes.json   複合索引設定
├── storage.rules            Storage 安全規則
├── manifest.webmanifest     PWA 設定（名稱、圖示、主題色）
├── sw.js                    Service Worker（必須放在根目錄，才可控制整個網站）
├── favicon.ico              瀏覽器預設會到根目錄讀取
├── robots.txt／sitemap.xml  搜尋引擎設定
├── CNAME                    GitHub Pages 自訂網域
└── README.md                專案簡介及資料夾結構

repo 以外：~/Desktop/concenmate-app/
├── docs/                    ARCHITECTURE.md（本文件）、PROGRESS.md、TUTOR_MARKETPLACE_DESIGN.md
│   ├── legal/               服務條款及私隱政策（中英文 txt，貼入後台「條款內容」）
│   └── specs/               UR／FSD／TSD 規格文件（中英文）
├── tests/
│   ├── e2e/                 Playwright 自動化測試（對 staging 執行）
│   └── rules/               Firestore 規則測試（Firebase Emulator）
├── design/                  Ottie 美術、Logo、貼圖原始檔（舊稿在「構思圖（舊）」）
└── marketing/               宣傳素材（由另一個對話負責）
```

**路徑規則：** JS 檔內寫的圖片／聲音路徑（例如 `assets/images/stone-1.png`）是相對於 `index.html` 計算，不是相對於 JS 檔本身。

**載入次序至為重要**：`index.html` 內 `<script>` 標籤的次序為 `js/i18n.js` → `app-features.js` → `app-core.js`（module）→ `room-video.js` → `stream.js` → `admin-panel.js` → `tutor-panel.js`（實際次序以 `index.html` 當時內容為準）。每個 `.js` 網址後加 `?v=版本號`（v1.227.7 起），每次改版要同步更新，否則瀏覽器會用舊快取，因部分函式／變數依賴後方的 `<script>` 直接使用前方已定義好的內容（一般 `<script>` 之間共用全域 scope，`app-core.js` 則為獨立 module scope，透過 `window.xxx` 對外公開）。日後如需調動這些檔案的次序，須格外謹慎。

`functions/` 並不隨 `index.html` 一併於 GitHub Pages 部署——此資料夾須以 `firebase deploy` 另行推送至 Firebase（見第 10 節）。

## 4. Firestore 資料庫結構

主要 collection（詳細規則見 `firestore.rules`）：

| Collection | 用途 |
|---|---|
| `users/{uid}` | 每位學生／管理員的個人資料、積分、時數、等級，以及 `photoCount`／`followerCount`／`followingCount`／`lastPhotoPostDate` 等統計欄位（此等欄位僅可由 Cloud Functions 修改，前端不可直接寫入） |
| `users/{uid}/flashcardProgress/{cardId}` | 個人詞卡溫習進度（間隔重複記憶法） |
| `users/{uid}/friends/{friendUid}` | 好友關係 |
| `users/{uid}/gachaHistory/{recordId}` | 扭蛋抽獎紀錄 |
| `usernames/{loginId}` | 登入帳號 ID 對應表（防止重複註冊） |
| `friendRequests/{reqId}` | 好友邀請 |
| `rooms/{roomId}` | 視訊溫習室房間（連同 `participants`／`signals`／`candidates`／`reactions` 子集合，用於 WebRTC 連線協調） |
| `roomInvites/{inviteId}` | 房間邀請 |
| `directChats/{chatId}/messages/{messageId}` | 一對一私訊 |
| `flashcards/{cardId}` | 老師／管理員準備的詞卡內容 |
| `qa_posts/{postId}/comments/{commentId}` | 疑難解答區貼文與留言 |
| `studyPhotos/{photoId}` | **溫習日記**的相片紀錄（`uid`／`photoUrl`／`storagePath`／`createdAt`／`dateStr`）。僅可由 `postStudyPhoto` Cloud Function 寫入，前端只能讀取 |
| `follows/{followerUid}_{followedUid}` | 單向追蹤關係（有別於須雙方接受的「好友」）。文件 ID 由「追蹤者 UID_被追蹤者 UID」組成，方便查詢。僅可由 `followUser`／`unfollowUser` 寫入 |
| `leaderboardEntries/{uid}` | 排行榜用的**去正規化（denormalized）**個人資料快照（`username`／`avatarBase64`／`hours`／`school`／`district`／`monthlyHours`／`monthlyPeriod`）。公開、唯讀（`allow write: if false`），僅可由 `syncLeaderboardOnUserWrite`（見 6.1 節）寫入——因 `users/{uid}` 基於私隱考慮不允許一般使用者 `list` 查詢，故另建此份公開快照供排行榜讀取 |
| `schoolLeaderboard/{schoolId}` | 學校總排名（累積時數＋人數），唯讀，由 `syncLeaderboardOnUserWrite` 維護 |
| `schoolLeaderboardMonthly/{schoolId}_{period}` | 學校總排名（本月時數），`{period}` 格式為 `YYYY-MM`；每個月份係獨立一份文件，新月份自動開始新文件，毋須額外重置工作 |
| `admin_config/adminIds` | **集中式管理員名單**（前端與 `firestore.rules` 均讀取此份，Phase 3 已完成） |
| `admin_config/gacha` | 扭蛋機設定：貼紙清單、權重、扭蛋機外觀圖片 URL |
| `admin_config/levelSystem` | 等級／經驗值門檻設定 |
| `admin_config/navIcons` | 功能表自訂圖示（未設定則使用內建線條圖示） |
| `admin_config/navVisibility` | 功能表顯示開關：`hidden: { qa: true, ... }`，一般用戶看不到已關閉的功能（v1.207.0） |
| `admin_config/snapshotBg1`～`snapshotBg4` | 溫習室合照背景（按人數 1–4 人，1080×1350 JPEG data URL，v1.205.0） |
| `admin_config/turnSettings` | 中轉伺服器設定：`enabled`、`monthlyCapGB`（預設 900） |
| `admin_config/rtcStats_YYYYMM` | 每月連線統計：`direct`／`relay`／`failed` 次數、`relayMinutes`（由 `reportRtcResult` 寫入） |
| `admin_config/` 其他 | `announcement`、`landingContent`、`legalContent`、`subjectList`、`districtList`、`schoolList`、`scoringRules`、`roomSettings`、`antiIdleRules` 等後台設定 |
| `publicProfiles/{uid}` | 公開資料卡（由 `syncPublicProfileOnUserWrite` 同步；`users/{uid}` 只限本人及管理員讀取，v1.200.0） |
| `presence/{uid}` | 好友在線心跳 |
| `rateLimits/{key}` | Cloud Functions 速率限制計數 |
| `adminAuditLog/{id}` | 管理員操作紀錄（只可新增，不可修改／刪除） |
| `reports/{reportId}` | 舉報（管理員審查；確認違規後經 `moderateUser` 處理） |
| `users/{uid}/strikes/{id}` | 違規紀錄（`moderateUser` 寫入）；`users/{uid}` 另有 `strikeCount`／`suspendedUntil`／`suspended`（前端不可改） |
| `streams/{id}` | 直播（主播、標題、科目、狀態、觀看人數、置頂留言），前端只讀；子集合 `messages`（留言）、`blocked`（被主播封鎖）、`deletedMessages`（已刪留言原文，只限管理員讀）。結束 90 日後由 `cleanupStaleStreams` 連子集合刪除 |
| `admin_config/streaming` | 直播設定：總開關、開通日數、每日最少分鐘、最低開播年齡（預設 16）、時長、同時直播數、畫質、額外過濾字詞 |
| `admin_config/moderation` | 停權日數（第 1 次／第 2 次） |
| `adminCost/{doc}` | 營運開支：`stats_YYYYMM`（寄出電郵數、直播觀看分鐘、每月估算總額）、`settings`（方案設定）、`dashboardCache`（30 分鐘快取）。只限超級管理員讀，只由 Cloud Functions 寫 |

`studyPhotos` 設有一個複合索引（`uid` ASC + `createdAt` DESC，見 `firestore.indexes.json`），用以支援「顯示某用戶最新溫習相片」的查詢。

## 5. Storage 檔案結構

（規則見 `storage.rules`，Phase 4 建立，`study_photos/` 路徑於 Phase 5 加入）

| 路徑 | 用途 | 權限 |
|---|---|---|
| `gacha_stickers/{fileName}` | 貼紙相片、扭蛋機外觀圖片（共用同一路徑） | 讀取：已登入即可；寫入／刪除：僅限管理員，限 2MB、限圖片類型 |
| `study_photos/{uid}/{fileName}` | 「溫習日記」上傳的溫習相片（經 `postStudyPhoto` Cloud Function 上傳） | 讀取：已登入即可；寫入／刪除：僅可透過 Cloud Function（前端直接寫入會被拒絕） |
| `report_screenshots/{fileName}` | （預留，暫未接入程式碼）問題回報截圖 | 讀取：僅限管理員；寫入：已登入即可，限 3MB |

**注意：用戶頭像並非存放於 Storage。** `uploadAvatar` Cloud Function 將圖片轉換為 base64 字串，直接寫入 `users/{uid}.avatarBase64` 此 Firestore 欄位（連同 `avatarUpdatedAt`），前端各處顯示頭像時均讀取此欄位，毋須另經 Storage 下載相片。此為歷史設計選擇（尚未拆分為獨立 Storage 檔案），優點是讀取速度快、毋須處理 CORS／下載權杖，缺點是 Firestore 文件會因頭像而變大——日後如欲改用 Storage 路徑，須一併修改 `uploadAvatar` 及前端所有讀取 `avatarBase64` 之處。

## 6. Cloud Functions（`functions/index.js`）

自 Phase 5 起，凡屬「會改變分數／解鎖狀態／須審查內容」的操作，均逐步由前端直接寫入 Firestore，改為經由下列 Cloud Function（`onCall`，前端以 `callCloudFunction('functionName', {...})` 呼叫）處理。此等 function 均要求已登入，且大部分設有 `checkRateLimit()` 速率限制，以防止濫用或過度呼叫：

| Function | 用途 | 備註 |
|---|---|---|
| `pingCloudFunctions` | 健康檢查 | 純測試連線用途 |
| `verifyRoomPassword` | 驗證房間密碼 | |
| `getRoomPassword` | 取得房間密碼（限房主／管理員） | |
| `verifyEmailToken` | 驗證註冊電郵內的 token | |
| `requestPasswordReset` | 發送重設密碼電郵 | 經 EmailJS |
| `confirmPasswordReset` | 確認重設密碼 | |
| `spendGachaPoints` | 扣減積分、抽扭蛋 | v1.201.0 起由伺服器抽獎並寫入 `ownedStickers`，前端不可自行加貼紙 |
| `awardStudyPoints` | 視訊溫習室計分、更新 `todayMinutes`／`todayDate`／經驗值／`hours`（累積時數）／`monthlyHours`＋`monthlyPeriod`（本月時數，月份以伺服器端香港時區計算） | 逐分鐘結算，不信任前端一次性回報的分鐘數；`hours`／`monthlyHours` 讀取時一律經 `parseFloat()` 防禦性轉換，避免舊資料型別錯誤（曾發生字串／數字相加變成字串拼接的問題，見 `docs/PROGRESS.md` v1.147.0）導致金額被靜靜污染 |
| `submitReport` | 提交問題回報 | |
| `uploadAvatar` | 頭像審查及上傳 | 經 Cloud Vision SafeSearch 檢測，通過後方寫入 `users/{uid}.avatarBase64`（見第 5 節注意事項） |
| `postStudyPhoto` | 溫習日記發佈相片（包括溫習室合照） | 設有兩重門檻：當日 `todayMinutes` 須達 15 分鐘或以上、`lastPhotoPostDate` 須未等於今日；另設每 24 小時 6 次上限；經 SafeSearch 審查後存入 `study_photos/{uid}/` 並寫入 `studyPhotos` 文件 |
| `deleteStudyPhoto` | 刪除自己的溫習日記相片 | 只限本人；刪除今日相片會清除 `lastPhotoPostDate`，當日可重新發佈（v1.206.0） |
| `sendVerificationEmail` | 寄發電郵驗證連結 | 伺服器產生 token，經 EmailJS REST（私鑰存 secret `EMAILJS_PRIVATE_KEY`），每小時 5 次（v1.201.0） |
| `getTurnCredentials` | 入房前取得 Cloudflare 中轉伺服器 6 小時臨時密碼 | 密鑰存 secret `CF_TURN_KEY_ID`／`CF_TURN_API_TOKEN`；後台關閉或本月估算用量達上限即停發；每小時 30 次（v1.209.0） |
| `reportRtcResult` | 回報連線方式（直接／中轉／失敗）及中轉用量 | 寫入 `admin_config/rtcStats_YYYYMM`；每小時 60 次 |
| 導師相關 | `applyTutorRole`、`approveTutorApplication`、`rejectTutorApplication`、`suspendTutor`、`reinstateTutor`、`beginTutorNoteUpload`、`registerTutorNoteUpload`、`selectTutorNotePreviewPages`、`deleteTutorNote` | |
| `backfillPublicProfiles` | 管理員為舊用戶補建公開資料卡 | |
| `moderateUser` | 管理員處理違規（停權 3 日／14 日／永久、解除、重設違規次數） | 永久停權同時停用 Firebase 登入帳戶 |
| 直播 | `startStream`、`joinStream`、`streamHeartbeat`、`endStream`、`sendStreamMessage`、`moderateStream` | 見第 14 節 |
| `getCostDashboard`／`saveCostSettings` | 營運開支儀表板（只限超級管理員） | 見第 15 節；secret `VULTR_API_KEY` |
| `followUser` / `unfollowUser` | 追蹤／取消追蹤 | 以 Firestore transaction 同步寫入 `follows` 文件及雙方的 `followerCount`／`followingCount`，確保數字不會計算錯誤 |

**設計原則**：凡屬「具實質後果」（扣減積分、解鎖功能、公開發佈內容）的寫入操作，一律不信任前端傳送的數值，改由 function 於伺服器端自行重新判斷／計算（例如 `postStudyPhoto` 並不信任前端所稱的「今日」日期，而是以香港時區獨立計算）。純顯示用途、不具實質後果的欄位（例如部分 UI 狀態）則保留由前端直接寫入。

### 6.1 事件觸發函式（Firestore Trigger）

除上表的 `onCall` function 外，另有一個以 Firestore 寫入事件觸發的 2nd-gen function：

| Function | 觸發條件 | 用途 |
|---|---|---|
| `syncLeaderboardOnUserWrite` | `users/{uid}` 文件任何寫入（`onDocumentWritten`） | 將該使用者最新嘅 `hours`／`monthlyHours`／`avatarBase64`／`school`／`district` 等資料，同步寫入 `leaderboardEntries/{uid}`（見第 4 節），並同步調整 `schoolLeaderboard`／`schoolLeaderboardMonthly` 嘅學校總時數同人數。`accountType === "tutor"` 嘅導師帳號會被排除喺排行榜外。 |

**注意**：此 function 每次觸發時讀取嘅係該次寫入之後嘅**完整文件狀態**，並非只得改動咗嘅欄位——即使前端只更新咗其中一個欄位，其餘欄位仍會用返上次持久化嘅值，寫入時不能假設「只有變動嘅欄位先會出現」。

另有一個定時函式：`cleanupStaleStreams`（`onSchedule`，每 10 分鐘）——結束超過 3 分鐘冇心跳的殘留直播並關閉 LiveKit 房間；刪除結束超過 90 日的直播紀錄及留言（私隱政策承諾）。

「本月」呢個概念一律由伺服器端獨立計算（`getServerMonthStr()`，以 `Asia/Hong_Kong` 時區為準），不信任前端裝置嘅本地時間——原因同第 6 節嘅設計原則一致：月度排行榜屬競賽性質，月份判斷若信任客戶端時鐘，有機會被竄改以延長／提早佔用「本月第一」嘅位置。

## 7. 前端主要功能模組（`app-features.js` 內）

除第 6 節所述的後端把關邏輯外，`app-features.js` 內有數項較大型的前端功能值得留意：

- **溫習日記（`#tab-diary`）**：獨立的側邊欄分頁，`openDiaryView(uid)` 支援「自己」與「朋友」兩種模式——自己模式顯示上傳按鈕及解鎖進度，朋友模式則顯示追蹤按鈕及「返回我的溫習日記」連結。於朋友的個人資料卡（`viewUserProfile`）內按下「📔 查看溫習日記」，即會進入朋友模式。
- **追蹤（Follow）系統**：`renderFollowButton()`／`followUserAction()`／`unfollowUserAction()` 此組函式跨越數個 UI 位置（朋友資料卡、溫習日記頁）共用同一套邏輯，並依傳入的 `wrapId` 判斷須更新哪個 DOM 節點。
- **粉絲／追蹤中名單彈窗（`#modal-follow-list`）**：按下「粉絲」或「追蹤中」數字，會查詢 `follows` collection，列出頭像與名稱，按頭像可放大，按名稱則會前往該用戶的資料頁。
- **頭像裁剪（`#modal-avatar-crop`）**：選取相片後不再自動置中裁切，而是開啟一個圓形裁剪視窗，可以拉動棒縮放、單指拖曳調整位置，於手機上亦支援雙指縮放（`initAvatarCropDragHandlers()` 使用 Pointer Events API 同時追蹤多個觸點）。確認後裁剪為 240×240 的 JPEG，經 `uploadAvatar` function 上傳。
- **溫習室合照（v1.204–v1.205）**：`room-video.js` 尾段以 canvas 合成固定 1080×1350 圖片（固定相片位置、未容許合照者自動打格仔、底部時數及品牌標誌），可分享、儲存或發佈到溫習日記；後台可按人數上載背景及下載設計範本。
- **功能表線條圖示（v1.210.0）**：`index.html` 內 `window.cmNavSvg(key)`（Lucide 線條圖示，MIT 授權）；後台上載自訂圖片則優先使用。
- **錯誤訊息（v1.207.1）**：`window.friendlyErrorText(err)` 將 Firebase 錯誤碼轉為易明字眼；`showToast` 自動過濾任何「Firebase:」技術字眼。登入時帳號不存在與密碼錯誤顯示同一句提示（防帳號探測）。
- **PWA（v1.208.0）**：已登入的手機用戶會見到「加至主畫面」提示（iPhone Safari／Chrome 教學、Android 安裝掣）；7 日內最多一次、撳 × 後 30 日不再出、撳 3 次永不再出；App 內置瀏覽器（IG／FB／Line）不顯示。
- **新用戶導覽（v1.211.0）**：`window.maybeShowOnboarding()`，新帳戶（註冊 14 日內或未有溫習時數）首次登入顯示 4 頁卡片；自動測試（`navigator.webdriver`）不顯示。
- **有新版本提示（v1.211.0）**：每 10 分鐘及切回分頁時讀取伺服器 `index.html` 的 `APP_VERSION`，不同即顯示「立即更新」；身處溫習室時延後顯示。
- **首頁佈局（`.home-body` 兩欄）**：左欄放置「Ottiee 寵物狀態卡」與「視訊溫習室」主打按鈕；右欄放置「🎯 今日目標」與「📅 溫習日曆」兩個小型 widget。首頁原有一組與側邊欄選單重複的 5 格快捷按鈕已予移除。
- **排行榜（`#tab-leaderboard`）**：分區個人、校內、學校總三種模式，各自支援「本月／累積」切換（本月排行榜去到下月 1 號會自動重置，毋須排程工作，見 6.1 節）。分區個人與校內排行榜每行會顯示使用者頭像，按姓名／頭像可開啟個人資料卡（重用 `viewUserProfile()`）。

## 8. 管理員權限模型

1. `admin_config/adminIds` 文件內有一個 `ids` 陣列，存放管理員的 `loginId`。
2. 前端（`admin-panel.js` 的 `isCurrentUserAdmin()`）與 `firestore.rules`／`storage.rules` 的 `isAdmin()` 函式，均讀取此份名單作判斷——**單一事實來源（single source of truth）**，新增／移除管理員只須修改此份文件，兩邊即同時生效。
3. `storage.rules` 內以 `firestore.get()` 跨服務讀取 Firestore 作判斷，即 Storage 的權限亦依賴同一份 Firestore 名單。

## 9. 安全防護層

由外至內：

1. **App Check**（reCAPTCHA Enterprise）——阻擋非經正常網站發出的 API 請求
2. **Cloud Functions 統一把關**（第 6 節）——計分、發佈內容、追蹤計數等具實質後果的寫入，一律不允許前端直接寫入 Firestore，改由伺服器端驗證及計算
3. **Cloud Vision SafeSearch 內容審查**——頭像及溫習相片上傳時自動偵測色情／血腥內容，一經偵測即直接拒絕上傳
4. **Firestore／Storage 安全規則**——白名單制，僅限管理員寫入、學生帳戶按需要限制讀寫範圍、單次改動幅度設有上限（防止篡改分數）
5. **集中式管理員名單**——前端與後端規則共用同一份 source of truth
6. **環境分隔**——開發／staging 環境與正式資料完全隔離，降低測試時的風險
7. **Blaze 帳單預算提醒**——軟性防護，用量異常時以電郵通知（不會自動停用服務）
8. **中轉伺服器用量上限**——每月估算中轉用量達上限（預設 900 GB，仍在 Cloudflare 免費額度內）自動停發臨時密碼；後台可即時關閉
9. **直播把關**——入場通行證 10 分鐘有效（已入場自動續期）；觀看人數由伺服器向 LiveKit 查詢；開播檢查總開關、年齡、合資格日數、停權；留言自動過濾粗口及聯絡資料、限速
10. **舉報及停權**——管理員確認違規後由伺服器停權，停權期間不可入房、不派分、不可開播
11. **私隱**——`users/{uid}` 只限本人及管理員讀取，其他人只讀 `publicProfiles`；合照預設對未容許者打格仔；服務條款第三條（七）禁止未經同意截圖錄影

## 10. 部署流程

前端（`index.html`／`.js` 檔）與後端（`functions/`、`firestore.rules`、`storage.rules`、`firestore.indexes.json`）屬於兩條**獨立**的部署路徑，視乎改動內容而執行相應流程，兩者並無必然關聯。

### 10.1 前端（依「staging 先行」原則）

```
本機修改 index.html／相關 .js 檔
        │
        ▼
更新 index.html 開頭的 window.APP_VERSION
        │
        ▼
上傳至 concenmate-staging repo（透過 GitHub 網頁拖拉上傳）
        │
        ▼
於 https://concenmate.github.io/concenmate-staging/ 驗證
（此網址自動連接 concenmate-dev，不會觸及真實資料）
        │
        ▼
確認無誤後 → git push 至 concenmate/concenmate（正式 repo）
        │
        ▼
對具意義的版本打上 git tag（例如 v1.97.0）
        │
        ▼
concenmate.com（GitHub Pages）自動更新
```

### 10.2 後端（Cloud Functions／Firestore 規則與索引／Storage 規則）

此部分並不經由 GitHub，須以 Firebase CLI 於本機 Terminal 手動執行，並無自動部署機制：

```
先 cd 至有 firebase.json 的資料夾（正式部署路徑為
/Users/alvischan/Desktop/concenmate-app/concenmate）

# 先部署至 dev 專案作測試（可選但建議）：
firebase deploy --only functions,firestore:rules,firestore:indexes,storage --project concenmate-dev

# 確認無誤後，方部署至正式 prod 專案：
firebase deploy --only functions,firestore:rules,firestore:indexes,storage --project concenmate-app
```

**Secrets**（兩個專案各自設定，`firebase functions:secrets:set 名稱 --project ...`，密鑰不可貼在對話內）：`EMAILJS_PRIVATE_KEY`、`CF_TURN_KEY_ID`、`CF_TURN_API_TOKEN`、`LIVEKIT_API_KEY`、`LIVEKIT_API_SECRET`、`VULTR_API_KEY`。

**注意**：Storage 的部署目標於 Firebase CLI 內僅為 `storage`（不可寫作 `storage:rules`——`:rules` 此語法屬多 bucket 環境的具名部署目標專用，單一 bucket 專案不適用）。

## 11. 已知限制／刻意保留的設計選擇

- **未使用建置工具（如 Vite）**：Phase 5 拆分檔案時特意選用瀏覽器原生 `<script src>`／ES module，未引入 build step，原因是部署流程須維持慣用的「修改檔案 → 上傳 → 完成」模式，避免額外加入 `npm run build` 一步。
- **頭像以 Firestore 內的 base64 字串儲存**（見第 5 節）：屬歷史設計選擇，讀取方便，惟令 Firestore 文件體積增大，日後可考慮改用 Storage 路徑。
- **計分／發佈／追蹤等具實質後果的寫入操作已遷移至 Cloud Functions**（Phase 5 完成此項後，已解決先前提及的風險，前端不再可透過開發者工具直接篡改分數或繞過門檻）。
- **EmailJS 免費方案每月 200 封**：用戶接近 500 人前要升級（營運開支分頁會提示）。
- **自動化測試（2026-10-07 起已建立）**：`~/Desktop/concenmate-app/tests/e2e/`（Playwright，只對 staging 執行，Chromium＋WebKit，包括多部手機及電腦版面）及 `~/Desktop/concenmate-app/tests/rules/`（Firestore 規則，Firebase Emulator）。兩者均不上傳 GitHub。
- **Staging 不會自動帶齊圖片／聲音檔**：只上載改動的檔案，部分 404 屬正常。

## 12. 遇到問題時的處理方式

- 網站出現故障／顯示異常 → 先於瀏覽器 F12 開發者工具的 Console 查看，紅色錯誤訊息通常會指出相關檔案及行數
- 懷疑近期改動導致故障 → 以 `git log` 查看 commit history，對照附近的 tag 版本，並以 `git checkout <tag>` 查看舊版本檔案內容作比對
- 欲新增功能 → 依第 10 節的部署流程，前端改動先於 staging 測試；涉及 Cloud Functions／規則則依第 10.2 節的指令部署
- 完全無從入手 → 先讀本文件，再看 `PROGRESS.md` 最新幾個版本的記錄

## 13. 視訊溫習室連線（WebRTC）

- **連線方式**：入房前 `ensureTurnServers()` 經 `getTurnCredentials` 取得 Cloudflare 中轉伺服器臨時密碼（失敗則沿用 Google STUN＋公開中轉作後備）。兩部機可直接連線就直接連（不收費），連不上才經 Cloudflare 中轉（每月首 1,000 GB 免費，其後 US$0.05/GB）。
- **畫面限速**：每條影像最多 500 kbps、15 fps，解像度維持 640×480（`degradationPreference = maintain-resolution`）。
- **同時連線撞車**：`createOfferTo()`／`renegotiateWithPeers()` 以 `_makingOffer` 標記正在準備 Offer；`handleIncomingOffer()` 以 UID 大小決定 polite／impolite 一方讓步（perfect negotiation）。
- **統計**：連線成功後由 UID 較細一方以 `getStats()` 判斷直接／中轉並回報；中轉連線每 5 分鐘回報一次用量。管理後台「中轉伺服器」分頁顯示每月比例、估算用量及費用，並可關閉中轉或調整上限。
- **除錯**：瀏覽器 Console 篩選 `WebRTC` 可見完整連線過程（`wrtcLog()`）。

## 14. Study with me 直播

- **伺服器**：Vultr 東京 vc2-2c-4gb（207.148.111.66，US$20／月，包 3 TB 流量），Ubuntu 24.04，Docker＋LiveKit Server＋Caddy（自動 TLS）＋Redis，設定於 `/opt/livekit/live.concenmate.com`。Cloudflare DNS：`live`、`turn` 子網域指向該 IP（DNS only）。
- **流程**：`startStream` 檢查資格後建立 `streams/{id}` 並簽發主播通行證 → 主播以 480p、每秒 15 格、多層畫質（simulcast）上傳 → 觀眾經 `joinStream` 取得只可觀看的通行證 → 主播每分鐘 `streamHeartbeat`（伺服器查 LiveKit 計人數；連續 2 次冇鏡頭畫面即結束）→ `endStream`。
- **資格**：直播總開關（關閉時按鈕變灰，只限管理員）、年滿 16 歲（以出生年月計算，冇資料當未達）、累積合資格溫習日數（預設 30 日，每日滿 15 分鐘計一日，由 `awardStudyPoints` 記錄）、未成年需確認家長同意、未被停權。觀看任何年齡均可。管理員不受日數及年齡限制。
- **互動**：文字留言（過濾、每 10 秒 3 句）、主播置頂自己的留言、主播／管理員刪留言及封鎖觀眾、舉報、點擊名字開資訊卡、全螢幕。
- **限制**：直播與視訊溫習室二選一；同一帳戶不可同時主持及觀看。
- **未做**：熱門直播轉 R2（Egress）、預算自動控制、主播計分、IG 連結、只限好友觀看。

## 15. 管理後台結構及營運開支

- **兩層分頁**（`admin-panel.js` 的 `buildAdminCategoryBar`／`switchAdminCategory`；合併分頁用 `ADMIN_TAB_GROUPS`，舊分頁名稱經 `ADMIN_TAB_ALIASES` 自動轉換）：總覽、日常營運、溫習室及直播、獎勵系統、網站內容、選項清單、管治。
- **營運開支**（超級管理員首頁）：`getCostDashboard` 匯總 Google Cloud Monitoring（Firestore 讀寫、Cloud Functions、Storage）、Vultr API（真實流量及帳單；Vultr API Access Control 要開 Any IPv4 及 Any IPv6）及系統點數（電郵、直播觀看分鐘、中轉用量、活躍用戶），以圓環圖顯示用量百分比（70% 黃、90% 紅）。
- **確認視窗**：全站使用 `window.appConfirm()`／`window.appPrompt()`（`index.html` 頂部），不再用瀏覽器原生 `confirm()`／`prompt()`。

## 16. 帳戶類型、學歷及年齡

規則見 `PROGRESS.md` 最後一節「帳戶類型、學歷及年齡規則」（中學生帳戶＝學歷中學生且未滿 20 歲；年齡一律由出生年月計算；每年 9 月 1 日確認學歷）。

## 17. 載入中畫面的處理原則（v1.230.6 起）

網站開啟時，各項資料到達的時間不同（例如用戶資料約 1 秒、扭蛋貼圖設定約 2–3 秒）。為免畫面「先顯示 A，再跳去 B」：

- **未到的資料不可用預設值頂替**：預設值之後再被真正資料取代，用戶就會見到閃動或數字跳動。
- **未到的位置先留空、顯示淺灰色方塊或「–」**，資料一到即填入。
- **可以的話用本機快取**（localStorage）記住上次顯示的內容，下次開啟即時顯示（例如主頁 Ottie 貼圖：`cm_otter_look_{uid}`）。
- **不使用整頁 Loading 畫面**：會令每次開網站都要等候，感覺變慢；做法跟一般大型網站一樣，先顯示畫面框架，再逐部分填入。
- **圖片要細**：顯示 220px 的圖不應下載 1 MB 的原圖；上載時一律壓縮（WebP，約 50 KB）。
- **預留位置及淡入**：圖片未到前預留固定高度（避免版面跳動），下載完成才淡入，避免一截截顯示。
- 資料到達後，要記得重新呼叫相關的顯示函式（例如扭蛋設定載入後呼叫 `updateOtterDisplay()` 及 `updateOtterStatsCard()`）。

## 18. 版面斷點（v1.231.0 起，為手機 App 準備）

| 可用闊度 | 版面 | 導覽 |
|---|---|---|
| ≤ 600px（手機、摺機外屏） | 單欄 | 底部導覽列 `#cm-bottom-nav`：主頁、溫習室、直播、書伴廣場、更多（「更多」開啟原有滑出式側邊選單） |
| 601–900px（摺機內屏、細平板、iPad 分割畫面） | 雙欄 | 常駐圖示側欄（84px，圖示加細字） |
| > 900px（平板橫放、電腦） | 原有版面 | 原有側邊欄 |

- 底部導覽列由 `index.html` 內的腳本建立，**鏡像**側邊欄按鈕（顯示／隱藏、鎖定、自訂圖示、文字、目前分頁），撳下去等於撳側邊欄按鈕；功能開關及權限只需維護側邊欄一份。新增功能時如要放入底部導覽列，修改腳本內的 `TABS`。
- 一律按可用闊度判斷，不按裝置類型；摺開／合上、分割畫面只重新排版，不重新載入。
- 安全區域：頁頂、底部導覽列及橫向畫面兩側使用 `env(safe-area-inset-*)`。
